#!/usr/bin/env node
/* The single-file simulator (index.html from build.py), opened from disk with every network request refused:
 *   1. it runs with NO account (P3 0b, rule 3): no login, no account screen, a program runs to its end;
 *   2. hide the tool holder (P3 part 3): the view setting and the O key; while the program runs the holder is not drawn
 *      ('hide') or drawn as a thin outline ('outline'); stopped it is drawn; and a holder crash (engine code HOLDER,
 *      server/crates/tnc-core/src/sim.rs) still fires and stops the machine while the holder is hidden.
 *
 *   python build.py && node tests/e2e/holder.mjs        (KIT_SHOTS=<folder> puts the pictures there; else artifacts/holder)
 */
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checks, launch, ROOT, shots } from './lib.mjs';

const SIM = pathToFileURL(join(ROOT, 'index.html')).href;
const OUT = process.env.KIT_SHOTS || shots('holder');
mkdirSync(OUT, { recursive: true });
const c = checks('Single file with no account; hide the tool holder');
const { browser } = await launch();

/* T5 with L = 40: a 30 mm plunge brings the holder's collet nose into the part (the engine answers HOLDER). */
const TOOLS = [{ t: 5, name: 'MILL_D10', l: 40, r: 5 }];
const CRASH = 'BEGIN PGM HOLD MM\nBLK FORM 0.1 Z X+0 Y+0 Z-40\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 5 Z S3000\nL Z+50 R0 FMAX M3\nL X+50 Y+40 R0 FMAX\nL Z+5 R0 FMAX\nL Z-30 R0 F300\nL Z+50 R0 FMAX M2\nEND PGM HOLD MM';
const SAFE = 'BEGIN PGM SAFE MM\nBLK FORM 0.1 Z X+0 Y+0 Z-40\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 5 Z S3000\nL Z+50 R0 FMAX M3\nL X+10 Y+40 R0 FMAX\nL Z+2 R0 FMAX\nL Z-2 R0 F300\nL X+90 R0 F800\nL Z+50 R0 FMAX M2\nEND PGM SAFE MM';

async function open(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.w ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const net = [];
  await ctx.route(/^https?:/, (r) => { net.push(r.request().url()); return r.abort(); }); // offline: nothing leaves the page
  if (o.holder) await ctx.addInitScript((h) => {
    const s = JSON.parse(localStorage.getItem('tnc.settings.v1') || '{"v":1}');
    localStorage.setItem('tnc.settings.v1', JSON.stringify({ ...s, setup: 1, lang: 'en', holder: h }));
  }, o.holder);
  else await ctx.addInitScript(() => localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, setup: 1, lang: 'en' })));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SIM);
  await page.waitForFunction(() => window.TNC_UI && window.TNC_UI.state && window.TNC_UI.state.res, null, { timeout: 60000 });
  await page.evaluate((tools) => {
    window.__holder = null;
    TNC_UI.on('tool', (e) => { window.__holder = e.holder; });
    TNC_UI.tools.set(tools);
  }, TOOLS);
  return { ctx, page, errors, net };
}

const holderNow = (page) => page.evaluate(() => {
  const h = window.__holder;
  let outline = 0, outlineOn = 0;
  h?.traverse((o) => { if (o.name === 'holder-outline') { outline++; if (o.visible) outlineOn++; } });
  return { has: !!h, visible: !!h?.visible, outline, outlineOn, state: h?.userData.tncHolderState, running: TNC_UI.state.running, t: TNC_UI.state.t };
});

try {
  /* ---- 1. the offline file runs with no account ---- */
  let r = await open();
  await r.page.evaluate((p) => TNC_UI.open('SAFE', p, {}), SAFE);
  await r.page.waitForTimeout(300);
  await r.page.evaluate(() => { TNC_UI.state.speed = 64; TNC_UI.exec('start'); });
  await r.page.waitForFunction(() => !TNC_UI.state.running && TNC_UI.state.t > 0, null, { timeout: 30000 }).catch(() => {});
  const run = await r.page.evaluate(() => ({ t: TNC_UI.state.t, total: TNC_UI.state.total, state: document.getElementById('run-state').textContent,
    crash: TNC_UI.state.events.filter((e) => e.sev === 'crash').length,
    account: document.querySelectorAll('[class*="gc-account"], gc-account-login, gc-account-register').length,
    loginWords: /\b(log in|sign in|logga in|create (a )?free account)\b/i.test(document.body.innerText) }));
  c.ok(run.total > 0 && run.t >= run.total - 1e-6 && run.crash === 0, 'offline file: a program runs to its end with no account and no login', JSON.stringify(run));
  c.ok(run.account === 0 && !run.loginWords, 'offline file: no account screen and no login words anywhere', JSON.stringify(run));
  c.ok(r.errors.length === 0, 'offline file: no page errors', r.errors.slice(0, 3).join(' | '));
  await r.ctx.close();

  /* ---- 2a. hidden: not drawn while running; the holder crash still fires and stops the machine ---- */
  for (const w of [1440, 390]) {
    r = await open({ holder: 'hide', w });
    await r.page.evaluate((p) => TNC_UI.open('HOLD', p, {}), CRASH);
    await r.page.waitForTimeout(300);
    const ev = await r.page.evaluate(() => TNC_UI.state.events.map((e) => e.code + ':' + e.sev));
    c.ok(ev.includes('HOLDER:crash'), `[${w}] the check finds the holder crash with the holder hidden`, ev.join(' '));
    const still = await holderNow(r.page);
    c.ok(still.has && still.visible && !still.running, `[${w}] stopped: the holder is drawn (setting hide)`, JSON.stringify(still));
    if (w === 1440) await r.page.screenshot({ path: join(OUT, `holder-shown-stopped-${w}.png`) });
    await r.page.evaluate(() => { TNC_UI.state.speed = 1; TNC_UI.exec('start'); });
    await r.page.waitForFunction(() => TNC_UI.state.running && TNC_UI.state.t > 0.2, null, { timeout: 15000 }).catch(() => {});
    await r.page.waitForTimeout(150);
    const mid = await holderNow(r.page);
    c.ok(mid.running && !mid.visible && mid.state === 'none', `[${w}] running: the holder is not drawn`, JSON.stringify(mid));
    await r.page.screenshot({ path: join(OUT, `holder-hidden-running-${w}.png`) });
    await r.page.evaluate(() => { TNC_UI.state.speed = 16; });
    await r.page.waitForFunction(() => !TNC_UI.state.running, null, { timeout: 30000 }).catch(() => {});
    await r.page.waitForTimeout(200);
    const end = await r.page.evaluate(() => ({ state: document.getElementById('run-state').textContent,
      alarm: document.getElementById('alarm').hidden ? '' : document.getElementById('alarm').textContent, t: TNC_UI.state.t, total: TNC_UI.state.total }));
    c.ok(/CRASH/.test(end.state) && /HOLDER/.test(end.alarm) && end.t < end.total, `[${w}] the holder crash fires while hidden: CRASH, the holder alarm, the run stops at it`, JSON.stringify(end));
    if (w === 1440) await r.page.screenshot({ path: join(OUT, `holder-hidden-crash-${w}.png`) });
    const after = await holderNow(r.page);
    c.ok(after.visible && after.state === 'solid', `[${w}] stopped at the crash: the holder is drawn again`, JSON.stringify(after));
    c.ok(r.errors.length === 0, `[${w}] no page errors`, r.errors.slice(0, 3).join(' | '));
    await r.ctx.close();
  }

  /* ---- 2b. outline while running; shown means shown ---- */
  for (const w of [1440, 390]) {
    r = await open({ holder: 'outline', w });
    await r.page.evaluate((p) => TNC_UI.open('SAFE', p, {}), SAFE);
    await r.page.waitForTimeout(300);
    await r.page.evaluate(() => { TNC_UI.state.speed = 1; TNC_UI.exec('start'); });
    await r.page.waitForFunction(() => TNC_UI.state.running && TNC_UI.state.t > 0.2, null, { timeout: 15000 }).catch(() => {});
    await r.page.waitForTimeout(150);
    const o = await holderNow(r.page);
    c.ok(o.running && o.visible && o.state === 'outline' && o.outline > 0 && o.outlineOn === o.outline, `[${w}] outline: running, the holder is a thin outline`, JSON.stringify(o));
    await r.page.screenshot({ path: join(OUT, `holder-outline-running-${w}.png`) });
    await r.ctx.close();

    r = await open({ holder: 'show', w });
    await r.page.evaluate((p) => TNC_UI.open('SAFE', p, {}), SAFE);
    await r.page.waitForTimeout(300);
    await r.page.evaluate(() => { TNC_UI.state.speed = 1; TNC_UI.exec('start'); });
    await r.page.waitForFunction(() => TNC_UI.state.running && TNC_UI.state.t > 0.2, null, { timeout: 15000 }).catch(() => {});
    await r.page.waitForTimeout(150);
    const s = await holderNow(r.page);
    c.ok(s.running && s.visible && s.state === 'solid', `[${w}] shown (default): running, the holder is drawn`, JSON.stringify(s));
    await r.page.screenshot({ path: join(OUT, `holder-shown-running-${w}.png`) });
    await r.ctx.close();
  }

  /* ---- 3. the O key cycles; the settings panel has the switch ---- */
  r = await open();
  await r.page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await r.page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  const seq = [];
  for (let i = 0; i < 3; i++) {
    await r.page.keyboard.press('o');
    seq.push(await r.page.evaluate(() => JSON.parse(localStorage.getItem('tnc.settings.v1')).holder));
  }
  c.ok(seq.join(',') === 'hide,outline,show', 'the O key cycles hidden, outline, shown and keeps it in the settings', seq.join(','));
  await r.page.keyboard.press(',');
  await r.page.waitForTimeout(300);
  const tab = r.page.locator('#set-tabs [data-tab="look"]');
  if (await tab.count()) await tab.click();
  await r.page.waitForTimeout(200);
  const radios = await r.page.locator('[data-set="holder"] [role="radio"]').count();
  c.ok(radios === 3, 'settings, Look: the tool holder switch has three choices', String(radios));
  if (radios === 3) {
    await r.page.locator('[data-set="holder"] [data-v="hide"]').click();
    c.ok(await r.page.evaluate(() => JSON.parse(localStorage.getItem('tnc.settings.v1')).holder === 'hide'), 'settings: choosing Hidden is stored');
    await r.page.screenshot({ path: join(OUT, 'holder-setting-1440.png') });
  }
  c.ok(r.errors.length === 0, 'key and settings: no page errors', r.errors.slice(0, 3).join(' | '));
  await r.ctx.close();
} finally {
  await browser.close();
}
process.exit(c.done());
