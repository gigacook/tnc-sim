// Shared by the edition end-to-end tests: a plain static file server (no rewrite rules, no backend),
// a Chromium launcher that falls back to an already-installed browser, and small check helpers.
import { chromium } from 'playwright';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { catalogPort } from '../server.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DIST = join(ROOT, 'dist');
const ARTIFACTS = join(ROOT, 'artifacts');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
};

/**
 * Serve a folder the way the dumbest static host does: files, a folder's index.html, 404.html (status 404)
 * for the rest. Loopback only. `overrides` maps a URL path to another file (used for the mock simulator).
 */
export async function serve(dir, overrides = {}) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    requests.push(path);
    let file = overrides[path] ?? normalize(join(dir, path));
    if (!overrides[path] && !file.startsWith(dir + sep) && file !== dir) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    let status = 200;
    if (!existsSync(file)) {
      status = 404;
      file = join(dir, '404.html');
      if (extname(path) || !existsSync(file)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
        return;
      }
    }
    res.writeHead(status, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  const listen = (port) =>
    new Promise((ok, bad) => {
      server.once('error', bad);
      server.listen(port, '127.0.0.1', () => ok());
    });
  try {
    await listen(Number(process.env.PORT) || catalogPort());
  } catch {
    await listen(0);
  }
  const port = server.address().port;
  return { url: `http://127.0.0.1:${port}`, port, requests, close: () => new Promise((ok) => server.close(ok)) };
}

/** Chromium: Playwright's pinned build, else PW_CHROMIUM, else any Chromium in the Playwright cache folders. */
export async function launch(args = []) {
  const flags = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...args];
  const tries = [undefined, process.env.PW_CHROMIUM];
  for (const cache of [process.env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), 'Developer', '_shared', 'cache', 'ms-playwright'), join(homedir(), 'AppData', 'Local', 'ms-playwright')]) {
    if (!cache || !existsSync(cache)) continue;
    for (const d of readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      for (const exe of ['chrome-win/chrome.exe', 'chrome-win64/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) tries.push(join(cache, d, exe));
    }
  }
  let lastError;
  for (const executablePath of tries) {
    if (executablePath !== undefined && !(executablePath && existsSync(executablePath))) continue;
    try {
      const browser = await chromium.launch({ executablePath, args: flags });
      return { browser, exe: executablePath ?? chromium.executablePath() };
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error('no Chromium could be started: ' + (lastError?.message ?? 'none installed'));
}

export function checks(name) {
  let pass = 0;
  const failures = [];
  console.log(`\n== ${name} ==`);
  return {
    ok(cond, what, detail = '') {
      if (cond) {
        pass++;
        console.log('  ok    ' + what);
      } else {
        failures.push(what);
        console.log('  FAIL  ' + what + (detail ? `  (${detail})` : ''));
      }
      return !!cond;
    },
    done() {
      console.log(`\n${name}: ${pass} passed, ${failures.length} failed`);
      for (const f of failures) console.log('  failed: ' + f);
      return failures.length ? 1 : 0;
    },
  };
}

/**
 * What the tests of the one offline file (index.html over file://, no server, no account) share: a software-GL Chromium,
 * the checks, and pages as an operator who has been here before. TNC_SHOTS=<folder> turns shot() on.
 */
export async function offlineSim(name) {
  const file = join(ROOT, 'index.html'), shots = process.env.TNC_SHOTS;
  if (!existsSync(file)) {
    console.error('index.html missing: run python3 build.py');
    process.exit(1);
  }
  if (shots) mkdirSync(shots, { recursive: true });
  const { browser } = await launch(['--use-gl=swiftshader']);
  const { ok, done } = checks(name);
  return {
    browser,
    ok,
    context: ({ width, height, ...opts }) =>
      browser.newContext({ viewport: { width, height }, isMobile: width <= 900, hasTouch: width <= 900, deviceScaleFactor: 1, reducedMotion: 'reduce', offline: true, ...opts }),
    /** the file with its listing on screen; errors and requests fill up while the page lives */
    async open(ctx, query = '') {
      const page = await ctx.newPage(), errors = [], requests = [];
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
      page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });
      await page.goto(pathToFileURL(file).href + query);
      await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 90000 });   // a CI runner without a graphics card is slow to start a fifth page
      return { ctx, page, errors, requests };
    },
    shot: async (page, png) => { if (shots) await page.screenshot({ path: join(shots, png) }); },
    async finish() {
      await browser.close();
      process.exit(done());
    },
  };
}

export function requireBuild(edition) {
  const dir = join(DIST, edition);
  if (!existsSync(join(dir, 'index.html')) || !existsSync(join(dir, 'sim', 'index.html'))) {
    console.error(`dist/${edition} is missing: run npm run build:${edition}`);
    process.exit(1);
  }
  return dir;
}

export const shots = (sub) => {
  const d = join(ARTIFACTS, sub);
  mkdirSync(d, { recursive: true });
  return d;
};

/** every file under a folder, as paths relative to it with forward slashes */
export function walk(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), base) : [join(dir, e.name).slice(base.length + 1).split(sep).join('/')]));
}
