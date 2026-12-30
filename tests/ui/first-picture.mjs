#!/usr/bin/env node
/* The page works before its first 3-D picture, and a page where nothing moves draws nothing (sim/ui.js firstPicture, tick):
 *   node tests/ui/first-picture.mjs         after python3 build.py
 * The graphics driver is held back as a slow one would be: the listing, keys, cursor and a run work meanwhile, then the picture
 * comes; a driver that never answers does not keep it away. */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const URL_ = pathToFileURL(fileURLToPath(new URL('../../index.html', import.meta.url))).href;
let passed = 0; const failed = [];
const ok = (v, what, got) => { if (v) passed++; else failed.push(what); console.log(`  ${v ? 'ok   ' : 'FAIL '} ${what}${v || got === undefined ? '' : '  (' + JSON.stringify(got) + ')'}`); };
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    try { localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1 })); } catch {}
    const G = WebGL2RenderingContext.prototype, param = G.getProgramParameter, ext = G.getExtension; window.__held = true;
    G.getExtension = function (n) { return ext.call(this, n) || (n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : null); };
    G.getProgramParameter = function (p, k) { return k === 0x91b1 ? !window.__held : param.call(this, p, k); };
    window.TNC_UI_PLUGINS = [(ui) => { ui.on('scene', (e) => { e.gStock.onBeforeRender = () => { window.__drawn = true; }; }); }];
  });
  await page.goto(URL_); await page.waitForFunction(() => window.TNC_UI && document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 60000 });
  return { page, errors };
}
{
  const { page, errors } = await open(); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !window.__drawn), 'the driver has not answered: no picture yet');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('4');
  ok(await page.evaluate(() => document.body.dataset.mode === 'full' && !window.__drawn), 'the keys answer without it');
  await page.evaluate(() => TNC_TIER.set('paid')); await page.keyboard.press('Space'); await page.waitForTimeout(800);
  ok(await page.evaluate(() => TNC_UI.state.t > 0 && !window.__drawn), 'a program runs without it'); await page.keyboard.press('Space');
  await page.evaluate(() => { window.__held = false; }); await page.waitForFunction(() => window.__drawn, null, { timeout: 30000 }); ok(true, 'the driver answered: the picture is there');
  await page.keyboard.press('r'); await page.waitForFunction(async () => { const f = () => TNC_UI.renderer.info.render.frame, a = f(); await new Promise((r) => setTimeout(r, 1500)); return f() === a; }, null, { timeout: 60000, polling: 100 }).then(() => ok(true, 'nothing moves: nothing is drawn'), () => ok(false, 'nothing moves: nothing is drawn'));
  const drew = await page.evaluate(async () => { const f = () => TNC_UI.renderer.info.render.frame, a = f(); TNC_UI.camera.position.x += 5; await new Promise((r) => setTimeout(r, 900)); return f() > a; });
  ok(drew, 'the camera was moved by other code: drawn again within a second');
  ok(!errors.length, 'no page error', errors); await page.close();
}
{
  const { page, errors } = await open();
  ok(await page.waitForFunction(() => window.__drawn, null, { timeout: 40000 }).then(() => true, () => false), 'a driver that never answers: the picture is drawn all the same, after 15 s');
  ok(!errors.length, 'no page error', errors); await page.close();
}
await browser.close();
console.log(`\nfirst picture: ${passed} passed, ${failed.length} failed`); for (const f of failed) console.log('  failed: ' + f);
process.exitCode = failed.length ? 1 : 0;
