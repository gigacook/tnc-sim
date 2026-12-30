/* ==========================================================================
 * TNC 426 simulator  --  jobs/jobs.js
 * Jobs (P3 part 1b): one machine, one order, five units. A job is plain data (jobs/job1.js ...); this file is the
 * part that judges it. Pure: no DOM, no storage. Runs in the browser and in node (tests/jobs.js).
 *
 *   TNC_JOBS.add(job) / .list / .byId(id)
 *   TNC_JOBS.program(job, stage, seed)      the job's program at a stage: 'reference', 'handover' or a named stage
 *   TNC_JOBS.dims(job, seed)                the drawing's dimensions (with the seed's variation, when the job has one)
 *   TNC_JOBS.inspect(job, text, seed, opts) one run on the engine: errors, events, cycle time, every drawing dimension
 *                                           opts.blockSkip: the blocks marked "/" are left out, as on the screen
 *   TNC_JOBS.judge(job, unitIndex, text, seed, opts)   the unit's verdict: {pass, faults, rows, seconds, scrap, toolsBroken}
 *   TNC_JOBS.fresh(job, seed) / .record(job, state, unitIndex, result) / .canOpen(state, i)     progress and the run ledger
 *   TNC_JOBS.allowed(job, paid)             may this job be opened on this plan (free jobs always)
 *   TNC_JOBS.bill(job, ledger, seconds)     the bill: tools, machine hours, blanks, scrap, against the quote and the budget
 *
 * A job (plain data, jobs/jobN.js):
 *   part: { showcase: 'file.H' }   the reference program is that showcase file, unchanged, or
 *   part: { text: '...' }          the reference program written into the job itself (jobs that are not a showcase part)
 *   stages: { name: { from, edits: [{find, put, all, nth}] } }   each stage = the one before it with text edits planted
 *   vary(seed) -> { edits: [...], dims: [...], stages: {...}, solvers: {...}, text: {...} }   optional, pure: a seeded
 *       variant of the part. Its edits are applied to the reference first (so the reference and every stage are that
 *       variant); its dims are merged over drawing.dims by id (fields given replace the drawing's, a new id is added);
 *       its stages replace the job's stages of the same name (where the seed plants the faults, job 20: the exam);
 *       its solvers ({unitId: [...]}, TNC_JOBS.solvers) and text ({lang: {...}}, TNC_JOBS.text) say what that seed
 *       planted. Every key is optional. Without a seed, or without vary, nothing changes: the job's own data counts.
 *   TNC_JOBS.solvers(job, unitIndex, seed)  the unit's solvers for the seed; TNC_JOBS.text(job, lang, seed) its text
 *
 * The measuring is done on the engine's own tool path: where the cutter's edge was (tool centre and the tool
 * table's radius) while it fed below the blank top. It is the simulated part, not a part off a real machine.
 * The engine is the one the simulator runs (sim/engine.js, tnc-core as WebAssembly), with the job's own tools.
 * A dimension of the drawing (drawing.dims[]) is one of:
 *   what x0 / x1 / y0 / y1 / depth     the box the tool `tool` swept below the top, and its deepest point (job 1)
 *   what wall, at [x,y], dir '+x' '-x' '+y' '-y', z     a caliper: from the point `at` along `dir`, at the height z
 *        (below the top, negative), the first place where cut meets uncut. Read as a coordinate from the lower left corner.
 *   what cx / cy, at, z               the middle of the cut through `at` along X / Y (a hole's or a bore's centre)
 *   what dia, at, z, axis 'x'|'y'     the width of the cut through `at` along that axis (a hole's or a slot's size)
 *   what floor, at                    how deep below the top the cutter went at the point `at`
 *   tool (optional for the caliper kinds): only that tool's cuts count. Coordinates: mm from the blank's lower left
 *   corner, Z from the blank's top. drawing.round (optional): the groups that are round, so a width across X that
 *   differs from the width across Y is named FORM (out of round).
 * The faults a measurement can name: NOT_CUT (nothing where the drawing has a feature), OFFSET (every position on an
 * axis out by the same amount), FORM (a round feature out of round), SIZE (two opposite edges out, one each way, or a
 * dia out), POSITION (the rest), DEPTH.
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
  /* an edit is {find, put, all, nth}: a text that must be there, or the stage is refused (the showcase file changed under it).
     all: every occurrence; nth: only the nth occurrence (1 = the first, the default) */
  function applyEdits(text, edits, name) {
    (edits || []).forEach(function (e) {
      if (text.indexOf(e.find) < 0) throw new Error('job stage ' + name + ': "' + e.find + '" is not in the program');
      if (e.all) { text = text.split(e.find).join(e.put); return; }
      let at = -1;
      for (let k = 0; k < (e.nth || 1); k++) { at = text.indexOf(e.find, at + 1); if (at < 0) throw new Error('job stage ' + name + ': "' + e.find + '" is not there ' + e.nth + ' times'); }
      text = text.slice(0, at) + e.put + text.slice(at + e.find.length);
    });
    return text;
  }
  function variant(job, seed) { return seed != null && typeof job.vary === 'function' ? (job.vary(seed) || {}) : null; }
  function referenceText(job, seed) {
    let t = job.part.text != null ? String(job.part.text).replace(/\r\n/g, '\n') : showcaseText(job.part.showcase);
    let v = variant(job, seed);
    return t != null && v && v.edits ? applyEdits(t, v.edits, 'vary(' + seed + ')') : t;
  }
  /* a stage for this seed: the variant's own stage of that name (vary(seed).stages) or the job's */
  function stageOf(job, stage, seed) {
    let v = variant(job, seed);
    return (v && v.stages && v.stages[stage]) || job.stages[stage];
  }
  function program(job, stage, seed) {
    /* part.text: a job that carries its own program (jobs 17-20: no showcase file); both sources are read by referenceText */
    let ref = referenceText(job, seed);
    if (ref == null) return null;
    if (!stage || stage === 'reference') return ref;
    let st = stageOf(job, stage, seed);
    if (!st) throw new Error('job ' + job.id + ': no stage ' + stage);
    return applyEdits(st.from ? program(job, st.from, seed) : ref, st.edits, stage);
  }
  /* a unit's solvers for this seed: the variant's (vary(seed).solvers[unitId]) or the unit's own */
  function solvers(job, unitIndex, seed) {
    let u = job.units[unitIndex], v = variant(job, seed);
    return (v && v.solvers && v.solvers[u.id]) || u.solvers;
  }
  /* the drawing's dimensions for this seed: the variant's dims merged over the drawing's by id */
  function dims(job, seed) {
    let v = variant(job, seed), out = job.drawing.dims.map(function (d) { return d; });
    if (!v || !v.dims) return out;
    v.dims.forEach(function (o) {
      let i = out.findIndex(function (d) { return d.id === o.id; });
      if (i < 0) out.push(o); else out[i] = Object.assign({}, out[i], o);
    });
    return out;
  }

  /* ---------- the caliper: the simulated part measured along a line or at a point ----------
     A cut is the 2-D capsule a flat cutter of radius R sweeps from p to q, at the depth of its tip. */
  let CALIPER = { wall: 1, cx: 1, cy: 1, dia: 1, floor: 1 };
  function cutsOf(st, segs) {
    let out = [];
    segs.forEach(function (s) {
      if (s.kind !== 'feed' || s.probe || !s.spindle) return;
      out.push({ ax: s.a.x - st.x0, ay: s.a.y - st.y0, az: s.a.z - st.z1, bx: s.b.x - st.x0, by: s.b.y - st.y0, bz: s.b.z - st.z1, R: s.toolR, tool: s.tool });
    });
    return out;
  }
  /* the part of the line P0 + u*D (D a unit vector) inside the capsule p..q radius R: [lo, hi] or null */
  function capsuleOnLine(px, py, qx, qy, R, P0, D) {
    let ex = qx - px, ey = qy - py;
    let h0 = D[0] * (py - P0[1]) - D[1] * (px - P0[0]), hd = D[0] * ey - D[1] * ex;
    let g0 = D[0] * (px - P0[0]) + D[1] * (py - P0[1]), gd = D[0] * ex + D[1] * ey;
    let sa = 0, sb = 1;
    if (Math.abs(hd) < 1e-12) { if (Math.abs(h0) > R) return null; }
    else { let s1 = (-R - h0) / hd, s2 = (R - h0) / hd; sa = Math.max(0, Math.min(s1, s2)); sb = Math.min(1, Math.max(s1, s2)); if (sa > sb) return null; }
    let half = function (s) { let h = h0 + hd * s; return Math.sqrt(Math.max(0, R * R - h * h)); };
    let lo = function (s) { return g0 + gd * s - half(s); }, hi = function (s) { return -(g0 + gd * s + half(s)); };
    let tern = function (f) { let a = sa, b = sb; for (let k = 0; k < 60 && b - a > 1e-9; k++) { let m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (f(m1) <= f(m2)) b = m2; else a = m1; } return f((a + b) / 2); };
    return [tern(lo), -tern(hi)];
  }
  /* the cuts at the height z (a cutter whose tip is at or below z cuts there), as 2-D pieces */
  function atHeight(cuts, z, tool) {
    let out = [];
    cuts.forEach(function (c) {
      if (tool != null && c.tool !== tool) return;
      let lo = Math.min(c.az, c.bz);
      if (lo > z + 1e-6) return;
      let t0 = 0, t1 = 1;
      if (Math.abs(c.bz - c.az) > 1e-9) { let t = (z + 1e-6 - c.az) / (c.bz - c.az); if (c.bz > c.az) t1 = Math.min(1, t); else t0 = Math.max(0, t); }
      out.push({ px: c.ax + (c.bx - c.ax) * t0, py: c.ay + (c.by - c.ay) * t0, qx: c.ax + (c.bx - c.ax) * t1, qy: c.ay + (c.by - c.ay) * t1, R: c.R });
    });
    return out;
  }
  let DIRS = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] };
  /* from P0 along D: the first u > 0 where cut meets uncut (or uncut meets cut). null when there is none within max */
  function edgeAlong(pieces, P0, D, max) {
    let iv = [];
    pieces.forEach(function (p) { let r = capsuleOnLine(p.px, p.py, p.qx, p.qy, p.R, P0, D); if (r && r[1] >= -1e-9 && r[0] <= max) iv.push(r); });
    iv.sort(function (a, b) { return a[0] - b[0]; });
    let merged = [];
    iv.forEach(function (r) { let m = merged[merged.length - 1]; if (m && r[0] <= m[1] + 1e-9) m[1] = Math.max(m[1], r[1]); else merged.push([r[0], r[1]]); });
    for (let i = 0; i < merged.length; i++) {
      let m = merged[i];
      if (m[0] <= 1e-9 && m[1] >= -1e-9) return m[1] <= max ? { u: m[1], from: 'cut' } : null;   // at P0 it is cut: the edge is where the cut ends
      if (m[0] > 1e-9) return { u: m[0], from: 'material' };                                     // at P0 it is material: the edge is where the cut begins
    }
    return null;
  }
  function caliper(d, cuts, blank) {
    let max = Math.hypot(blank.x, blank.y) + 100, P = d.at;
    if (d.what === 'floor') {
      let deepest = Infinity;
      cuts.forEach(function (c) {
        if (d.tool != null && c.tool !== d.tool) return;
        let ex = c.bx - c.ax, ey = c.by - c.ay, fx = c.ax - P[0], fy = c.ay - P[1], R = c.R - 1e-6;
        let A = ex * ex + ey * ey, B = 2 * (fx * ex + fy * ey), C = fx * fx + fy * fy - R * R, s0, s1;
        if (A < 1e-12) { if (C > 0) return; s0 = 0; s1 = 1; }
        else { let disc = B * B - 4 * A * C; if (disc < 0) return; let rt = Math.sqrt(disc); s0 = Math.max(0, (-B - rt) / (2 * A)); s1 = Math.min(1, (-B + rt) / (2 * A)); if (s0 > s1) return; }
        deepest = Math.min(deepest, c.az + (c.bz - c.az) * s0, c.az + (c.bz - c.az) * s1);
      });
      return deepest === Infinity ? null : -deepest;
    }
    let pieces = atHeight(cuts, d.z, d.tool);
    if (d.what === 'wall') { let D = DIRS[d.dir], e = edgeAlong(pieces, P, D, max); return e ? (D[0] ? P[0] + D[0] * e.u : P[1] + D[1] * e.u) : null; }
    let ax = d.what === 'cy' || (d.what === 'dia' && d.axis === 'y') ? 'y' : 'x';
    let a = edgeAlong(pieces, P, DIRS['-' + ax], max), b = edgeAlong(pieces, P, DIRS['+' + ax], max);
    if (!a || !b || a.from !== 'cut' || b.from !== 'cut') return null;          // the point must be inside the cut
    let c0 = ax === 'x' ? P[0] : P[1], lo = c0 - a.u, hi = c0 + b.u;
    return d.what === 'dia' ? hi - lo : (lo + hi) / 2;
  }

  /* ---------- one run on the engine ---------- */
  function inspect(job, text, seed, opts) {
    let out = { errors: [], events: [], completed: false, seconds: null, env: {}, rows: [] };
    if (!E || !E.ready()) throw new Error('TNC engine not loaded');
    let tools = E.TOOLS.filter(function (t) { return job.tools.indexOf(t.t) >= 0; });
    let r = E.run(String(text || ''), { tools: tools, machine: MACHINES[job.machine] || null, holder: { stack: function () { return HOLDER_A; } }, blockSkip: !!(opts && opts.blockSkip) });
    out.errors = r.errors.map(function (e) { return { block: e.block, msg: e.msg }; });
    if (out.errors.length || !r.moves.length) { if (!out.errors.length) out.errors.push({ block: 0, msg: 'NO MOVES TO RUN' }); out.rows = rows(job, out.env, seed, null); return out; }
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
    let all = dims(job, seed), cuts = all.some(function (d) { return CALIPER[d.what]; }) ? cutsOf(st, ex.segs) : [];
    let blank = { x: st.x1 - st.x0, y: st.y1 - st.y0 };
    out.rows = rows(job, out.env, seed, function (d) { return caliper(d, cuts, blank); });
    return out;
  }
  /* what a dimension is: its kind (position, size, depth) and its axis */
  function kindOf(d) {
    if (d.what === 'depth' || d.what === 'floor') return { kind: 'depth', axis: 'Z' };
    if (d.what === 'dia') return { kind: 'size', axis: d.axis === 'y' ? 'Y' : 'X' };
    if (d.what === 'wall') return { kind: 'position', axis: d.dir.charAt(1).toUpperCase() };
    if (d.what === 'cx' || d.what === 'cy') return { kind: 'position', axis: d.what.charAt(1).toUpperCase() };
    return { kind: 'position', axis: d.what.charAt(0).toUpperCase() };
  }
  /* every dimension of the drawing against what was cut */
  function rows(job, env, seed, measure) {
    return dims(job, seed).map(function (d) {
      let e = env[d.tool], m = null, k = kindOf(d);
      if (CALIPER[d.what]) m = measure ? measure(d) : null;
      else if (e) m = d.what === 'depth' ? -e.z : e[d.what];
      if (m != null && !isFinite(m)) m = null;
      if (m != null) m = r3(m);
      let dev = m == null ? null : r3(m - d.nominal);
      let row = { id: d.id, kind: k.kind, axis: k.axis, group: d.group, what: d.what,
        nominal: d.nominal, tol: d.tol, measured: m, dev: dev, ok: dev != null && Math.abs(dev) <= d.tol + 1e-9 };
      if (d.dir) row.dir = d.dir;
      return row;
    });
  }

  /* ---------- the faults, named. Order = what stops the job first. ---------- */
  let LAYERS = { ERROR: 1, CRASH: 1, NOT_FINISHED: 1, CHIP_LOAD: 1, WARNING: 1, NOT_CUT: 2, OFFSET: 2, FORM: 2, SIZE: 2, POSITION: 2, DEPTH: 3, SPEED: 4, COOLANT: 4, TIME: 4 };
  /* an edge of a feature (a wall or a side of the box), as opposed to a centre */
  function edge(r) { return r.what === 'wall' || /^[xy][01]$/.test(r.what); }
  function faults(job, ins) {
    let f = [];
    ins.errors.forEach(function (e) { f.push({ code: 'ERROR', block: e.block, msg: e.msg }); });
    if (ins.errors.length) return f;
    ins.events.forEach(function (e) {
      if (e.sev === 'crash') f.push({ code: 'CRASH', engine: e.code, block: e.block, msg: e.msg });
      else if (e.sev === 'warn') f.push({ code: e.code === 'CHIP_LOAD' ? 'CHIP_LOAD' : 'WARNING', engine: e.code, block: e.block, msg: e.msg });
    });
    if (!ins.completed) f.push({ code: 'NOT_FINISHED' });
    let pos = ins.rows.filter(function (r) { return r.kind === 'position'; }), sizes = ins.rows.filter(function (r) { return r.kind === 'size'; });
    let missing = pos.concat(sizes).filter(function (r) { return r.measured == null; });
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
    /* a wrong size: a feature's two opposite edges on one axis are both out, one each way. The centre may be right, the width is not. */
    /* a round feature out of round (drawing.round lists the round groups): its width across X and across Y differ */
    let sized = {};
    ((job.drawing && job.drawing.round) || []).forEach(function (g) {
      let width = function (ax) {
        let on = pos.filter(function (r) { return r.group === g && r.axis === ax && edge(r) && r.measured != null; }).sort(function (a, b) { return a.nominal - b.nominal; });
        return on.length >= 2 ? on[on.length - 1].dev - on[0].dev : null;
      };
      let wx = width('X'), wy = width('Y'), out = left.filter(function (r) { return r.group === g && !named[r.axis]; });
      let tol = Math.max.apply(null, pos.filter(function (r) { return r.group === g; }).map(function (r) { return r.tol; }).concat([0]));
      if (!out.length || wx == null || wy == null || Math.abs(wx - wy) <= 2 * tol + 1e-9) return;
      out.forEach(function (r) { sized[r.id] = 1; });
      f.push({ code: 'FORM', group: g, x: r3(wx), y: r3(wy), rows: out.map(function (r) { return r.id; }) });
    });
    let edges = left.filter(function (r) { return edge(r) && !sized[r.id]; }).sort(function (a, b) { return a.nominal - b.nominal; });
    edges.forEach(function (lo) {
      if (sized[lo.id]) return;
      let hi = edges.filter(function (r) { return r !== lo && r.group === lo.group && r.axis === lo.axis && r.nominal > lo.nominal && !sized[r.id] && r.dev * lo.dev < 0; })[0];
      if (!hi) return;
      sized[lo.id] = sized[hi.id] = 1;
      f.push({ code: 'SIZE', group: lo.group, axis: lo.axis, by: r3(hi.dev - lo.dev), rows: [lo.id, hi.id] });
    });
    sizes.filter(function (r) { return r.measured != null && !r.ok; }).forEach(function (r) { f.push({ code: 'SIZE', group: r.group, axis: r.axis, by: r.dev, rows: [r.id] }); });
    left = left.filter(function (r) { return !sized[r.id]; });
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
  function judge(job, unitIndex, text, seed, opts) {
    let u = job.units[unitIndex];
    if (!u) throw new Error('job ' + job.id + ': no unit ' + unitIndex);
    let ins = inspect(job, text, seed, opts), all = faults(job, ins);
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
  function fresh(job, seed) { let s = { job: job.id, reached: 0, unit: 0, done: false, runs: [], text: null, last: null }; if (seed != null) s.seed = seed; return s; }
  function canOpen(state, i) { return i >= 0 && i <= state.reached; }
  /* the plan: a free job opens on any plan, the others on the paid plan only (sim/tier.js says which plan is on) */
  function allowed(job, paid) { return !!job && (job.free === true || !!paid); }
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

  /* text: the job's own tables, in the interface language, English when the language has none. With a seed, the
     variant's text (vary(seed).text[lang]) is laid over it: its top-level keys replace, its units replace per unit field. */
  function text(job, lang, seed) {
    let has = job.text && job.text[lang], base = (job.text && (has || job.text.en)) || {};
    let v = variant(job, seed), over = v && v.text && v.text[has ? lang : 'en'];
    if (!over) return base;
    let out = Object.assign({}, base, over, { units: Object.assign({}, base.units) });
    Object.keys(over.units || {}).forEach(function (id) { out.units[id] = Object.assign({}, base.units && base.units[id], over.units[id]); });
    return out;
  }

  return { list: JOBS, add: add, byId: byId, program: program, dims: dims, inspect: inspect, faults: faults, judge: judge, maxCycle: maxCycle,
    fresh: fresh, canOpen: canOpen, allowed: allowed, record: record, bill: bill, text: text, solvers: solvers, LAYERS: LAYERS };
})();
if (typeof module !== 'undefined') module.exports = TNC_JOBS;
