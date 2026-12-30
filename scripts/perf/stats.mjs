// Numbers for scripts/perf: percentiles, the noise of an item, the verdict between two runs, the budget of an item.
import { readFileSync } from 'node:fs';

export const round = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

/** the p-th quantile (0..1) of a list, linear between neighbours */
export function quantile(list, p) {
  const s = [...list].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const i = (s.length - 1) * p, lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
}

/** what is kept of a list of samples */
export function summary(samples) {
  const v = samples.filter(Number.isFinite);
  const d = v.length && Math.max(...v.map(Math.abs)) < 10 ? 3 : 1;
  return { n: v.length, median: round(quantile(v, 0.5), d), p10: round(quantile(v, 0.1), d), p90: round(quantile(v, 0.9), d), min: round(Math.min(...v), d), max: round(Math.max(...v), d), samples: v.map((x) => round(x, d)) };
}

/** half the width of an item's bar from the 10th to the 90th percentile */
const half = (s) => (s.p90 - s.p10) / 2;

/**
 * The verdict on one item between two runs. The noise is the two half bars together (they would have to part for the
 * difference to count), at least 3 % and at least one step of the clock (`floor`), plus how much faster or slower the whole
 * PC was (`drift`, the calibration loop of the two runs), and up to half as much again when other programs had more than
 * half of the PC (`busy`, %): two runs of one build on a full PC differ by more than either run's own spread shows.
 */
export function verdict(a, b, { drift = 0, floor = 1, busy = 0 } = {}) {
  const diff = b.median - a.median;
  const noise = Math.max(half(a) + half(b), a.median * 0.03, floor) * (1 + Math.max(0, busy - 50) / 100) + Math.abs(drift) * a.median;
  return { diff, noise, percent: a.median ? (diff / a.median) * 100 : 0, verdict: Math.abs(diff) <= noise ? 'same' : diff < 0 ? 'better' : 'worse' };
}

/** a spread that says more about the PC than about the item: such an item is measured a second time (all samples count) */
export const wild = (samples, step = 4.5) => { const s = summary(samples); return s.p90 - s.p10 > Math.max(s.median * 0.35, 2 * step); };

/** does `id` fall under one of the asked ids? "op.view" takes op.view.plan, not op.viewer */
export const under = (id, asked) => id === asked || id.startsWith(asked + '.');

const { modes: MODES, rules: RULES } = JSON.parse(readFileSync(new URL('./budgets.json', import.meta.url), 'utf8'));
/** the budget of an item, {max, why}, or null: how a rule is chosen is said at the head of budgets.json */
export function budgetOf(id, mode) {
  let best = null;
  for (const r of RULES) if (under(id, r.id) && (!r.mode || r.mode === mode) && (!best || r.id.length > best.id.length || (r.id.length === best.id.length && r.mode))) best = r;
  const times = best && !best.mode && !best.fixed && MODES[mode] ? MODES[mode].times : 1;
  return best && best.max != null && times != null ? { max: best.max * times, why: best.why + (times === 1 ? '' : ` Here ${times} times as much: ${MODES[mode].why}`) } : null;
}
