#!/usr/bin/env node
/* The old functions docs/FEATURE_MAP.md restored after the redesign ("Decided (was NOT FOUND)"):
 *   node tests/ui/feature-map.mjs                                   after python3 build.py (the offline file)
 *   TNC_WEB_URL=http://127.0.0.1:<port> node tests/ui/feature-map.mjs   also /work, against a running tnc-server
 *                                                                        that serves the built web app
 * 1. The AI result's copy in TNC-SIMULATOR/AI-GEN: TNC_RESTORED.aiLoaded(name), the call the AI view's Load makes
 *    (aigen.js), writes the program as a numbered listing; with no Downloads folder picked it is the download
 *    TNC-SIMULATOR_AI-GEN_<name>. A name that is not a program writes nothing.
 * 2. /work: the edge menu, opened from the keyboard, says which program is on screen ("On screen: NAME · TNC n",
 *    Swedish by default), the one Save to library stores. Skipped without TNC_WEB_URL. */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python3 build.py'); process.exit(1); }
let pass = 0, fail = 0;
const ok = (c, name, detail = '') => { if (c) { pass++; console.log('  ok    ' + name); } else { fail++; console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); } };

const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: ARGS }).catch((e) => {
  if (process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM)) return chromium.launch({ args: ARGS, executablePath: process.env.PW_CHROMIUM });
  throw e; });

try {
  console.log('AI result copy in TNC-SIMULATOR/AI-GEN (offline file)');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', offline: true, acceptDownloads: true });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(pathToFileURL(SIM).href);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
  ok(await page.evaluate(() => typeof window.TNC_RESTORED === 'object' && typeof window.TNC_UI.saveListing === 'function'), 'restored.js is in the build and ui.js offers saveListing');

  const name = await page.evaluate(() => TNC_UI.program.name);
  const [dl, said] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
    page.evaluate((n) => TNC_RESTORED.aiLoaded(n), name)]);
  ok(said === true, 'aiLoaded(the program on screen) says it wrote');
  ok(dl && dl.suggestedFilename() === 'TNC-SIMULATOR_AI-GEN_' + name, 'AI Load writes TNC-SIMULATOR_AI-GEN_(name)', dl ? dl.suggestedFilename() : 'no download');
  if (dl) {
    const text = await readFile(await dl.path(), 'utf8');
    ok(/^0 BEGIN PGM /.test(text) && /\r\n\d+ END PGM /.test(text), 'the file is the numbered listing, block 0 BEGIN PGM to END PGM', text.slice(0, 60));
  }
  let other = null;
  page.once('download', (d) => { other = d; });
  const none = await page.evaluate(() => TNC_RESTORED.aiLoaded('NO_SUCH_PROGRAM.H'));
  await page.waitForTimeout(800);
  ok(none === false && !other, 'a name that is not a program writes nothing');
  ok(!errors.length, 'no page errors', errors.join(' | '));
  await ctx.close();

  const WEB = process.env.TNC_WEB_URL;
  if (!WEB) console.log('SKIP  /work "On screen" line: set TNC_WEB_URL to a running tnc-server with the built web app');
  else {
    console.log('/work: the "On screen" line in the edge menu');
    const wctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const w = await wctx.newPage();
    await w.goto(new URL('/work', WEB).href);
    await w.waitForSelector('.work-menu-toggle', { timeout: 20000 });
    await w.frameLocator('iframe').locator('#plist .blk').nth(5).waitFor({ timeout: 30000 });
    await w.focus('.work-menu-toggle');
    await w.keyboard.press('Enter');
    const line = await w.waitForFunction(() => {
      const p = document.getElementById('work-onscreen');
      return p && p.textContent.trim() ? p.textContent.trim() : null;
    }, null, { timeout: 10000 }).then((h) => h.jsonValue(), () => '');
    const onSim = await w.frameLocator('iframe').locator('body').evaluate(() => ({ name: window.TNC_UI.program.name, machine: window.TNC_UI.program.machine }));
    ok(/^(På skärmen|On screen|Na ekranu): \S+ · TNC (426|430)$/.test(line), 'the menu, opened with Enter, says which program is on screen', line);
    ok(line.endsWith(`${onSim.name} · TNC ${onSim.machine}`), 'it names the program the simulator has open', `${line} vs ${onSim.name} ${onSim.machine}`);
    await wctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
