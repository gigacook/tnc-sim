#!/usr/bin/env node
/* Fixes from the independent review of 2026-12-14 (tester0214):
 *   - the P POLAR soft key tells a screen reader its state: aria-pressed false / true / false
 *   - the live shop asks for no file that is not there (the optional hero film only when the build has it)
 *   - the entry page's footer link changes on hover
 *
 *   python build.py && node scripts/build-site.mjs && node tests/e2e/site-review-fixes.mjs
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checks, launch, ROOT } from './lib.mjs';
import { servePages } from '../goals/site.mjs';

const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python build.py'); process.exit(1); }
const c = checks('review fixes 2026-12-14: P POLAR state, no 404 in the shop, footer hover');
const site = await servePages();
const { browser } = await launch(['--use-gl=swiftshader']);
try {
  /* 1. the P key's state is in the accessibility tree */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1 })); } catch {} });
  const p = await ctx.newPage();
  await p.goto(pathToFileURL(SIM).href);
  await p.waitForFunction(() => window.TNC_UI && TNC_UI.state.res, null, { timeout: 30000 });
  await p.click('#b-new'); await p.click('#new-t-scratch');
  await p.fill('#ns-name', 'ARIAPOLAR'); await p.click('#ns-go'); await p.waitForTimeout(300);
  await p.fill('#dlg-in', 'BLK FORM 0.1 Z X-100 Y-100 Z-20'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  const key = () => p.locator('#sks .sk[data-a="polar"]').first();
  const pressed = async () => ((await p.locator('#sks .sk[data-a="polar"]').count()) ? key().getAttribute('aria-pressed') : 'no key');
  const off = await pressed();
  await key().click(); await p.waitForTimeout(100);
  const on = await pressed();
  await key().click(); await p.waitForTimeout(100);
  const offAgain = await pressed();
  c.ok(off === 'false' && on === 'true' && offAgain === 'false', 'P POLAR: aria-pressed false, pressed true, pressed again false', `${off} ${on} ${offAgain}`);
  await ctx.close();

  /* 2. the shop landing asks for nothing that is missing */
  const shop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await shop.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const s = await shop.newPage();
  const bad = [];
  s.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  site.log.length = 0;
  await s.goto(site.url + 'shop/', { waitUntil: 'networkidle' });
  await s.waitForSelector('.land-start', { timeout: 45000 });
  await s.waitForTimeout(1000);
  const missing = site.log.filter((r) => r.status === 404).map((r) => r.path);
  c.ok(missing.length === 0 && bad.length === 0, '/tnc-sim/shop/ loads with no 404 (no hero film asked for when the build has none)', [...missing, ...bad].join(' '));
  await shop.close();

  /* 3. the footer link on the entry page changes on hover */
  const e = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const q = await e.newPage();
  await q.goto(site.url);
  const link = q.locator('footer a:visible').first(); // one language shows at a time (entry language toggle)
  const look = () => link.evaluate((a) => { const s = getComputedStyle(a); return [s.color, s.textDecorationLine, s.textDecorationColor, s.textDecorationThickness, s.backgroundColor].join('|'); });
  const rest = await look();
  await link.hover(); await q.waitForTimeout(150);
  const hover = await look();
  c.ok(rest !== hover, 'entry footer "källkod" looks different on hover', `${rest} -> ${hover}`);
  await e.close();
} finally {
  await browser.close();
  await site.close();
}
process.exit(c.done());
