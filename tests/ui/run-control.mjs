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
 * On 426 and 430, 1440 px and 390 px. TNC_SHOTS=<folder> saves the pictures; TNC_UI_ONLY=run,vice,samples,free,skip
 * runs only those sections (development); unset = everything. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { offlineSim, ROOT } from '../e2e/lib.mjs';

const { ok, context, open, shot, finish } = await offlineSim('run control');
const section = (n) => !process.env.TNC_UI_ONLY || process.env.TNC_UI_ONLY.split(',').includes(n);
const FX = (f) => join(ROOT, 'tests', 'fx-shop', f);

async function sim({ width = 1440, height = 900, machine = '426', tier = 'paid', settings = {}, prefs = null } = {}) {
  const ctx = await context({ width, height });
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
  await page.evaluate(() => { for (let e = document.getElementById('vicebox'); e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; });
  const group = () => page.evaluate(() => { const g = document.querySelector('#vicebox [role=radiogroup]'); return { name: document.getElementById(g.getAttribute('aria-labelledby')).textContent,
    on: [...g.querySelectorAll('[role=radio]')].map((b) => b.textContent.trim() + (b.getAttribute('aria-checked') === 'true' ? '*' : '')).join(' '), focus: g.contains(document.activeElement),
    stored: JSON.parse(localStorage.getItem('tnc.settings.v1')).vice, toast: document.getElementById('toast').textContent }; });
  let g = await group(); ok(g.name === 'Vice' && /Auto\*/.test(g.on), 'a labelled radio group, Auto chosen', JSON.stringify(g));
  await page.focus('#vicebox [aria-checked=true]'); await page.keyboard.press('ArrowRight'); await frames(page); g = await group();
  ok(/On\*/.test(g.on) && g.focus && g.stored === 'on' && /VICE: ON/i.test(g.toast), 'arrow right: On, focus kept, stored, said', JSON.stringify(g));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('4'); await page.keyboard.press('9'); await page.keyboard.press('Space'); await page.waitForTimeout(300); let v = await view(page);
  ok(/CRASH/.test(v.state) && v.alarm && v.crash.some((c) => /^VICE_/.test(c)) && v.cur[0] > 0, 'On: the contour round the part crashes into the jaws, with its block highlighted', JSON.stringify(v));
  await atStart(page, start, 'after a crash');
  const P = await plan(page); await page.keyboard.press('3');
  let hits = 0, k = 0; for (let i = 0; i < 90 && k < 40; i++) { await page.keyboard.press('Space'); v = await view(page); if (/CRASH/.test(v.state)) hits++; else { if (Math.abs(v.t - P[k].t) > 1e-3) break; k++; } }
  ok(hits > 0 && k === 40, `SINGLE-BLOCK goes on after a crash: NC START runs the rest of the block, then the next (${hits} crashes in 40 blocks)`, JSON.stringify({ hits, k, t: v.t, state: v.state }));
  await atStart(page, start, 'after a crash in SINGLE-BLOCK');
  await page.focus('#vicebox [aria-checked=true]'); await page.keyboard.press('ArrowRight'); await frames(page); v = await view(page); g = await group();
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
  const look = () => page.evaluate(() => { const S = TNC_UI.state, B = S.res.blocks, ran = new Set(S.res.exec), rows = [...document.querySelectorAll('#plist .blk')], key = [...document.querySelectorAll('.sk[data-a=skip]')].find((e) => e.offsetParent);
    const slash = B.map((b, i) => (/^\s*\//.test(b.raw) ? i : -1)).filter((i) => i >= 0);
    return { key: key ? key.textContent.replace(/\s+/g, ' ') + ' ' + key.getAttribute('aria-pressed') : null, slash: slash.length, ran: slash.filter((i) => ran.has(i)).length, others: B.filter((_, i) => !ran.has(i)).length,
      dim: slash.filter((i) => rows[i].classList.contains('leftout')).length, dimAll: rows.filter((r) => r.classList.contains('leftout')).length, wrong: rows.filter((r, i) => r.classList.contains('leftout') && ran.has(i)).length, t: S.t, cur: S.cursor, sr: rows.filter((r) => /\(skipped\)/.test(r.textContent)).length,
      shown: rows.length > 1 && slash.every((i) => { const a = rows[i].getBoundingClientRect(), b = rows[i - 1].getBoundingClientRect(); return a.height > 8 && a.top >= b.bottom - 2; }),
      sb: document.getElementById('sb-skip')?.textContent, ovl: document.getElementById('ovl-r').textContent, live: document.getElementById('sr-live').textContent, toast: document.getElementById('toast').textContent, focus: document.activeElement?.dataset?.a }; });
  let s = await look();
  ok(s.slash === 7 && s.ran === 7 && s.dimAll === 0 && /OFF.* false$/.test(s.key || ''), 'OFF at first: the blocks marked "/" run, the soft key says OFF', JSON.stringify(s));
  if (width > 900) for (const [m, name] of [['2', 'TEST'], ['3', 'SINGLE-BLOCK'], ['4', 'FULL-RUN']]) { await page.keyboard.press(m); ok((await look()).key !== null, `the soft key is in the ${name} row`); }
  await page.keyboard.press('/'); await page.waitForTimeout(350); s = await look();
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
await finish();
