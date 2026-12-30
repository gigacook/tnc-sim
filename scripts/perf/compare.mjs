#!/usr/bin/env node
/* Before and after: what got better, what got worse, what is only noise.
 *
 *   node scripts/perf/compare.mjs <runA> <runB> [--guard id,id] [--all]
 *
 * A run is a folder in local/perf, or a label (its newest run); several with commas between are put together, sample by
 * sample. That is the way to a safe answer on a busy PC: measure before, after, before, after, then
 *   compare.mjs before-1,before-2 after-1,after-2
 * A run of another checkout is given by its path. Verdicts: stats.mjs. "same" means that the difference is inside what
 * the runs differ by themselves. --all also lists the items that are the same. --guard: exit code 1 when an item under one
 * of these ids got worse, or is missing from the second run. Also written to local/perf/compare-<A>-<B>.html. */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT } from './browser.mjs';
import { esc, page } from './page.mjs';
import { round, summary, under, verdict } from './stats.mjs';

const args = process.argv.slice(2), names = [], guard = []; let all = false;
for (let i = 0; i < args.length; i++) if (args[i] === '--guard') guard.push(...(args[++i] || '').split(',').filter(Boolean)); else if (args[i] === '--all') all = true; else names.push(args[i]);
if (names.length !== 2) { console.error('usage: node scripts/perf/compare.mjs <runA> <runB> [--guard id,id] [--all]'); process.exit(2); }

function one(name) {
  for (const d of [name, join(OUT, name)]) if (existsSync(join(d, 'results.json'))) return join(d, 'results.json');
  const d = existsSync(OUT) && readdirSync(OUT).filter((x) => x.slice(18) === name && existsSync(join(OUT, x, 'results.json'))).sort().pop();
  if (!d) { console.error(`no run "${name}" in ${OUT}`); process.exit(2); }
  return join(OUT, d, 'results.json');
}
function load(list) {
  const runs = list.split(',').map((x) => JSON.parse(readFileSync(one(x), 'utf8'))), items = new Map();
  for (const r of runs) for (const it of r.items) { const had = items.get(it.key); items.set(it.key, had ? { ...it, ...summary([...had.samples, ...it.samples]) } : it); }
  return { name: runs.map((r) => r.label).join('+'), stamps: runs.map((r) => r.stamp), commit: [...new Set(runs.map((r) => r.commit))].join('+'), calibration: runs.reduce((a, r) => a + r.calibration, 0) / runs.length, busy: runs.flatMap((r) => r.busy), items };
}
const A = load(names[0]), B = load(names[1]), drift = B.calibration / A.calibration - 1, busy = Math.max(...A.busy, ...B.busy), rows = [], bad = [];
/* a step below which a difference is the clock's, not the page's: two frames at this PC's 240 Hz for an operation */
const FLOOR = { ms: 1, KB: 0.5, MB: 0.1 };
for (const [key, a] of A.items) {
  const b = B.items.get(key), guarded = guard.some((g) => under(a.id, g)); if (!b) { if (guarded) bad.push(`${key}: not in the second run`); continue; }
  const floor = a.group === 'op' ? 8.4 : a.unit === 'ms' && (a.group === 'steady' || a.group === 'engine') ? 0.2 : FLOOR[a.unit] || 1;
  const v = a.unit === 'ms' ? verdict(a, b, { drift, floor, busy }) : verdict(a, b, { floor });
  rows.push({ key, id: a.id, name: a.name, unit: a.unit, a, b, ...v, budget: b.budget, over: b.budget != null && b.median > b.budget });
  if (guarded && v.verdict === 'worse') bad.push(`${key}: ${a.median} to ${b.median} ${a.unit}`);
}
for (const g of guard) if (!rows.some((r) => under(r.id, g)) && !bad.some((x) => x.startsWith(g))) bad.push(`${g}: not measured`);
if (!rows.length) { console.error('the two runs have no item in common'); process.exit(2); }
const ORDER = { better: 0, worse: 1, same: 2 }; rows.sort((x, y) => ORDER[x.verdict] - ORDER[y.verdict] || Math.abs(y.diff) - Math.abs(x.diff));
const count = (v) => rows.filter((r) => r.verdict === v).length, sign = (v, d = 1) => (v > 0 ? '+' : '') + round(v, d);
const warn = [];
if (Math.abs(drift) > 0.03) warn.push(`the PC itself was ${Math.abs(drift * 100).toFixed(0)} % ${drift > 0 ? 'slower' : 'faster'} in the second run; every verdict allows for it`);
if (busy > 70) warn.push(`other programs kept the PC up to ${busy} % busy, so small differences do not show: measure before and after once more, by turns, and give both (see the head of this file)`);
if (Math.min(...rows.map((r) => Math.min(r.a.n, r.b.n))) < 5) warn.push('some items have fewer than 5 samples');

const shown = all || rows.length <= 12 ? rows : rows.filter((r) => r.verdict !== 'same');
console.log(`${A.name} (${A.commit}) to ${B.name} (${B.commit}): ${count('better')} better, ${count('worse')} worse, ${count('same')} the same\n`);
const w = Math.max(8, ...shown.map((r) => r.key.length));
console.log(`${'item'.padEnd(w)}  ${'before'.padStart(10)} ${'after'.padStart(10)} ${'difference'.padStart(11)} ${'%'.padStart(7)}  ${'noise'.padStart(7)}  verdict`);
for (const r of shown) console.log(`${r.key.padEnd(w)}  ${String(r.a.median).padStart(10)} ${String(r.b.median).padStart(10)} ${sign(r.diff, 2).padStart(11)} ${sign(r.percent).padStart(7)}  ${('±' + round(r.noise, 1)).padStart(7)}  ${r.verdict}${r.over ? ', still over budget' : ''}`);
if (warn.length) console.log('\n- ' + warn.join('\n- '));
if (bad.length) console.log('\nGUARD FAILED\n- ' + bad.join('\n- '));

const MARK = { better: ['▼', 'ok'], worse: ['▲', 'bad'], same: ['=', 'q'] };
const html = page(`${A.name} to ${B.name}`, `<p class="facts">before: ${esc(A.stamps.join(', '))}, commit ${esc(A.commit)}<br>after: ${esc(B.stamps.join(', '))}, commit ${esc(B.commit)}</p>
<p>${count('better')} better, ${count('worse')} worse, ${count('same')} the same (the difference is inside the runs' own spread).</p>${warn.length || bad.length ? `<ul>${[...bad.map((x) => 'Guard failed: ' + x), ...warn].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<table><thead><tr><th>Item</th><th class="r">Before</th><th class="r">After</th><th class="r">Difference</th><th class="r">%</th><th class="r">Noise</th><th>Verdict</th><th class="r">Budget</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.name)}<span class="id">${esc(r.key)}</span></td><td class="r">${r.a.median} ${r.unit}</td><td class="r">${r.b.median} ${r.unit}</td><td class="r">${sign(r.diff, 2)}</td><td class="r">${sign(r.percent)}</td><td class="r q">±${round(r.noise, 1)}</td><td class="${MARK[r.verdict][1]}"><span aria-hidden="true">${MARK[r.verdict][0]}</span> ${r.verdict}</td><td class="r q">${r.budget ?? ''}${r.over ? ' (over)' : ''}</td></tr>`).join('')}</tbody></table>`,
'.id{display:block;font:12px/16px var(--gc-font-mono);color:var(--gc-muted)}.ok{color:var(--gc-success)}.bad{color:var(--gc-danger)}.q{color:var(--gc-muted)}td.ok,td.bad{white-space:nowrap}');
mkdirSync(OUT, { recursive: true });
const out = join(OUT, `compare-${A.name}-${B.name}.html`.replace(/[^\w.+-]/g, '-')); writeFileSync(out, html);
console.log('\n' + out);
process.exitCode = bad.length ? 1 : 0;
