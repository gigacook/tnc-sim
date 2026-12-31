// The simulator in the phone's own browser: Safari in Apple's iOS Simulator, Chrome in Google's Android emulator (.github/workflows/devices.yml).
//   node tests/devices/run.mjs ios | android | desktop      desktop: the same self test in this PC's Chromium, to test the test
// The page is index.html with tests/devices/selftest.js put into it; the page checks itself and posts the answers back, so no driver is needed.
import { createServer } from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..'), where = process.argv[2], OUT = join(ROOT, 'local', 'devices');
mkdirSync(OUT, { recursive: true });
const run = (c, ...a) => execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(), soft = (c, ...a) => spawnSync(c, a, { encoding: 'utf8' });
const html = readFileSync(join(ROOT, 'index.html'), 'utf8')
  .replace(/<head[^>]*>/i, (m) => m + "<script>window.__errors=[];addEventListener('error',function(e){__errors.push(e.message)});addEventListener('unhandledrejection',function(e){__errors.push(String(e.reason))});</script>")
  .replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `<script>${readFileSync(join(HERE, 'selftest.js'), 'utf8')}</script></body>`);
const taken = new Set(); let page = null, end; const done = new Promise((r) => { end = r; });
const shot = async (name) => { const f = join(OUT, `${where}-${name}.png`);
  if (where === 'ios') soft('xcrun', 'simctl', 'io', 'booted', 'screenshot', f);
  else if (where === 'android') { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }); if (r.stdout?.length) writeFileSync(f, r.stdout); }
  else await page?.screenshot({ path: f }).catch(() => {}); console.log('  picture ' + f); };
const server = createServer((q, s) => {
  if (q.method === 'POST') { let b = ''; q.on('data', (d) => { b += d; }).on('end', async () => { const j = JSON.parse(b); s.end('ok'); if (q.url.endsWith('shot')) { await shot(j.name); taken.add(j.name); } else end(j); }); return; }
  if (q.url.startsWith('/taken?')) { s.setHeader('cache-control', 'no-store'); s.end(taken.has(q.url.slice(7)) ? 'yes' : 'no'); } else if (q.url === '/') { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(html); } else { s.statusCode = 404; s.end(); }
});
await new Promise((r) => server.listen(Number(process.env.PORT) || 0, '127.0.0.1', r)); const port = server.address().port, url = `http://127.0.0.1:${port}/`;
let browser = null;
if (where === 'ios') {
  const list = JSON.parse(run('xcrun', 'simctl', 'list', 'devices', 'available', '-j')).devices;
  const d = Object.entries(list).filter(([k]) => /iOS/.test(k)).sort(([a], [b]) => b.localeCompare(a, 'en', { numeric: true })).flatMap(([k, v]) => v.map((x) => ({ ...x, os: k.split('.').pop() }))).find((x) => /^iPhone/.test(x.name));
  console.log(`${d.name}, ${d.os}`); soft('xcrun', 'simctl', 'boot', d.udid); run('xcrun', 'simctl', 'bootstatus', d.udid, '-b'); // a simulator that has just started answers late: ask until it takes the address
  for (let i = 0; i < 8; i++) { const r = soft('xcrun', 'simctl', 'openurl', d.udid, url); if (r.status === 0) break; console.log('  not awake yet, try ' + (i + 2)); await new Promise((w) => setTimeout(w, 10000)); }
} else if (where === 'android') {
  console.log(run('adb', 'shell', 'getprop', 'ro.build.version.release'), run('adb', 'shell', 'dumpsys package com.android.chrome | grep versionName | head -1'));
  run('adb', 'reverse', `tcp:${port}`, `tcp:${port}`);
  soft('adb', 'shell', "echo 'chrome --disable-fre --no-default-browser-check --no-first-run --ignore-gpu-blocklist --enable-unsafe-swiftshader' > /data/local/tmp/chrome-command-line"); soft('adb', 'shell', 'am', 'set-debug-app', '--persistent', 'com.android.chrome');
  run('adb', 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, 'com.android.chrome');
} else { const { launch } = await import('../e2e/lib.mjs'); ({ browser } = await launch()); page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(); await page.goto(url); }
const limit = setTimeout(async () => { await shot('timeout'); end(null); }, 18 * 60000), r = await done; clearTimeout(limit);
if (r) { console.log(`\n${r.ua}\n${r.size}`); for (const x of r.out) console.log((x.ok ? '  ok    ' : '  FAIL  ') + x.what + (x.d ? '  (' + x.d + ')' : '')); }
else console.log('  FAIL  the page never reported back (see the timeout picture)');
await browser?.close(); server.closeAllConnections(); server.close(); process.exit(r && r.out.every((x) => x.ok) ? 0 : 1);
