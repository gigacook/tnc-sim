#!/usr/bin/env node
/* Captures the "after" pictures of the 333 comparison from the current build (not a test: a tool).
 *
 *   cargo build --manifest-path server/Cargo.toml -p tnc-server && python build.py   (the AI picture)
 *   npm run build:play && node tests/e2e/capture-after.mjs [--only=ai] [--out=<folder>]
 *
 * Writes web/public/play/after/after-{main,run,new-menu,ai-dialog}.png at 1920x1080, framed like
 * web/public/play/before/: the plain simulator (no edition), English, NAMEPLATE.H loaded; idle, after a
 * finished run, with the New program entry open, and with its AI choice open. Run it again whenever the
 * simulator's look changes, then build:play so dist/play carries the new pictures.
 *
 * The first three come from dist/play served as plain files. The AI picture cannot: without a server the AI tab is
 * one line ("AI needs the local or hosted server"). So it is taken from the built index.html served by the real
 * tnc-server binary with the MOCK provider of tests/ai/server-mock-provider.mjs (no network, no real key, no credit;
 * no key is typed: the picture is the view with no key set). The server's binary is found like tests/ai/dialog-e2e.mjs
 * does: TNC_SERVER_BIN, else $CARGO_TARGET_DIR/debug, else server/target/debug.
 *   --only=ai     take only the AI picture (needs no dist/play)
 *   --out=<dir>   write there instead of web/public/play/after (to look before replacing the tracked pictures)
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startMock } from '../ai/server-mock-provider.mjs';
import { launch, requireBuild, ROOT, serve } from './lib.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const onlyAi = arg('only') === 'ai';
const out = arg('out') ? resolve(arg('out')) : join(ROOT, 'web', 'public', 'play', 'after');
mkdirSync(out, { recursive: true });

const EXE = process.platform === 'win32' ? 'tnc-server.exe' : 'tnc-server';
function serverBin() {
  const tries = [process.env.TNC_SERVER_BIN, process.env.CARGO_TARGET_DIR && join(process.env.CARGO_TARGET_DIR, 'debug', EXE), join(ROOT, 'server', 'target', 'debug', EXE)].filter(Boolean);
  const found = tries.find((p) => existsSync(p));
  if (!found) throw new Error(`tnc-server binary not found (looked in ${tries.join(', ')}). Build it: cargo build --manifest-path server/Cargo.toml -p tnc-server`);
  return found;
}
/** a port from the machine's catalog when it is installed, else one the OS gives; 127.0.0.1 only */
async function freePort() {
  const script = join(homedir(), 'gigacook', 'core', 'infra', 'scripts', 'catalog.mjs');
  if (existsSync(script)) {
    try {
      const n = Number(execFileSync(process.execPath, [script, '--free', 'dev'], { encoding: 'utf8' }).trim());
      if (Number.isInteger(n) && n > 1023) return n;
    } catch {
      /* no catalog answer: ask the OS */
    }
  }
  return new Promise((ok, bad) => {
    const s = createServer();
    s.once('error', bad);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

/** after-ai-dialog.png: the whole AI view, no key set, from the real server with the mock provider */
async function captureAi(browser) {
  const data = mkdtempSync(join(tmpdir(), 'tnc-after-ai-'));
  let mock = null;
  let proc = null;
  let log = '';
  try {
    const sim = join(ROOT, 'index.html');
    if (!existsSync(sim)) throw new Error('index.html is not built: run python build.py');
    mock = await startMock(await freePort());
    const port = await freePort();
    const base = `http://127.0.0.1:${port}`;
    const env = { ...process.env };
    delete env.OPENROUTER_API_KEY;
    Object.assign(env, { TNC_BIND: `127.0.0.1:${port}`, TNC_DATA_DIR: data, TNC_WEB_DIR: join(data, 'no-web'), TNC_SIM_FILE: sim, TNC_OPENROUTER_BASE: mock.url,
      TNC_AI_DEFAULT_MODEL: 'mock/fast-one-v2', TNC_AI_MODELS: '', TNC_AI_MAX_TOKENS: '0', TNC_AI_MONTHLY_BUDGET_USD: '5' });
    proc = spawn(serverBin(), ['serve'], { env, cwd: data, stdio: ['ignore', 'pipe', 'pipe'] });
    proc.stdout.on('data', (d) => { log += d; });
    proc.stderr.on('data', (d) => { log += d; });
    const end = Date.now() + 20000;
    for (;;) {
      if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
      if (Date.now() > end) throw new Error('the server did not answer /api/health: ' + log.slice(-600));
      await new Promise((r) => setTimeout(r, 50));
    }
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    // only the test server and local schemes; the fonts and anything else stay out, like the other pictures
    await ctx.route('**/*', (route) => {
      const u = route.request().url();
      return u.startsWith(base) || /^(data|blob|file):/.test(u) ? route.continue() : route.abort();
    });
    await ctx.addInitScript(() => {
      try {
        const k = 'tnc.settings.v1';
        localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), lang: 'en' }));
      } catch {
        /* storage off: the simulator falls back to its default language */
      }
    });
    // a signed-in session on a throw-away server, as tests/ai/dialog-e2e.mjs does it; the key stays unset
    const up = await ctx.request.post(`${base}/api/v1/auth/signup`, { data: { email: 'admin@shop.test', name: 'Admin', password: 'correct horse' } });
    if (up.status() !== 201) throw new Error(`sign-up on the test server answered ${up.status()}`);
    const page = await ctx.newPage();
    await page.goto(`${base}/sim/`);
    await page.waitForFunction(() => window.TNC_UI?.state?.res && window.TNC_AIGEN?.controller(), null, { timeout: 45000 });
    if (await page.locator('#setup:not([hidden])').count()) await page.locator('#setup-skip').click();
    await page.click('#b-new');
    await page.waitForSelector('#m-new:not([hidden])', { timeout: 5000 });
    await page.click('#new-t-ai');
    await page.waitForSelector('#aigen-key', { state: 'visible', timeout: 10000 });   // no key set: the key field is the top of the view
    await page.waitForTimeout(700);
    const file = join(out, 'after-ai-dialog.png');
    await page.screenshot({ path: file });
    console.log('  wrote ' + file + '  (tnc-server + mock provider, no key)');
    await ctx.close();
  } finally {
    if (proc) proc.kill();
    if (mock) await mock.close?.();
    await new Promise((r) => setTimeout(r, 300));
    try { rmSync(data, { recursive: true, force: true }); } catch { /* the server still holds a file: the temp folder is left */ }
  }
}

const dir = onlyAi ? null : requireBuild('play');
const server = onlyAi ? null : await serve(dir);
const { browser } = await launch();
let failed = false;
try {
  if (onlyAi) {
    await captureAi(browser);
    await browser.close();
    process.exit(0);
  }
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  // English like the "before" pictures; the first-run guide is not part of the framing
  await ctx.addInitScript(() => {
    try {
      const k = 'tnc.settings.v1';
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), lang: 'en' }));
    } catch {
      /* storage off: the simulator falls back to its default language */
    }
  });
  const page = await ctx.newPage();
  await page.goto(server.url + '/sim/');
  await page.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: 45000 });
  if (await page.locator('#setup:not([hidden])').count()) await page.locator('#setup-skip').click();
  const shot = async (name) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, `after-${name}.png`) });
    console.log('  wrote ' + join(out, `after-${name}.png`));
  };
  const state = () => page.evaluate(() => ({ pgm: window.TNC_UI.state.pgm, lang: window.TNC_UI.lang, run: window.TNC_UI.runState() }));

  // the same program as "before": NAMEPLATE.H is the simulator's own first example
  const s0 = await state();
  if (s0.pgm !== 'NAMEPLATE.H') throw new Error(`expected NAMEPLATE.H on screen, found ${s0.pgm}`);
  if (s0.lang !== 'en') throw new Error(`expected English, found ${s0.lang}`);
  await shot('main');

  await page.click('#b-new');
  await page.waitForSelector('#m-new:not([hidden])', { timeout: 5000 });
  await shot('new-menu');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#m-new', { state: 'hidden', timeout: 5000 });

  // last, so the run's messages are in no other picture
  await page.evaluate(() => window.TNC_TIER && TNC_TIER.set('paid'));   // MAX is the paid plan's (P3 part 2)
  await page.click('#spd [data-s="0"]');
  await page.click('#b-start');
  await page.waitForFunction(() => window.TNC_UI.runState().done === true, null, { timeout: 180000 });
  await shot('run');
  await ctx.close();
  await captureAi(browser);   // the AI view needs the real server: see the head of this file
} catch (e) {
  failed = true;
  console.error('capture failed: ' + e.message);
} finally {
  await browser.close().catch(() => {});
  await server?.close();
}
process.exit(failed ? 1 : 0);
