#!/usr/bin/env node
/* The learning pages and the Swedish kit pages in a real browser (step D8):
 *   - axe: no serious or critical finding on one page of each kind (material, Klartext word, cycle, calculator, scheme, sales,
 *     verify), in both languages, at 390 and 1440 px
 *   - no sideways scroll at 390 px on those pages
 *   - a calculator recomputes when a number is typed (and takes a decimal comma on the Swedish page), and the material link
 *     opens the power calculator with that material selected
 *   - pictures at 390 and 1440 px of a material page, a Klartext word page, a calculator and the scheme page, sv and en
 *   node scripts/build-kit-pages.mjs && node tests/e2e/learn-pages.mjs      (LEARN_SHOTS=<folder> puts the pictures there) */
import { AxeBuilder } from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { checks, launch, ROOT, serve, shots } from './lib.mjs';

const DOCS = join(ROOT, 'docs');
const OUT = process.env.LEARN_SHOTS || shots('learn');
mkdirSync(OUT, { recursive: true });
const c = checks('Learning pages: axe, no sideways scroll, calculators, pictures');
const site = await serve(DOCS);
const { browser } = await launch();
const KINDS = {
  material: 'material/aluminium/', word: 'klartext/l/', cycle: 'klartext/cycle-200/', calc: 'calc/power/', calc2: 'calc/cutting-speed/',
  scheme: 'cert/', sales: 'sales/', verify: 'verify/', index: 'klartext/',
};
const PICTURES = { material: 'material/aluminium/', klartext: 'klartext/l/', calculator: 'calc/power/', scheme: 'cert/' };

try {
  for (const w of [390, 1440]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.route(/^https:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const pre of ['', 'en/']) for (const [kind, path] of Object.entries(KINDS)) {
      const url = `${site.url}/${pre}${path}`;
      const res = await page.goto(url);
      const r = await new AxeBuilder({ page }).analyze();
      const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      c.ok(res.status() === 200 && bad.length === 0, `${w}px /${pre}${path} (${kind}): axe 0 serious or critical`, bad.map((v) => `${v.id}:${v.nodes.length}`).join(' '));
      if (w === 390) {
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        c.ok(over <= 0, `390px /${pre}${path}: no sideways scroll`, `${over}px over`);
      }
    }
    c.ok(errors.length === 0, `${w}px: no script error on any of these pages`, errors.join(' | '));
    await ctx.close();
  }

  // the calculators work: typed numbers change the answer; a decimal comma is read on the Swedish page
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(/^https:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(`${site.url}/calc/cutting-speed/`);
  const n0 = await page.locator('form[data-calc="rpm"] output[name="n"]').textContent();
  c.ok(n0 === '3183,1', 'sv: the worked example is in the HTML before any script ("3183,1")', n0);
  await page.fill('#rpm-vc', '200');
  await page.fill('#rpm-d', '12,5');
  const n1 = await page.locator('form[data-calc="rpm"] output[name="n"]').textContent();
  c.ok(n1 === '5093,0', 'sv: vc 200 on D 12,5 gives 5093,0 rpm (200 x 1000 / (pi x 12.5))', n1);
  await page.goto(`${site.url}/en/calc/power/`);
  const p0 = await page.locator('output[name="power"]').first().textContent();
  c.ok(p0 === '0.711', 'en: power for the aluminium example is 0.711 kW', p0);
  await page.selectOption('#power-material', 'hardened-steel-55hrc');
  c.ok(await page.locator('[data-unknown]').first().isVisible(), 'en: hardened steel (no mc in the table) says unknown');
  await page.selectOption('#power-material', 'stainless-304');
  const stainlessBand = await page.locator('[data-band]').isVisible();
  c.ok(!stainlessBand, 'en: stainless (the two sources agree) shows no band');
  await page.selectOption('#power-material', 'titanium');
  c.ok(await page.locator('[data-band]').isVisible(), 'en: titanium (the two sources disagree) shows a band');
  await page.goto(`${site.url}/en/material/brass/`);
  await page.click('a[href*="calc/power/?m=brass"]');
  await page.waitForLoadState('load'); // the page's script selects it, after the page is drawn
  c.ok((await page.inputValue('#power-material')) === 'brass', 'the material page opens the calculator with its material selected');
  await ctx.close();

  // pictures
  for (const w of [390, 1440]) for (const [pre, lang] of [['', 'sv'], ['en/', 'en']]) {
    const sctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, reducedMotion: 'reduce' });
    await sctx.route(/^https:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    const sp = await sctx.newPage();
    for (const [name, path] of Object.entries(PICTURES)) {
      await sp.goto(`${site.url}/${pre}${path}`);
      await sp.screenshot({ path: join(OUT, `${name}-${lang}-${w}.png`), fullPage: true });
    }
    await sctx.close();
  }
} finally {
  await browser.close();
  await site.close();
}
process.exit(c.done());
