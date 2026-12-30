/* Jobs (P3 part 1b): job 1 "nameplate, aluminium" judged on the engine the browser uses. Offline, no browser.
     node tests/jobs.js
   The finish line: the REFERENCE program passes (runs clean, every dimension inside the drawing's tolerances, the bill
   computed) and the PLANTED FAULT program fails for the right reason (the measuring step names the wrong offset).
   Also: every unit's solvers, the units open in order, the bill's arithmetic, the text in both languages, the lessons
   the units are built from, and that the judge reads only its own tools. Then every job 1 to 20 on the same pattern,
   a label on the sheet for everything any job shows, and the exam (job 20): one attempt = one seed. */
const fs = require('fs'), path = require('path');
const J = require('../sim/jobs/jobs.js'), job = require('../sim/jobs/job1.js'), LESSONS = require('../sim/lessons.js');
let fails = 0, n = 0;
const ok = (c, m, d) => { n++; console.log((c ? '  ok    ' : '  FAIL  ') + m + (c || d == null ? '' : '  (' + d + ')')); if (!c) fails++; };
const near = (a, b, e = 0.006) => Math.abs(a - b) <= e;
const P = (s) => J.program(job, s), LAST = job.units.length - 1;

console.log('The job');
ok(J.byId('job1') === job && J.list[0] === job && job.n === 1 && job.free === true, 'job 1 is registered and free');
ok(job.units.length === 5 && job.units.map((u) => u.layer).join() === '1,2,3,4,5', 'five units, each one layer deeper');
const showcase = fs.readFileSync(path.join(__dirname, '..', 'examples', 'showcase', '01_NAMEPLATE.H'), 'utf8').replace(/\r\n/g, '\n');
ok(P('reference') === showcase, 'the reference program is examples/showcase/01_NAMEPLATE.H, unchanged');
ok(job.material === 'aluminium' && job.tools.length <= 3 && require('../sim/materials.js').byId(job.material), 'free tier: aluminium and at most three tools');

console.log('The reference program');
const ref = J.inspect(job, P('reference')), refV = J.judge(job, LAST, P('reference'));
ok(ref.errors.length === 0 && ref.events.length === 0 && ref.completed, 'runs clean in the engine: no error, no crash, no warning, M2 with the tool retracted', JSON.stringify(ref.errors.concat(ref.events)));
ok(ref.rows.length === 10 && ref.rows.every((r) => r.ok && r.measured != null), 'all ten dimensions measured inside the drawing\'s tolerances', JSON.stringify(ref.rows.filter((r) => !r.ok)));
ok(ref.rows.every((r) => near(r.dev, 0, 0.011)), 'and on the nominal: the showcase program is the drawing');
ok(refV.pass && refV.faults.length === 0 && !refV.scrap && refV.seconds < J.maxCycle(job), 'passes the last unit, inside the ' + J.maxCycle(job) + ' s the order allows (' + refV.seconds.toFixed(1) + ' s)');
const refBill = J.bill(job, [{ unit: 'u5', seconds: refV.seconds, scrap: false, tools: 0 }], refV.seconds);
ok(refBill.total > 0 && refBill.quote === 3800 && refBill.withinBudget && refBill.result > 0, 'its bill is computed: ' + refBill.total + ' kr against ' + refBill.quote + ' kr');

console.log('The planted fault');
const hand = P('handover'), hv = J.judge(job, 1, hand), hAll = J.judge(job, LAST, hand);
ok(/^CYCL DEF 7\.0 DATUM SHIFT\nCYCL DEF 7\.1 X\+2$/m.test(hand), 'the handed-over program carries a datum shift X+2');
ok(J.judge(job, 0, hand).pass, 'U1: it seems to run well: the engine has nothing to say');
ok(J.inspect(job, hand).errors.length === 0 && J.inspect(job, hand).events.length === 0, 'no error and no engine event: only measuring finds it');
ok(!hv.pass && hv.fault && hv.fault.code === 'OFFSET' && hv.fault.axis === 'X' && near(hv.fault.by, 2), 'U2: fails, and the measuring step names it: OFFSET, X, +2.00 mm', JSON.stringify(hv.fault));
ok(hv.faults.length === 1 && hv.fault.rows.join() === 'D1,D2,D5,D6', 'the offset is read off both the lettering and the frame (D1 D2 D5 D6), and nothing else is blamed', JSON.stringify(hv.faults));
ok(hv.rows.length === 8 && hv.rows.filter((r) => !r.ok).every((r) => r.axis === 'X' && near(r.dev, 2)) && hv.rows.filter((r) => r.axis === 'Y').every((r) => r.ok), 'four X edges 2 mm out, the Y edges in');
ok(!hAll.pass && hAll.faults[0].code === 'OFFSET' && hAll.faults.map((f) => f.code).join() === 'OFFSET,DEPTH,TIME' && hAll.scrap, 'the full check names all three layers, the offset first', hAll.faults.map((f) => f.code).join());
/* a single letter moved is a position fault, not an offset: the name is earned */
const oneLetter = J.judge(job, 1, P('reference').replace('L X+24.5 Y+14 R0 FMAX', 'L X+20 Y+14 R0 FMAX'));
ok(!oneLetter.pass && oneLetter.fault.code === 'POSITION' && oneLetter.fault.rows.join() === 'D1', 'a single edge out is called POSITION (D1), not OFFSET', JSON.stringify(oneLetter.faults));

console.log('The units\' solvers');
job.units.forEach((u, i) => { u.solvers.forEach((s) => {
  const v = J.judge(job, i, P(s.stage));
  ok(s.expect === 'pass' ? v.pass : (!v.pass && v.fault.code === s.fault), `${u.id} ${s.kind.padEnd(9)} ${s.stage.padEnd(9)} -> ${s.expect}${s.fault ? ' on ' + s.fault : ''}`, v.pass ? 'passed' : v.faults.map((f) => f.code).join());
}); });
ok(job.units.every((u) => u.solvers.some((s) => s.kind === 'reference' && s.expect === 'pass')) && job.units.slice(1).every((u) => u.solvers.some((s) => s.kind === 'nothing' && s.expect === 'fail')), 'every unit has a reference that passes; units 2 to 5 a do-nothing that fails');
const depth = J.judge(job, 2, P('deep')), chip = J.judge(job, 3, P('overfed')), time = J.judge(job, 3, P('slow'));
ok(depth.fault.row === 'D9' && near(depth.fault.measured, 2.25), 'U3: REP 2 cuts three passes: 2.25 mm for 1.5');
ok(time.fault.code === 'TIME' && time.fault.max === 330 && time.fault.seconds > 330 && !time.scrap, 'U4: the slow program is a good part that misses the truck (' + time.fault.seconds.toFixed(0) + ' s for 330)');
ok(chip.toolsBroken === 1 && chip.scrap && /CHIP LOAD/.test(chip.fault.msg), 'U4: the overfed Ø3 is the engine\'s CHIP_LOAD warning, counted as a broken cutter and a scrapped plate');
const bad = J.judge(job, 0, P('reference').replace('TOOL CALL 9 Z S2500', 'TOOL CALL 7 Z S2500'));
ok(!bad.pass && bad.fault.code === 'ERROR' && bad.scrap, 'a tool outside the job\'s two is an engine error in U1', JSON.stringify(bad.faults[0]));
const crash = J.judge(job, 0, P('reference').replace('L Z-1 R0 F150', 'L Z-1 R0 FMAX'));
const marked = P('reference').replace('L Z-1 R0 F150', '/L Z-1 R0 FMAX\nL Z-1 R0 F150');
ok(!J.judge(job, 0, marked).pass && J.judge(job, LAST, marked, undefined, { blockSkip: true }).pass, 'a marked rapid into the part fails the unit; with block skip ON it is left out and the program passes');
ok(!crash.pass && crash.fault.code === 'CRASH', 'a rapid into the plate is a CRASH with the engine\'s own code (' + (crash.fault && crash.fault.engine) + ')', JSON.stringify(crash.faults));

console.log('Units in order');
const st = J.fresh(job);
ok(J.canOpen(st, 0) && !J.canOpen(st, 1) && !J.canOpen(st, 4), 'a new job: only unit 1 is open');
J.record(job, st, 2, J.judge(job, 2, P('reference')));
ok(st.runs.length === 0 && st.reached === 0, 'a run in a locked unit is not taken');
J.record(job, st, 0, J.judge(job, 0, hand));
ok(st.reached === 1 && J.canOpen(st, 1) && !J.canOpen(st, 2) && st.runs.length === 1 && st.runs[0].scrap, 'U1 passed opens U2 only; its plate is scrap although nobody knew');
J.record(job, st, 1, J.judge(job, 1, hand));
ok(st.reached === 1 && st.runs.length === 2, 'U2 failed: still at U2, the run is on the ledger');
J.record(job, st, 0, J.judge(job, 0, hand));
ok(st.reached === 1 && st.runs.length === 3, 'an earlier unit run again does not open anything, and is paid for');
['deep', 'slow', 'reference', 'reference'].forEach((s, k) => { J.record(job, st, k + 1, J.judge(job, k + 1, P(s))); });
ok(st.reached === 4 && st.done && st.runs.length === 7 && st.runs.map((r) => r.unit).join() === 'u1,u2,u1,u2,u3,u4,u5', 'the reference fixes pass U2, U3, U4, U5 in that order and the job is done');
ok(st.runs.map((r) => +r.scrap).join('') === '1111000', 'scrap on the ledger: the four plates cut before the depth was right');

console.log('The bill');
const secs = st.runs[6].seconds, b = J.bill(job, st.runs, secs), row = (id) => b.rows.find((r) => r.id === id);
const proveS = st.runs.reduce((a, r) => a + r.seconds, 0);
ok(b.runs === 7 && b.good === 3 && b.scrapped === 4 && b.batch === 17, '7 runs: 3 good plates, 4 scrapped, 17 left to run');
ok(near(row('machine').hours, (proveS + 17 * secs) / 3600, 1e-9) && near(row('machine').amount, (proveS + 17 * secs) / 3600 * 900), 'machine hours = every run so far + 17 plates at the cycle time, at 900 kr an hour (' + row('machine').amount + ' kr)');
ok(row('blanks').count === 20 && row('blanks').amount === 900 && row('scrap').count === 4 && row('scrap').amount === 180 && row('tools').amount === 0, 'blanks 20 x 45 = 900, scrap 4 x 45 = 180, tools 0');
ok(near(b.total, row('tools').amount + row('machine').amount + row('blanks').amount + row('scrap').amount) && b.quote === 20 * 190 && near(b.result, b.quote - b.total), 'total = tools + machine + blanks + scrap; left = 20 x 190 - total (' + b.total + ' -> ' + b.result + ')');
ok(row('machine').budget === 2475 && row('scrap').budget === 180 && row('tools').budget === 240 && b.withinBudget, 'budget: tools 240, machine 2.75 h = 2 475, scrap 4 blanks = 180; this way stays inside');
const b2 = J.bill(job, st.runs.concat([{ unit: 'u4', seconds: 163, scrap: true, tools: 1 }]), secs);
ok(b2.rows[0].amount === 240 && b2.scrapped === 5 && !b2.withinBudget && near(b2.total, b.total + 240 + 45 + 163 / 3600 * 900), 'one overfed run more: a cutter 240, a blank 45, its machine time; scrap goes over the budget');
const b3 = J.bill(job, Array.from({ length: 25 }, () => ({ unit: 'u5', seconds: 300, scrap: false, tools: 0 })), 300);
ok(b3.batch === 0 && b3.rows[2].count === 20, 'more good plates than the order: nothing left to run, 20 delivered');
const slowBill = J.bill(job, [], J.inspect(job, P('slow')).seconds);
ok(!slowBill.withinBudget && slowBill.rows[1].amount > slowBill.rows[1].budget && slowBill.result < refBill.result - 900, 'the order run at the slow feed goes over the machine hours (' + slowBill.rows[1].amount + ' kr for 2 475): the fourth unit is about money too');
ok(J.maxCycle(job) === 330, 'the longest cycle that ships: 7200 s / 20 plates - 30 s = 330 s');

console.log('Text and lessons');
const keys = (o, p = '') => Object.keys(o).flatMap((k) => (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? keys(o[k], p + k + '.') : [p + k])).sort();
ok(keys(job.text.en).join() === keys(job.text.sv).join(), 'the job text has the same keys in English and Swedish');
ok(job.units.every((u) => ['en', 'sv'].every((l) => { const t = job.text[l].units[u.id]; return t && t.title && t.speaker && t.text.length && t.task && t.debrief; })), 'every unit has a story card in both: title, speaker, text, task, debrief');
ok(J.text(job, 'sr') === job.text.en && J.text(job, 'sv') === job.text.sv, 'a language without job text reads the English');
ok(['customer', 'material', 'drawing', 'due', 'costs', 'budget', 'whyFault', 'storyNumbers', 'measureNote'].every((k) => job.text.en[k] && job.text.sv[k]), 'a customer, a drawing, a material, a due date, the costs, and why this fault');
const built = job.units.filter((u) => u.lesson).map((u) => u.lesson);
ok(built.join() === 'rep-off-by-one,chip-load' && built.every((id) => LESSONS.breakit.some((l) => l.id === id && l.why && l.rule)), 'units 3 and 4 are built from the story lessons rep-off-by-one and chip-load');
ok(LESSONS.breakit.length === 13, 'the 13 story lessons are still there');
const U = (() => { global.window = undefined; const src = fs.readFileSync(path.join(__dirname, '..', 'sim', 'jobs', 'jobs-ui.js'), 'utf8'); const m = /let STR = (\{[\s\S]*?\n  \});/.exec(src); return m ? Function('return ' + m[1])() : null; })();
ok(U && ['sv', 'sr'].every((l) => U[l] && Object.keys(U.en).sort().join() === Object.keys(U[l]).sort().join()) && Object.keys(J.LAYERS).every((c) => ['en', 'sv', 'sr'].every((l) => U[l]['f_' + c])), 'the sheet\'s own text has the same keys in English, Swedish and Serbian, with a line for every fault the judge can name');
const BUILD = fs.readFileSync(path.join(__dirname, '..', 'build.py'), 'utf8');
ok(/'jobs\/jobs\.js'[\s\S]*'jobs\/job1\.js'[\s\S]*'jobs\/jobs-ui\.js'[\s\S]*'ui\.js'/.test(BUILD), 'build.py puts the jobs files into the one HTML file, before ui.js');
ok(Array.from({ length: 20 }, (_, i) => i + 1).every((k) => BUILD.indexOf("'jobs/job" + k + ".js'") > BUILD.indexOf("'jobs/jobs.js'") && BUILD.indexOf("'jobs/job" + k + ".js'") < BUILD.indexOf("'jobs/jobs-ui.js'")), 'build.py lists jobs 1 to 20 between the judge and the interface');

/* ---------- every registered job keeps the pattern (job 1 is the pattern; jobs 2 to 20 follow it) ---------- */
console.log('Every job');
const ALL = [];
for (let k = 1; k <= 20; k++) { const f = path.join(__dirname, '..', 'sim', 'jobs', 'job' + k + '.js'); if (fs.existsSync(f)) ALL.push(require(f)); }
console.log('  (' + ALL.length + ' job files: ' + ALL.map((j) => j.n).join(' ') + ')');
const MATS = require('../sim/materials.js'), ENGINE_TOOLS = require('../sim/engine.js').TOOLS.map((t) => t.t);
ok(ALL.length && new Set(ALL.map((j) => j.id)).size === ALL.length && new Set(ALL.map((j) => j.n)).size === ALL.length && ALL.every((j) => j.id === 'job' + j.n && J.byId(j.id) === j), 'ids and numbers unique, id = job<n>, every file registered');
ok(ALL.every((j) => (j.free === true) === (j.n <= 2)), 'free: jobs 1 and 2 only', ALL.filter((j) => (j.free === true) !== (j.n <= 2)).map((j) => j.id).join());
ok(ALL.every((j) => J.allowed(j, true) && J.allowed(j, false) === (j.n <= 2)), 'the paid plan opens every job, the free plan jobs 1 and 2');
const NEED = ['title', 'blurb', 'role', 'customer', 'material', 'drawing', 'due', 'costs', 'budget', 'storyNumbers', 'measureNote', 'whyFault', 'chipRule'];
const seedsOf = (j) => (typeof j.vary === 'function' ? [1, 7] : [undefined]);
const codes = (fs_) => fs_.map((f) => f.code).filter((c, i, a) => a.indexOf(c) === i).join();
ALL.forEach((j) => {
  const tag = 'job ' + j.n + ': ';
  ok(j.programName === 'JOB' + j.n && j.units.length === 5 && j.units.map((u) => u.layer).join() === '1,2,3,4,5' && MATS.byId(j.material) && j.tools.every((t) => ENGINE_TOOLS.includes(t)) && j.stages && j.stages.handover,
    tag + 'JOB' + j.n + '.H, five units one layer deeper each, a material preset, tools from the tool table, a handover stage');
  if (j.part.showcase) {
    const file = fs.readFileSync(path.join(__dirname, '..', 'examples', 'showcase', j.part.showcase), 'utf8').replace(/\r\n/g, '\n');
    ok(J.program(j, 'reference') === file, tag + 'the reference program is examples/showcase/' + j.part.showcase + ', unchanged');
  } else ok(typeof j.part.text === 'string' && /BEGIN PGM[\s\S]*END PGM/.test(j.part.text), tag + 'the reference program is written into the job (BEGIN PGM ... END PGM)');
  seedsOf(j).forEach((seed) => {
    const sTag = tag + (seed == null ? '' : '(seed ' + seed + ') ');
    const ref = J.program(j, 'reference', seed), ins = J.inspect(j, ref, seed), dims = J.dims(j, seed);
    ok(ins.errors.length === 0 && ins.events.length === 0 && ins.completed, sTag + 'the reference runs clean: no error, no event, M2/M30 with the tool up', JSON.stringify(ins.errors.concat(ins.events)).slice(0, 200));
    ok(ins.rows.length === dims.length && dims.length >= 4 && ins.rows.every((r) => r.measured != null && r.ok), sTag + 'every drawing dimension (' + dims.length + ') is measured on the reference, inside its tolerance', JSON.stringify(ins.rows.filter((r) => !r.ok)));
    ok(j.units.every((u, i) => J.judge(j, i, ref, seed).pass), sTag + 'the reference passes every unit (' + (ins.seconds || 0).toFixed(1) + ' s for ' + J.maxCycle(j) + ' s)');
    const hand = J.program(j, 'handover', seed), hi = J.inspect(j, hand, seed), hAll = J.judge(j, 4, hand, seed);
    ok(hi.errors.length === 0 && hi.events.length === 0 && hi.completed && J.judge(j, 0, hand, seed).pass, sTag + 'the handed-over program runs with no engine error and no event: U1 passes', JSON.stringify(hi.errors.concat(hi.events)).slice(0, 200));
    const SV = (i) => J.solvers(j, i, seed);
    const planted = [1, 2, 3].map((i) => (SV(i).find((s) => s.kind === 'nothing') || {}).fault);
    /* a later job may plant more than one fault in a layer, a fault may bring a second name with it (the wrong side of
       a contour: a size and a position), and a fault may hide another (a loop cut short also runs shorter): the full
       check names the layer-2 and layer-3 planted faults first, and only measured faults (no alarm, layer 1) */
    const firstOf = (layer) => (hAll.faults.find((f) => J.LAYERS[f.code] === layer) || {}).code;
    ok(planted.every(Boolean) && firstOf(2) === planted[0] && firstOf(3) === planted[1] && hAll.faults.every((f) => J.LAYERS[f.code] >= 2) && hAll.scrap,
      sTag + 'the full check names its planted faults, layer by layer: ' + planted.join(' '), codes(hAll.faults));
    /* LJA's rule: units 2 and 3 open with their reference fix, the stage the next unit starts from */
    ok([1, 2].every((i) => SV(i)[0].kind === 'reference' && SV(i)[0].expect === 'pass'), sTag + 'units 2 and 3: solvers[0] is the unit\'s reference stage');
    j.units.forEach((u, i) => { SV(i).forEach((s) => {
      const v = J.judge(j, i, J.program(j, s.stage, seed), seed);
      ok(s.expect === 'pass' ? v.pass : (!v.pass && v.fault.code === s.fault), `${sTag}${u.id} ${s.kind} ${s.stage} -> ${s.expect}${s.fault ? ' on ' + s.fault : ''}`, v.pass ? 'passed' : codes(v.faults));
    }); });
    /* the plain way through: each unit as handed, then with its reference fix; the bill adds up */
    const st = J.fresh(j, seed);
    [[0, 'handover'], [1, 'handover'], [1, SV(1)[0].stage], [2, SV(1)[0].stage], [2, SV(2)[0].stage], [3, SV(2)[0].stage], [3, 'reference'], [4, 'reference']]
      .forEach(([u, s]) => { J.record(j, st, u, J.judge(j, u, J.program(j, s, seed), seed)); });
    const b = J.bill(j, st.runs, st.runs[st.runs.length - 1].seconds), sum = b.rows.reduce((a, r) => a + r.amount, 0);
    ok(st.done && b.runs === 8 && b.good + b.scrapped === 8 && near(b.total, sum, 0.011) && near(b.result, b.quote - b.total, 0.011) && b.quote === j.order.qty * j.order.priceKr && b.withinBudget,
      sTag + 'the plain way through is done in 8 runs and its bill adds up: ' + b.total + ' kr against ' + b.quote + ' kr, inside the budget', JSON.stringify(b.rows));
  });
  ok(['en', 'sv'].every((l) => j.text[l] && NEED.every((k) => j.text[l][k]) && j.units.every((u) => { const t = j.text[l].units[u.id]; return t && t.title && t.speaker && t.text.length && t.task && t.debrief; })) && keys(j.text.en).join() === keys(j.text.sv).join(),
    tag + 'the text is complete in English and Swedish, with the same keys');
  ok(j.units.filter((u) => u.lesson).every((u) => LESSONS.breakit.some((l) => l.id === u.lesson)), tag + 'the lessons its units are built from exist');
});
const L2 = ALL.map((j) => (j.units[1].solvers.find((s) => s.kind === 'nothing') || {}).stage && JSON.stringify(j.stages.handover.edits));
ok(new Set(L2).size === L2.length, 'no two jobs plant the same layer-2 fault (the handover\'s own edit differs)');

/* ---------- the sheet can name everything every job shows: no raw key on any job's sheet ---------- */
console.log('The sheet for every job');
const LANGS = ['en', 'sv', 'sr'];
const noLabel = [];
for (const j of ALL) for (const seed of seedsOf(j)) for (const d of J.dims(j, seed)) {
  const own = ['en', 'sv'].every((l) => j.text[l].groups?.[d.group]);
  if (!own && !LANGS.every((l) => U[l]['g_' + d.group])) noLabel.push(j.id + ':' + d.group);
  if (!LANGS.every((l) => U[l]['w_' + d.what])) noLabel.push(j.id + ':w_' + d.what);
}
ok(noLabel.length === 0, 'every group and every kind of dimension any job draws has a label in English, Swedish and Serbian (its own or the sheet\'s)', [...new Set(noLabel)].join(' '));
ok(LANGS.every((l) => ['oLimits', 'oExam', 'exam', 'attempt'].every((k) => U[l][k])), 'the sheet has its lines for a job\'s limits and the exam, in all three languages');
ok(ALL.filter((j) => j.text.en.limits).map((j) => j.n).join() === '19,20' && ALL.filter((j) => j.text.en.examNote).map((j) => j.n).join() === '20' && ALL.every((j) => !j.text.en.limits === !j.text.sv.limits && !j.text.en.examNote === !j.text.sv.examNote),
  'jobs 19 and 20 name their limits, job 20 its exam note, in English and Swedish');
ok(ALL.filter((j) => j.process).every((j) => Object.keys(j.process.vcMax || {}).every((t) => j.tools.includes(+t))), 'a job\'s speed limits name its own tools');

/* ---------- the exam: one attempt = one seed, through the shared contract ---------- */
console.log('The exam (job 20)');
const EX = J.byId('job20');
if (EX) {
  ok(EX.exam === true && typeof EX.vary === 'function' && typeof EX.planFor === 'function' && typeof EX.reseed === 'undefined', 'job 20 is seeded through vary(seed); planFor is the pure plan behind it; nothing is planted in place');
  /* two separate calls with the same seed: pure, nothing kept between them */
  const twice = (s) => [J.program(EX, 'handover', s), J.program(EX, 'handover', s)];
  const same = [1, 7, 123456789].every((s) => { const [a, b] = twice(s); return a === b && JSON.stringify(EX.vary(s).plan) === JSON.stringify(EX.planFor(s)); });
  ok(same && J.program(EX, 'handover', 1) === J.program(EX, 'handover') && J.program(EX, 'reference', 7) === J.program(EX, 'reference'), 'the same seed plants the same faults; no seed reads seed 1\'s attempt; the reference is the same for every seed');
  const hands = new Set(Array.from({ length: 12 }, (_, s) => J.program(EX, 'handover', s)));
  ok(hands.size >= 8, 'other seeds plant other faults (' + hands.size + ' different programs from 12 seeds)');
  const t7 = J.text(EX, 'en', 7), t7sv = J.text(EX, 'sv', 7), t7sr = J.text(EX, 'sr', 7);
  ok(t7.units.u2.debrief !== J.text(EX, 'en', 1).units.u2.debrief || t7.units.u4.debrief !== J.text(EX, 'en', 1).units.u4.debrief, 'each attempt\'s debrief says what that seed planted');
  ok(t7sv.units.u2.debrief && t7sv.title === EX.text.sv.title && t7sr.units.u2.debrief === t7.units.u2.debrief && t7.units.u2.title === EX.text.en.units.u2.title, 'the seeded text keeps the job\'s own text; Serbian reads the English');
  const fr = J.fresh(EX, 99);
  ok(fr.seed === 99, 'a fresh attempt keeps its seed in the saved state');
}

console.log(fails ? `\njobs: ${fails} FAILED of ${n}` : `\njobs: ALL PASS (${n})`);
process.exit(fails ? 1 : 0);
