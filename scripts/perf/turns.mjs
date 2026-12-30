#!/usr/bin/env node
/* Did the change help? Measures the page before and after it by turns, so that both see the same PC whatever else runs on it,
 * then compares (compare.mjs, whose exit code this returns).
 *
 *   python build.py && mkdir -p local/perf/before && cp index.html local/perf/before/      before you change anything
 *   ... change, python build.py ...
 *   node scripts/perf/turns.mjs --before local/perf/before --only op.seek --guard op.seek,op.view
 *
 * Operations (op.*): both pages are open in one browser and take every other sample, a second apart: a single one takes about
 * a minute. Everything else (load, size, engine, steady, run) is measured by measure.mjs, whole runs by turns.
 *
 *   --before, --after   an index.html, or a folder with one (another checkout, a copy); --after is this checkout by default.
 *                       Engine items take sim/engine/tnc_core.wasm from the same folder, or this checkout's when it has none.
 *   --only ID,ID        what to measure (measure.mjs --list): needed
 *   --turns N           default 16 for operations, 6 for the rest    --runs N   samples per turn for the rest (default 2)
 *   --gl, --cpu         as in measure.mjs                            --guard    as in compare.mjs */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { calibrate, closeAll, launch, OUT, ROOT, simPage, timeOp } from './browser.mjs';
import { operations, prepare } from './ops.mjs';
import { budgetOf, summary, under } from './stats.mjs';

const args = process.argv.slice(2), opt = { runs: '2', after: ROOT };
for (let i = 0; i < args.length; i += 2) opt[args[i].replace(/^--/, '')] = args[i + 1];
if (!opt.before || !opt.only) { console.error('usage: node scripts/perf/turns.mjs --before <index.html or folder> [--after ...] --only <id,id> [--turns N] [--runs N] [--gl soft] [--cpu 4] [--guard id,id]'); process.exit(2); }
const pageOf = (p) => { const f = statSync(p, { throwIfNoEntry: false })?.isDirectory() ? join(p, 'index.html') : p; if (!existsSync(f)) { console.error(`no page: ${f}`); process.exit(2); } return resolve(f); };
const sides = { before: pageOf(opt.before), after: pageOf(opt.after) }, asked = opt.only.split(',').filter(Boolean), isOp = (id) => id === 'op' || id.startsWith('op.');
const cpu = Math.max(1, +opt.cpu || 1), gl = opt.gl || 'gpu', mode = gl + (cpu > 1 ? `-cpu${cpu}` : ''), tag = `${asked[0]}-${Date.now().toString(36)}`;
const node = (file, a, env) => spawnSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url)), ...a], { stdio: ['ignore', env ? 'ignore' : 'inherit', 'inherit'], env: { ...process.env, ...env } }).status;
const order = (i) => (i % 2 ? ['after', 'before'] : ['before', 'after']);

/** every other sample: two pages of each kind of operation (op.seek, op.dialog ...) in one browser */
async function pairs(ids, turns) {
  const browser = await launch(gl), speed = calibrate(), items = { before: [], after: [] }, notes = [];
  const open = async (s, phone) => { const p = await simPage(browser, { cpu, url: pathToFileURL(sides[s]).href, ...(phone ? { width: 390, height: 844, phone: true } : {}) }); await prepare(p.page); return p; };
  const first = await open('before'), names = await first.page.evaluate(() => Object.fromEntries(['426', '430'].map((m) => [m, Object.keys(__perf.ui.state.pgms[m]).filter((n) => !/^PERF_/.test(n))]))); await first.close();
  const kinds = new Map(); for (const o of operations(names)) if (ids.some((a) => under(o.id, a))) { const k = o.id.split('.')[1] + (o.phone ? ' phone' : ''); kinds.set(k, [...(kinds.get(k) || []), o]); }
  for (const list of kinds.values()) {
    const on = { before: await open('before', list[0].phone), after: await open('after', list[0].phone) };
    for (const op of list) {
      const got = { before: [], after: [] };
      try { for (let i = -1; i < turns; i++) { const r = {}; for (const s of order(i + 1)) r[s] = (await timeOp(on[s], op, i)).ms; if (i >= 0) for (const s in r) got[s].push(r[s]); } } catch (e) { notes.push(`${op.id}: ${got.before.length} turns; then: ${String(e.message).split('\n')[0]}`); }
      const n = Math.min(got.before.length, got.after.length); if (!n) continue;
      for (const s in got) { const b = budgetOf(op.id, mode); items[s].push({ key: `${op.id}@${mode}`, id: op.id, mode, group: op.group || 'op', name: op.name, unit: 'ms', ...summary(got[s]), samples: got[s].slice(0, n), budget: b ? b.max : null }); }
      console.log(`  ${op.id}: ${n} turns`);
    }
    for (const s in on) { if (on[s].errors.length) notes.push(`page errors (${s}): ${[...new Set(on[s].errors)].slice(0, 3).join(' | ')}`); await on[s].close(); }
  }
  for (const n of notes) console.log('! ' + n);
  if (!items.before.length) return null;
  const at = new Date(), stamp = new Date(at - at.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/:/g, '');
  const head = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  return Object.keys(sides).map((s) => { const label = `${s}-${tag}`, dir = join(OUT, `${stamp}-${label}`); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'results.json'), JSON.stringify({ tool: 1, label, stamp, pairs: tag, page: sides[s], commit: head, calibration: speed, busy: [], notes, items: items[s] }, null, 1)); return label; });
}
/** whole runs by turns, for what needs a page or a process of its own each time */
function wholeRuns(ids, turns) {
  const labels = { before: [], after: [] }, more = ['gl', 'cpu'].flatMap((k) => (opt[k] ? [`--${k}`, opt[k]] : []));
  for (let i = 0; i < turns; i++) for (const s of order(i)) {
    const wasm = join(dirname(sides[s]), 'sim', 'engine', 'tnc_core.wasm'), label = `${s}-${tag}-${i + 1}`; console.log(`  turn ${i + 1} of ${turns}: ${s}`);
    if (node('./measure.mjs', ['--only', ids.join(','), '--runs', opt.runs, '--label', label, '--no-flame', ...more], { TNC_PERF_PAGE: sides[s], ...(existsSync(wasm) ? { TNC_WASM: wasm } : {}) })) { console.error(`the measurement of "${s}" failed; run it alone to see why`); return null; }
    labels[s].push(label);
  }
  return [labels.before.join(','), labels.after.join(',')];
}

let code = 0;
try {
  for (const [ids, how, n] of [[asked.filter(isOp), pairs, 16], [asked.filter((x) => !isOp(x)), wholeRuns, 6]]) {
    if (!ids.length) continue;
    const runs = await how(ids, +opt.turns || n), guard = (opt.guard || '').split(',').filter((g) => g && isOp(g) === (how === pairs));
    code = Math.max(code, runs ? node('./compare.mjs', [...runs, ...(guard.length ? ['--guard', guard.join(',')] : [])]) : 1);
  }
} finally { await closeAll(); }
process.exitCode = code;
