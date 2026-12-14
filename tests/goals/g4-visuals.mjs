#!/usr/bin/env node
/* Goal 4 (frozen 2026-12-14): the live shop looks better while moving around.
 *  - lighting: the workshop is lit by the three.js examples' HDR studio (Poly Haven "Ferndale Studio 04", CC0)
 *  - materials: the machines' steel carries the three.js examples' scratched-metal normal map (cgbookcase "Scratched Gold 01", CC0)
 *  - camera: walking eases the camera after the player instead of snapping (none of that with reduced motion)
 *  - both assets are credited in THIRD_PARTY_NOTICES.md with source and licence
 * Hook: window.__tncPlay.look() -> { env: string, camera: {x,y,z}, eye: {x,y,z} } (eye = where the player's head is).
 *
 *   node scripts/build-site.mjs && node tests/goals/g4-visuals.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, checks } from '../e2e/lib.mjs';
import { servePages, ROOT, PREFIX } from './site.mjs';

const c = checks('goal 4: lighting, materials and camera while moving');
const notes = readFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
c.ok(/ferndale_studio_04/i.test(notes) && /poly ?haven/i.test(notes) && /CC0/.test(notes), 'THIRD_PARTY_NOTICES.md credits the HDR studio (Poly Haven, CC0)');
c.ok(/Scratched Gold 01/i.test(notes) && /cgbookcase/i.test(notes), 'THIRD_PARTY_NOTICES.md credits the scratched-metal normal map (cgbookcase, CC0)');
c.ok(/github\.com\/mrdoob\/three\.js/.test(notes), 'THIRD_PARTY_NOTICES.md names the three.js examples as where they were taken from');

const site = await servePages();
const { browser } = await launch(['--use-gl=swiftshader']);
const enter = async (ctx) => {
  const p = await ctx.newPage();
  await p.goto(site.url + 'shop/');
  await p.waitForSelector('.land-start', { timeout: 45000 });
  await p.locator('.land-start').click();
  await p.waitForSelector('.shop-canvas', { timeout: 45000 });
  await p.waitForFunction(() => window.__tncPlay && window.__tncPlay.look, null, { timeout: 45000 }).catch(() => {});
  await p.keyboard.press('Escape');
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  return p;
};
const gap = (l) => Math.hypot(l.camera.x - l.eye.x, l.camera.y - l.eye.y, l.camera.z - l.eye.z);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (rt) => rt.abort());
  const p = await enter(ctx);
  const env = await p.waitForFunction(() => window.__tncPlay?.look?.().env === 'ferndale_studio_04', null, { timeout: 30000 }).then(() => true, () => false);
  c.ok(env, 'the scene environment is the HDR studio ferndale_studio_04', await p.evaluate(() => JSON.stringify(window.__tncPlay?.look?.() ?? null)));
  for (const f of ['ferndale_studio_04_1k.hdr', 'scratched_gold_01_normal.png']) {
    const got = site.log.find((x) => x.path === `${PREFIX}/shop/play/assets/${f}`);
    c.ok(!!got && got.status === 200, `the workshop loads play/assets/${f}`, JSON.stringify(got));
  }
  // walk forward: during the walk the camera trails the head a little; standing still it settles on it
  await p.keyboard.down('KeyW');
  let most = 0;
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(60); const l = await p.evaluate(() => window.__tncPlay.look()); most = Math.max(most, gap(l)); }
  await p.keyboard.up('KeyW');
  c.ok(most > 0.02 && most < 0.8, 'walking: the camera eases after the head (trails by 2 cm to 80 cm)', most.toFixed(3));
  await p.waitForTimeout(1500);
  const rest = gap(await p.evaluate(() => window.__tncPlay.look()));
  c.ok(rest < 0.01, 'standing still: the camera settles on the head (under 1 cm)', rest.toFixed(4));
  await ctx.close();

  const rm = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const q = await enter(rm);
  await q.keyboard.down('KeyW');
  let most2 = 0;
  for (let i = 0; i < 8; i++) { await q.waitForTimeout(60); const l = await q.evaluate(() => window.__tncPlay.look()); most2 = Math.max(most2, gap(l)); }
  await q.keyboard.up('KeyW');
  c.ok(most2 < 0.001, 'reduced motion: the camera is the head, no easing and no bob', most2.toFixed(4));
  await rm.close();
} catch (e) {
  c.ok(false, 'the test ran to its end', e.message);
} finally {
  await browser.close();
  await site.close();
}
process.exit(c.done());
