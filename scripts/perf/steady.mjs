// A program running: NC START to PROGRAM END at every speed, and what one frame costs while it runs (effects on and off),
// while nothing runs, and while the view is turned; memory growth, garbage collection, and the split of a frame.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cpuProfile, simPage, timeOp } from './browser.mjs';
import { flameHtml, hot, tree } from './flame.mjs';
import { phases, TRACE } from './load.mjs';
import { prepare } from './ops.mjs';
import { quantile, round } from './stats.mjs';

const MAX = [['NAMEPLATE.H', '426'], ['07_HELIX_BORE.H', '426'], ['08_CONTOUR_ISLAND.H', '426'], ['16_5511_SHOWCASE.H', '426'], ['HEXKEY24.H', '430'], ['TWOPART.H', '430'], ['PERF_LONG.H', '426']];
const SPEEDS = [1, 4, 16, 50];
const PARTS = [['cut', 'cutting the height field (engine)'], ['mesh', 'updating the stock mesh'], ['draw', 'three.js drawing'], ['effects', 'chips, coolant, smoke, force zones'], ['text', 'position, times and labels'], ['rest', 'everything else (the tick itself, the browser)']];
export const list = () => [
  ...SPEEDS.map((s) => ({ id: `run.${s}x`, name: `Run to PROGRAM END at ${s}x: time lost against the machine's own clock` })),
  ...MAX.map(([n]) => ({ id: 'run.max.' + n.replace(/\.H$/, ''), name: `Run to PROGRAM END at MAX: ${n.replace(/\.H$/, '')}` })),
  ...[1, 16, 50].flatMap((s) => [['fx', 'effects on'], ['nofx', 'effects off']].map(([k, n]) => ({ id: `steady.${s}x.${k}`, name: `One frame at ${s}x, ${n} (95th percentile)` }))),
  { id: 'steady.idle', name: 'One frame with nothing running (95th percentile)' }, { id: 'steady.idle.cpu', name: 'Processor use with nothing running, page and graphics process' }, { id: 'steady.orbit', name: 'One frame while the view is turned with the mouse (95th percentile)' },
  { id: 'steady.heap', name: 'JavaScript memory growth while running at 16x, per minute' }, { id: 'steady.gc', name: 'Longest garbage-collection pause while running at 50x' },
  ...PARTS.map(([k, n]) => ({ id: 'steady.part.' + k, name: 'Per frame at 16x: ' + n }))];
const NAME = Object.fromEntries(list().map((x) => [x.id, x.name]));

/** every frame for `ms` milliseconds */
const watch = (page, ms) => page.evaluate(async (ms) => {
  const r = __perf.ui.renderer, S = __perf.S, at = performance.now(), t = S.t;
  r.info.autoReset = false; r.info.reset(); __perf.spans = [];
  await new Promise((ok) => setTimeout(ok, ms));
  const f = __perf.spans, n = f.length, i = r.info; __perf.spans = null; i.autoReset = true;
  return { work: f.map((x) => x.end - x.start), gaps: f.slice(1).map((x, k) => x.start - f[k].start), ms: performance.now() - at, sim: S.t - t,
    calls: i.render.calls / n, triangles: i.render.triangles / n, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length };
}, ms);
function frames(w, speed) {
  const g = w.gaps;
  return { 'frames per second': round(w.work.length / w.ms * 1000), 'work per frame, median ms': round(quantile(w.work, 0.5), 2), 'longest frame work ms': round(Math.max(...w.work)), 'time between frames, median ms': round(quantile(g, 0.5)), '95 % ms': round(quantile(g, 0.95)), 'longest ms': round(Math.max(...g)),
    'frames later than two 60 Hz steps': g.filter((x) => x > 33.4).length, 'draw calls': round(w.calls, 0), triangles: round(w.triangles, 0), geometries: w.geometries, textures: w.textures, 'shader programs': w.programs, ...(speed ? { 'machine time kept, %': round(w.sim / (w.ms / 1000 * speed) * 100) } : {}) };
}

/** a sample belongs to the innermost part it runs in */
function split(profile) {
  const t = tree(profile), out = Object.fromEntries(PARTS.map(([k]) => [k, 0]));
  (function walk(n, part) {
    if (/^(applyCuts|cutSeg|rewind)$/.test(n.fn)) part = 'cut';
    else if (n.fn === 'paintHM') part = 'mesh';
    else if (n.module === 'sim/ui.js' && n.fn === 'draw') part = 'draw';
    else if (/^sim\/(fx|chips|coolant|coolant-rules|zones)\.js$/.test(n.module) && part !== 'draw') part = 'effects';
    else if (n.module === 'sim/callouts.js' || /^(renderDro|renderKV|hdrStat|flowHighlight|markRows)$/.test(n.fn)) part = 'text';
    if (n !== t.root) out[part || 'rest'] += n.self;
    for (const c of n.kids.values()) walk(c, part);
  })(t.root, null);
  return out;
}

export async function run(t, browser) {
  const p = await simPage(browser, { cpu: t.cpu }), { page, cdp } = p, env = { ...p, page };
  await prepare(page); await page.evaluate(() => { __perf.S = __perf.ui.state; });      // kept: asking the simulator for its state wakes its drawing loop
  const running = { mode: 'full', at: 0.1 }, fx = (on) => ({ fx: on, fxCool: on, fxFire: false, labels: true });
  const home = (h) => page.evaluate((h) => { __perf.home(h); return __perf.idle(300); }, h);
  const start = async (h) => { await home({ ...running, ...h }); await page.keyboard.press('Space'); await page.waitForTimeout(400); };

  for (const s of SPEEDS) if (t.want(`run.${s}x`) && !(t.light && s === 1)) {
    const op = { home: { mode: 'full', pgm: 'PERF_SHORT.H', speed: s }, act: () => page.keyboard.press('Space'), until: 'S.t>=S.total-1e-6&&!S.running' }, samples = [], n = s === 1 ? Math.min(t.runs, 3) : t.runs;
    let ideal = 0;
    for (let i = 0; i < n; i++) { const r = await timeOp(env, op); ideal = await page.evaluate((s) => __perf.ui.state.total / s * 1000, s); samples.push(r.ms - ideal); }
    t.add({ id: `run.${s}x`, name: NAME[`run.${s}x`], unit: 'ms', group: 'run', samples, info: { 'machine time ms': round(ideal, 0), 'took ms': round(quantile(samples, 0.5) + ideal, 0) }, code: 'sim/ui.js tick' });
  }
  for (const [n, machine] of MAX) {
    const id = 'run.max.' + n.replace(/\.H$/, ''); if (!t.want(id) || (t.light && !/^(NAMEPLATE|08_)/.test(n))) continue;
    await t.op(env, { id, name: NAME[id], group: 'run', home: { mode: 'full', pgm: n, machine, speed: 0 }, act: () => page.keyboard.press('Space'), until: '!S.running&&S.t>0', code: 'sim/ui.js runMax, applyCuts' });
  }
  const modes = [1, 16, 50].flatMap((s) => [['fx', true], ['nofx', false]].map(([k, on]) => [`steady.${s}x.${k}`, s, on]));
  for (const [id, speed, on] of modes) {
    if (!t.want(id) || (t.light && id !== 'steady.1x.fx' && id !== 'steady.16x.fx')) continue;
    const samples = []; let w;
    for (let i = 0; i < t.runs; i++) { await start({ speed, ...fx(on) }); w = await watch(page, 1500); samples.push(quantile(w.work, 0.95)); }
    t.add({ id, name: NAME[id], unit: 'ms', group: 'steady', samples, info: frames(w, speed), code: 'sim/ui.js tick' });
  }
  if (t.want('steady.idle')) {
    const b = await browser.newBrowserCDPSession(), cpu = async () => Object.fromEntries((await b.send('SystemInfo.getProcessInfo')).processInfo.map((x) => [x.type + x.id, x]));
    await home({}); await page.waitForTimeout(8000);          // the comet runs along the block's path twice, up to 6.4 s
    const samples = [], cores = []; let w, use = {};
    for (let i = 0; i < t.runs; i++) {
      const c0 = await cpu(), a = Date.now(); w = await watch(page, 1000); const c1 = await cpu(), s = (Date.now() - a) / 1000;
      use = {}; for (const k in c1) if (/^(renderer|GPU)/.test(k)) { const y = k.replace(/\d+/, ''); use[y] = (use[y] || 0) + (c1[k].cpuTime - (c0[k]?.cpuTime || 0)) / s * 100; }
      samples.push(quantile(w.work, 0.95)); cores.push((use.renderer || 0) + (use.GPU || 0));
    }
    await b.detach();
    t.add({ id: 'steady.idle.cpu', name: NAME['steady.idle.cpu'], unit: '% of one core', group: 'steady', samples: cores, info: frames(w), code: 'sim/ui.js tick, rest' });
    t.add({ id: 'steady.idle', name: NAME['steady.idle'], unit: 'ms', group: 'steady', samples, info: { ...frames(w), 'page process, % of one core': round(use.renderer), 'graphics process, % of one core': round(use.GPU) }, code: 'sim/ui.js tick draws every frame' });
  }
  if (t.want('steady.orbit')) {
    const samples = []; let w;
    for (let i = 0; i < t.runs; i++) {
      await home({}); const b = await page.locator('#gl').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y); await page.mouse.down(); const all = watch(page, 900); await page.mouse.move(x + 260, y + 90, { steps: 45 }); w = await all; await page.mouse.up(); samples.push(quantile(w.work, 0.95));
    }
    t.add({ id: 'steady.orbit', name: NAME['steady.orbit'], unit: 'ms', group: 'steady', samples, info: frames(w), code: 'three.js OrbitControls' });
  }
  if (t.want('steady.heap') && !t.light) {
    const used = async () => { await cdp.send('HeapProfiler.collectGarbage'); return page.evaluate(() => performance.memory.usedJSHeapSize / 1024); };
    await start({ speed: 16, ...fx(true) }); await page.waitForTimeout(2000);
    const samples = []; let a = await used(), at = Date.now();
    for (let i = 0; i < t.runs; i++) { await page.waitForTimeout(8000); const b = await used(), now = Date.now(); samples.push((b - a) / (now - at) * 60000); a = b; at = now; }
    t.add({ id: 'steady.heap', name: NAME['steady.heap'], unit: 'KB', group: 'steady', samples, info: { 'heap now, MB': round(a / 1024) }, code: 'after a forced collection every 8 s' });
  }
  if (t.want('steady.gc')) {
    const samples = []; let info = {};
    for (let i = 0; i < t.runs; i++) {
      await start({ speed: 50, ...fx(true) }); await browser.startTracing(page, { categories: TRACE }); await page.waitForTimeout(2000);
      const buf = await browser.stopTracing(), ph = phases(JSON.parse(buf.toString()));
      samples.push(Math.max(0, ...ph.pauses)); info = { 'pauses in 2 s': ph.pauses.length, 'together ms': round(ph.pauses.reduce((a, b) => a + b, 0)) };
      if (i === t.runs - 1) t.save(`frame@${t.mode}.trace.json.gz`, gzipSync(buf));
    }
    t.add({ id: 'steady.gc', name: NAME['steady.gc'], unit: 'ms', group: 'steady', samples, info });
  }
  if (t.want('steady.part')) {
    const got = {}; let n = 0, last = null;
    for (let i = 0; i < t.runs; i++) {
      await start({ speed: 16, ...fx(true) });
      const file = t.path(`frame@${t.mode}.cpuprofile`), { profile, result } = await cpuProfile(cdp, () => watch(page, 1500), { interval: 200, file });
      n = result.work.length; last = profile; for (const [k, v] of Object.entries(split(profile))) { got[k] ||= []; got[k].push(v / n); }
    }
    for (const [k] of PARTS) t.add({ id: 'steady.part.' + k, name: NAME['steady.part.' + k], unit: 'ms', group: 'steady', samples: got[k] });
    const h = hot(tree(last)); for (const l of [h.self, h.under, h.modules]) l.forEach((x) => { x.ms = round(x.ms / n, 3); }); h.total = round(h.total / n, 2);
    writeFileSync(t.path(`frame@${t.mode}.html`), flameHtml(last, { title: `One frame while a program runs at 16x (${t.mode})`, note: `NAMEPLATE, effects on. The mean of ${n} frames.`, per: n }));
    t.flame('steady', `frame@${t.mode}`, h);
  }
  if (p.errors.length) t.note(`page errors while running (${t.mode}): ${[...new Set(p.errors)].slice(0, 3).join(' | ')}`);
  await p.close();
}
