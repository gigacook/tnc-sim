#!/usr/bin/env node
/* Run control as the operator does it, on the one offline file (paid plan, no server):
 *   node tests/ui/run-control.mjs           after python3 build.py
 * In his order: import the tool table, import the program, FULL-RUN at MAX, RESET, SINGLE-BLOCK, block skip, reload.
 *  1. HEXKEY24 (an outside contour round a 28 mm blank) reaches PROGRAM END: a vice that is only a guess never stops it.
 *     Vice Auto / On / Off: a radio group with the keyboard, stored, the old on / off switch carried over
 *  2. RESET from every state (ended, running, held, scrubbed, mid block, crashed) puts everything back at the start
 *  3. SINGLE-BLOCK: every NC START runs the highlighted block, through repeats, jumps and subprograms: position, clock
 *     and slider after each step are the engine's own moves, in its own execution order (contour cycle and free tier too)
 *  4. the fitted views keep a small part readable under a long tool, no label on it
 *  5. block skip (manual 280 476-xx, p. 415): key, soft key, listing, status, which blocks run, kept over a reload
 *  6. the Q line and the count in CALL LBL n REP x/y against the engine's lists: single block, slider, run, RESET, PROGRAM
 *     END, nested loops, seventy parameters, block skip; Chromium and WebKit
 *  7. a job is judged on the program as it runs on the screen, block skip included
 * On 426 and 430, 1440 px and 390 px. TNC_SHOTS=<folder> saves the pictures; TNC_UI_ONLY=run,vice,samples,free,skip,q,job
 * runs only those sections (development); unset = everything. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { webkit } from 'playwright';
import { offlineSim, ROOT } from '../e2e/lib.mjs';

const { ok, context, open, shot, finish } = await offlineSim('run control');
const section = (n) => !process.env.TNC_UI_ONLY || process.env.TNC_UI_ONLY.split(',').includes(n);
const FX = (f) => join(ROOT, 'tests', 'fx-shop', f);

async function sim({ width = 1440, height = 900, machine = '426', tier = 'paid', settings = {}, prefs = null, browser = null } = {}) {
  const ctx = browser ? await browser.newContext({ viewport: { width, height }, isMobile: width <= 900, hasTouch: width <= 900, deviceScaleFactor: 1, reducedMotion: 'reduce' }) : await context({ width, height });
  await ctx.addInitScript((settings) => {
    try { if (!localStorage.getItem('tnc.settings.v1')) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1, quality: 'low', ...settings })); } catch {}
  }, settings);
  if (prefs) await ctx.addInitScript((p) => Object.defineProperty(document, 'cookie', { configurable: true, get: () => 'tnc426_prefs=' + encodeURIComponent(JSON.stringify(p)), set: () => {} }), prefs);
  ctx.on('page', (p) => p.on('filechooser', () => {}));   // interception on from the start: the first Ctrl+O must not race it
  const { page, errors } = await open(ctx);
  const plan = () => page.evaluate((t) => TNC_TIER.set(t), tier); await plan(); page.on('load', () => plan().catch(() => {}));
  if (machine !== '426') await page.evaluate((m) => TNC_UI.setMachine(m), machine);
  return { ctx, page, errors };
}
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function upload(page, file) {
  let fc = null;                                     // a busy PC can miss the first key press while the page is still being built
  for (let i = 0; i < 3 && !fc; i++) { const got = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null); await page.keyboard.press('Control+o'); fc = await got; }
  await fc.setFiles(FX(file));
  if (/\.H$/.test(file)) await until(page, (n) => TNC_UI.state.pgm === n, file); else await page.waitForTimeout(500);
}
const frames = (page, n = 3) => page.evaluate(async (n) => { for (; n; n--) await new Promise((r) => requestAnimationFrame(r)); }, n);
const view = (page) => page.evaluate(() => { const S = TNC_UI.state, st = S.res.stock, $ = (i) => document.getElementById(i); let cut = 0;
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) if (TNC_UI.surfaceAt(st.x0 + (st.x1 - st.x0) * i / 20, st.y0 + (st.y1 - st.y0) * j / 20) < st.z1 - 1e-6) cut++;
  const cur = [...document.querySelectorAll('#plist .blk')].map((e, i) => (e.classList.contains('cur') ? i : -1)).filter((i) => i >= 0);
  return { state: $('run-state').textContent, t: S.t, k: S.k, cur, cut, total: S.total, running: S.running, scrub: +$('scrub').value, alarm: $('alarm').hidden ? '' : $('alarm').textContent,
    pos: [S.pos.x, S.pos.y, S.pos.z], dro: $('dro').textContent.replace(/\s+/g, ' '),
    crash: S.events.filter((e) => e.sev === 'crash').map((e) => e.code), notes: S.events.filter((e) => e.sev === 'info').map((e) => e.code) }; });
/* what the engine says, worked out here from its result alone: after step k of `exec` the machine stands at the end of the
   last move of the steps up to k. A move's step is the next one, from the last move's on, that runs the move's block. */
const plan = (page) => page.evaluate(() => { const { res, segs } = TNC_UI.state, E = res.exec, end = E.map(() => null); let k = 0;
  for (const s of segs) { let q = k; while (q < E.length && E[q] !== s.block) q++; if (q < E.length) k = q; end[k] = { t: s.t1, pos: [s.b.x, s.b.y, s.b.z] }; }
  let at = { t: 0, pos: [segs[0].a.x, segs[0].a.y, segs[0].a.z] };
  return E.map((b, i) => { at = end[i] || at; return { b, moves: !!end[i], ...at }; }); });
/* NC START n times; every step checked against the plan. Returns what was wrong */
async function steps(page, P, from, n) {
  const bad = [];
  for (let k = from; k < Math.min(P.length, from + n) && bad.length < 4; k++) {
    const before = await page.evaluate(() => TNC_UI.state.cursor);
    if (before !== P[k].b) { bad.push(`step ${k}: line ${before} highlighted, line ${P[k].b} runs`); break; }
    await page.keyboard.press('Space'); await frames(page, 1);
    const v = await view(page), want = P[k];
    if (Math.abs(v.t - want.t) > 1e-3) bad.push(`step ${k} line ${want.b}: clock ${v.t.toFixed(3)}, engine ${want.t.toFixed(3)}`);
    if (v.pos.some((x, i) => Math.abs(x - want.pos[i]) > 2e-3)) bad.push(`step ${k} line ${want.b}: at ${v.pos.map((x) => x.toFixed(3))}, engine ${want.pos.map((x) => x.toFixed(3))}`);
    const dro = await until(page, (w) => { const d = document.getElementById('dro').textContent.replace(/\s+/g, ''); return ['X', 'Y', 'Z'].every((a, i) => { const m = d.match(new RegExp(a + '(-?[\\d.]+)')); return m && Math.abs(m[1] - w[i]) < 2e-3; }); }, want.pos, 8000);
    if (!dro) bad.push(`step ${k} line ${want.b}: display ${(await view(page)).dro}`);
    if (Math.abs(v.scrub - Math.round(want.t / v.total * 1000)) > 1) bad.push(`step ${k}: slider ${v.scrub}`);
  }
  return bad;
}
/* RESET done: the start state, nothing left over */
async function atStart(page, start, what) {
  await page.keyboard.press('r'); await page.waitForTimeout(350); const v = await view(page);
  ok(v.t === 0 && v.k === 0 && !v.running && v.scrub === 0 && v.cur.join() === '0' && v.state === 'READY' && !v.alarm && v.cut === 0 && v.dro === start.dro && v.pos.join() === start.pos.join(),
    `RESET ${what}: time 0, whole blank, tool and display at the start, block 0, READY`, JSON.stringify(v));
}

if (section('run')) for (const [machine, width, height] of [['426', 1440, 900], ['430', 1440, 900], ['426', 390, 844], ['430', 390, 844]]) {
  const phone = width < 900, full = machine === '426' && !phone;
  console.log(`\nTNC ${machine}, ${width} px`);
  const { ctx, page, errors } = await sim({ width, height, machine });
  await upload(page, 'shop-tools.t'); await upload(page, 'HEXKEY24.H'); await frames(page);
  const start = await view(page);

  /* 4. the picture */
  for (const [a, name] of [['v3', '3-D VIEW'], ['vt', 'PLAN VIEW'], ['vf', 'FRONT'], ['vs', 'SIDE']]) {
    await page.evaluate((a) => [...document.querySelectorAll(`.sk[data-a="${a}"]`)].find((e) => e.offsetParent).click(), a); await frames(page, 4);
    const g = await page.evaluate(() => { const f = TNC_UI.framing(), v = f.view, b = f.blank, c = document.getElementById('gl').getBoundingClientRect(), U = TNC_UI;
      const p = U.state.pos, q = new U.THREE.Vector3(p.x, p.y, p.z).project(U.camera), tip = { x: c.left + (q.x + 1) / 2 * c.width, y: c.top + (1 - q.y) / 2 * c.height };
      const labels = [...document.querySelectorAll('.vlab,.tnc-callouts > div')].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect(), on: !e.hidden })).filter((l) => l.on && l.r.width && l.r.left > -999);
      const hit = (r, s) => r.left < s.x1 - 1 && r.right > s.x0 + 1 && r.top < s.y1 - 1 && r.bottom > s.y0 + 1, box = (r) => ({ x0: r.left, x1: r.right, y0: r.top, y1: r.bottom });
      return { share: Math.max((b.x1 - b.x0) / (v.x1 - v.x0), (b.y1 - b.y0) / (v.y1 - v.y0)), inside: b.x0 >= v.x0 && b.x1 <= v.x1 && b.y0 >= v.y0 && b.y1 <= v.y1,
        tip: tip.x > v.x0 && tip.x < v.x1 && tip.y > v.y0 && tip.y < v.y1, onPart: labels.filter((l) => hit(l.r, b)).map((l) => l.t),
        piled: labels.flatMap((l, i) => labels.slice(i + 1).filter((m) => hit(l.r, box(m.r))).map((m) => l.t + ' / ' + m.t)) }; });
    ok(g.inside && g.tip && g.share > 0.13, `${name}: the 28 mm blank is ${Math.round(g.share * 100)} % of the view, blank and tool tip in sight`, JSON.stringify(g));
    ok(!g.onPart.length && !g.piled.length, `${name}: no label on the part or on another label`, [...g.onPart, ...g.piled].join(', '));
    await shot(page, `run-${machine}-${width}-${a}.png`);
  }
  await page.evaluate(() => [...document.querySelectorAll('.sk[data-a="v3"]')].find((e) => e.offsetParent).click());

  /* 1. FULL-RUN at MAX */
  await page.keyboard.press('4'); await page.keyboard.press('9'); await page.keyboard.press('Space'); await page.waitForTimeout(400);
  let v = await view(page);
  ok(v.state === 'PROGRAM END' && Math.abs(v.t - v.total) < 1e-6 && !v.crash.length && !v.alarm && v.cut > 0, 'FULL-RUN at MAX reaches PROGRAM END without a crash', JSON.stringify(v));
  ok(v.notes.filter((c) => c === 'VICE_AUTO').length === 1, 'one note says the part is shown on the fixture plate, without the vice', v.notes.join());
  await shot(page, `run-${machine}-${width}-end.png`);

  /* 2. RESET */
  await atStart(page, start, 'after PROGRAM END');
  await page.keyboard.press('7'); await page.keyboard.press('Space'); await page.waitForTimeout(700); v = await view(page);
  ok(v.running && v.t > 0, 'FULL-RUN at 16x runs', JSON.stringify(v));
  await atStart(page, start, 'while running');
  await page.keyboard.press('Space'); await page.waitForTimeout(500); await page.keyboard.press('3'); await until(page, () => !TNC_UI.state.running); v = await view(page);
  ok(v.t > 0 && (await plan(page)).some((s) => Math.abs(s.t - v.t) < 1e-3) && v.state === 'SINGLE BLOCK', 'SINGLE-BLOCK chosen during a run stops it at the end of the current block (manual p. 409)', JSON.stringify(v));
  await page.keyboard.press('4'); await atStart(page, start, 'after that');
  await page.keyboard.press('Space'); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(100); v = await view(page);
  ok(/HOLD/.test(v.state) && v.t > 0, 'NC STOP holds the run', v.state);
  await atStart(page, start, 'from feed hold');
  await page.evaluate(() => { const s = document.getElementById('scrub'); s.value = 700; s.dispatchEvent(new Event('input', { bubbles: true })); }); await frames(page); v = await view(page);
  ok(v.t > 0 && v.cur[0] === await page.evaluate(() => TNC_UI.state.seg.block), 'the slider moves the machine and the highlight', JSON.stringify(v));
  await atStart(page, start, 'after the slider');

  /* 3. SINGLE-BLOCK: two passes and more of the repeated contour, every pass once */
  const P = await plan(page), n = full ? P.length : 90, seen = P.slice(0, n).filter((s) => s.b === P.find((x, i) => i > 20 && x.moves && P.filter((y) => y.b === x.b).length > 40).b).length;
  await page.keyboard.press('3'); const bad = await steps(page, P, 0, n);
  ok(!bad.length && seen >= 12, `SINGLE-BLOCK, ${n} times NC START: each runs the highlighted block, as the engine moves (the repeated block ${seen} times)`, bad.join(' | '));
  v = await view(page);
  if (full) ok(v.state === 'PROGRAM END' && Math.abs(v.t - v.total) < 1e-6, 'the last NC START ends the program', v.state);
  else await atStart(page, start, 'between two blocks');
  if (full) await atStart(page, start, 'after the last block');
  ok(!errors.length, 'no page errors', errors.join(' | '));
  await ctx.close();
}

/* 1. the vice control, and a real crash with the vice switched on by hand */
if (section('vice')) {
  console.log('\nVice: Auto, On, Off');
  const { ctx, page, errors } = await sim();
  await upload(page, 'shop-tools.t'); await upload(page, 'HEXKEY24.H'); await frames(page); const start = await view(page);
  const settings = () => page.evaluate(() => { document.getElementById('b-gear').click(); document.getElementById('set-t-mach').click(); }), shut = () => page.evaluate(() => { document.querySelector('#m-set [data-close]').click(); document.activeElement?.blur(); });
  await settings();
  const group = () => page.evaluate(() => { const g = document.querySelector('#set-body [data-set=vice]'); return { name: g.getAttribute('aria-label'),
    on: [...g.querySelectorAll('[role=radio]')].map((b) => b.textContent.trim() + (b.getAttribute('aria-checked') === 'true' ? '*' : '')).join(' '), focus: g.contains(document.activeElement),
    stored: JSON.parse(localStorage.getItem('tnc.settings.v1')).vice }; });
  let g = await group(); ok(g.name === 'Vice' && /Auto\*/.test(g.on), 'a labelled radio group, Auto chosen', JSON.stringify(g));
  await page.focus('#set-body [data-set=vice] [aria-checked=true]'); await page.keyboard.press('ArrowRight'); await frames(page); g = await group();
  ok(/On\*/.test(g.on) && g.focus && g.stored === 'on', 'arrow right: On, focus kept on the checked choice, stored', JSON.stringify(g));
  await shut();
  await page.keyboard.press('4'); await page.keyboard.press('9'); await page.keyboard.press('Space'); await page.waitForTimeout(300); let v = await view(page);
  ok(/CRASH/.test(v.state) && v.alarm && v.crash.some((c) => /^VICE_/.test(c)) && v.cur[0] > 0, 'On: the contour round the part crashes into the jaws, with its block highlighted', JSON.stringify(v));
  await atStart(page, start, 'after a crash');
  const P = await plan(page); await page.keyboard.press('3');
  let hits = 0, k = 0; for (let i = 0; i < 90 && k < 40; i++) { await page.keyboard.press('Space'); v = await view(page); if (/CRASH/.test(v.state)) hits++; else { if (Math.abs(v.t - P[k].t) > 1e-3) break; k++; } }
  ok(hits > 0 && k === 40, `SINGLE-BLOCK goes on after a crash: NC START runs the rest of the block, then the next (${hits} crashes in 40 blocks)`, JSON.stringify({ hits, k, t: v.t, state: v.state }));
  await atStart(page, start, 'after a crash in SINGLE-BLOCK');
  await settings(); await page.focus('#set-body [data-set=vice] [aria-checked=true]'); await page.keyboard.press('ArrowRight'); await frames(page); v = await view(page); g = await group(); await shut();
  ok(/Off\*/.test(g.on) && !v.crash.length && !v.notes.includes('VICE_AUTO'), 'Off: no vice, no vice check, no note', JSON.stringify(g));
  await page.reload({ timeout: 120000 }); await until(page, () => document.querySelectorAll('#plist .blk').length > 5); g = await group();
  ok(/Off\*/.test(g.on), 'the choice is kept over a reload', g.on);
  /* every program that comes with the simulator stays clear of the vice: Auto keeps it, and nothing crashes */
  await page.evaluate(() => TNC_SETTINGS.set('vice', 'auto'));
  const own = await page.evaluate(() => { const S = TNC_UI.state, out = []; for (const n of Object.keys(S.pgms[S.machine])) { if (n === 'HEXKEY24.H') continue; TNC_UI.open(n, S.pgms[S.machine][n]); if (!TNC_STOCK.VICE.on || S.events.some((e) => e.code === 'VICE_AUTO')) out.push(n); } return out; });
  ok(!own.length, 'the built-in programs keep the vice in Auto', own.join());
  ok(!errors.length, 'no page errors', errors.join(' | ')); await ctx.close();
  for (const [was, want] of [[true, 'auto'], [false, 'off']]) {
    const o = await sim({ prefs: { vice: was } }); const got = await o.page.evaluate(() => TNC_SETTINGS.get('vice'));
    ok(got === want, `the old vice switch ${was ? 'on' : 'off'} becomes ${want}`, got); await o.ctx.close();
  }
}

/* 3. the same for every program at hand: only the highlighted block moves, the clock never goes back, the last step ends it.
   A contour cycle's CYCL CALL is one block, the contour's own lines are none. In the page (no key presses): a step is done when it returns */
if (section('samples')) {
  console.log('\nSINGLE-BLOCK, every sample program');
  const texts = {}; for (const d of [['examples', 'showcase'], ['tests', 'ui', 'fx'], ['tests', 'fx-shop']]) for (const f of readdirSync(join(ROOT, ...d))) if (/\.h$/i.test(f)) texts[f.toUpperCase()] = readFileSync(join(ROOT, ...d, f), 'latin1');
  for (const machine of ['426', '430']) {
    const { ctx, page, errors } = await sim({ machine }); await upload(page, 'shop-tools.t');
    const r = await page.evaluate(async (texts) => { const S = TNC_UI.state, all = { ...S.pgms[S.machine], ...texts }, bad = []; if (S.machine === '430') for (const n of Object.keys(all)) if (!/ROUNDED|ISLAND|SWIVEL|5511|MULTI|SLPOCKET|HEXKEY|TWOPART|HOLES/.test(n)) delete all[n]; let n = 0, steps = 0;
      const step = (name) => { TNC_UI.open(name, all[name]); if (!S.segs.length) return ''; n++; document.querySelector('.mode[data-m=single]').click(); TNC_UI.exec('reset');
        for (let i = 0; i < 20000; i++) { const line = S.cursor, t0 = S.t; TNC_UI.exec('step'); steps++;
          if (S.t < t0 - 1e-9) return `clock back on line ${line}`;
          const moved = S.segs.find((s) => s.t1 > t0 + 1e-9 && s.t0 < S.t - 1e-9 && s.block !== line); if (moved) return `line ${line} highlighted, line ${moved.block} moved`;
          if (S.k >= S.res.exec.length) return Math.abs(S.t - S.total) < 1e-6 ? '' : `ended at ${S.t} of ${S.total}`; }
        return 'no end'; };
      for (const name of Object.keys(all)) { const why = step(name); if (why) bad.push(name + ': ' + why); await new Promise((r) => setTimeout(r)); }
      return { bad, n, steps }; }, texts);
    ok(r.n > (machine === '426' ? 20 : 7) && !r.bad.length, `TNC ${machine}: ${r.n} programs, ${r.steps} steps: only the highlighted block moves, to PROGRAM END`, r.bad.join(' | '));
    ok(!errors.length, 'no page errors', errors.slice(0, 3).join(' | ')); await ctx.close();
  }
}

/* 3. free tier: the block runs in real time and stops at its end */
if (section('free')) {
  const { ctx, page } = await sim({ tier: 'free' });
  await page.evaluate((t) => TNC_UI.open('FREE.H', t), '0 BEGIN PGM FREE MM\n1 BLK FORM 0.1 Z X+0 Y+0 Z-10\n2 BLK FORM 0.2 X+40 Y+40 Z+0\n3 L X+10 Y+10 Z+5 R0 FMAX\n4 L X+20 R0 F1000\n5 Q1 = 3\n6 L Y+20 R0 F1000\n7 END PGM FREE MM\n');
  await page.keyboard.press('3'); const P = await plan(page), bad = [];
  for (let k = 0; k < P.length; k++) { await page.keyboard.press('Space'); await until(page, () => !TNC_UI.state.running, null, 8000); const v = await view(page);
    if (Math.abs(v.t - P[k].t) > 1e-3 || v.cur[0] !== (k + 1 < P.length ? P[k + 1].b : v.cur[0])) bad.push(`step ${k}: t ${v.t.toFixed(3)} / ${P[k].t.toFixed(3)}, line ${v.cur}`); }
  ok(!bad.length && /PROGRAM END/.test((await view(page)).state), 'free tier: each NC START runs one block in real time, to PROGRAM END', bad.join(' | '));
  await page.keyboard.press('r'); await frames(page, 8); const start = await view(page);
  await page.evaluate(() => { const go = () => { if (TNC_UI.state.cursor === 4) return; TNC_UI.exec('step'); requestAnimationFrame(() => requestAnimationFrame(go)); }; go(); }); await until(page, () => TNC_UI.state.cursor === 4 && !TNC_UI.state.running);
  await page.keyboard.press('Space'); await until(page, () => TNC_UI.state.running && TNC_UI.state.seg.block === 4); const mid = await view(page);
  ok(mid.running && mid.t > 0, 'free tier: in the middle of a block', JSON.stringify(mid)); await atStart(page, start, 'in the middle of a single block');
  await ctx.close();
}

/* 5. block skip */
if (section('skip')) for (const [width, height] of [[1440, 900], [390, 844]]) {
  console.log(`\nBlock skip, ${width} px`);
  const { ctx, page, errors } = await sim({ width, height });
  const load = async () => { await upload(page, 'TWOPART.H'); if (width < 900) { await page.click('#mt-pgm'); await page.evaluate(() => document.activeElement.blur()); } await frames(page); };   // a phone shows one pane: the listing. Space must not press its tab again
  await upload(page, 'shop-tools.t'); await load();
  const read = () => page.evaluate(() => { const S = TNC_UI.state, B = S.res.blocks, ran = new Set(S.res.exec), rows = [...document.querySelectorAll('#plist .blk')], key = [...document.querySelectorAll('.sk[data-a=skip]')].find((e) => e.offsetParent);
    const slash = B.map((b, i) => (/^\s*\//.test(b.raw) ? i : -1)).filter((i) => i >= 0);
    return { key: key ? key.textContent.replace(/\s+/g, ' ') + ' ' + key.getAttribute('aria-pressed') : null, slash: slash.length, ran: slash.filter((i) => ran.has(i)).length, others: B.filter((_, i) => !ran.has(i)).length,
      dim: slash.filter((i) => rows[i].classList.contains('leftout')).length, dimAll: rows.filter((r) => r.classList.contains('leftout')).length, wrong: rows.filter((r, i) => r.classList.contains('leftout') && ran.has(i)).length, t: S.t, cur: S.cursor, sr: rows.filter((r) => /\(skipped\)/.test(r.textContent)).length,
      shown: rows.length > 1 && slash.every((i) => { const a = rows[i].getBoundingClientRect(), b = rows[i - 1].getBoundingClientRect(); return a.height > 8 && a.top >= b.bottom - 2; }),
      sb: document.getElementById('sb-skip')?.textContent, ovl: document.getElementById('ovl-r').textContent, live: document.getElementById('sr-live').textContent, toast: document.getElementById('toast').textContent, focus: document.activeElement?.dataset?.a }; });
  const look = async () => { await page.waitForTimeout(450); return read(); };   // a change is spoken 350 ms and a frame after it
  let s = await look();
  ok(s.slash === 7 && s.ran === 7 && s.dimAll === 0 && /OFF.* false$/.test(s.key || ''), 'OFF at first: the blocks marked "/" run, the soft key says OFF', JSON.stringify(s));
  if (width > 900) for (const [m, name] of [['2', 'TEST'], ['3', 'SINGLE-BLOCK'], ['4', 'FULL-RUN']]) { await page.keyboard.press(m); ok((await look()).key !== null, `the soft key is in the ${name} row`); }
  // everything spoken from here on is kept: on a slow machine the checks' own message follows and replaces the text
  await page.evaluate(() => { const el = document.getElementById('sr-live'); window.__said = []; new MutationObserver(() => window.__said.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  await page.keyboard.press('/'); await page.waitForTimeout(350);
  await page.waitForFunction(() => /Block skip: ON/.test(document.getElementById('ovl-r').textContent), null, { timeout: 15000 }).catch(() => {});
  s = await look(); s.live = (await page.evaluate(() => window.__said.join(' | '))) + ' | ' + s.live;
  ok(s.ran === 0 && s.dim === 7 && s.shown && s.wrong === 0 && s.sr === s.dimAll && /ON.* true$/.test(s.key || ''), 'key "/": ON, the marked blocks do not run and are dimmed, also for a screen reader', JSON.stringify(s));
  ok(/Block skip: ON/.test(s.live) && /BLOCK SKIP: ON/i.test(s.toast) && (/Block skip: ON/.test(s.sb || '') && /Block skip: ON/.test(s.ovl)) && s.cur === 0 && s.t === 0, 'announced, in the status bar and in the view; the program is back at its start', JSON.stringify(s));
  await shot(page, `run-skip-${width}.png`);
  await page.keyboard.press('3'); const P = await plan(page), bad = await steps(page, P, 0, 45);
  ok(!bad.length, 'SINGLE-BLOCK steps over the skipped blocks', bad.join(' | ')); await page.keyboard.press('r');
  await page.reload({ timeout: 120000 }); await until(page, () => document.querySelectorAll('#plist .blk').length > 5); await page.keyboard.press('2');
  await load(); s = await look();
  ok(s.ran === 0 && s.dim === 7 && /ON/.test(s.key || ''), 'after a reload it is still ON (the manual: the most recently selected setting)', JSON.stringify(s));
  await page.evaluate(() => [...document.querySelectorAll('.sk[data-a=skip]')].find((e) => e.offsetParent).focus()); await page.keyboard.press('Enter'); await page.waitForTimeout(350); s = await look();
  ok(s.ran === 7 && s.dimAll === 0 && /OFF.* false$/.test(s.key || '') && s.focus === 'skip' && /Block skip: OFF/.test(s.live), 'the soft key switches it OFF again and keeps the focus', JSON.stringify(s));
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('NumpadDivide'); await page.waitForTimeout(200); s = await look();
  ok(s.ran === 0, 'the numeric keypad\'s divide key works too', s.key);
  const swedish = () => page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', code: 'Digit7', shiftKey: true, bubbles: true, cancelable: true })));
  await swedish(); s = await look(); const off = s.ran === 7; await swedish(); s = await look();
  ok(off && s.ran === 0, 'and Shift+7, where "/" is on a Swedish keyboard', s.key);
  await page.keyboard.press('1'); await page.keyboard.press('/'); await page.waitForTimeout(200); s = await look();
  ok(s.ran === 0 && /BLOCK SKIP WORKS IN/.test(s.toast), 'in PRG EDIT the key only says where it works', s.toast);
  ok(!errors.length, 'no page errors', errors.join(' | '));
  await ctx.close();
}
/* 6. the Q line and the REP count. What must be there is worked out from the engine's own lists (res.qlog, res.reps):
   the value of a Q after step k is its last row up to k; a CALL LBL n REP shows the repeats left, counted down by the jump back */
const counts = (page) => page.evaluate(() => { const S = TNC_UI.state, box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.top, r.bottom, r.height, r.width].map(Math.round); }, sc = document.getElementById('qscroll');
  const q = [...document.querySelectorAll('#qlist > div')].map((d) => { const v = d.querySelector('dd').cloneNode(true); for (const x of v.querySelectorAll('.sr-only')) x.remove(); return { q: +d.querySelector('dt').textContent.slice(1), v: v.textContent, name: d.querySelector('.qn')?.textContent.trim(), on: d.classList.contains('new'), sr: d.querySelector('dd').textContent, fits: d.scrollWidth <= d.clientWidth + 1 }; });
  return { q, k: S.k, running: S.running, t: S.t, seq: S.t > 0 && S.segs.length ? S.segs.find((s) => s.t1 >= S.t - 1e-9).seq : -1, bar: box('qbar'), gfx: box('gfx'), dock: innerWidth <= 900 ? document.getElementById('dock').getBoundingClientRect().top : innerHeight,
    tab: sc.getAttribute('tabindex'), more: sc.scrollHeight > sc.clientHeight + 1, wide: document.documentElement.scrollWidth > innerWidth, cursor: S.cursor, top: sc.scrollTop,
    reps: [...document.querySelectorAll('#plist .blk')].map((e, i) => [i, (e.textContent.match(/REP\s*(\S+)/) || [])[1], !!e.querySelector('.rep')]).filter((r) => r[1]) }; });
const engineList = (page) => page.evaluate(() => { const r = TNC_UI.state.res; return { qlog: r.qlog, reps: r.reps, exec: r.exec, raw: r.blocks.map((b) => b.raw) }; });
/* the Q line after step `at` (from = the first step of the part just done): what is wrong with it */
function qWrong(c, E, at, from) {
  const bad = [];
  for (const e of c.q) { const rows = E.qlog.filter((r) => r[1] === e.q && r[0] <= at), last = rows[rows.length - 1], n = Number(e.v.replace(',', '.'));
    if (!last ? e.v !== '--' : !(Math.abs(n - last[2]) <= 5.001e-5) || (e.v.split(/[.,]/)[1] || '').length > 4 || /e|-0$/.test(e.v)) bad.push(`Q${e.q} reads ${e.v}, engine ${last && last[2]}`);
    if (from != null && e.on !== !!(last && last[0] >= from && last[0] >= 0)) bad.push(`Q${e.q} ${e.on ? '' : 'not '}marked as changed`);
    if (e.on && !/changed/.test(e.sr)) bad.push(`Q${e.q}: the change is not said`);
    if (!e.fits) bad.push(`Q${e.q}: ${e.v} is cut off`); }
  return bad;
}
if (section('q')) {
  let wk = null; try { wk = await webkit.launch(); } catch (e) { console.log('  SKIPPED WebKit: ' + String(e.message).split('\n')[0]); }
  for (const [name, browser, width, height, machine] of [['Chromium', null, 1440, 900, '426'], ['Chromium', null, 390, 844, '430'], ...(wk ? [['WebKit', wk, 1440, 900, '430'], ['WebKit', wk, 390, 844, '426']] : [])]) {
    console.log(`\nQ line and REP count, ${name}, TNC ${machine}, ${width} px`);
    const { ctx, page, errors } = await sim({ width, height, machine, browser }), phone = width < 900, all = name === 'Chromium' && !phone;
    await upload(page, 'shop-tools.t'); await upload(page, 'HEXKEY24.H'); await frames(page, 8);
    const E = await engineList(page), CALL = E.reps[0][1], raw = () => page.evaluate((i) => document.querySelectorAll('#plist .blk')[i].querySelector('.bt').textContent, CALL), paint = () => page.evaluate(() => new Promise((done) => { const t0 = performance.now(), f = (t) => { if (t - t0 > 70) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));   // the displays repaint at most every 66 ms: wait for a frame that does, however slow the PC
    let c = await counts(page); const first = c;
    ok(c.q.map((e) => `${e.q} ${e.v} ${e.name}`).join() === '108 -- tool radius,109 -1 tool axis,114 -- tool length,1 -- undefined' && c.q.filter((e) => e.v === '--').every((e) => /not assigned/.test(e.sr)), 'at the start: the tool\'s Q108, Q109 and Q114 with their names, then the program\'s Q1; no tool yet', JSON.stringify(c.q));
    ok(await raw() === E.raw[CALL] && !c.reps[0][2], 'and CALL LBL ... REP as it is programmed', JSON.stringify(c.reps));
    ok(c.bar[0] >= 0 && c.bar[1] <= c.gfx[0] + 1 && c.gfx[1] <= c.dock + 1 && !c.wide, 'the line is in sight above the view, the whole view above the soft keys', JSON.stringify([c.bar, c.gfx, c.dock]));

    /* single block: after every step */
    await page.keyboard.press('3'); await frames(page); const bad = [], seen = [], n = all ? E.exec.length : 60; let dr = 0;
    for (let k = 0; k < n && bad.length < 4; k++) { await page.keyboard.press('Space'); await until(page, (k) => TNC_UI.state.k === k, k + 1, 5000); await paint(); c = await counts(page);
      bad.push(...qWrong(c, E, k, k).map((w) => `step ${k}: ${w}`));
      if (/^TOOL CALL.*DR\+Q1/.test(E.raw[E.exec[k]].replace(/^\d+\s+/, ''))) { dr++; if (Math.abs(+c.q[0].v - 5 - +c.q[3].v) > 1e-4) bad.push(`step ${k}: Q108 ${c.q[0].v} with DR ${c.q[3].v}`); }
      const next = E.reps.find((r) => r[0] === k + 1); if (next && c.reps[0][1] !== `${next[3]}/${next[2]}`) bad.push(`step ${k}: at the call it reads ${c.reps[0][1]}, engine ${next[3]}/${next[2]}`);
      if (seen[seen.length - 1] !== c.reps[0][1]) seen.push(c.reps[0][1]);
      if (c.bar[2] !== first.bar[2] || c.gfx[2] !== first.gfx[2]) bad.push(`step ${k}: the layout moved`); }
    ok(c.q.slice(0, 3).map((e) => `${e.q} ${e.name}`).join() === '108 tool radius,109 tool axis Z,114 tool length' && dr > 1 && c.q[1].v === '2' && +c.q[2].v > 0, `the tool that is in: axis Z, length, and the radius as R 5 + DR+Q1 at each of ${dr} tool calls`, JSON.stringify(c.q));
    ok(!bad.length, `SINGLE-BLOCK, ${n} steps: the Q line is the engine's list after each one, the changed ones marked, nothing moves`, bad.join(' | '));
    ok(seen.slice(0, 7).join(' ') === '5/5 5/4 5/3 5/2 5/1 5/0 5/5', 'REP counts 5/5 5/4 5/3 5/2 5/1 5/0, and from 5/5 again on the next pass', seen.join(' '));
    const said = await page.evaluate(async () => { const S = TNC_UI.state, B = S.res.reps[0], live = document.getElementById('sr-live'), out = []; TNC_UI.exec('reset');
      while (S.k < B[0]) { TNC_UI.exec('step'); } await new Promise((r) => setTimeout(r, 500)); TNC_UI.exec('step'); await new Promise((r) => setTimeout(r, 600)); out.push(live.textContent); return out.join(); });
    ok(/^30 CALL LBL 101 REP 5\/4$/.test(said), 'a screen reader hears the block that ran, with its count', said);
    if (phone) { await page.click('#mt-pgm'); await page.evaluate(() => document.activeElement.blur()); await frames(page); }
    if (phone) ok(await page.evaluate(() => { const r = document.querySelector('#plist .blk.cur').getBoundingClientRect(); return r.top >= document.getElementById('mtabs').getBoundingClientRect().bottom - 1 && r.bottom <= document.getElementById('dock').getBoundingClientRect().top + 1; }), 'the Program tab opens at the block the machine is at');
    await shot(page, `run-rep-${name}-${width}.png`);
    if (phone) { await page.click('#mt-gfx'); await page.evaluate(() => document.activeElement.blur()); await frames(page); }
    await page.keyboard.press('r'); await paint(); c = await counts(page);
    ok(!qWrong(c, E, -1, 0).length && await raw() === E.raw[CALL] && !c.reps[0][2], 'RESET: the start values, and the programmed REP', JSON.stringify([c.q, c.reps]));

    /* the slider: before, inside and after the loop */
    const bads = [];
    for (const v of [50, 200, 450, 700, 990]) { await page.evaluate((v) => { const s = document.getElementById('scrub'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, v); await paint(); c = await counts(page);
      bads.push(...qWrong(c, E, c.seq).map((w) => `slider ${v}: ${w}`)); const r = E.reps.filter((r) => r[0] < c.seq).pop(), left = r ? Math.max(0, r[2] - 1) : null, again = r && r[2] === 0 && E.reps.some((x) => x[0] > c.seq) && E.exec.slice(r[0], c.seq + 1).some((b) => b < CALL);
      const want = !r || again ? E.raw[CALL].match(/REP\s*(\S+)/)[1] : `${r[3]}/${left}`; if (c.reps[0][1] !== want) bads.push(`slider ${v}: REP ${c.reps[0][1]}, engine ${want}`); }
    ok(!bads.length, 'the slider: the Q line and the count belong to where the machine stands', bads.join(' | '));

    /* a run: held a few times on the way, watched to its end; a screen reader is not flooded */
    await page.keyboard.press('r'); await page.keyboard.press('4'); await page.keyboard.press('7'); const held = [];
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await paint(); c = await counts(page); held.push(...qWrong(c, E, c.seq).map((w) => `at ${c.t.toFixed(1)} s: ${w}`)); }
    ok(!held.length && c.t > 0, 'FULL-RUN held four times: the line is right each time', held.join(' | '));
    const run = await page.evaluate(async (CALL) => { const S = TNC_UI.state, live = document.getElementById('sr-live'), row = () => document.querySelectorAll('#plist .blk')[CALL].textContent.match(/REP\s*(\S+)/)[1], seen = new Set(); let says = 0, last = '';
      const mo = new MutationObserver(() => { const t = live.textContent; if (t && t !== last) { says++; last = t; } }); mo.observe(live, { childList: true, characterData: true, subtree: true });
      TNC_UI.exec('reset'); await new Promise((r) => setTimeout(r, 500)); says = 0; document.querySelector('#spd [data-s="50"]').click(); TNC_UI.exec('play');
      for (const t0 = Date.now(); Date.now() - t0 < 60000 && !(S.t >= S.total - 1e-6 && !S.running);) { seen.add(row()); await new Promise((r) => requestAnimationFrame(r)); }
      await new Promise((r) => setTimeout(r, 500)); seen.add(row()); return { seen: [...seen].sort().join(' '), says, end: row(), inQ: !!document.querySelector('#qbar[aria-live], #qbar [aria-live], #qbar [role=status], #plist[aria-live]') }; }, CALL);
    ok(run.seen === '5/0 5/1 5/2 5/3 5/4 5/5' && run.end === '5/0', 'a run at 50x shows every count, 5/0 at the end', JSON.stringify(run));
    ok(run.says <= 3 && !run.inQ, `during the run a screen reader hears its state only (${run.says} messages)`, JSON.stringify(run));
    c = await counts(page); ok(!qWrong(c, E, E.exec.length - 1).length, 'at PROGRAM END: the last values', JSON.stringify(c.q));
    const speed = await page.evaluate(() => [...document.querySelectorAll('#spd button')].map((b) => b.textContent.trim() + ' ' + b.getAttribute('aria-pressed')).join(', '));
    ok(/50. true/.test(speed) && (speed.match(/true/g) || []).length === 1 && (speed.match(/false/g) || []).length === 4, 'the chosen speed is told, not only shown', speed);

    /* two loops, one in the other: the inner count starts again with each round; Q names in comments, program names and a cycle's own inputs are no parameters of the program */
    await page.evaluate(() => { TNC_UI.open('Q99.H', 'BEGIN PGM Q99 MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+100 Z+0\nTOOL CALL 1 Z S2000\nL Z+50 R0 FMAX M3\nLBL 1\nQ1 = Q1 + Q7 ; not Q55\nLBL 2\nL IX+1 R0 F2000\nCALL LBL 2 REP 2/2\nCYCL DEF 200 DRILLING\n  Q200=2\n  Q201=-Q9\n  Q206=150\n  Q202=5\n  Q210=0\n  Q203=+0\n  Q204=50\n  Q211=0\nQ3 = 1\nCALL LBL 1 REP Q3\nL Z+100 R0 FMAX M2\nEND PGM Q99 MM'); document.querySelector('.mode[data-m=single]').click(); TNC_UI.exec('reset'); });
    const N = await engineList(page), both = []; await paint();
    for (let k = 0; k < N.exec.length; k++) { await page.evaluate(() => TNC_UI.exec('step')); await paint(); c = await counts(page); const t = c.reps.map((r) => r[1]).join(' '); if (both[both.length - 1] !== t) both.push(t); }
    ok(both.join(', ') === '2/2 Q3, 2/1 Q3, 2/0 Q3, 2/0 1/1, 2/2 1/0, 2/1 1/0, 2/0 1/0', 'a loop in a loop: the inner count starts again; a count given as a Q reads as its number', both.join(', '));
    ok(c.q.map((e) => e.q).join() === '108,109,114,1,3,7,9,200,201,202,203,204,206,210,211' && c.q[5].v === '--', 'only the program\'s own parameters are listed, the cycle\'s Q200... among them (manual 8.1); one that is read and never assigned stays "--"', JSON.stringify(c.q));

    /* many: two rows, the rest scrolls inside, with the keyboard too */
    await page.evaluate(() => { TNC_UI.open('MANY.H', 'BEGIN PGM MANY MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+100 Z+0\nTOOL CALL 1 Z S2000\nL Z+50 R0 FMAX M3\n' + Array.from({ length: 70 }, (_, i) => `Q${i + 1} = ${i % 3 ? -99999.9999 + i : i / 7}`).join('\n') + '\nL X+5 R0 F500\nL Z+100 R0 FMAX M2\nEND PGM MANY MM'); TNC_UI.exec('reset'); }); await paint();
    const M = await engineList(page); let m = await counts(page); const barH = m.bar[2], cur = m.cursor;
    ok(m.q.length === 73 && barH <= 50 && m.more && m.tab === '0' && !m.wide, 'seventy Q parameters: the line stays two rows high and scrolls inside', JSON.stringify([m.q.length, m.bar, m.tab]));
    await page.focus('#qscroll'); await page.keyboard.press('End'); await until(page, () => document.getElementById('qscroll').scrollTop > 0, null, 3000); m = await counts(page);
    ok(m.top > 0 && m.cursor === cur, 'End scrolls it, the block cursor stays', JSON.stringify([m.top, m.cursor]));
    await page.evaluate(() => document.activeElement.blur()); await page.click('#qscroll'); await page.keyboard.press('ArrowDown'); await frames(page); m = await counts(page);
    ok(m.cursor !== cur, 'only clicked it keeps no key: the arrow moves the block cursor', JSON.stringify([m.cursor, cur])); await page.evaluate(() => { document.activeElement.blur(); TNC_UI.exec('reset'); });
    for (let i = 0; i < 60; i++) await page.evaluate(() => TNC_UI.exec('step')); await paint(); m = await counts(page);
    const vis = await page.evaluate(() => { const b = document.getElementById('qscroll').getBoundingClientRect(), r = document.querySelector('#qlist .new')?.getBoundingClientRect(); return !!r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1; });
    ok(!qWrong(m, M, 59, 59).length && vis && m.bar[2] === barH, 'the changed one is scrolled into sight, no value is cut off, the height stays', qWrong(m, M, 59, 59).join(' | '));
    await shot(page, `run-many-${name}-${width}.png`);
    await page.keyboard.press('1'); await frames(page); ok(await page.evaluate(() => getComputedStyle(document.getElementById('qbar')).display) === 'none', 'PROGRAMMING AND EDITING has no status display (manual p. 10)');

    /* block skip on and off: the same rule, other blocks */
    for (const skip of [false, true]) { await page.evaluate((s) => TNC_SETTINGS.set('skip', s), skip); await upload(page, 'TWOPART.H'); await page.keyboard.press('2'); const T = await engineList(page), w = [];
      for (const v of [30, 300, 600, 950]) { await page.evaluate((v) => { const s = document.getElementById('scrub'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, v); await paint(); c = await counts(page); w.push(...qWrong(c, T, c.seq).map((x) => `slider ${v}: ${x}`)); }
      const ran = T.raw.filter((r, i) => /^\s*\//.test(r) && T.exec.includes(i)).length;
      ok(!w.length && c.q.length >= 4 && (skip ? ran === 0 : ran === 7), `TWOPART with block skip ${skip ? 'ON' : 'OFF'}: the Q line follows the blocks that run (${ran} marked ones)`, w.join(' | ')); }
    ok(!errors.length, 'no page errors', errors.join(' | ')); await ctx.close();
  }
  if (wk) await wk.close();
}

/* 7. a job's verdict is on the program as it runs on the screen: block skip ON leaves the marked blocks out of both */
if (section('job')) {
  console.log('\nA job with block skip');
  const { ctx, page, errors } = await sim();
  await page.evaluate(() => { TNC_JOBS_UI.open('job1'); const j = TNC_JOBS.byId('job1'), text = TNC_JOBS.program(j, 'reference'); TNC_UI.changeProgram('JOB1.H', text.replace('L Z-1 R0 F150', '/L Z-1 R0 FMAX\nL Z-1 R0 F150')); document.querySelector('.mode[data-m=full]').click(); document.querySelector('#spd [data-s="0"]').click(); });
  for (const skip of [false, true, false]) {
    const r = await page.evaluate(async (skip) => { TNC_SETTINGS.set('skip', skip); const st = TNC_JOBS_UI.state, n = st.runs.length; TNC_JOBS_UI.run(); await new Promise((r) => setTimeout(r, 300)); const crash = TNC_UI.state.events.some((e) => e.sev === 'crash'), stop = document.getElementById('run-state').textContent;
      if (TNC_JOBS_UI.current().waiting) TNC_JOBS_UI.finish(); return { runs: st.runs.length - n, pass: st.last.pass, faults: st.last.faults.map((f) => f.code), crash, stop }; }, skip);
    ok(r.runs === 1 && r.crash === !skip && r.pass === skip && r.faults.includes('CRASH') === !skip, `block skip ${skip ? 'ON: the marked rapid into the part does not run, the unit passes' : 'OFF: the marked rapid crashes on the screen and in the verdict'}`, JSON.stringify(r));
  }
  /* changed while the run is under way: the verdict that waits for its end is made again */
  const mid = await page.evaluate(async () => { document.querySelector('#spd [data-s="1"]').click(); TNC_JOBS_UI.run(); await new Promise((r) => setTimeout(r, 300)); const was = TNC_JOBS_UI.current().waiting; TNC_SETTINGS.set('skip', true); TNC_JOBS_UI.finish(); return { was, pass: TNC_JOBS_UI.state.last.pass }; });
  ok(mid.was && mid.pass, 'switched ON during the run: judged as it now runs', JSON.stringify(mid));
  ok(!errors.length, 'no page errors', errors.join(' | ')); await ctx.close();
}
await finish();
