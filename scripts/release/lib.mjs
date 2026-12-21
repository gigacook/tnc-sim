// The pure parts of the release command: version reading/writing, agreement, template rendering, the zip writer.
// No file system here (release.mjs does the I/O), so tests/release.test.mjs can test all of it directly.
import { createHash } from 'node:crypto';
import { crc32, deflateRawSync } from 'node:zlib';

export const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERNS = {
  json: () => /("version"\s*:\s*")([^"]*)(")/,
  'cargo-toml': () => /(^\[package\][^[]*?^version\s*=\s*")([^"]*)(")/m,
  'cargo-lock': (crate) => new RegExp(`(name = "${esc(crate)}"\\r?\\nversion = ")([^"]*)(")`),
};

// the version a file says, or null when the pattern is not found
export function readVersion(kind, text, crate) {
  const p = PATTERNS[kind];
  if (!p) throw new Error(`unknown version file kind "${kind}"`);
  const m = text.match(p(crate));
  return m ? m[2] : null;
}

// the same text with the version replaced (only that one spot, formatting kept)
export function writeVersion(kind, text, version, crate) {
  const re = PATTERNS[kind](crate);
  if (!re.test(text)) throw new Error(`no version found to replace (${kind})`);
  return text.replace(re, (_, a, _old, c) => a + version + c);
}

// source: { file, version }, followers: [{ file, version }] -> { version, problems: [plain sentences] }
export function checkVersions(source, followers, tag) {
  const problems = [];
  if (!source.version) problems.push(`${source.file} has no "version".`);
  else if (!SEMVER.test(source.version)) problems.push(`${source.file} says version "${source.version}", which is not X.Y.Z.`);
  for (const f of followers) {
    if (f.version == null) problems.push(`${f.file}: no version found in it.`);
    else if (f.version !== source.version)
      problems.push(`${f.file} says ${f.version}, but ${source.file} says ${source.version}. Run: node scripts/release.mjs --bump ${source.version}`);
  }
  if (tag != null && tag !== `v${source.version}`)
    problems.push(`The tag is ${tag}, but the version is ${source.version}: the tag must be v${source.version}.`);
  return { version: source.version, problems };
}

// {{name}} -> vars[name]; a name with no value is an error (a template must never ship half-filled)
export function render(template, vars) {
  const missing = new Set();
  const out = template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (vars[k] == null) { missing.add(k); return ''; }
    return String(vars[k]);
  });
  if (missing.size) throw new Error(`template values missing: ${[...missing].join(', ')}`);
  return out;
}

// a YAML double-quoted scalar (JSON strings are valid YAML)
export const yq = (s) => JSON.stringify(String(s));

// winget-pkgs layout: manifests/<first letter>/<Publisher>/<Name>/<version>/
export function manifestFolder(packageId, version) {
  return [packageId[0].toLowerCase(), ...packageId.split('.'), version].join('/');
}

// everything the three templates need
export function manifestVars({ winget, repo, version, product, installer }) {
  const sha = installer?.sha256 ?? null;
  return {
    schema: winget.schema,
    packageId: winget.packageId,
    version,
    locale: winget.locale,
    publisher: yq(winget.publisher),
    publisherUrl: winget.publisherUrl,
    packageName: yq(product.name),
    packageUrl: winget.packageUrl,
    license: yq(product.license),
    licenseUrl: `https://github.com/${repo}/blob/main/LICENSE`,
    shortDescription: yq(product.shortDescription),
    description: yq(product.longDescription),
    moniker: winget.moniker,
    tags: winget.tags.map((t) => `- ${t}`).join('\n'),
    releaseNotesUrl: `https://github.com/${repo}/releases/tag/v${version}`,
    installerUrl: `https://github.com/${repo}/releases/download/v${version}/${installer.assetName}`,
    installerSha256: sha ? sha.toUpperCase() : '0'.repeat(64),
    shaNote: sha
      ? `# InstallerSha256 is the hash of the built installer ${installer.assetName}.`
      : '# PLACEHOLDER: the installer was not built when this was written, so InstallerSha256 is zeros.\n' +
        '# Build it (npx tauri build in desktop/) and run npm run release to fill in the real hash.',
  };
}

// templates: { version, installer, locale } texts -> { '<id>.yaml': text, ... }
export function renderManifests(templates, vars) {
  const id = vars.packageId;
  return {
    [`${id}.yaml`]: render(templates.version, vars),
    [`${id}.installer.yaml`]: render(templates.installer, vars),
    [`${id}.locale.${vars.locale}.yaml`]: render(templates.locale, vars),
  };
}

// two manifest texts are the same release apart from the installer hash and its note
export function sameButHash(a, b) {
  const strip = (s) => s.replace(/\r\n/g, '\n').split('\n').filter((l) => !/^\s*(InstallerSha256:|#)/.test(l)).join('\n');
  return strip(a) === strip(b);
}

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// a plain ZIP (deflate) from [{ name, data: Buffer, mtime: Date }]: no dependency, the same on every OS
export function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name.replace(/\\/g, '/'), 'utf8');
    const raw = e.data;
    const packed = deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw) >>> 0;
    const d = e.mtime ?? new Date(1980, 0, 1);
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4); // version needed
    head.writeUInt16LE(0x0800, 6); // UTF-8 names
    head.writeUInt16LE(8, 8); // deflate
    head.writeUInt16LE(time, 10);
    head.writeUInt16LE(date, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    locals.push(head, name, packed);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4); // made by
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(time, 12);
    cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(packed.length, 20);
    cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, name);
    offset += head.length + name.length + packed.length;
  }
  const cdSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}
