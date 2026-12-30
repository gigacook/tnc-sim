#!/usr/bin/env node
/* Entry page language toggle (owner 2026-12-14: "add a language toggle. make subheader text one row. the english last row is
 * best currently. add its swedish version"):
 *   - SV / EN buttons; one language shows at a time; the choice is remembered; aria-pressed follows it
 *   - each card's subheader is the short line, one row at desktop width, in both languages
 *   - a phone (390 px) never scrolls sideways
 *   node scripts/build-site.mjs && node tests/e2e/entry-lang.mjs
 */
import { checks, launch } from './lib.mjs';
import { servePages } from '../goals/site.mjs';

const c = checks('entry page: language toggle and one-row subheaders');
const site = await servePages();
const { browser } = await launch();
const rows = (p) => p.$$eval('.txt p', (ps) => ps.filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().height / parseFloat(getComputedStyle(x).lineHeight))));
const shown = (p) => p.$$eval('.txt p', (ps) => ps.filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'sv-SE' });
  const p = await ctx.newPage();
  await p.goto(site.url);
  const sv = await shown(p);
  c.ok(sv.length === 2 && sv[0].startsWith('Styrsystemet') && sv[1].startsWith('Verkstadsgolv'), 'a Swedish browser opens in Swedish, two subheaders', sv.join(' | '));
  c.ok((await rows(p)).every((n) => n === 1), 'Swedish subheaders are one row at 1280 px', (await rows(p)).join(','));
  await p.click('.langs button[data-set="en"]');
  const en = await shown(p);
  c.ok(en[0] === 'Control and 3D view · offline' && en[1] === 'Shop floor, tools, machines', 'EN shows the English short lines', en.join(' | '));
  c.ok((await rows(p)).every((n) => n === 1), 'English subheaders are one row at 1280 px', (await rows(p)).join(','));
  c.ok((await p.getAttribute('.langs button[data-set="en"]', 'aria-pressed')) === 'true' && (await p.getAttribute('html', 'lang')) === 'en', 'aria-pressed and html lang follow the choice');
  await p.reload();
  c.ok((await shown(p))[0] === en[0], 'the choice is remembered after a reload: the English short line is still shown', (await shown(p))[0]);
  await ctx.close();
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
  const q = await phone.newPage();
  await q.goto(site.url);
  c.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone 390 px: no sideways scroll');
  await phone.close();
} finally { await browser.close(); await site.close?.(); }
process.exit(c.done());
