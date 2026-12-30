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

/**
 * The verdict on one item measured by turns: turns = [[samples before, samples after], ...]. Each turn is judged by itself,
 * after against before, because the whole PC can be more than twice as slow in one turn as in another. The difference is the
 * median of the turns' own. It counts when it is over 3 %, over one step of the clock (`floor`), and
 * the range that holds the true median with some 97 % certainty (sign test, no assumption about the noise; with 6 turns all
 * of them) lies on one side of zero. Under 6 turns nothing is certain: three turns of one build agree one time in four.
 */
export function byTurns(turns, { floor = 1 } = {}) {
  const pair = turns.map(([a, b]) => [quantile(a, 0.5), quantile(b, 0.5)]).filter(([a]) => a > 0), n = pair.length;
  if (!n) return { diff: 0, noise: floor, percent: 0, verdict: 'same' };
  const base = quantile(pair.map((p) => p[0]), 0.5), diff = quantile(pair.map(([a, b]) => b - a), 0.5), part = pair.map(([a, b]) => b / a - 1).sort((x, y) => x - y), mid = quantile(part, 0.5);
  let cut = 0; for (let k = 0, term = 0.5 ** n, sum = 0; k < n / 2; k++) { sum += term; if (sum * 2 > 0.025) break; cut = k; term *= (n - k) / (k + 1); }
  const lo = part[cut], hi = part[n - 1 - cut], noise = Math.max((hi - lo) / 2, 0.03, floor / base);
  const sure = lo * hi > 0 && Math.abs(mid) > Math.max(0.03, floor / base);
  return { diff, noise: noise * base, percent: mid * 100, verdict: !sure ? 'same' : n < 6 ? 'unsure' : mid < 0 ? 'better' : 'worse' };
}

/** measured by turns: as many runs of each side, and each one's nearest neighbour in time is of the other side */
export function interleaved(a, b) {
  const A = [...a].sort(), B = [...b].sort();
  return A.length > 1 && A.length === B.length && A.every((x, i) => i === 0 || (x > B[i - 1] && B[i] > A[i - 1]));
}

/**
 * May two runs be compared at all? Not when other programs took far more of the PC during one of them: one build measured on
 * a full PC and again on a half empty one came out up to four times "better" on 36 of 220 items. `a`, `b`: how busy the PC was
 * during the part of the run this item belongs to, in %, or undefined where it was not written down.
 */
export const comparable = (a, b) => a == null || b == null || Math.abs(a - b) <= 15;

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
