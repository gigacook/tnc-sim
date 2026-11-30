// Builds the Windows distribution into local/dist/ (or --out <dir>):
//   TNC-426-430-Simulator_<v>_x64-setup.exe     the branded setup: landing, full | business | play, silent with /S
//   TNC 426-430 Business_<v>_x64-setup.exe     the Business edition's own NSIS installer (also inside the setup)
//   TNC 5511 Play_<v>_x64-setup.exe            the Play edition's own NSIS installer (also inside the setup)
//   TNC-426-430-Simulator_<v>_windows-portable.zip   both editions unpacked + the simulator file, no install
//   TNC-426-430-Simulator_<v>_single-file.zip        the offline simulator file (any browser, iPhone notes)
//   SHA256SUMS.txt
// Usage: node desktop/setup/build-setup.mjs [--out <dir>] [--skip-editions]
//   --skip-editions  reuse the edition installers and staged files already in <out>/.stage (only the setup is rebuilt)
// Rust output goes to CARGO_TARGET_DIR when set, else each crate's own target/ folder.
// Windows only (makensis, the setup's registry code); CI runs it on windows-latest.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SETUP = join(ROOT, 'desktop', 'setup');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const OUT = resolve(opt('--out') ?? join(ROOT, 'local', 'dist'));
const STAGE = join(OUT, '.stage');
const skipEditions = argv.includes('--skip-editions');
const win = process.platform === 'win32';

const conf = (f) => JSON.parse(readFileSync(join(ROOT, 'desktop', 'src-tauri', f), 'utf8'));
const VERSION = conf('tauri.conf.json').version; // the one version: desktop/src-tauri/tauri.conf.json
const EDITIONS = [
  { id: 'business', conf: 'tauri.business.conf.json', payload: 'business-setup.exe' },
  { id: 'play', conf: 'tauri.play.conf.json', payload: 'play-setup.exe' },
];
for (const e of EDITIONS) e.product = conf(e.conf).productName;
const NAME = 'TNC-426-430-Simulator';

const targetDir = (crateDir) => process.env.CARGO_TARGET_DIR || join(crateDir, 'target');
function run(cmd, args, cwd = ROOT, env = {}) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: win, env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`build-setup: ${cmd} failed (${r.status})`);
    process.exit(r.status ?? 1);
  }
}

mkdirSync(STAGE, { recursive: true });

// 1. each edition: its NSIS installer, and the unpacked app (exe + resources) for the portable zip
if (!skipEditions) {
  const rel = join(targetDir(join(ROOT, 'desktop', 'src-tauri')), 'release');
  for (const e of EDITIONS) {
    run('npx', ['tauri', 'build', '--config', `desktop/src-tauri/${e.conf}`, '--bundles', 'nsis']);
    const nsis = join(rel, 'bundle', 'nsis', `${e.product}_${VERSION}_x64-setup.exe`);
    if (!existsSync(nsis)) throw new Error(`missing ${nsis}`);
    copyFileSync(nsis, join(STAGE, e.payload));
    const app = join(STAGE, 'portable', e.product);
    rmSync(app, { recursive: true, force: true });
    mkdirSync(app, { recursive: true });
    copyFileSync(join(rel, 'tnc-desktop.exe'), join(app, `${e.product}.exe`));
    cpSync(join(rel, 'web'), join(app, 'web'), { recursive: true });
    cpSync(join(rel, 'sim'), join(app, 'sim'), { recursive: true });
  }
}
for (const e of EDITIONS) if (!existsSync(join(STAGE, e.payload))) throw new Error(`no ${e.payload} in ${STAGE}: run without --skip-editions`);
copyFileSync(join(ROOT, 'index.html'), join(STAGE, 'simulator.html'));

// 2. the setup window: landing art from the theme, then the bare exe
const theme = JSON.parse(readFileSync(join(SETUP, 'ui', 'theme.json'), 'utf8'));
mkdirSync(dirname(join(SETUP, 'ui', theme.art.landing)), { recursive: true });
copyFileSync(join(ROOT, theme.art.from), join(SETUP, 'ui', theme.art.landing));
const versionConf = join(STAGE, 'setup-version.json');
writeFileSync(versionConf, JSON.stringify({ version: VERSION }));
// .taurignore hides the setup from the CLI's own search (so desktop/src-tauri stays the app everywhere else)
run('npx', ['tauri', 'build', '--no-bundle', '--config', versionConf], SETUP, { TAURI_APP_PATH: join(SETUP, 'src-tauri'), TAURI_FRONTEND_PATH: SETUP });
const stub = readFileSync(join(targetDir(join(SETUP, 'src-tauri')), 'release', 'tnc-setup.exe'));

// 3. setup = stub + payload + index + footer (format: desktop/setup/src-tauri/src/payload.rs)
const parts = [stub];
const entries = [];
let offset = stub.length;
for (const name of [...EDITIONS.map((e) => e.payload), 'simulator.html']) {
  const data = readFileSync(join(STAGE, name));
  entries.push({ name, offset, len: data.length });
  parts.push(data);
  offset += data.length;
}
const index = Buffer.from(JSON.stringify({ version: VERSION, entries }));
const footer = Buffer.alloc(24);
footer.writeBigUInt64LE(BigInt(index.length), 0);
footer.writeBigUInt64LE(BigInt(stub.length), 8);
footer.write('TNCSETUP', 16, 'latin1');
const setupName = `${NAME}_${VERSION}_x64-setup.exe`;
writeFileSync(join(OUT, setupName), Buffer.concat([...parts, index, footer]));
for (const e of EDITIONS) copyFileSync(join(STAGE, e.payload), join(OUT, `${e.product}_${VERSION}_x64-setup.exe`));

// 4. zips (PowerShell's Compress-Archive on Windows, zip elsewhere)
function zip(srcDir, file) {
  rmSync(file, { force: true });
  if (win) run('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${file}'`]);
  else run('zip', ['-qr', file, '.'], srcDir);
}
const portable = join(STAGE, 'portable');
if (existsSync(portable)) {
  copyFileSync(join(ROOT, 'index.html'), join(portable, 'TNC 426-430 Simulator (offline file).html'));
  writeFileSync(
    join(portable, 'README.txt'),
    [
      `TNC 426 / 430 Simulator ${VERSION}, portable (no install)`,
      '',
      `${EDITIONS[0].product}\\${EDITIONS[0].product}.exe   the machine workspace`,
      `${EDITIONS[1].product}\\${EDITIONS[1].product}.exe   the workshop`,
      'TNC 426-430 Simulator (offline file).html   the simulator alone, in any browser, without internet',
      '',
      'Keep each exe next to its web and sim folders. Needs Microsoft Edge WebView2 (part of Windows 10 and 11).',
      'The apps keep their program library in %APPDATA%\\io.github.gigacook.tnc426simulator.<edition>.',
      'Not code-signed: Windows SmartScreen may ask once (More info, Run anyway).',
      'Not affiliated with HEIDENHAIN. MIT licence: https://github.com/gigacook/tnc-sim',
      '',
    ].join('\r\n'),
  );
  zip(portable, join(OUT, `${NAME}_${VERSION}_windows-portable.zip`));
}
const single = join(STAGE, 'single');
rmSync(single, { recursive: true, force: true });
mkdirSync(single, { recursive: true });
copyFileSync(join(ROOT, 'index.html'), join(single, 'tnc-simulator.html'));
writeFileSync(
  join(single, 'README.txt'),
  [
    `TNC 426 / 430 Simulator ${VERSION}: the whole simulator as one HTML file`,
    '',
    'Computer (Windows, macOS, Linux): double-click tnc-simulator.html. It runs in the browser without internet.',
    '',
    'iPhone and iPad: there is no App Store app and nothing to install from this zip.',
    'Open https://gigacook.github.io/tnc-sim/ in Safari, tap Share, then Add to Home Screen.',
    'The icon opens the same simulator full-screen. It loads from the internet the first time.',
    '',
    'Not affiliated with HEIDENHAIN. MIT licence: https://github.com/gigacook/tnc-sim',
    '',
  ].join('\r\n'),
);
zip(single, join(OUT, `${NAME}_${VERSION}_single-file.zip`));

// 5. checksums of everything that is published
const sums = readdirSync(OUT)
  .filter((f) => statSync(join(OUT, f)).isFile() && /\.(exe|zip)$/.test(f))
  .map((f) => `${createHash('sha256').update(readFileSync(join(OUT, f))).digest('hex')}  ${f}`);
writeFileSync(join(OUT, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(`\nbuild-setup: ${OUT}\n${sums.join('\n')}`);
