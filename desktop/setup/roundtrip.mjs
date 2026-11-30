// Silent install / switch / uninstall round trip of the setup, into a scratch folder, per user. Windows only.
//   node desktop/setup/roundtrip.mjs [dir with the setup exe, default local/dist]
// Refuses to run when the package or one of its editions is already installed for this user, so it can never
// touch a real install; checks that the editions' program data folders (%APPDATA%\<identifier>) and any other
// TNC app's Apps & features entry are the same before and after. Exit code 1 on any failed check.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = resolve(process.argv[2] ?? join(ROOT, 'local', 'dist'));
const conf = (f) => JSON.parse(readFileSync(join(ROOT, 'desktop', 'src-tauri', f), 'utf8'));
const VERSION = conf('tauri.conf.json').version;
const SETUP = join(DIST, `TNC-426-430-Simulator_${VERSION}_x64-setup.exe`);
const PRODUCT = 'TNC 426-430 Simulator'; // win.rs PRODUCT
const ED = { business: conf('tauri.business.conf.json'), play: conf('tauri.play.conf.json') };
const UN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall';
const APPDATA = process.env.APPDATA;
const START = join(APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs');

let pass = 0;
const fails = [];
const ok = (c, what) => {
  console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${what}`);
  c ? pass++ : fails.push(what);
};

function reg(key, value) {
  const r = spawnSync('reg', ['query', key, ...(value ? ['/v', value] : [])], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  if (!value) return r.stdout;
  const m = r.stdout.match(new RegExp(`${value}\\s+REG_\\w+\\s+(.*)`));
  return m ? m[1].trim() : null;
}
function run(exe, args) {
  const t = Date.now();
  const r = spawnSync(exe, args, { encoding: 'utf8', windowsVerbatimArguments: true, timeout: 300_000 });
  console.log(`> ${[exe, ...args].join(' ')}  -> exit ${r.status} in ${((Date.now() - t) / 1000).toFixed(1)} s`);
  return r.status;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// a fingerprint of a folder: names, sizes and times of the files in it (data folders must not change)
function print(dir) {
  if (!existsSync(dir)) return 'absent';
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      const s = statSync(p);
      s.isDirectory() ? walk(p) : out.push(`${p}:${s.size}:${s.mtimeMs}`);
    }
  };
  walk(dir);
  return out.sort().join('\n');
}

if (process.platform !== 'win32') {
  console.error('roundtrip: Windows only');
  process.exit(2);
}
if (!existsSync(SETUP)) {
  console.error(`roundtrip: no ${SETUP}: run node desktop/setup/build-setup.mjs first`);
  process.exit(2);
}
for (const k of [PRODUCT, ED.business.productName, ED.play.productName]) {
  if (reg(`${UN}\\${k}`)) {
    console.error(`roundtrip: "${k}" is installed for this user; this check never touches a real install. Stopped.`);
    process.exit(2);
  }
}

const others = (reg(UN) ?? '').split(/\r?\n/).filter((l) => /TNC/i.test(l));
const before = Object.fromEntries([...others.map((k) => [k, reg(k)]), ...Object.values(ED).map((c) => [c.identifier, print(join(APPDATA, c.identifier))])]);
const scratch = join(tmpdir(), `tnc-setup-roundtrip-${process.pid}`);
console.log(`\n== setup round trip: ${SETUP}\n   scratch folder ${scratch}`);

try {
  ok(run(SETUP, ['/S', '/VARIANT=gold']) === 2, 'an unknown variant is refused with exit code 2');

  // 1. full
  ok(run(SETUP, ['/S', '/VARIANT=full', `/D=${scratch}`]) === 0, 'silent full install exits 0');
  ok(existsSync(join(scratch, 'Business', 'tnc-desktop.exe')), 'Business app installed');
  ok(existsSync(join(scratch, 'Play', 'tnc-desktop.exe')), 'Play app installed');
  ok(existsSync(join(scratch, 'Business', 'sim', 'index.html')) && existsSync(join(scratch, 'Play', 'web', 'index.html')), 'each app has its simulator and web files');
  ok(existsSync(join(scratch, 'simulator.html')), 'offline simulator file installed');
  ok(existsSync(join(scratch, 'uninstall.exe')) && statSync(join(scratch, 'uninstall.exe')).size < statSync(SETUP).size / 2, 'uninstaller written (setup without its payload)');
  ok(reg(`${UN}\\${PRODUCT}`, 'DisplayVersion') === VERSION, `one Apps & features entry "${PRODUCT}" ${VERSION}`);
  ok(reg(`${UN}\\${PRODUCT}`, 'Variant') === 'full', 'entry records variant full');
  ok(/\/UNINSTALL \/S$/.test(reg(`${UN}\\${PRODUCT}`, 'QuietUninstallString') ?? ''), 'entry has a quiet uninstall command');
  for (const c of Object.values(ED)) ok(reg(`${UN}\\${c.productName}`, 'SystemComponent') === '0x1', `"${c.productName}" entry hidden behind the package entry`);
  ok(existsSync(join(START, 'TNC 426-430 Simulator (offline file).url')), 'Start menu link to the simulator file');
  ok(existsSync(join(START, `${ED.business.productName}.lnk`)) && existsSync(join(START, `${ED.play.productName}.lnk`)), 'Start menu shortcuts for both apps');

  // 2. switch to play: Business and the simulator file go
  ok(run(SETUP, ['/S', '/VARIANT=play', `/D=${scratch}`]) === 0, 'silent switch to play exits 0');
  ok(!existsSync(join(scratch, 'Business', 'tnc-desktop.exe')), 'Business removed when play is chosen');
  ok(reg(`${UN}\\${ED.business.productName}`) === null, 'Business entry removed');
  ok(!existsSync(join(scratch, 'simulator.html')), 'simulator file removed with play');
  ok(existsSync(join(scratch, 'Play', 'tnc-desktop.exe')), 'Play still installed');
  ok(reg(`${UN}\\${PRODUCT}`, 'Variant') === 'play', 'entry records variant play');

  // 3. uninstall the way Apps & features / winget does: the quiet uninstall string
  ok(run(join(scratch, 'uninstall.exe'), ['/UNINSTALL', '/S']) === 0, 'silent uninstall exits 0');
  for (let i = 0; i < 20 && existsSync(scratch); i++) await wait(500);
  ok(!existsSync(scratch), 'scratch folder removed');
  ok(reg(`${UN}\\${PRODUCT}`) === null && reg(`${UN}\\${ED.play.productName}`) === null, 'no entries left');
  ok(!existsSync(join(START, `${ED.play.productName}.lnk`)) && !existsSync(join(START, 'TNC 426-430 Simulator (offline file).url')), 'no Start menu links left');
  const desk = join(process.env.USERPROFILE, 'Desktop');
  ok(!existsSync(join(desk, `${ED.play.productName}.lnk`)) && !existsSync(join(desk, `${ED.business.productName}.lnk`)), 'no desktop shortcuts left');

  const after = Object.fromEntries([...others.map((k) => [k, reg(k)]), ...Object.values(ED).map((c) => [c.identifier, print(join(APPDATA, c.identifier))])]);
  for (const k of Object.keys(before)) ok(before[k] === after[k], `unchanged: ${k.replace(/^HKEY_CURRENT_USER/, 'HKCU')}`);
} finally {
  // a failed run must not leave anything: the uninstaller if it is there, then the folder
  if (existsSync(join(scratch, 'uninstall.exe'))) run(join(scratch, 'uninstall.exe'), ['/UNINSTALL', '/S']);
  await wait(1500);
  rmSync(scratch, { recursive: true, force: true });
}
console.log(`\nroundtrip: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log('  failed: ' + f);
process.exit(fails.length ? 1 : 0);
