#!/usr/bin/env node
// The one release command. A new version: `npm run release -- --bump X.Y.Z`, commit, then run the Release workflow
// (or push the tag vX.Y.Z). Locally `npm run release` makes the same files the workflow makes.
//
//   node scripts/release.mjs                 collect the release into dist/release/<version>/ and write the winget manifests
//   node scripts/release.mjs --check         check only (versions agree, files present, manifests current); writes nothing
//   node scripts/release.mjs --dry-run       say what it would write; writes nothing
//   node scripts/release.mjs --bump 0.2.0    write a new version into package.json and every file that follows it
//   --tag v0.2.0       the tag must match the version (the workflow passes it; GITHUB_REF_NAME is read on a tag push)
//   --installer <exe>  use this installer instead of looking in the cargo target folder
//   --build            run build.py first (the offline single-file simulator)
// Settings (repo, winget id, schema version, file names) live in scripts/release/config.mjs.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from './release/config.mjs';
import { checkVersions, manifestFolder, manifestVars, readVersion, renderManifests, sameButHash, SEMVER, sha256, writeVersion, zip } from './release/lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => join(root, p);
const rel = (p) => relative(root, p).replace(/\\/g, '/');

function args(argv) {
  const o = { check: false, dry: false, build: false, bump: null, tag: null, installer: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') o.check = true;
    else if (a === '--dry-run') o.dry = true;
    else if (a === '--build') o.build = true;
    else if (a === '--bump') o.bump = argv[++i];
    else if (a === '--tag') o.tag = argv[++i];
    else if (a === '--installer') o.installer = argv[++i];
    else if (a === '--help' || a === '-h') o.help = true;
    else fail([`Unknown option ${a}. Try --help.`]);
  }
  if (o.tag == null && process.env.GITHUB_REF_TYPE === 'tag') o.tag = process.env.GITHUB_REF_NAME;
  if (o.tag === '') o.tag = null;
  return o;
}

function fail(problems) {
  console.error('release: stopped.');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

function versions() {
  const pkg = JSON.parse(readFileSync(at(C.SOURCE), 'utf8'));
  const followers = C.VERSION_FOLLOWERS.map((f) => {
    const text = existsSync(at(f.file)) ? readFileSync(at(f.file), 'utf8') : null;
    return { ...f, text, version: text == null ? null : readVersion(f.kind, text, f.crate) };
  });
  return { source: { file: C.SOURCE, version: pkg.version }, followers };
}

function bump(next, dry) {
  if (!SEMVER.test(next ?? '')) fail([`--bump needs a version like 1.2.3, got "${next ?? ''}".`]);
  const { source, followers } = versions();
  const missing = followers.filter((f) => f.version == null).map((f) => `${f.file}: no version found in it.`);
  if (missing.length) fail(missing);
  const pkgText = readFileSync(at(C.SOURCE), 'utf8');
  const writes = [[C.SOURCE, writeVersion('json', pkgText, next)], ...followers.map((f) => [f.file, writeVersion(f.kind, f.text, next, f.crate)])];
  for (const [file, text] of writes) {
    console.log(`${dry ? 'would write' : 'wrote'} ${file}: ${source.version} -> ${next}`);
    if (!dry) writeFileSync(at(file), text);
  }
  console.log(`Next: commit, then run the Release workflow on GitHub (or push the tag v${next}).`);
}

// the newest built installer for this version: --installer, else the cargo target folders
function findInstaller(version, given) {
  if (given) {
    if (!existsSync(given)) fail([`--installer ${given}: no such file.`]);
    return resolve(given);
  }
  const targets = [process.env.CARGO_TARGET_DIR, at('desktop/src-tauri/target')].filter(Boolean);
  const re = C.INSTALLER.match(version);
  const found = [];
  for (const t of targets) {
    const dir = join(t, C.INSTALLER.bundleDir);
    if (!existsSync(dir)) continue;
    for (const n of readdirSync(dir)) if (re.test(n)) found.push(join(dir, n));
  }
  found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return found[0] ?? null;
}

function buildSim() {
  const py = ['python3', 'python', 'py'].find((p) => spawnSync(p, ['--version'], { stdio: 'ignore' }).status === 0);
  if (!py) fail(['No Python found (python3 / python / py) to run build.py.']);
  const r = spawnSync(py, ['build.py'], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) fail(['build.py failed (see above).']);
}

function main() {
  const o = args(process.argv.slice(2));
  if (o.help) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return; }
  if (o.bump) return bump(o.bump, o.dry || o.check);

  const v = versions();
  const { version, problems } = checkVersions(v.source, v.followers, o.tag);
  if (problems.length) fail(problems);

  if (o.build && !o.check && !o.dry) buildSim();
  for (const f of C.ZIP_FILES) if (!existsSync(at(f.from))) problems.push(`${f.from} is missing${f.from === 'index.html' ? ': run python build.py (or pass --build)' : ''}.`);

  const tauri = JSON.parse(readFileSync(at('desktop/src-tauri/tauri.conf.json'), 'utf8'));
  const product = { name: tauri.productName, license: tauri.bundle.license, shortDescription: tauri.bundle.shortDescription, longDescription: tauri.bundle.longDescription };
  const installerPath = findInstaller(version, o.installer);
  const assetName = C.INSTALLER.assetName(version);
  const installer = { assetName, sha256: installerPath ? sha256(readFileSync(installerPath)) : null };

  const templates = Object.fromEntries(['version', 'installer', 'locale'].map((k) => [k, readFileSync(at(`${C.TEMPLATE_DIR}/${k}.yaml`), 'utf8')]));
  const manifestDir = at(`${C.MANIFEST_DIR}/${manifestFolder(C.WINGET.packageId, version)}`);
  let manifests;
  try {
    manifests = renderManifests(templates, manifestVars({ winget: C.WINGET, repo: C.REPO, version, product, installer }));
  } catch (e) { fail([e.message]); }

  // a tracked manifest that already has the real hash keeps it when this machine has no installer
  const tracked = Object.fromEntries(Object.keys(manifests).map((n) => [n, existsSync(join(manifestDir, n)) ? readFileSync(join(manifestDir, n), 'utf8') : null]));
  const instName = Object.keys(manifests).find((n) => n.endsWith('.installer.yaml'));
  const keepTrackedHash = !installerPath && tracked[instName] && !tracked[instName].includes(C.PLACEHOLDER_SHA);
  if (keepTrackedHash) manifests[instName] = tracked[instName];

  console.log(`release ${version}${o.tag ? ` (tag ${o.tag})` : ''}`);
  console.log(`  versions agree: ${[C.SOURCE, ...C.VERSION_FOLLOWERS.map((f) => f.file)].join(', ')}`);
  console.log(`  installer: ${installerPath ? `${installerPath} (sha256 ${installer.sha256})` : keepTrackedHash ? 'not built here; the tracked manifest keeps its hash' : 'not built: the winget manifest gets a PLACEHOLDER hash'}`);

  if (o.check) {
    for (const [n, text] of Object.entries(manifests)) {
      if (tracked[n] == null) problems.push(`${rel(join(manifestDir, n))} is missing: run npm run release.`);
      else if (!sameButHash(tracked[n], text)) problems.push(`${rel(join(manifestDir, n))} is out of date with its template or the version: run npm run release.`);
    }
    if (problems.length) fail(problems);
    console.log('  check: everything agrees; nothing written.');
    return;
  }
  if (problems.length) fail(problems);

  const out = at(`${C.OUT_DIR}/${version}`);
  const zipName = `tnc-sim_${version}.zip`;
  const plan = [
    ...Object.keys(manifests).map((n) => rel(join(manifestDir, n))),
    `${rel(out)}/${zipName}`,
    ...(installerPath ? [`${rel(out)}/${assetName}`] : []),
    `${rel(out)}/SHA256SUMS.txt`,
    `${rel(out)}/winget/ (a copy of the manifests)`,
  ];
  if (o.dry) { for (const p of plan) console.log(`  would write ${p}`); return; }

  mkdirSync(manifestDir, { recursive: true });
  for (const [n, text] of Object.entries(manifests)) writeFileSync(join(manifestDir, n), text);

  rmSync(out, { recursive: true, force: true }); // only this version's folder under the gitignored dist/release
  mkdirSync(join(out, 'winget'), { recursive: true });
  for (const [n, text] of Object.entries(manifests)) writeFileSync(join(out, 'winget', n), text);
  const top = `tnc-sim-${version}`;
  const entries = C.ZIP_FILES.map((f) => ({ name: `${top}/${f.to}`, data: readFileSync(at(f.from)), mtime: statSync(at(f.from)).mtime }));
  if (installerPath) {
    copyFileSync(installerPath, join(out, assetName));
    entries.push({ name: `${top}/${assetName}`, data: readFileSync(installerPath), mtime: statSync(installerPath).mtime });
  }
  const zipBuf = zip(entries);
  writeFileSync(join(out, zipName), zipBuf);
  const sums = [[sha256(zipBuf), zipName], ...(installerPath ? [[installer.sha256, assetName]] : [])];
  writeFileSync(join(out, 'SHA256SUMS.txt'), sums.map(([h, n]) => `${h}  ${n}`).join('\n') + '\n');
  for (const p of plan) console.log(`  wrote ${p}`);
  if (!installerPath) console.log('  note: no installer in the zip (build it with: cd desktop && npx tauri build).');
}

main();
