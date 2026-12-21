#!/usr/bin/env node
/* Job 1 in the browser, on the one offline file (file://, no server, no account):
 *   node tests/ui/jobs.mjs            after python3 build.py
 * The Jobs tab, the five units in order through the real buttons, the fault named on the sheet, the measurement table,
 * the bill, Swedish, 390 px without sideways scroll, progress kept over a reload. The program text is set through the
 * simulator's own TNC_UI.changeProgram (what the editor does in one step); every verdict is the page's own.
 * Then every registered job (jobs 1 to 20), in English, Swedish and Serbian: its card opens its sheet with JOBn.H, five
 * units, the drawing and its dimension table, no raw key; jobs 19 and 20 show their limits, job 20 its exam note, a new
 * seed on "Start the job over" and its speed/coolant faults named; on the free plan only jobs 1 and 2 open.
 * TNC_SHOTS=<folder> also saves the pictures (U1, the fault found, the measure and bill screen at 390 and 1440 px). */
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python3 build.py'); process.exit(1); }
const SHOTS = process.env.TNC_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, detail = '') => { if (c) { pass++; console.log('  ok    ' + name); } else { fail++; console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); } };

const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
/* Playwright's own Chromium, or PW_CHROMIUM=<chrome executable> when the pinned one is not installed (as tests/ui/run.mjs) */
const browser = await chromium.launch({ args: ARGS }).catch((e) => {
  if (process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM)) return chromium.launch({ args: ARGS, executablePath: process.env.PW_CHROMIUM });
  throw e; });
async function sim({ width, height, lang }) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width <= 900, hasTouch: width <= 900, deviceScaleFactor: 1, reducedMotion: 'reduce', offline: true });
  await ctx.addInitScript((lang) => { try { if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: 1 })); } catch {} }, lang);
  const page = await ctx.newPage(), errors = [], requests = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });
  await page.goto(pathToFileURL(SIM).href);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
  /* this file walks all five units the quick way (50x, skip to the result): the paid plan, as the web app would send it.
     The free tier's own run of units 1 and 2 at real time is tests/ui/free-tier.mjs */
  await page.evaluate(() => TNC_TIER.set('paid'));
  return { ctx, page, errors, requests };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name) }); };
const stage = (page, s) => page.evaluate((s) => { const j = TNC_JOBS.byId('job1'); TNC_UI.changeProgram('JOB1.H', TNC_JOBS.program(j, s)); }, s);
/* one run through the sheet's own button; the simulator plays it, the result opens when the run ends */
async function runUnit(page, { skip = false } = {}) {
  await page.evaluate(() => { const m = document.getElementById('m-job'); if (m.hidden) document.getElementById('jbb-sheet').click(); });
  const before = await page.evaluate(() => TNC_JOBS_UI.state.runs.length);
  await page.click('#jb-run');
  await page.waitForFunction(() => document.getElementById('m-job').hidden || TNC_JOBS_UI.state.runs.length > 0, null, { timeout: 5000 });
  if (skip) await page.evaluate(() => { if (TNC_JOBS_UI.current().waiting) document.getElementById('jbb-run').click(); });
  await page.waitForFunction((n) => TNC_JOBS_UI.state.runs.length > n && !document.getElementById('m-job').hidden, before, { timeout: 120000 });
}
const sheet = (page) => page.evaluate(() => ({
  verdict: (document.querySelector('#jb-res .v') || {}).textContent || '', cls: (document.getElementById('jb-res') || {}).className || '',
  faults: [...document.querySelectorAll('#jb-res [data-fault]')].map((l) => l.dataset.fault), faultText: [...document.querySelectorAll('#jb-res [data-fault]')].map((l) => l.textContent).join(' | '),
  rows: [...document.querySelectorAll('#jb-dims tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)),
  next: !document.getElementById('jb-next').hidden, body: document.getElementById('jb-body').textContent,
  steps: [...document.querySelectorAll('.jb-steps button')].map((b) => ({ dis: b.disabled, cur: b.getAttribute('aria-current') === 'step' })),
  bill: [...document.querySelectorAll('#jb-bill tbody tr')].map((r) => [r.dataset.row, ...[...r.cells].map((c) => c.textContent)]) }));

/* ===== the whole job at one width; the pictures are taken on the way ===== */
async function play(width, height, lang, tag) {
  console.log(`Job 1, ${width} px, ${lang}`);
  const { ctx, page, errors, requests } = await sim({ width, height, lang });
  const L = lang === 'sv' ? { tab: 'Jobb', pass: 'GODKÄND', fail: 'INTE ÄN', offset: 'Fel nollpunkt', title: 'Namnskylt, aluminium' } : { tab: 'Jobs', pass: 'PASSED', fail: 'NOT YET', offset: 'Wrong offset', title: 'Nameplate, aluminium' };
  await page.evaluate(() => document.getElementById('b-help').click());
  await page.waitForSelector('#help-tab-jobs', { state: 'visible' });
  ok((await page.textContent('#help-tab-jobs')) === L.tab, `the help drawer has a ${L.tab} tab`);
  await page.click('#help-tab-jobs');
  const card = await page.evaluate(() => { const c = document.querySelector('#help-body [data-job="job1"]'); return c ? c.textContent : ''; });
  ok(card.includes(L.title) && /Free|Gratis/.test(card), 'job 1 is listed as free: ' + L.title, card);
  ok(await page.getAttribute('#help-tab-jobs', 'aria-selected') === 'true', 'the tab is the selected one');
  await page.click('#help-body [data-job="job1"]');
  await page.waitForSelector('#m-job:not([hidden])');
  let s = await sheet(page);
  ok(s.steps.length === 5 && s.steps[0].cur && s.steps.slice(1).every((x) => x.dis), 'five units, unit 1 open, units 2 to 5 locked');
  ok(await page.evaluate(() => !!document.querySelector('#m-job svg.jb-draw path') && document.querySelector('#m-job details').open), 'the order opens with the drawing');
  ok(await page.evaluate(() => TNC_UI.program.name === 'JOB1.H' && /CYCL DEF 7\.1 X\+2/.test(TNC_UI.program.text) && !document.getElementById('jobbar').hidden), 'the handed-over program is loaded as JOB1.H and the job bar shows');
  ok(await page.evaluate(() => document.activeElement && document.getElementById('m-job').contains(document.activeElement)), 'the focus is inside the job sheet');
  await page.evaluate(() => { const b = document.querySelector('#spd [data-s="50"]'); if (b) b.click(); });

  // U1: the real run, played by the simulator to the end
  await runUnit(page, { skip: width <= 900 });
  s = await sheet(page);
  ok(s.verdict === L.pass && s.faults.length === 0 && s.rows.length === 0 && s.next, 'U1: the handed-over program runs to the end with no alarm, and nothing is measured yet', s.verdict + ' ' + s.faultText);
  await shot(page, `${tag}-u1-it-runs.png`);
  await page.click('#jb-next');
  // U2: nothing changed -> the fault is found and named
  await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.fail && s.faults[0] === 'OFFSET' && s.faultText.includes(L.offset) && /\+2[.,]00/.test(s.faultText) && !s.next, 'U2: the sheet names the fault: wrong offset, +2.00 mm in X', s.faultText);
  ok(s.rows.length === 8 && s.rows.filter((r) => /OUT|UTE/.test(r[4])).length === 4 && s.rows.every((r) => !/D9|D10/.test(r[0])), 'U2: eight positions measured, the four X edges out, no depth shown yet', JSON.stringify(s.rows.map((r) => r[4])));
  ok(s.steps[2].dis, 'U2 not passed: unit 3 stays locked');
  await shot(page, `${tag}-u2-fault-found.png`);
  await stage(page, 'deep'); await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.pass && s.next && /stainless|rostfritt/.test(s.body), 'U2: without the datum shift the positions pass, and the sheet says why this fault fits a nameplate');
  await page.click('#jb-next');
  // U3: depth
  await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.fail && s.faults[0] === 'DEPTH' && /2[.,]25/.test(s.faultText), 'U3: the depth fault is named: 2.25 for 1.5', s.faultText);
  await stage(page, 'slow'); await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.pass && /REP 3\/3|r \+ 1|REP n/.test(s.body), 'U3: REP 1 passes and the unit shows the REP lesson it is built from');
  await page.click('#jb-next');
  // U4: time, and the wrong fix
  await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.fail && s.faults[0] === 'TIME' && /330/.test(s.faultText), 'U4: the time fault is named against 330 s', s.faultText);
  await stage(page, 'overfed'); await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.fail && s.faults[0] === 'CHIP_LOAD', 'U4: feeding the Ø3 too hard fails on the chip load', s.faultText);
  await stage(page, 'reference'); await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.pass && s.next, 'U4: the reference program passes');
  await page.click('#jb-next');
  // U5: measured against the drawing, the bill
  await runUnit(page, { skip: true });
  s = await sheet(page);
  ok(s.verdict === L.pass && s.rows.length === 10 && s.rows.every((r) => r[4] === 'OK'), 'U5: all ten dimensions of the drawing measured and OK', JSON.stringify(s.rows.map((r) => r[4])));
  const b = await page.evaluate(() => { const j = TNC_JOBS.byId('job1'), st = TNC_JOBS_UI.state; return { ui: TNC_JOBS_UI.lastBill, again: TNC_JOBS.bill(j, st.runs, st.last.seconds), done: st.done, runs: st.runs.length }; });
  const amt = (id) => (s.bill.find((r) => r[0] === id) || [])[3] || '';
  const krOf = (v) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0kr';
  ok(b.done && b.runs === 9 && JSON.stringify(b.ui) === JSON.stringify(b.again), 'U5: the job is done after 9 runs and the bill is the judge\'s own');
  ok(s.bill.length === 7 && amt('total') === krOf(b.ui.total) && amt('quote') === krOf(3800) && amt('result') === krOf(Math.abs(b.ui.result)) && amt('tools') === krOf(240), 'U5: the bill shows tools, machine hours, blanks, scrap, the total, what the customer pays and what is left', JSON.stringify(s.bill));
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, card: document.querySelector('#m-job .mcard').getBoundingClientRect().right, inner: document.getElementById('jb-body').scrollWidth - document.getElementById('jb-body').clientWidth }));
  ok(o.sw <= o.cw + 1 && o.card <= o.cw + 1 && o.inner <= 1, 'no sideways scroll on the sheet at ' + width + ' px', JSON.stringify(o));
  const small = await page.evaluate(() => [...document.querySelectorAll('#m-job button, #jobbar button')].filter((x) => x.offsetParent && (x.getBoundingClientRect().height < 43.5)).map((x) => x.id || x.textContent));
  if (width <= 900) ok(small.length === 0, 'every button of the sheet is at least 44 px high on the phone', small.join(', '));
  if (SHOTS) { await page.setViewportSize({ width, height: width <= 900 ? 2300 : 1500 }); await page.waitForTimeout(200); await shot(page, `${tag}-u5-measure-and-bill.png`); await page.setViewportSize({ width, height }); }
  // kept over a reload, with no network at all
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => document.getElementById('m-job').hidden && !document.getElementById('jobbar').hidden), 'Esc closes the sheet, the job bar stays');
  await page.reload(); await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
  ok(await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('tnc.jobs.v1')); return o.job1.done && o.job1.runs.length === 9; }), 'progress and the run ledger are kept in this browser over a reload');
  ok(requests.length === 0, 'offline: the page asked the network for nothing', requests.slice(0, 3).join(' '));
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
}
/* ===== every registered job: its card opens its sheet with its own program; on the free plan only jobs 1 and 2 open ===== */
async function cards(width, height, lang) {
  console.log(`Every job's card, ${width} px, ${lang}`);
  const { ctx, page, errors } = await sim({ width, height, lang });
  const list = await page.evaluate(() => TNC_JOBS.list.map((j) => ({ id: j.id, n: j.n, free: !!j.free })));
  ok(list.length >= 1 && list[0].id === 'job1', 'the Jobs tab lists ' + list.length + ' jobs, job 1 first', list.map((j) => j.n).join(' '));
  const openTab = async () => {
    await page.evaluate(() => { if (!document.getElementById('m-job').hidden) document.getElementById('jb-leave').click(); });
    await page.evaluate(() => document.getElementById('b-help').click());
    await page.waitForSelector('#help-tab-jobs', { state: 'visible' });
    await page.click('#help-tab-jobs');
  };
  for (const j of list) {
    await openTab();
    await page.click(`#help-body [data-job="${j.id}"]`);
    await page.waitForSelector('#m-job:not([hidden])', { timeout: 15000 }).catch(() => {});
    const s = await page.evaluate((j) => {
      const body = document.getElementById('jb-body').textContent, J = TNC_JOBS.byId(j.id), t = J.text.en;
      return {
        open: !document.getElementById('m-job').hidden, title: document.getElementById('m-job-t').textContent,
        prog: TNC_UI.program.name, steps: document.querySelectorAll('.jb-steps button').length,
        draw: !!document.querySelector('#m-job svg.jb-draw path'), dims: document.querySelectorAll('#jb-dimlist tbody tr').length,
        want: TNC_JOBS.dims(J, TNC_JOBS_UI.state && TNC_JOBS_UI.state.seed).length,
        /* no raw key, no unfilled {placeholder}, no undefined/null anywhere on the sheet */
        raw: (body.match(/\b(f|w|g|b|o)_[A-Za-z]+|\{\w+\}|\bundefined\b|\bnull\b|\bNaN\b/) || [''])[0],
        limits: !t.limits || [...document.querySelectorAll('#jb-body dt')].some((d) => /Limits|Gränser|Ograničenja/.test(d.textContent)),
        exam: !J.exam || (!!document.getElementById('jb-exam') && /\d{1,}/.test(document.getElementById('jb-exam').textContent)) };
    }, j);
    ok(s.open && s.title.startsWith({ sv: 'Jobb ', sr: 'Posao ' }[lang] || 'Job ') && s.title.startsWith(({ sv: 'Jobb ', sr: 'Posao ' }[lang] || 'Job ') + j.n + ' ·') && s.prog === 'JOB' + j.n + '.H' && s.steps === 5 && s.draw && s.dims === s.want && !s.raw && s.limits && s.exam,
      `job ${j.n}: the card opens its sheet, JOB${j.n}.H loaded, five units, the drawing and its ${s.want} dimensions, no raw key`, JSON.stringify(s));
  }
  /* the exam: a new attempt is a new seed and a new handed-over program; the same seed after a reload */
  const exam = list.find((j) => j.id === 'job20');
  if (exam) {
    const a = await page.evaluate(() => ({ seed: TNC_JOBS_UI.state.seed, text: TNC_UI.program.text }));
    await page.click('#jb-restart');
    const b = await page.evaluate(() => ({ seed: TNC_JOBS_UI.state.seed, text: TNC_UI.program.text, want: TNC_JOBS.program(TNC_JOBS.byId('job20'), 'handover', TNC_JOBS_UI.state.seed), saved: JSON.parse(localStorage.getItem('tnc.jobs.v1')).job20.seed }));
    ok(a.seed != null && b.seed != null && a.seed !== b.seed && b.text === b.want && b.saved === b.seed, 'job 20: "Start the job over" is a new attempt: a new seed, its own handed-over program, kept with the progress', JSON.stringify({ a: a.seed, b: b.seed, saved: b.saved }));
    /* the faults the exam's own limits name, on the sheet: the u4 'nothing' run of this seed, as the judge returns it */
    const f = await page.evaluate(() => {
      const J = TNC_JOBS.byId('job20'), st = TNC_JOBS_UI.state, seed = st.seed;
      const res = TNC_JOBS.judge(J, 3, TNC_JOBS.program(J, 'p4', seed), seed);
      st.reached = 3; st.last = { unit: res.unit, pass: res.pass, faults: res.faults, rows: res.rows, seconds: res.seconds, maxCycle: res.maxCycle };
      TNC_JOBS_UI.goUnit(3);
      return { codes: res.faults.map((x) => x.code), text: [...document.querySelectorAll('#jb-res [data-fault]')].map((l) => l.textContent).join(' | ') };
    });
    ok(f.codes.some((c) => c === 'SPEED' || c === 'COOLANT') && !/\{\w+\}|undefined|f_/.test(f.text) && /T\d+/.test(f.text), 'job 20: a speed or coolant fault is named on the sheet with its tool, no raw text', JSON.stringify(f));
  }
  /* the free plan: a paid job's card says so and does not open */
  await page.evaluate(() => { document.getElementById('jb-leave').click(); TNC_TIER.set('free'); });
  await openTab();
  const locked = list.filter((j) => !j.free);
  const lk = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#help-body [data-job="${id}"]`).getAttribute('aria-disabled')), locked.map((j) => j.id));
  ok(lk.every((a) => a === 'true') && list.filter((j) => j.free).map((j) => j.n).join() === list.filter((j) => j.n <= 2).map((j) => j.n).join(), 'free plan: jobs 1 and 2 open, every other card is marked for the paid plan', lk.join());
  const tags = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#help-body [data-job="${id}"] .dn`).textContent), locked.map((j) => j.id));
  ok(tags.length === list.length - 2 && tags.every((t) => /Paid plan|Betald plan|Plaćeni plan/.test(t)), 'free plan: every card from job 3 on says "Paid plan"', tags.join(','));
  for (const id of ['job1', 'job2']) {
    await openTab();
    await page.click(`#help-body [data-job="${id}"]`);
    await page.waitForSelector('#m-job:not([hidden])', { timeout: 15000 }).catch(() => {});
    ok(await page.evaluate((id) => !document.getElementById('m-job').hidden && TNC_JOBS_UI.current() && TNC_JOBS_UI.current().job === id, id), `free plan: ${id} opens`);
  }
  await page.evaluate(() => { if (TNC_JOBS_UI.current()) document.getElementById('jb-leave').click(); });
  await openTab();
  if (locked.length) {
    await page.click(`#help-body [data-job="${locked[0].id}"]`, { force: true });   // aria-disabled: still clickable, it says why
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.getElementById('m-job').hidden && !TNC_JOBS_UI.current()), `free plan: job ${locked[0].n}'s card does not open the job`);
  }
  ok(await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('tnc.jobs.v1') || '{}'); return Object.keys(o).every((k) => /^job\d+$/.test(k) && o[k].job === k); }), 'storage: one entry per job under tnc.jobs.v1');
  ok(errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
  await ctx.close();
}

await play(1440, 900, 'en', '1440');
await play(390, 844, 'sv', '390');
await cards(1440, 900, 'en');
await cards(390, 844, 'sv');
await cards(1440, 900, 'sr');
await browser.close();
console.log(fail ? `\njobs (browser): ${fail} FAILED, ${pass} passed` : `\njobs (browser): ALL PASS (${pass})`);
process.exit(fail ? 1 : 0);
