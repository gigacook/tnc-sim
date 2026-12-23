// new-because: nothing checked that the built Windows installer installs the edition it is asked for; the page and the
// hook (hooks.nsh) can only be proven by running the real setup.exe. CI and the Release workflow run this on Windows.
//   node desktop/installer/smoke.mjs <setup.exe>
// For full, business and play: a silent install (/S /NS /EDITION=<e>) into a new temp folder, then: edition.txt names
// it, its web folder is there with index.html, the other two folders are not, the simulator file is; then a silent
// uninstall. It registers and unregisters the product for the current user: do not run it on a PC where that product
// is installed for real.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const FOLDER = { full: 'web', business: 'web-business', play: 'web-play' };
const exe = process.argv[2] && resolve(process.argv[2]);
if (process.platform !== 'win32' || !exe || !existsSync(exe)) {
  console.error('usage (Windows only): node desktop/installer/smoke.mjs <setup.exe>');
  process.exit(2);
}
let failed = 0;
const ok = (cond, what) => {
  console.log(`  ${cond ? 'ok   ' : 'FAIL '} ${what}`);
  if (!cond) failed++;
};
for (const ed of Object.keys(FOLDER)) {
  const dir = join(mkdtempSync(join(tmpdir(), 'tnc-setup-')), 'app');
  console.log(`${ed}: ${dir}`);
  // /D= must be last and unquoted (NSIS); windowsVerbatimArguments keeps node from quoting it
  const r = spawnSync(exe, ['/S', '/NS', `/EDITION=${ed}`, `/D=${dir}`], { windowsVerbatimArguments: true, timeout: 300000 });
  ok(r.status === 0, `setup /S /EDITION=${ed} exits 0 (${r.status ?? r.error?.message})`);
  const word = existsSync(join(dir, 'edition.txt')) ? readFileSync(join(dir, 'edition.txt'), 'utf8') : null;
  ok(word === ed, `edition.txt says ${ed} (${word})`);
  for (const [e, f] of Object.entries(FOLDER)) {
    const there = existsSync(join(dir, f, 'index.html'));
    ok(there === (e === ed), `${f}\\ is ${e === ed ? 'installed' : 'not installed'}`);
  }
  ok(existsSync(join(dir, 'sim', 'index.html')), 'sim\\index.html is installed');
  ok(readdirSync(dir).some((n) => n.endsWith('.exe') && n !== 'uninstall.exe'), 'the app is installed');
  const un = join(dir, 'uninstall.exe');
  if (existsSync(un)) {
    // _?= makes the uninstaller run in place and wait, instead of copying itself to temp and returning at once
    const u = spawnSync(un, ['/S', `_?=${dir}`], { windowsVerbatimArguments: true, timeout: 300000 });
    ok(u.status === 0, `uninstall /S exits 0 (${u.status ?? u.error?.message})`);
    ok(!existsSync(join(dir, 'edition.txt')) && !existsSync(join(dir, f(ed))), 'uninstall removes edition.txt and the web folder');
  } else ok(false, 'uninstall.exe is installed');
  rmSync(join(dir, '..'), { recursive: true, force: true });
}
function f(ed) {
  return join(FOLDER[ed], 'index.html');
}
console.log(failed ? `installer smoke: ${failed} failed` : 'installer smoke: all passed');
process.exit(failed ? 1 : 0);
