// The arithmetic of scripts/perf that needs no browser: node --test tests/perf/tool.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { restoring } from '../../scripts/perf/dev.mjs';
import { hot, tree } from '../../scripts/perf/flame.mjs';
import { budgetOf, byTurns, comparable, interleaved, quantile, summary, under, verdict, wild } from '../../scripts/perf/stats.mjs';

test('summary: median, percentiles, what is not a number is left out', () => {
  const s = summary([30, 10, 20, NaN, 40, 50]);
  assert.deepEqual([s.n, s.median, s.min, s.max, s.p10, s.p90], [5, 30, 10, 50, 14, 46]);
  assert.equal(quantile([1, 2], 0.5), 1.5);
});

test('verdict: a difference inside the spread is "same", outside it is not, and a slower PC is allowed for', () => {
  const a = summary([100, 104, 96, 102, 98]), near = summary([103, 107, 99, 105, 101]), far = summary([60, 62, 58, 61, 59]);
  assert.equal(verdict(a, near).verdict, 'same');
  assert.equal(verdict(a, far).verdict, 'better');
  assert.equal(verdict(far, a).verdict, 'worse');
  assert.equal(verdict(a, summary([115, 115, 115, 115, 115])).verdict, 'worse');
  assert.equal(verdict(a, summary([115, 115, 115, 115, 115]), { drift: 0.15 }).verdict, 'same');
  assert.equal(verdict(summary([100, 104, 96]), summary([109, 113, 105])).verdict, 'worse');
  assert.equal(verdict(summary([100, 104, 96]), summary([109, 113, 105]), { busy: 100 }).verdict, 'same');
  assert.equal(verdict(summary([2, 2, 2]), summary([5, 5, 5]), { floor: 4.5 }).verdict, 'same');
});

test('byTurns: each turn against itself, so a PC that is three times slower for a while changes nothing', () => {
  const pc = [700, 710, 265, 270, 260, 690, 280, 266], turns = (f) => pc.map((v, i) => [[v], [f(v, i)]]);
  assert.equal(byTurns(turns((v) => v * 0.8)).verdict, 'better');
  assert.equal(byTurns(turns((v) => v * 1.2)).verdict, 'worse');
  assert.equal(byTurns(turns((v, i) => v * (i % 2 ? 1.1 : 0.91))).verdict, 'same');
  assert.equal(byTurns(turns((v) => v * 0.98)).verdict, 'same');
  assert.equal(byTurns(turns((v) => v + 5), { floor: 8.4 }).verdict, 'same');
  assert.equal(byTurns(turns((v) => v * 0.5).slice(0, 5)).verdict, 'unsure');
  assert.equal(byTurns([]).verdict, 'same');
});

test('compare: by turns is recognised; else not when the PC was much busier during one of the runs', () => {
  assert.equal(interleaved(['T1', 'T4', 'T5'], ['T2', 'T3', 'T6']), true);
  assert.equal(interleaved(['T1', 'T2'], ['T3', 'T4']), false);
  assert.equal(interleaved(['T1'], ['T2']), false);
  assert.equal(comparable(93, 62), false);
  assert.equal(comparable(60, 70), true);
  assert.equal(comparable(undefined, 70), true);
});

test('wild: only a spread that is large beside the item and beside one frame', () => {
  assert.equal(wild([5, 6, 9, 5, 6]), false);
  assert.equal(wild([300, 310, 320, 305, 315]), false);
  assert.equal(wild([100, 200, 110, 105, 220]), true);
});

test('ids: a start covers what is under it, not what only begins alike', () => {
  assert.ok(under('op.view.top', 'op.view') && under('op.view', 'op.view'));
  assert.ok(!under('op.viewer', 'op.view'));
});

test('budgets: every rule says why; the longest id wins, then the mode', () => {
  const { rules } = JSON.parse(readFileSync(new URL('../../scripts/perf/budgets.json', import.meta.url), 'utf8'));
  for (const r of rules) assert.ok(r.id && r.why && (r.max === null || r.max > 0), JSON.stringify(r));
  assert.equal(new Set(rules.map((r) => r.id + '@' + (r.mode || ''))).size, rules.length, 'a rule is there twice');
  assert.equal(budgetOf('op.view.top', 'gpu').max, 17);
  assert.equal(budgetOf('op.open.NAMEPLATE', 'gpu').max, 100);
  assert.equal(budgetOf('op.open.NAMEPLATE', 'gpu-cpu4').max, 200);
  assert.equal(budgetOf('load.cold.frame', 'gpu-cpu4').max, 3000);
  assert.equal(budgetOf('load.heap', 'gpu-cpu4').max, budgetOf('load.heap', 'gpu').max);
  assert.equal(budgetOf('op.seek.back', 'soft'), null, 'software WebGL is not judged');
});

test('flame: times add up, idle is left out, only the marked stretch counts', () => {
  const at = (functionName, module) => ({ functionName, module, line: 1 });
  const nodes = [{ id: 1, callFrame: at('(root)', 'browser'), children: [2, 4] }, { id: 2, callFrame: at('tick', 'sim/ui.js'), children: [3] }, { id: 3, callFrame: at('cut', 'tnc_core.wasm') }, { id: 4, callFrame: at('(idle)', 'browser') }];
  const p = { nodes, startTime: 0, endTime: 5000, samples: [2, 3, 3, 4], timeDeltas: [0, 1000, 1000, 1000] };
  const t = tree(p), h = hot(t);
  assert.equal(t.total, 3); assert.equal(t.idle, 2);
  assert.deepEqual(h.self.map((x) => [x.fn, x.ms]), [['cut', 2], ['tick', 1]]);
  assert.deepEqual(h.under.map((x) => [x.fn, x.ms]), [['tick', 3], ['cut', 2]]);
  assert.equal(tree({ ...p, part: [1500, 2500] }).total, 1);
});

test('restoring: puts back a generated file, never a source file that somebody edited meanwhile', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tnc-perf-test-')), at = (f) => join(dir, f), git = (...a) => assert.equal(spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir }).status, 0);
  try {
    mkdirSync(at('docs/sim'), { recursive: true }); mkdirSync(at('sim')); git('init', '-q');
    for (const f of ['docs/sim/index.html', 'docs/index.html', 'sim/ui.js']) writeFileSync(at(f), 'old\n');
    git('add', '.'); git('commit', '-q', '--no-verify', '-m', 'start');
    writeFileSync(at('docs/index.html'), 'built before\n');
    await restoring(() => { for (const f of ['docs/sim/index.html', 'sim/ui.js']) writeFileSync(at(f), 'new\n'); }, dir);
    assert.deepEqual(['docs/sim/index.html', 'docs/index.html', 'sim/ui.js'].map((f) => readFileSync(at(f), 'utf8').trim()), ['old', 'built before', 'new']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
