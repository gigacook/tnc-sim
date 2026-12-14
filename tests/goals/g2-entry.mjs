#!/usr/bin/env node
/* Goal 2 (frozen 2026-12-14): the site opens on a choice between the simulator and the live shop (the Play
 * workshop), and both are on the site: docs/ served as GitHub Pages serves it, under /tnc-sim/.
 *
 *   node scripts/build-site.mjs && node tests/goals/g2-entry.mjs
 */
import { launch, checks } from '../e2e/lib.mjs';
import { servePages, PREFIX } from './site.mjs';

const c = checks('goal 2: entry choice, simulator and live shop on the site');
const site = await servePages();
const { browser } = await launch(['--use-gl=swiftshader']);
const WAIT = 45000;
try {
  /* desktop: the choice, then each way in */
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(site.url);
  const sim = p.locator('a[data-entry="sim"]');
  const shop = p.locator('a[data-entry="shop"]');
  c.ok((await sim.count()) === 1 && (await shop.count()) === 1, 'the start page offers two ways in: simulator and live shop');
  c.ok((await sim.getAttribute('href')) === 'sim/' && (await shop.getAttribute('href')) === 'shop/', 'they lead to sim/ and shop/', `${await sim.getAttribute('href')} ${await shop.getAttribute('href')}`);
  c.ok(/simulator/i.test(await sim.innerText()) && /shop/i.test(await shop.innerText()), 'the choices are named (simulator / shop)', `${await sim.innerText()} | ${await shop.innerText()}`);

  await sim.click();
  await p.waitForFunction(() => window.TNC_UI && TNC_UI.state.res, null, { timeout: WAIT }).catch(() => {});
  c.ok(new URL(p.url()).pathname === `${PREFIX}/sim/` && (await p.evaluate(() => !!(window.TNC_UI && TNC_UI.state.res))), 'simulator: /tnc-sim/sim/ runs the simulator', p.url());

  await p.goto(site.url);
  await p.locator('a[data-entry="shop"]').click();
  await p.waitForSelector('.land-start', { timeout: WAIT }).catch(() => {});
  c.ok(new URL(p.url()).pathname.startsWith(`${PREFIX}/shop/`) && (await p.locator('.land-start').count()) === 1, 'live shop: the Play landing opens under /tnc-sim/shop/', p.url());
  await p.locator('.land-start').click();
  await p.waitForSelector('.shop-canvas', { timeout: WAIT }).catch(() => {});
  c.ok((await p.locator('.shop-canvas').count()) === 1, 'live shop: START enters the workshop');
  const frameEl = await p.waitForSelector('.shop-sim iframe', { state: 'attached', timeout: WAIT }).catch(() => null);
  const inner = frameEl && (await frameEl.contentFrame());
  const simOk = inner && (await inner.waitForFunction(() => window.TNC_UI && TNC_UI.state.res, null, { timeout: WAIT }).then(() => true, () => false));
  c.ok(!!simOk && new URL(inner.url()).pathname === `${PREFIX}/shop/sim/`, 'live shop: the machine control is the real simulator from /tnc-sim/shop/sim/', inner ? inner.url() : 'no frame');
  await p.waitForTimeout(1500);
  const outside = site.log.filter((r) => !r.path.startsWith(PREFIX + '/'));
  c.ok(outside.length === 0, 'nothing is asked for outside /tnc-sim/ (works under the Pages path)', outside.map((r) => r.path).join(' '));
  const missing = site.log.filter((r) => r.status === 404 && !/hero\.(mp4|webm)$/.test(r.path));
  c.ok(missing.length === 0, 'no file the pages ask for is missing (the optional hero film aside)', missing.map((r) => r.path).join(' '));
  c.ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await ctx.close();

  /* phone: the choice fits and both ways are in view */
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const q = await ph.newPage();
  await q.goto(site.url);
  const fit = await q.evaluate(() => {
    const vis = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; };
    return { overflow: document.documentElement.scrollWidth > innerWidth, sim: vis('a[data-entry="sim"]'), shop: vis('a[data-entry="shop"]') };
  });
  c.ok(!fit.overflow && fit.sim && fit.shop, 'phone 390 px: no sideways scroll, both choices are full-size tap targets', JSON.stringify(fit));
  await ph.close();
} catch (e) {
  c.ok(false, 'the test ran to its end', e.message);
} finally {
  await browser.close();
  await site.close();
}
process.exit(c.done());
