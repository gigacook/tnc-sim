/* ==========================================================================
 * TNC 426 simulator  --  jobs/jobs.js
 * Jobs (P3 part 1b): one machine, one order, five units. A job is plain data (jobs/job1.js ...); this file is the
 * part that judges it. Pure: no DOM, no storage. Runs in the browser and in node (tests/jobs.js).
 *
 *   TNC_JOBS.add(job) / .list / .byId(id)
 *   TNC_JOBS.program(job, stage)            the job's program at a stage: 'reference', 'handover' or a named stage
 *   TNC_JOBS.inspect(job, text)             one run on the engine: errors, events, cycle time, every drawing dimension
 *   TNC_JOBS.judge(job, unitIndex, text)    the unit's verdict: {pass, faults, rows, seconds, scrap, toolsBroken}
 *   TNC_JOBS.fresh(job) / .record(job, state, unitIndex, result) / .canOpen(state, i)     progress and the run ledger
 *   TNC_JOBS.bill(job, ledger, seconds)     the bill: tools, machine hours, blanks, scrap, against the quote and the budget
 *
 * The measuring is done on the engine's own tool path: where the cutter's edge was (tool centre and the tool
 * table's radius) while it fed below the blank top. It is the simulated part, not a part off a real machine.
 * The engine is the one the simulator runs (sim/engine.js, tnc-core as WebAssembly), with the job's own tools.
 * ========================================================================== */
var TNC_JOBS = (function () {
  'use strict';
  let NODE = typeof module !== 'undefined' && typeof require === 'function' && typeof window === 'undefined';
  let E = (typeof TNC_ENGINE !== 'undefined' && TNC_ENGINE) || (NODE ? require('../engine.js') : null);
  let MACHINES = (typeof TNC_MACHINE_CONFIGS !== 'undefined' && TNC_MACHINE_CONFIGS) || (NODE ? require('../machines.js') : {});
  let HOLDER_A = 100;            // sim/tools3d.js HOLDERS.ISO50.A, the simulator's default holder
  let SAFE_Z = 20;               // mm above the blank top: where the program must end
  let JOBS = [];

  function add(job) { if (!byId(job.id)) JOBS.push(job); JOBS.sort(function (a, b) { return a.n - b.n; }); return job; }
  function byId(id) { for (let i = 0; i < JOBS.length; i++) if (JOBS[i].id === id) return JOBS[i]; return null; }
  function r3(v) { return Math.round(v * 1000) / 1000; }

  /* ---------- the job's programs: the showcase program is the part, the stages are edits planted in it ---------- */
  function showcaseText(file) {
    let t = null;
    if (typeof window !== 'undefined' && window.TNC_SHOWCASE && window.TNC_SHOWCASE.sources) t = window.TNC_SHOWCASE.sources[file];
    else if (NODE) { let fs = require('fs'), f = require('path').join(__dirname, '..', '..', 'examples', 'showcase', file); if (fs.existsSync(f)) t = fs.readFileSync(f, 'utf8'); }
    return t == null ? null : String(t).replace(/\r\n/g, '\n');
  }
  /* an edit is {find, put, all}: a text that must be there, or the stage is refused (the showcase file changed under it) */
  function applyEdits(text, edits, name) {
    (edits || []).forEach(function (e) {
      if (text.indexOf(e.find) < 0) throw new Error('job stage ' + name + ': "' + e.find + '" is not in the program');
      text = e.all ? text.split(e.find).join(e.put) : text.replace(e.find, function () { return e.put; });
    });
    return text;
  }
  function program(job, stage) {
    /* part.text: a job that carries its own program (jobs 17-20: no showcase file) */
    let ref = job.part.text != null ? String(job.part.text).replace(/\r\n/g, '\n') : showcaseText(job.part.showcase);
    if (ref == null) return null;
    if (!stage || stage === 'reference') return ref;
    let st = job.stages[stage];
    if (!st) throw new Error('job ' + job.id + ': no stage ' + stage);
    return applyEdits(st.from ? program(job, st.from) : ref, st.edits, stage);
  }

  /* ---------- one run on the engine ---------- */
  function inspect(job, text) {
    let out = { errors: [], events: [], completed: false, seconds: null, env: {}, rows: [] };
    if (!E || !E.ready()) throw new Error('TNC engine not loaded');
    let tools = E.TOOLS.filter(function (t) { return job.tools.indexOf(t.t) >= 0; });
    let r = E.run(String(text || ''), { tools: tools, machine: MACHINES[job.machine] || null, holder: { stack: function () { return HOLDER_A; } } });
    out.errors = r.errors.map(function (e) { return { block: e.block, msg: e.msg }; });
    if (out.errors.length || !r.moves.length) { if (!out.errors.length) out.errors.push({ block: 0, msg: 'NO MOVES TO RUN' }); out.rows = rows(job, out.env); return out; }
    let st = r.stock, ex = E.SIM.expand(r), g = E.SIM.grid(st, ex.segs);
    let was = E.STOCK.VICE.on; E.STOCK.VICE.on = true;
    let ev; try { ev = E.SIM.analyse(r, ex, g); } finally { E.STOCK.VICE.on = was; }
    out.events = ev.map(function (e) { return { code: e.code, sev: e.sev, block: e.block, msg: e.msg }; });
    let exec = {}; r.exec.forEach(function (i) { exec[i] = 1; });
    let ended = r.blocks.some(function (b, i) { return exec[i] && /\bM(2|30)\b/.test(String(b.raw || '').replace(/;.*/, '')); });
    let last = r.moves[r.moves.length - 1];
    out.completed = ended && !!last && last.to.z >= st.z1 + SAFE_Z - 1e-9;
    out.seconds = r.stats.cycleTime;
    out.blank = { x: [st.x0, st.x1], y: [st.y0, st.y1], z: [st.z0, st.z1] };
    /* per tool: the box the cutter's edge swept while feeding below the blank top, and the deepest point */
    out.process = {};             // per tool, while it cut: the highest cutting speed (m/min) and whether it cut dry
    ex.segs.forEach(function (s) {
      if (s.kind !== 'feed' || s.probe || !s.spindle) return;
      [s.a, s.b].forEach(function (q) {
        if (!(q.z < st.z1 - 1e-6)) return;
        if (!out.process[s.tool]) out.process[s.tool] = { vc: 0, dry: false };
        const p = out.process[s.tool];
        p.vc = Math.max(p.vc, r3(Math.PI * 2 * s.toolR * Math.abs(s.spindle) / 1000)); if (!s.coolant) p.dry = true;
        if (!out.env[s.tool]) out.env[s.tool] = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z: Infinity };
        const e = out.env[s.tool];
        e.x0 = Math.min(e.x0, q.x - s.toolR - st.x0); e.x1 = Math.max(e.x1, q.x + s.toolR - st.x0);
        e.y0 = Math.min(e.y0, q.y - s.toolR - st.y0); e.y1 = Math.max(e.y1, q.y + s.toolR - st.y0);
        e.z = Math.min(e.z, q.z - st.z1);
      });
    });
    out.rows = rows(job, out.env);
    return out;
  }
  /* every dimension of the drawing against what was cut */
  function rows(job, env) {
    return job.drawing.dims.map(function (d) {
      let e = env[d.tool], m = null;
      if (e) m = d.what === 'depth' ? -e.z : e[d.what];
      if (m != null && !isFinite(m)) m = null;
      if (m != null) m = r3(m);
      let dev = m == null ? null : r3(m - d.nominal);
      return { id: d.id, kind: d.what === 'depth' ? 'depth' : 'position', axis: d.what === 'depth' ? 'Z' : d.what.charAt(0).toUpperCase(), group: d.group,
        nominal: d.nominal, tol: d.tol, measured: m, dev: dev, ok: dev != null && Math.abs(dev) <= d.tol + 1e-9 };
    });
  }

  /* ---------- the faults, named. Order = what stops the job first. ---------- */
  let LAYERS = { ERROR: 1, CRASH: 1, NOT_FINISHED: 1, CHIP_LOAD: 1, WARNING: 1, NOT_CUT: 2, OFFSET: 2, POSITION: 2, DEPTH: 3, SPEED: 4, COOLANT: 4, TIME: 4 };
  function faults(job, ins) {
    let f = [];
    ins.errors.forEach(function (e) { f.push({ code: 'ERROR', block: e.block, msg: e.msg }); });
    if (ins.errors.length) return f;
    ins.events.forEach(function (e) {
      if (e.sev === 'crash') f.push({ code: 'CRASH', engine: e.code, block: e.block, msg: e.msg });
      else if (e.sev === 'warn') f.push({ code: e.code === 'CHIP_LOAD' ? 'CHIP_LOAD' : 'WARNING', engine: e.code, block: e.block, msg: e.msg });
    });
    if (!ins.completed) f.push({ code: 'NOT_FINISHED' });
    let pos = ins.rows.filter(function (r) { return r.kind === 'position'; });
    let missing = pos.filter(function (r) { return r.measured == null; });
    if (missing.length) f.push({ code: 'NOT_CUT', rows: missing.map(function (r) { return r.id; }) });
    /* a wrong offset: every position on an axis is out by the same amount. The shapes are right, the zero is not. */
    let left = pos.filter(function (r) { return r.measured != null && !r.ok; }), named = {};
    ['X', 'Y'].forEach(function (ax) {
      let on = pos.filter(function (r) { return r.axis === ax && r.measured != null; });
      if (on.length < 2 || !on.some(function (r) { return !r.ok; })) return;
      let d0 = on[0].dev, same = on.every(function (r) { return Math.abs(r.dev - d0) <= 0.011; });
      let groups = {}; on.forEach(function (r) { groups[r.group] = 1; });
      if (same && Object.keys(groups).length >= 2) { f.push({ code: 'OFFSET', axis: ax, by: d0, rows: on.map(function (r) { return r.id; }) }); named[ax] = 1; }
    });
    left = left.filter(function (r) { return !named[r.axis]; });
    if (left.length) f.push({ code: 'POSITION', rows: left.map(function (r) { return r.id; }) });
    ins.rows.filter(function (r) { return r.kind === 'depth' && !r.ok; }).forEach(function (r) {
      f.push({ code: 'DEPTH', row: r.id, measured: r.measured, nominal: r.nominal, tol: r.tol });
    });
    /* a job that names its material's limits (job.process, jobs 19-20): cutting speed per tool, and coolant on every cut */
    let pr = job.process;
    if (pr) Object.keys(ins.process || {}).forEach(function (t) {
      let p = ins.process[t], vmax = pr.vcMax && pr.vcMax[t];
      if (vmax && p.vc > vmax + 1e-9) f.push({ code: 'SPEED', tool: +t, vc: p.vc, max: vmax });
      if (pr.coolant && p.dry) f.push({ code: 'COOLANT', tool: +t });
    });
    let max = maxCycle(job);
    if (ins.seconds != null && ins.seconds > max + 1e-9) f.push({ code: 'TIME', seconds: ins.seconds, max: max });
    return f;
  }
  /* the longest cycle that still ships the order: the machine's free time shared by the plates, less the plate change */
  function maxCycle(job) { return Math.floor(job.order.windowS / job.order.qty) - job.order.changeS; }

  /* the unit's verdict. Each unit looks one layer deeper (job.units[i].layer); the last looks at everything. */
  function judge(job, unitIndex, text) {
    let u = job.units[unitIndex];
    if (!u) throw new Error('job ' + job.id + ': no unit ' + unitIndex);
    let ins = inspect(job, text), all = faults(job, ins);
    let seen = all.filter(function (f) { return LAYERS[f.code] <= u.layer; });
    let broken = all.filter(function (f) { return f.code === 'CHIP_LOAD' || f.code === 'SPEED' || f.code === 'COOLANT'; }).length ? 1 : 0;
    /* scrap is about the part, whatever the unit has looked at so far: stopped, broken or a dimension out */
    let partBad = all.some(function (f) { return f.code !== 'TIME'; });
    return { job: job.id, unit: u.id, pass: seen.length === 0, faults: seen, fault: seen[0] || null,
      rows: ins.rows.filter(function (r) { return (r.kind === 'depth' ? 3 : 2) <= u.layer; }),
      seconds: ins.seconds, maxCycle: u.layer >= 4 ? maxCycle(job) : null, scrap: partBad, toolsBroken: broken,
      errors: ins.errors, events: ins.events, completed: ins.completed };
  }

  /* ---------- progress: units open in order, every run goes on the ledger ---------- */
  function fresh(job) { return { job: job.id, reached: 0, unit: 0, done: false, runs: [], text: null, last: null }; }
  function canOpen(state, i) { return i >= 0 && i <= state.reached; }
  function record(job, state, unitIndex, result) {
    if (!canOpen(state, unitIndex) || unitIndex >= job.units.length) return state;
    state.runs.push({ unit: job.units[unitIndex].id, seconds: result.seconds == null ? 0 : result.seconds, scrap: !!result.scrap, tools: result.toolsBroken || 0 });
    if (result.pass && unitIndex === state.reached) {
      if (unitIndex === job.units.length - 1) state.done = true; else state.reached = unitIndex + 1;
    }
    return state;
  }

  /* ---------- the bill ----------
     Every run so far is paid: its machine time, its blank, and a cutter when one broke. A run that measured right is a
     plate for the order; the rest of the order is run at `seconds` per plate. All amounts are the job's own numbers. */
  function bill(job, ledger, seconds) {
    let c = job.cost, o = job.order, runs = ledger || [];
    let good = runs.filter(function (r) { return !r.scrap; }).length, scrapped = runs.length - good;
    let batch = Math.max(0, o.qty - good), delivered = Math.min(o.qty, good) + batch;
    let proveS = runs.reduce(function (a, r) { return a + r.seconds; }, 0), batchS = batch * (seconds || 0);
    let broken = runs.reduce(function (a, r) { return a + r.tools; }, 0);
    let kr = function (v) { return Math.round(v * 100) / 100; };
    let rowsOut = [
      { id: 'tools', count: broken, amount: kr(broken * c.toolKr), budget: job.budget.toolsKr },
      { id: 'machine', hours: (proveS + batchS) / 3600, proveS: proveS, batchS: batchS, amount: kr((proveS + batchS) / 3600 * c.machineKrPerHour), budget: kr(job.budget.machineHours * c.machineKrPerHour) },
      { id: 'blanks', count: delivered, amount: kr(delivered * c.blankKr), budget: null },
      { id: 'scrap', count: scrapped, amount: kr(scrapped * c.blankKr), budget: kr(job.budget.scrapParts * c.blankKr) }
    ];
    let total = kr(rowsOut.reduce(function (a, r) { return a + r.amount; }, 0)), quote = kr(o.qty * o.priceKr);
    return { rows: rowsOut, runs: runs.length, good: good, scrapped: scrapped, batch: batch, total: total, quote: quote, result: kr(quote - total),
      withinBudget: rowsOut.every(function (r) { return r.budget == null || r.amount <= r.budget + 1e-9; }) };
  }

  /* text: the job's own tables, in the interface language, English when the language has none */
  function text(job, lang) { return (job.text && (job.text[lang] || job.text.en)) || {}; }

  return { list: JOBS, add: add, byId: byId, program: program, inspect: inspect, faults: faults, judge: judge, maxCycle: maxCycle,
    fresh: fresh, canOpen: canOpen, record: record, bill: bill, text: text, LAYERS: LAYERS };
})();
if (typeof module !== 'undefined') module.exports = TNC_JOBS;
