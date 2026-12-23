#!/usr/bin/env node
// new-because: the pictures the README shows were taken by a scratch script that was never tracked, so nobody could
// retake them when the simulator's look changed (holder, background, jobs, the free plan's line). This is that script.
//
//   python build.py && npm run build:business && npm run build:play
//   cargo build --manifest-path server/Cargo.toml -p tnc-server          (only for the AI picture)
//   node scripts/docs-shots.mjs [--only=workspace,polar,tools,ai,landing,workshop,toolchange] [--out=<folder>]
//
// Writes the seven pictures README.md links into docs/shots/, 1440 x 900, Swedish, from the builds as a user sees them:
// every state is reached by clicking and typing. The one seam used: the finished run in business-workspace.png is run on
// the paid plan (TNC_TIER.set('paid'), the call the web app makes for a paying account), because the free plan mills
// NAMEPLATE.H in real time (17 minutes). The AI picture comes from the real tnc-server with the mock provider of
// tests/ai/server-mock-provider.mjs: no network, no key typed.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startMock } from '../tests/ai/server-mock-provider.mjs';
import { launch, requireBuild, ROOT, serve } from '../tests/e2e/lib.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const ALL = ['workspace', 'polar', 'tools', 'ai', 'landing', 'workshop', 'toolchange'];
const only = arg('only') ? arg('only').split(',') : ALL;
for (const o of only) if (!ALL.includes(o)) { console.error(`unknown picture "${o}" (${ALL.join(', ')})`); process.exit(2); }
const want = (k) => only.includes(k);
const out = arg('out') ? resolve(arg('out')) : join(ROOT, 'docs', 'shots');
mkdirSync(out, { recursive: true });
const VIEW = { width: 1440, height: 900 };
const WAIT = 30000;

async function context(browser, allow = null) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  // nothing from the network: the pictures must not change with the day they are taken
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    return (allow && u.startsWith(allow)) || /^(data|blob|file):/.test(u) ? route.continue() : route.abort();
  });
  return ctx;
}
async function shot(page, name, opts = {}) {
  await page.waitForTimeout(900);
  const file = join(out, name);
  await page.screenshot({ path: file, ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {}), ...opts });
  console.log('  wrote ' + file);
}
async function simFrame(page, selector) {
  const sim = await (await page.waitForSelector(selector, { state: 'attached', timeout: WAIT })).contentFrame();
  await sim.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: 60000 });
  await sim.waitForTimeout(400);
  if (await sim.locator('#setup:not([hidden])').count()) await sim.evaluate(() => document.getElementById('setup-skip').click());
  return sim;
}

async function business(browser) {
  const server = await serve(requireBuild('business'));
  try {
    if (want('workspace')) {
      const ctx = await context(browser, server.url);
      const page = await ctx.newPage();
      await page.goto(server.url + '/work');
      const sim = await simFrame(page, 'main.work > iframe');
      if ((await sim.evaluate(() => window.TNC_UI.state.pgm)) !== 'NAMEPLATE.H') throw new Error('expected NAMEPLATE.H on screen');
      await sim.evaluate(() => window.TNC_TIER.set('paid')); // see the head of this file
      await sim.click('#modes [data-m="full"]');
      await sim.click('#spd [data-s="0"]');
      await sim.click('#b-start');
      await sim.waitForFunction(() => window.TNC_UI.runState().done === true && !window.TNC_UI.runState().running, null, { timeout: 240000 });
      await page.waitForTimeout(6000); // the end-of-run note has gone
      await shot(page, 'business-workspace.png');
      await ctx.close();
    }
    if (want('polar') || want('tools')) {
      const ctx = await context(browser, server.url);
      const page = await ctx.newPage();
      await page.goto(server.url + '/work');
      const sim = await simFrame(page, 'main.work > iframe');
      if (want('tools')) {
        await sim.click('#b-tools');
        await sim.waitForTimeout(600);
        await shot(page, 'business-tool-table.png');
        await page.keyboard.press('Escape');
        await sim.locator('body').press('Escape');
        await sim.waitForTimeout(300);
      }
      if (want('polar')) {
        await sim.click('#b-new');
        await sim.fill('#ns-name', 'POLAR');
        await sim.click('#ns-go');
        await sim.waitForFunction(() => window.TNC_UI.state.pgm === 'POLAR.H', null, { timeout: 5000 });
        const typed = ['BLK FORM 0.1 Z X-100 Y-100 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S2000', 'L Z+50 R0 FMAX M3', 'CC X+0 Y+0'];
        for (const b of typed) {
          if (!(await sim.evaluate(() => !!window.TNC_UI.state.editing))) {
            await sim.locator('body').press('i');
            await sim.waitForFunction(() => !document.getElementById('dlg-in').disabled, null, { timeout: 3000 }).catch(() => {});
          }
          await sim.fill('#dlg-in', b);
          await sim.press('#dlg-in', 'Enter');
          await sim.waitForTimeout(150);
        }
        // guided input: L, then P = the polar form; answered up to the last question
        await sim.click('#sks .sk[data-a="w:L"]');
        await sim.waitForTimeout(150);
        await sim.locator('#dlg-in').pressSequentially('P');
        await sim.locator('#dlg-in').pressSequentially('57');
        await sim.press('#dlg-in', 'Enter');
        await sim.locator('#dlg-in').pressSequentially('157,5');
        await sim.press('#dlg-in', 'Enter');
        await sim.click('#sks .sk[data-a="wv:R0"]');
        await sim.locator('#dlg-in').pressSequentially('MAX');
        await sim.press('#dlg-in', 'Enter');
        await sim.waitForFunction(() => /MISCELLANEOUS/.test(document.getElementById('dlg-pr').textContent), null, { timeout: 5000 });
        await page.waitForTimeout(6000); // the note that names the dialog has gone
        await shot(page, 'business-polar-dialog.png');
      }
      await ctx.close();
    }
  } finally {
    await server.close();
  }
}

async function play(browser) {
  const server = await serve(requireBuild('play'));
  try {
    const ctx = await context(browser, server.url);
    const page = await ctx.newPage();
    await page.goto(server.url + '/play');
    await page.waitForSelector('.land-start', { timeout: WAIT });
    if (want('landing')) await shot(page, 'play-landing.jpg');
    if (want('workshop') || want('toolchange')) {
      await page.locator('.land-start').click();
      await page.waitForSelector('.shop-canvas', { timeout: 60000 });
      await simFrame(page, '.shop-sim iframe'); // the hidden simulator has booted: nothing is still loading in the picture
      await page.keyboard.press('Escape'); // the introduction
      await page.waitForTimeout(2500);
      if (want('workshop')) await shot(page, 'play-workshop.jpg');
      if (want('toolchange')) {
        const list = async (target, action) => {
          if (!(await page.locator('.st-list').count())) await page.locator('.hud-rail .hud-btn').first().click();
          const item = page.locator('.st-list li', { has: page.locator('h3', { hasText: target }) });
          await item.locator('.st-acts .hud-btn', { hasText: action }).first().click();
          await page.waitForTimeout(400);
        };
        await list('fil15', 'Öppna luckan');
        await list('fil15', 'Stoppa och lås');
        await list('Nyckeln', 'Ta upp');
        await list('fil15', 'Lossa verktyget');
        await page.waitForTimeout(2500); // the walk to the machine is a camera move
        if (!(await page.locator('.st-list').count())) await page.locator('.hud-rail .hud-btn').first().click();
        await shot(page, 'play-tool-change.jpg');
      }
    }
    await ctx.close();
  } finally {
    await server.close();
  }
}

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

/** business-ai-nokey.png: New program, the AI tab, no key stored; the real server with the mock provider */
async function ai(browser) {
  const data = mkdtempSync(join(tmpdir(), 'tnc-docs-ai-'));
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
    const ctx = await context(browser, base);
    const up = await ctx.request.post(`${base}/api/v1/auth/signup`, { data: { email: 'admin@shop.test', name: 'Admin', password: 'correct horse' } });
    if (up.status() !== 201) throw new Error(`sign-up on the test server answered ${up.status()}`);
    const page = await ctx.newPage();
    await page.goto(`${base}/sim/`);
    await page.waitForFunction(() => window.TNC_UI?.state?.res && window.TNC_AIGEN?.controller(), null, { timeout: 60000 });
    if (await page.locator('#setup:not([hidden])').count()) await page.locator('#setup-skip').click();
    await page.click('#b-new');
    await page.waitForSelector('#m-new:not([hidden])', { timeout: 5000 });
    await page.click('#new-t-ai');
    await page.waitForSelector('#aigen-key', { state: 'visible', timeout: 10000 });
    await shot(page, 'business-ai-nokey.png');
    await ctx.close();
  } finally {
    if (proc) proc.kill();
    if (mock) await mock.close?.();
    await new Promise((r) => setTimeout(r, 300));
    try { rmSync(data, { recursive: true, force: true }); } catch { /* the server still holds a file: the temp folder is left */ }
  }
}

const { browser } = await launch();
let failed = false;
try {
  if (want('workspace') || want('polar') || want('tools')) await business(browser);
  if (want('landing') || want('workshop') || want('toolchange')) await play(browser);
  if (want('ai')) await ai(browser);
} catch (e) {
  failed = true;
  console.error('docs-shots failed: ' + (e.stack || e.message));
} finally {
  await browser.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
