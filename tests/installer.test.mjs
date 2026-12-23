// The installer's edition page: its switches, its sounds, and that the Tauri config, the NSIS hook and the app agree on
// the three folders.   node --test tests/installer.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crankSound, EDITIONS, powerSound, readConfig, renderDefines } from '../desktop/installer/fx.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const FOLDER = { full: 'web', business: 'web-business', play: 'web-play' };

test('every switch turns its effect off; sound off silences the button sound too', () => {
  const on = { sound: true, crank: true, machineFont: true, blink: true };
  assert.match(renderDefines(on), /TNC_FX_SOUND 1\n!define TNC_FX_CRANK 1\n!define TNC_FX_FONT 1\n!define TNC_FX_BLINK 1\n$/);
  assert.match(renderDefines({ ...on, blink: false }), /TNC_FX_BLINK 0/);
  assert.match(renderDefines({ ...on, machineFont: false }), /TNC_FX_FONT 0/);
  assert.match(renderDefines({ ...on, crank: false }), /TNC_FX_SOUND 1\n!define TNC_FX_CRANK 0/);
  assert.match(renderDefines({ ...on, sound: false }), /TNC_FX_SOUND 0\n!define TNC_FX_CRANK 0/);
});

test('the tracked config has the four switches, and a non-boolean is refused', () => {
  assert.deepEqual(Object.keys(readConfig(read('desktop/installer/config.json'))), ['sound', 'crank', 'machineFont', 'blink']);
  assert.throws(() => readConfig('{"sound":"no","crank":true,"machineFont":true,"blink":true}'), /"sound" must be true or false/);
  assert.throws(() => readConfig('{"sound":true,"crank":true,"machineFont":true}'), /"blink"/);
});

test('the sounds are valid 16-bit mono WAV, audible, under a second, and the same bytes every time', () => {
  for (const make of [powerSound, crankSound]) {
    const w = make();
    assert.equal(w.toString('ascii', 0, 4) + w.toString('ascii', 8, 16), 'RIFFWAVEfmt ');
    assert.equal(w.readUInt32LE(4), w.length - 8);
    assert.equal(w.readUInt16LE(22), 1);
    assert.equal(w.readUInt16LE(34), 16);
    assert.equal(w.readUInt32LE(40), w.length - 44);
    const seconds = (w.length - 44) / 2 / w.readUInt32LE(24);
    assert.ok(seconds > 0.2 && seconds < 1, `${seconds} s`);
    let peak = 0;
    for (let i = 44; i < w.length; i += 2) peak = Math.max(peak, Math.abs(w.readInt16LE(i)));
    assert.ok(peak > 8000 && peak < 32767, `peak ${peak}: heard, and not clipped`);
    assert.ok(make().equals(w));
  }
});

test('the Tauri config, the hook and the app name the same three folders', () => {
  const conf = JSON.parse(read('desktop/src-tauri/tauri.conf.json'));
  const hook = read('desktop/installer/hooks.nsh');
  const app = read('desktop/src-tauri/src/lib.rs');
  assert.equal(conf.bundle.windows.nsis.installerHooks, '../installer/hooks.nsh');
  const bundled = Object.values(conf.bundle.resources);
  for (const ed of EDITIONS) {
    assert.ok(bundled.includes(`${FOLDER[ed]}/`), `tauri.conf.json bundles ${FOLDER[ed]}/`);
    assert.ok(hook.includes(`RMDir /r "$INSTDIR\\${FOLDER[ed]}"`), `the hook can remove ${FOLDER[ed]}`);
    assert.ok(app.includes(`"${FOLDER[ed]}"`), `lib.rs serves ${FOLDER[ed]}`);
    assert.ok(hook.includes(`StrCpy $TncEdition "${ed}"`), `the hook can choose ${ed}`);
  }
  assert.ok(hook.includes('$INSTDIR\\edition.txt') && app.includes('"edition.txt"'));
});

test('the single-edition builds bundle one folder as web and no edition page', () => {
  const base = JSON.parse(read('desktop/src-tauri/tauri.conf.json')).bundle.resources;
  for (const ed of ['business', 'play']) {
    const o = JSON.parse(read(`desktop/src-tauri/tauri.${ed}.conf.json`)).bundle;
    const merged = Object.fromEntries(Object.entries({ ...base, ...o.resources }).filter(([, v]) => v !== null));
    assert.deepEqual(Object.values(merged).sort(), ['sim/index.html', 'web/']);
    assert.equal(merged[`../../dist/${ed}/`], 'web/');
    assert.equal(o.windows.nsis.installerHooks, null);
  }
});
