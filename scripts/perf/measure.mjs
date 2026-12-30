#!/usr/bin/env node
/* Measure everything in the simulator, the engine, the web app and the build that takes time, and write one report.
 *
 *   node scripts/perf/measure.mjs                          everything (long: see the minutes in the last report)
 *   node scripts/perf/measure.mjs --quick                  the load, the core operations, the running frame, the engine: a few minutes
 *   node scripts/perf/measure.mjs --only op.open.NAMEPLATE one thing, in seconds; a comma list; a start such as op.view or load
 *   node scripts/perf/measure.mjs --list                   every id with its name
 *   node scripts/perf/turns.mjs --before <page> --only ID  before and after by turns: the proof that a change helped
 *   node scripts/perf/compare.mjs <runA> <runB>            two runs that are there already
 *
 *   --runs N       samples per item (default 5, an operation gets one more when that is odd: two rounds of three; a warm-up
 *                  before each round is thrown away)
 *   --label NAME   the name of the run (default: the git branch)
 *   --suite a,b    only these: load size op steady engine web dev
 *   --gl gpu|soft  the PC's graphics card (default) or software WebGL (the flags of tests/ui/run.mjs, as in CI)
 *   --cpu 4        slow the page's processor down that many times (a slow laptop)
 *                  Without --only, --gl and --cpu a full run takes gpu for all, and the load and the core operations again
 *                  at 4x slowdown and in software.
 *   --corpus N     engine.corpus takes every N-th program of the research corpus (default 40, some 70 programs, 3 passes)
 *   --wait MIN     before each part, wait until other programs leave half of the PC free, MIN minutes at most in all
 *   --no-flame     no flame graphs            --note TEXT   a line for the report (may be repeated)
 *
 * Build the page first: python build.py. It measures index.html, not sim\.
 * Output: local/perf/<stamp>-<label>/ (report.html, results.json, flame graphs, .cpuprofile, traces) and one line per run
 * in local/perf/history.jsonl. What each number means: probe.js. What is too slow: budgets.json. */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem, type } from 'node:os';
import { join } from 'node:path';
import { calibrate, closeAll, cpuProfile, launch, OUT, ROOT, SIM, simPage, timeOp } from './browser.mjs';
import * as dev from './dev.mjs';
import * as engine from './engine.mjs';
import { flameHtml, hot, tree } from './flame.mjs';
import * as load from './load.mjs';
import { operations, prepare } from './ops.mjs';
import { writeReport } from './report.mjs';
import { budgetOf, round, summary, under, wild } from './stats.mjs';
import * as steady from './steady.mjs';
import * as web from './web.mjs';

const argv = process.argv.slice(2), opt = {}, notes = [];
const FLAGS = new Set(['list', 'quick', 'no-flame', 'help']), TAKES = new Set(['only', 'runs', 'label', 'suite', 'gl', 'cpu', 'note', 'corpus', 'wait']);
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  if (FLAGS.has(k)) opt[k] = true;
  else if (TAKES.has(k) && argv[i + 1] != null) { const v = argv[++i]; if (k === 'note') notes.push(v); else opt[k] = v; }
  else { console.error(`unknown or incomplete option: ${argv[i]} (see the head of scripts/perf/measure.mjs)`); process.exit(2); }
}
if (opt.help) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*/, '')); process.exit(0); }
if (!existsSync(SIM)) { console.error('index.html missing: run python build.py'); process.exit(1); }

const only = opt.only ? opt.only.split(',').map((s) => s.trim()).filter(Boolean) : null, suites = opt.suite ? opt.suite.split(',') : null;
const want = (id) => !only || only.some((o) => under(id, o) || under(o, id));
const runs = Math.max(1, +opt.runs || 5), QUICK = ['load', 'size', 'op', 'steady', 'engine'];
const suiteOn = (s) => (suites ? suites.includes(s) : !opt.quick || QUICK.includes(s)) && (!only || only.some((o) => o.split('.')[0] === s || (s === 'steady' && o.split('.')[0] === 'run')));

const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const now = new Date(), two = (n) => String(n).padStart(2, '0');
const branch = git('rev-parse', '--abbrev-ref', 'HEAD'), label = (opt.label || branch).replace(/[^\w.-]+/g, '-');
const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}T${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const DIR = join(OUT, `${stamp}-${label}`);
const items = [], flames = [], shared = [], began = performance.now();

function add(mode, x) {
  const s = summary(x.samples);
  if (!s.n) { notes.push(`${x.id}@${mode}: no sample`); return; }
  const b = budgetOf(x.id, mode);
  const it = { key: `${x.id}@${mode}`, id: x.id, mode, group: x.group, name: x.name, unit: x.unit, ...s, budget: b ? b.max : null, why: b ? b.why : null, over: b ? s.median > b.max : false };
  if (x.sub) it.sub = Object.fromEntries(Object.entries(x.sub).filter(([, v]) => v.some(Number.isFinite)).map(([k, v]) => [k, summary(v)]));
  for (const k of ['info', 'code', 'hot', 'flame', 'error']) if (x[k] != null) it[k] = x[k];
  items.push(it);
  console.log(`${it.over ? '!' : ' '} ${String(it.median).padStart(9)} ${it.unit.padEnd(3)} ${`${it.min}..${it.max}`.padEnd(18)} ${it.key}${b ? `  (budget ${b.max})` : ''}`);
}
const save = (name, data) => { mkdirSync(DIR, { recursive: true }); writeFileSync(join(DIR, name), data); };

/** `n` samples of one operation after a warm-up that is thrown away, added to `got` ({runs, error}) */
async function sample(env, op, n, got) {
  for (let i = -1; i < n; i++) try { const r = await timeOp(env, op, i); if (i >= 0) got.runs.push(r); } catch (e) { got.error = String(e.message || e).split('\n')[0]; return; }
}
/** the item of what sample() took; a failure is a note, never a silent gap */
function addOp(mode, op, { runs: got, error }) {
  if (!got.length) { notes.push(`${op.id}@${mode}: not measured: ${error}`); console.log(`  not measured: ${op.id}@${mode}: ${error}`); return; }
  if (error) notes.push(`${op.id}@${mode}: ${got.length} runs; then: ${error}`);
  add(mode, { id: op.id, name: op.name, unit: 'ms', group: op.group || 'op', code: op.code, samples: got.map((r) => r.ms), info: { 'last thing to change': got.at(-1).last },
    sub: { work: got.map((r) => r.work), handler: got.map((r) => r.handler), 'first frame': got.map((r) => r.first), shown: got.map((r) => r.shown ?? NaN) } });
}
/**
 * Operations are sampled in two rounds, half of the runs each: what the PC does besides changes from minute to minute, and
 * samples taken one after the other would all see the same moment and look surer than they are. Each kind of operation
 * (op.seek, op.dialog ...) has a fresh page in each round, so an item does not depend on what was measured before it. What
 * is still far apart after two rounds gets a third.
 */
async function rounds(mode, ops, fresh) {
  const kinds = new Map(), got = new Map(ops.map((o) => [o, { runs: [], error: null }]));
  for (const o of ops) { const k = o.id.split('.')[1] + (o.phone ? ' phone' : ''); kinds.set(k, [...(kinds.get(k) || []), o]); }
  for (let round = 0; round < 3; round++) for (const list of kinds.values()) {
    const todo = list.filter((o) => { const g = got.get(o); return round < 2 ? round === 0 || g.runs.length : runs > 2 && wild(g.runs.map((r) => r.ms)); });
    if (!todo.length) continue;
    const p = await fresh(todo[0]);
    for (const o of todo) await sample(p, o, Math.ceil(runs / 2), got.get(o));
    if (p.errors.length) notes.push(`page errors (${mode}, ${todo[0].id.split('.')[1]}): ${[...new Set(p.errors)].slice(0, 3).join(' | ')}`);
    await p.close();
  }
  for (const o of ops) addOp(mode, o, got.get(o));
}

const flameDone = new Set();
/** the same operation under the CPU profiler: the picture and where the time goes, never the number */
async function flameOp(mode, env, op) {
  const name = `${op.id}@${mode}`, file = join(DIR, `${name}.cpuprofile`); let profile;
  if (flameDone.has(name)) return; flameDone.add(name);
  mkdirSync(DIR, { recursive: true });
  try { await timeOp(env, op, -1, async (go) => { const r = await cpuProfile(env.cdp, go, { file, interval: 100 }); profile = r.profile; return r.result; }); } catch (e) { notes.push(`${name}: no flame graph: ${e.message}`); return; }
  save(`${name}.html`, flameHtml(profile, { title: op.name, note: `${name}. One run, from the input to the last frame it changed; the profiler makes it somewhat slower than the measured number.` }));
  const it = items.find((x) => x.key === name); if (it) { it.hot = hot(tree(profile)); it.flame = `${name}.html`; }
  flames.push({ name: op.name, file: `${name}.html` });
}

/** --wait: hold on until the PC is calm three times in a row */
let patience = (+opt.wait || 0) * 60000;
async function calm(what) {
  const from = Date.now(); let quiet = 0;
  while (patience > 0 && quiet < 3) { const b = await busy(); quiet = b < 50 ? quiet + 1 : 0; if (quiet < 3) await new Promise((r) => setTimeout(r, b < 50 ? 1000 : 5000)); if (Date.now() - from > patience) break; }
  patience -= Date.now() - from; part(what);
}
/** how busy the PC was during each part, from its start to the start of the next (this tool's own work included) */
const crowd = {}; let open = null;
function part(what) { const t = threads(); if (open) crowd[open.what] = share(open.t, t); open = what ? { what, t } : null; }
/** one part failing must not lose the others */
const safe = async (what, fn) => { await calm(what); try { await fn(); } catch (e) { notes.push(`${what} broke off: ${String(e.message || e).split('\n')[0]}`); console.log(`! ${what} broke off: ${e.stack || e}`); } };

async function pass(gl, cpu, light) {
  const mode = gl + (cpu > 1 ? `-cpu${cpu}` : '');
  const t = { gl, cpu, mode, runs, want, light, flames: !opt['no-flame'], wantAny: (l) => l.some(want), add: (x) => add(mode, x), note: (s) => notes.push(s), save, path: (f) => { mkdirSync(DIR, { recursive: true }); return join(DIR, f); }, tick() {},
    op: async (env, op) => { const got = { runs: [], error: null }; await sample(env, op, runs, got); addOp(mode, op, got); if (gl === 'gpu' && cpu === 1) tail.push(op); }, flame: (id, name, h) => { flames.push({ name: id === 'load' ? 'The load of the page, first visit' : 'One frame while a program runs', file: `${name}.html` }); shared.push({ id: id === 'load' ? 'load.cold' : id, mode, flame: `${name}.html`, hot: h }); } };
  const tail = [];
  if (suiteOn('load')) await safe(`load (${mode})`, () => load.run(t));
  if (!suiteOn('op') && !suiteOn('steady')) return;
  const browser = await launch(gl), fresh = async (op) => { const p = await simPage(browser, op?.phone ? { cpu, width: 390, height: 844, phone: true } : { cpu }); await prepare(p.page); return p; };
  const first = await fresh(), facts = await first.page.evaluate(() => { const gl = __perf.ui.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'), S = __perf.ui.state; return { renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?', names: { 426: Object.keys(S.pgms['426']).filter((n) => !/^PERF_/.test(n)), 430: Object.keys(S.pgms['430']) } }; });
  await first.close();
  machine.chrome = browser.version(); machine.graphics[gl] = facts.renderer;
  if (gl === 'gpu' && /swiftshader|software|basic render/i.test(facts.renderer)) notes.push('no graphics card in headless Chrome here: the "gpu" numbers are software rendering too');
  if (suiteOn('op')) {
    const ops = operations(facts.names).filter((o) => want(o.id) && (!light || o.core || only));
    await rounds(mode, ops, fresh);
    /* flame graphs: what was asked for when it is a handful, else the slowest five, one compile and what is over budget */
    if (t.flames && (only || !light || opt.quick)) {
      const ranked = items.filter((x) => x.mode === mode && x.group === 'op').sort((a, b) => b.median - a.median).map((x) => ops.find((o) => o.id === x.id)).filter(Boolean);
      const compile = ops.filter((o) => o.id === 'op.open.NAMEPLATE' && !only), picked = only && ops.length <= 6 ? ops : ranked.slice(0, 5), pages = {};
      for (const op of new Set([...picked, ...compile, ...(only ? [] : overBudget(ranked, mode))])) { const k = op.phone ? 'phone' : 'desk'; pages[k] ||= await fresh(op); await flameOp(mode, pages[k], op); }
      for (const p of Object.values(pages)) await p.close();
    }
  }
  if (suiteOn('steady')) {
    await steady.run(t, browser);
    if (t.flames && tail.length) { const p = await fresh(); for (const op of only ? tail : tail.filter((o) => items.find((x) => x.key === `${o.id}@${mode}`)?.over)) await flameOp(mode, p, op); await p.close(); }
  }
  await browser.close();
}
/** in a full run every operation over its budget gets a flame graph as well (at most 20) */
const overBudget = (ranked, mode) => ranked.filter((o) => items.find((x) => x.key === `${o.id}@${mode}`)?.over).slice(0, 20);

const machine = { cpu: cpus()[0].model.trim(), threads: cpus().length, memory: Math.round(totalmem() / 2 ** 30) + ' GB', os: `${type()} ${release()}`, node: process.version, chrome: null, graphics: {} };
/** how busy the PC is, % of all threads over a quarter of a second: other programs make every number worse */
async function busy() { const a = threads(); await new Promise((r) => setTimeout(r, 250)); return share(a, threads()); }
function threads() { return cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + t, a[1] + c.times.idle]; }, [0, 0]); }
function share(a, b) { return b[0] > a[0] ? round((1 - (b[1] - a[1]) / (b[0] - a[0])) * 100, 0) : 0; }

async function main() {
  if (opt.list) {
    const b = await launch('gpu'), p = await simPage(b), names = await p.page.evaluate(() => ({ 426: Object.keys(__perf.ui.state.pgms['426']), 430: Object.keys(__perf.ui.state.pgms['430']) }));
    for (const x of [...load.list(), ...load.sizeList(), ...operations(names), ...steady.list(), ...engine.list(), ...web.list(), ...dev.list()]) console.log(x.id.padEnd(44) + x.name);
    return;
  }
  const old = process.env.TNC_PERF_PAGE ? [] : load.stale();
  if (old.length) { const s = `index.html is older than ${old.length} source file(s), first ${old[0]}: run python build.py, or this measures the page before your change`; notes.push(s); console.log('! ' + s); }
  const speed0 = calibrate(), busy0 = await busy();
  if (suiteOn('size')) load.runSizes({ add: (x) => want(x.id) && add('file', x) });
  const go = (gl, cpu, light) => safe(`${gl}${cpu > 1 ? `-cpu${cpu}` : ''}`, () => pass(gl, cpu, light));
  if (only || opt.gl || opt.cpu || opt.quick) await go(opt.gl || 'gpu', Math.max(1, +opt.cpu || 1), !!opt.quick);
  else { await go('gpu', 1, false); if (!suites || suites.some((s) => ['load', 'op', 'steady'].includes(s))) { await go('gpu', 4, true); await go('soft', 1, true); } }
  const plain = { runs, want, corpus: opt.quick ? 0 : Math.max(1, +opt.corpus || 40), wantAny: (l) => l.some(want), note: (s) => notes.push(s), tick() {}, cpu: 1 };
  if (suiteOn('engine')) await safe('engine', () => engine.run({ ...plain, add: (x) => add('node', x) }));
  if (suiteOn('web')) await safe('web', () => dev.restoring(async () => { const b = await launch('gpu'); await web.run({ ...plain, mode: 'gpu', add: (x) => add(x.group === 'web' ? 'gpu' : 'build', x) }, b); await b.close(); }));
  if (suiteOn('dev')) await safe('dev', () => dev.restoring(() => dev.run({ ...plain, add: (x) => add('build', x) })));
  if (!items.length) { console.error('nothing measured' + (only ? `: no item is called ${opt.only} (--list shows them)` : '') + (notes.length ? '\n' + notes.join('\n') : '')); process.exitCode = 1; return; }

  /* the load and the running frame have one flame graph for all their numbers */
  for (const f of shared) for (const it of items) if (it.mode === f.mode && under(it.id, f.id) && !it.flame && it.unit === 'ms' && !/^steady\.(idle|orbit)$/.test(it.id)) Object.assign(it, { flame: f.flame, hot: f.hot });
  part(null); const speed1 = calibrate();
  const result = { tool: 1, label, stamp, date: now.toISOString(), commit: git('rev-parse', '--short', 'HEAD'), branch, changed: git('status', '--porcelain').split('\n').filter(Boolean).length, machine, runs,
    calibration: round((speed0 + speed1) / 2, 2), busy: [busy0, ...Object.values(crowd), await busy()], crowd, minutes: round((performance.now() - began) / 60000), notes, flames, items: items.sort((a, b) => b.median - a.median) };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, 'results.json'), JSON.stringify(result, null, 1));
  appendFileSync(join(OUT, 'history.jsonl'), JSON.stringify({ stamp, label, commit: result.commit, branch, date: result.date, calibration: result.calibration, machine: { cpu: machine.cpu, chrome: machine.chrome, node: machine.node }, items: Object.fromEntries(items.map((x) => [x.key, [x.median, x.p10, x.p90, x.unit]])) }) + '\n');
  writeReport(DIR, result);
  console.log(`\n${items.length} items, ${items.filter((x) => x.over).length} over budget, in ${result.minutes} min${notes.length ? '\n- ' + notes.join('\n- ') : ''}\n${join(DIR, 'report.html')}`);
}
try { await main(); } catch (e) { console.error(e); process.exitCode = 1; } finally { await closeAll(); }
