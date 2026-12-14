#!/usr/bin/env node
/* Goal 3 (frozen 2026-12-14): the father-and-son scene (BUILD_SPEC section 13: the gray-haired father with glasses
 * and the bearded son greet each other in Serbian and high-five after a completed program) is in the public live shop:
 * the content pack ships on the site and the workshop plays it.
 *
 *   node scripts/build-site.mjs && node tests/goals/g3-memos.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch, checks } from '../e2e/lib.mjs';
import { validatePack } from '../../web/src/play/pack/loader.ts';
import { servePages, DOCS, PREFIX } from './site.mjs';

const c = checks('goal 3: the father-and-son scene in the live shop');
const file = join(DOCS, 'shop', 'play', 'pack', 'pack.json');
c.ok(existsSync(file), 'docs/shop/play/pack/pack.json is on the site');
const raw = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
const r = validatePack(raw);
c.ok(r.ok, 'the pack passes the Play loader\'s own check', r.ok ? '' : r.errors.join('; '));
const sc = r.ok ? r.pack.completion : null;
const [dad, son] = sc ? sc.figures : [];
c.ok(!!dad && dad.name === 'Nebojša' && dad.glasses === true && dad.beard === false, 'figure 1: Nebojša, the father, with glasses', JSON.stringify(dad));
c.ok(!!son && son.name === 'Daniel' && son.beard === true && son.build >= 1.2, 'figure 2: Daniel, the son, bearded and broad', JSON.stringify(son));
const said = sc ? sc.lines.map((l) => l.sr ?? l.en) : [];
c.ok(said.includes('Zdravo!') && said.includes('Bravo, majstore!'), 'they say "Zdravo!" and "Bravo, majstore!"', said.join(' / '));
c.ok(!!sc && sc.gesture === 'highfive', 'and high-five on the last line');
// the son-to-dad easter egg (owner 2026-12-14): the son has the last word, and a small plaque on the workbench
const last = sc ? sc.lines[sc.lines.length - 1] : null;
c.ok(!!last && last.who === 1 && last.sr === 'Hvala, tata!' && last.sv === 'Tack, pappa!', 'the son says the last line to his dad: "Hvala, tata!"', JSON.stringify(last));
c.ok(r.ok && r.pack.plaque === 'Trifunović & sin', 'the pack carries the plaque "Trifunović & sin"', r.ok ? String(r.pack.plaque) : '');
c.ok(!validatePack({ v: 1, id: 'x', plaque: '<b>' }).ok && !validatePack({ v: 1, id: 'x', plaque: 'x'.repeat(41) }).ok, 'a plaque with < > or over 40 characters rejects the pack');

const site = await servePages();
const { browser } = await launch(['--use-gl=swiftshader']);
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (rt) => rt.abort());
  const p = await ctx.newPage();
  await p.goto(site.url + 'shop/');
  await p.waitForSelector('.land-start', { timeout: 45000 });
  await p.locator('.land-start').click();
  await p.waitForSelector('.shop-canvas', { timeout: 45000 });
  await p.waitForFunction(() => window.__tncPlay, null, { timeout: 45000 });
  await p.waitForTimeout(1500);
  const got = site.log.find((x) => x.path === `${PREFIX}/shop/play/pack/pack.json`);
  c.ok(!!got && got.status === 200, 'the workshop loads the pack from /tnc-sim/shop/play/pack/pack.json', JSON.stringify(got));
  const plaque = await p.evaluate(() => window.__tncPlay.plaque?.() ?? null);
  c.ok(plaque === 'Trifunović & sin', 'the workshop hangs the plaque on the workbench board', String(plaque));
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.__tncPlay.visit('pack'));
  await p.waitForSelector('.npc', { timeout: 10000 }).catch(() => {});
  const cap1 = await p.locator('.npc').innerText().catch(() => '');
  c.ok(/Daniel/.test(cap1) && /Zdravo!/.test(cap1), 'the scene opens: Daniel says "Zdravo!"', cap1.replace(/\s+/g, ' '));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const cap2 = await p.locator('.npc').innerText().catch(() => '');
  c.ok(/Nebojša/.test(cap2) && /Bravo, majstore!/.test(cap2), 'then Nebojša says "Bravo, majstore!"', cap2.replace(/\s+/g, ' '));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const cap3 = await p.locator('.npc').innerText().catch(() => '');
  c.ok(/Daniel/.test(cap3) && /(Tack, pappa!|Thanks, Dad!|Hvala, tata!)/.test(cap3), 'and Daniel ends with thanks to his dad', cap3.replace(/\s+/g, ' '));
  await ctx.close();
} catch (e) {
  c.ok(false, 'the test ran to its end', e.message);
} finally {
  await browser.close();
  await site.close();
}
process.exit(c.done());
