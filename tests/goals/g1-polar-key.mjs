#!/usr/bin/env node
/* Goal 1 (frozen 2026-12-14): a P POLAR key on the program-edit soft-key row.
 *
 * On the TNC 426/430 keyboard the P key turns the path function being entered into its polar form
 * (L + P = LP, C + P = CP, CT + P = CTP, APPR + P = APPR P..). Here it is a soft key that is always on the edit row:
 * pressed, it lights up and the path keys show their polar names; the next path key opens the polar dialog;
 * after that block the key is off again. Pressed twice it is off.
 *
 *   python build.py && node tests/goals/g1-polar-key.mjs
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checks, launch } from '../e2e/lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python build.py'); process.exit(1); }
const c = checks('goal 1: P POLAR key on the edit row');
const { browser } = await launch(['--use-gl=swiftshader']);
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1 })); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(pathToFileURL(SIM).href);
  await p.waitForFunction(() => window.TNC_UI && TNC_UI.state.res, null, { timeout: 30000 });
  await p.waitForTimeout(500);

  // a fresh program with a pole, as an operator would type it
  await p.click('#b-new'); await p.click('#new-t-scratch');
  await p.fill('#ns-name', 'GOALPOLAR'); await p.click('#ns-go'); await p.waitForTimeout(300);
  const typed = ['BLK FORM 0.1 Z X-100 Y-100 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S2000', 'L Z+50 R0 FMAX M3', 'CC X+0 Y+0'];
  for (let i = 0; i < typed.length; i++) { if (i) await p.keyboard.press('i'); await p.fill('#dlg-in', typed[i]); await p.keyboard.press('Enter'); await p.waitForTimeout(120); }
  const line = (i) => p.evaluate((i) => TNC_UI.state.text.split('\n')[i], i);
  c.ok(await line(5) === 'CC X+0 Y+0', 'program typed up to the pole', await line(5));

  const key = (a) => p.locator(`#sks .sk[data-a="${a}"]`);
  const label = async (a) => ((await key(a).count()) ? (await key(a).first().innerText()).replace(/\s+/g, ' ').trim() : null);
  const lit = async () => (await key('polar').count()) ? /\bon\b/.test(await key('polar').first().getAttribute('class')) : null;
  const wiz = () => p.evaluate(() => ({ on: !!TNC_UI.state.wiz, ask: document.getElementById('dlg-pr').textContent, path: document.getElementById('skpath').innerText }));

  c.ok((await key('polar').count()) === 1, 'the edit row has a P POLAR key (data-a="polar")');
  c.ok(/^P POLAR/.test((await label('polar')) || ''), 'its label reads "P POLAR"', await label('polar'));
  c.ok((await lit()) === false, 'it starts off');

  await key('polar').first().click(); await p.waitForTimeout(100);
  c.ok((await lit()) === true, 'pressed, it lights up');
  c.ok(/^LP/.test((await label('w:L')) || '') && /^CP/.test((await label('w:C')) || '') && /^CTP/.test((await label('w:CT')) || ''), 'armed: the path keys read LP, CP, CTP', `${await label('w:L')} | ${await label('w:C')} | ${await label('w:CT')}`);

  await key('polar').first().click(); await p.waitForTimeout(100);
  c.ok((await lit()) === false && /^L\b/.test((await label('w:L')) || ''), 'pressed again, it is off and L reads L', await label('w:L'));

  // P then L = the polar line LP, through the real dialog, stored as the engine writes it
  await key('polar').first().click(); await p.waitForTimeout(100);
  await key('w:L').first().click(); await p.waitForTimeout(150);
  let w = await wiz();
  c.ok(w.on && /POLAR COORDINATES RADIUS PR/.test(w.ask) && /POLAR LINE LP/.test(w.path), 'P then L opens the polar line dialog (PR first)', JSON.stringify(w));
  await p.keyboard.type('30'); await p.keyboard.press('Enter');
  await p.keyboard.type('45'); await p.keyboard.press('Enter');
  await p.click('#sks .sk[data-a="wv:R0"]');
  await p.keyboard.type('MAX'); await p.keyboard.press('Enter');
  await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  c.ok(await line(6) === 'LP PR+30 PA+45 R0 FMAX', 'the block is stored as "LP PR+30 PA+45 R0 FMAX"', await line(6));
  const run = await p.evaluate(() => { const s = TNC_UI.state, bi = s.res.blocks.findIndex((b) => b.kind === 'LP'), mv = s.res.moves.filter((m) => m.block === bi).pop(); return { errors: s.res.errors.map((e) => e.msg), x: mv && mv.to.x, y: mv && mv.to.y }; });
  c.ok(run.errors.length === 0 && Math.abs(run.x - 21.2132034) < 1e-4 && Math.abs(run.y - 21.2132034) < 1e-4, 'the engine runs it to X+21.213 Y+21.213 (30 mm at 45 deg about the pole)', JSON.stringify(run));
  c.ok((await lit()) === false, 'after the block the key is off again');

  // P then C = the polar arc CP; P then CT = CTP (the dialogs open; DEL leaves them)
  await key('polar').first().click(); await key('w:C').first().click(); await p.waitForTimeout(150);
  w = await wiz(); c.ok(w.on && /POLAR ARC CP/.test(w.path), 'P then C opens the polar arc CP dialog', JSON.stringify(w));
  await p.click('#sks .sk[data-a="wcancel"]'); await p.waitForTimeout(100);
  await key('polar').first().click(); await key('w:CT').first().click(); await p.waitForTimeout(150);
  w = await wiz(); c.ok(w.on && /CTP/.test(w.path), 'P then CT opens the tangential polar arc CTP dialog', JSON.stringify(w));
  await p.click('#sks .sk[data-a="wcancel"]'); await p.waitForTimeout(100);
  c.ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await ctx.close();
} catch (e) {
  c.ok(false, 'the test ran to its end', e.message);
} finally {
  await browser.close();
}
process.exit(c.done());
