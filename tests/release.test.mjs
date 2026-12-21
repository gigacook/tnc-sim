// The release command's pure parts: version reading/writing and agreement, manifest rendering, the zip writer.
// node --test tests/release.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { REPO, WINGET } from '../scripts/release/config.mjs';
import { checkVersions, manifestFolder, manifestVars, readVersion, render, renderManifests, sameButHash, writeVersion, zip } from '../scripts/release/lib.mjs';

const tpl = (k) => readFileSync(new URL(`../packaging/winget/templates/${k}.yaml`, import.meta.url), 'utf8');
const templates = { version: tpl('version'), installer: tpl('installer'), locale: tpl('locale') };
const product = { name: 'TNC 426 Simulator', license: 'MIT', shortDescription: 'short: with a colon', longDescription: 'Long "quoted" text.' };

test('reads and writes the version in each file kind, nothing else changes', () => {
  const json = '{\n  "name": "x",\n  "version": "0.1.0",\n  "deps": { "version": "9.9.9" }\n}\n';
  assert.equal(readVersion('json', json), '0.1.0');
  assert.equal(writeVersion('json', json, '1.2.3'), json.replace('0.1.0', '1.2.3'));

  const toml = '[package]\nname = "tnc-desktop"\nversion = "0.1.0"\n\n[dependencies]\nserde = { version = "1" }\n';
  assert.equal(readVersion('cargo-toml', toml), '0.1.0');
  assert.equal(writeVersion('cargo-toml', toml, '0.2.0'), toml.replace('"0.1.0"', '"0.2.0"'));

  const lock = '[[package]]\nname = "serde"\nversion = "1.0.0"\n\n[[package]]\nname = "tnc-desktop"\nversion = "0.1.0"\n';
  assert.equal(readVersion('cargo-lock', lock, 'tnc-desktop'), '0.1.0');
  assert.equal(writeVersion('cargo-lock', lock, '0.2.0', 'tnc-desktop'), lock.replace('version = "0.1.0"', 'version = "0.2.0"'));
  assert.equal(readVersion('cargo-lock', lock, 'nope'), null);
});

test('versions must agree, and a tag must be v<version>', () => {
  const src = { file: 'package.json', version: '0.3.0' };
  assert.deepEqual(checkVersions(src, [{ file: 'a', version: '0.3.0' }], 'v0.3.0').problems, []);
  const bad = checkVersions(src, [{ file: 'tauri.conf.json', version: '0.2.0' }, { file: 'Cargo.toml', version: null }], 'v0.2.0').problems;
  assert.equal(bad.length, 3);
  assert.match(bad[0], /tauri\.conf\.json says 0\.2\.0, but package\.json says 0\.3\.0/);
  assert.match(bad[1], /Cargo\.toml: no version/);
  assert.match(bad[2], /tag must be v0\.3\.0/);
  assert.match(checkVersions({ file: 'package.json', version: 'one' }, []).problems[0], /not X\.Y\.Z/);
});

test('render refuses a template with a value missing', () => {
  assert.equal(render('a {{x}} b', { x: 1 }), 'a 1 b');
  assert.throws(() => render('{{x}} {{y}}', { x: 1 }), /missing: y/);
});

test('winget manifests: placeholder hash when the installer is not built, the real one when it is', () => {
  const asset = 'tnc-sim_0.1.0_x64-setup.exe';
  const none = renderManifests(templates, manifestVars({ winget: WINGET, repo: REPO, version: '0.1.0', product, installer: { assetName: asset } }));
  const id = WINGET.packageId;
  assert.deepEqual(Object.keys(none).sort(), [`${id}.installer.yaml`, `${id}.locale.${WINGET.locale}.yaml`, `${id}.yaml`].sort());
  const inst = none[`${id}.installer.yaml`];
  assert.match(inst, /# PLACEHOLDER/);
  // the templates are read as checked out: LF, or CRLF in a Windows checkout with autocrlf, so every line end is \r?\n
  assert.match(inst, /InstallerSha256: 0{64}\r?\n/);
  assert.match(inst, new RegExp(`InstallerUrl: https://github.com/${REPO}/releases/download/v0\\.1\\.0/${asset.replace(/\./g, '\\.')}\\r?\\n`));
  for (const text of Object.values(none)) {
    assert.match(text, new RegExp(`ManifestVersion: ${WINGET.schema.replace(/\./g, '\\.')}\\r?\\n`));
    assert.doesNotMatch(text, /\{\{|\}\}/);
  }
  const loc = none[`${id}.locale.${WINGET.locale}.yaml`];
  assert.match(loc, /ShortDescription: "short: with a colon"/);
  assert.match(loc, /Description: "Long \\"quoted\\" text\."/);
  assert.match(loc, /Tags:\r?\n- cnc\r?\n/);

  const sha = 'ab'.repeat(32);
  const built = renderManifests(templates, manifestVars({ winget: WINGET, repo: REPO, version: '0.1.0', product, installer: { assetName: asset, sha256: sha } }));
  assert.match(built[`${id}.installer.yaml`], new RegExp(`InstallerSha256: ${sha.toUpperCase()}\\r?\\n`));
  assert.doesNotMatch(built[`${id}.installer.yaml`], /PLACEHOLDER/);
  assert.ok(sameButHash(inst, built[`${id}.installer.yaml`]));
  assert.ok(!sameButHash(inst, inst.replace('0.1.0', '0.1.1')));
  assert.equal(manifestFolder(id, '0.1.0'), 'g/gigacook/TNC426Simulator/0.1.0');
});

test('zip: entries come back out intact', () => {
  const data = Buffer.from('hello release '.repeat(100));
  const buf = zip([{ name: 'top/a.txt', data, mtime: new Date(2026, 11, 21, 10, 30, 0) }]);
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  const nameLen = buf.readUInt16LE(26);
  const size = buf.readUInt32LE(18);
  assert.equal(buf.subarray(30, 30 + nameLen).toString(), 'top/a.txt');
  assert.deepEqual(inflateRawSync(buf.subarray(30 + nameLen, 30 + nameLen + size)), data);
  const end = buf.subarray(buf.length - 22);
  assert.equal(end.readUInt32LE(0), 0x06054b50);
  assert.equal(end.readUInt16LE(10), 1);
});
