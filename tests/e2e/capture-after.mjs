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
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startServer } from '../server.mjs';
import { launch, requireBuild, ROOT, serve } from './lib.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const onlyAi = arg('only') === 'ai';
const out = arg('out') ? resolve(arg('out')) : join(ROOT, 'web', 'public', 'play', 'after');
mkdirSync(out, { recursive: true });

/** after-ai-dialog.png: the whole AI view, no key set, from the real server with the mock provider */
async function captureAi(browser) {
  const sim = join(ROOT, 'index.html');
  if (!existsSync(sim)) throw new Error('index.html is not built: run python build.py');
  const { base, stop } = await startServer({ mock: true, env: { TNC_SIM_FILE: sim } });
  try {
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
    await stop();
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
