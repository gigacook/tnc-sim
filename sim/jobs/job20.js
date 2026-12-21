/* ==========================================================================
 * TNC 426 simulator  --  jobs/job20.js
 * Job 20, THE EXAM: turbine blade root, nickel alloy. A fir-tree root, three lobes a side, on the TNC 430.
 * Plain data for jobs/jobs.js, plus one function: the faults are planted from a SEED. Paid. No certificate here.
 *
 * There is no showcase program for this part: the reference program is carried here (part.text). It roughs with
 * the Ø12 on Z levels around the contour with DR+0.3 in the TOOL CALL (the finishing allowance, 426/430 manual
 * "Compensation value = R + DR TOOL CALL + DR TAB"), finishes the fir-tree with the Ø4, and mills a cooling-air
 * slot in the end face with the Ø3. The contour is one subprogram (LBL 10: L, RND, RL) called by both cutters;
 * the notch rounding is a Q parameter (Q20) so the Ø12 gets a rounding it fits in. Loops: FN 11 IF ... GT ... GOTO.
 *
 * job.process names this story's limits for the nickel alloy, judged at layer 4 by jobs.js: cutting speed at most
 * 40 m/min for every cutter (SPEED), coolant on for every cut (COOLANT). The order's window judges TIME.
 *
 * THE SEED. job.vary(seed) (jobs/jobs.js's contract) plants the faults for one attempt: its stages, the units' solvers
 * and the debriefs; job.planFor(seed) is the pure plan behind it; same seed = same faults. jobs-ui.js draws a new seed
 * for each attempt ("Start the job over") and keeps it with the saved progress, so a reload replays the same attempt.
 * plan(seed) draws from mulberry32(seed) (a 32-bit PRNG, below), in this order:
 *   1. the layer-2 fault, one of four kinds:
 *        shiftX  a DATUM SHIFT X+-v at the top (v from 0.05 0.08 0.12, either sign)    OFFSET on X
 *        shiftY  a DATUM SHIFT Y+-v at the top (same values)                          OFFSET on Y
 *        slot    the cooling slot starts at Y14+-dy (dy 0.5 or 1)                     POSITION
 *        dr      DR+-v left in the finishing TOOL CALL (v 0.03 or 0.05)               SIZE (both flanks out)
 *      then its value: the next draw picks from the kind's list
 *   2. the layer-3 fault, one of: finishStep (Q22 -6.1 for -6: the root 18.3 deep), slotDeep (the slot 1.5 deep for
 *      1), slotDeep2 (1.2 deep)                                                        DEPTH
 *   3. which of SPEED, COOLANT, TIME is left out: the other two are planted (layer 4)
 *        SPEED    the rougher at S1500 for S900 (56.5 m/min for 40)
 *        COOLANT  the finisher started with M3, not M13
 *        TIME     4. picks the variant: the rough step -3 for -4.5, or the finishing feed halved
 * Four faults in each attempt, none raises an alarm. The units' solvers and the debrief text follow the plan.
 * Without a seed (node checks, TNC_JOBS calls that pass none) the job's own stages and units are seed 1's attempt.
 *
 * Money, quantities, times and limits are this story's own numbers. They are not market prices, not a cutter maker's
 * data, not an engine maker's drawing and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const HEAD = '; TURBINE BLADE ROOT, FIR-TREE, 3 LOBES A SIDE, 18 DEEP';
  const PROGRAM = [
    'BEGIN PGM ROOT MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-30',
    'BLK FORM 0.2 X+50 Y+52 Z+0',
    HEAD,
    '; ---------- T5: ROUGH, 0.3 LEFT ON THE FLANKS ----------',
    'TOOL CALL 5 Z S900 DR+0.3',
    'L Z+50 R0 FMAX M13',
    'FN 0: Q20 = +7               ; NOTCH ROUNDING',
    'FN 0: Q21 = +0               ; LEVEL',
    'FN 0: Q22 = -4.5             ; STEP DOWN',
    'FN 0: Q23 = -18              ; ROOT DEPTH',
    'FN 0: Q24 = +150             ; FEED',
    'FN 0: Q25 = +56              ; APPROACH Y, CLEAR OF THE TOP FACE',
    'LBL 1',
    'FN 1: Q21 = +Q21 + +Q22',
    'L X-10 Y-4 R0 FMAX',
    'L Z+Q21 R0 F150',
    'L X-4 Y-4 R0 F150',
    'L Y+56',
    'L X+54',
    'L Y-4',
    'L X-4',
    'L Z+2 R0 FMAX',
    'L X+25 Y+Q25 R0 FMAX',
    'L Z+Q21 R0 F150',
    'CALL LBL 10',
    'L Z+2 R0 FMAX',
    'FN 11: IF +Q21 GT +Q23 GOTO LBL 1',
    'L Z+50 R0 FMAX M9',
    '; ---------- T13: FINISH THE FIR-TREE ----------',
    'TOOL CALL 13 Z S2800',
    'L Z+50 R0 FMAX M13',
    'FN 0: Q20 = +2.5             ; NOTCH ROUNDING',
    'FN 0: Q21 = +0               ; LEVEL',
    'FN 0: Q22 = -6               ; STEP DOWN',
    'FN 0: Q24 = +220             ; FEED',
    'FN 0: Q25 = +48              ; APPROACH Y, ON THE TOP FACE PATH',
    'LBL 2',
    'FN 1: Q21 = +Q21 + +Q22',
    'L X+25 Y+Q25 R0 FMAX',
    'L Z+Q21 R0 F150',
    'CALL LBL 10',
    'L Z+2 R0 FMAX',
    'FN 11: IF +Q21 GT +Q23 GOTO LBL 2',
    'L Z+50 R0 FMAX M9',
    '; ---------- T9: COOLING-AIR SLOT IN THE END FACE ----------',
    'TOOL CALL 9 Z S2800',
    'L Z+50 R0 FMAX M13',
    'L X+25 Y+14 R0 FMAX',
    'L Z+2 R0 FMAX',
    'L Z-1 R0 F60',
    'L Y+38 R0 F150',
    'L Z+50 R0 FMAX M5 M9',
    'L Z+100 R0 FMAX M2',
    '; ---------- THE FIR-TREE, CLOCKWISE, TOOL ON THE LEFT = OUTSIDE ----------',
    'LBL 10',
    'L X+25 Y+46 RL FQ24',
    'L X+42 Y+46',
    'L X+46 Y+40',
    'RND R1.5',
    'L X+40 Y+34',
    'RND RQ20',
    'L X+43 Y+28',
    'RND R1.5',
    'L X+37 Y+22',
    'RND RQ20',
    'L X+40 Y+16',
    'RND R1.5',
    'L X+34 Y+10',
    'RND RQ20',
    'L X+32 Y+6',
    'RND R1.5',
    'L X+18 Y+6',
    'RND R1.5',
    'L X+16 Y+10',
    'RND RQ20',
    'L X+10 Y+16',
    'RND R1.5',
    'L X+13 Y+22',
    'RND RQ20',
    'L X+7 Y+28',
    'RND R1.5',
    'L X+10 Y+34',
    'RND RQ20',
    'L X+4 Y+40',
    'RND R1.5',
    'L X+8 Y+46',
    'L X+25 Y+46',
    'L X+25 Y+Q25 R0',
    'LBL 0',
    'END PGM ROOT MM'
  ].join('\n') + '\n';

  /* ---------- the plants: each is an edit of the reference program ---------- */
  const sgn = function (v) { return (v < 0 ? '-' : '+') + Math.abs(v); };
  const POS = {
    shiftX: { code: 'OFFSET', values: [0.05, -0.05, 0.08, -0.08, 0.12, -0.12],
      edit: function (v) { return { find: HEAD + '\n', put: HEAD + '\nCYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X' + sgn(v) + '\n' }; } },
    shiftY: { code: 'OFFSET', values: [0.05, -0.05, 0.08, -0.08, 0.12, -0.12],
      edit: function (v) { return { find: HEAD + '\n', put: HEAD + '\nCYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 Y' + sgn(v) + '\n' }; } },
    slot: { code: 'POSITION', values: [0.5, -0.5, 1, -1],
      edit: function (v) { return { find: 'L X+25 Y+14 R0 FMAX', put: 'L X+25 Y+' + (14 + v) + ' R0 FMAX' }; } },
    dr: { code: 'SIZE', values: [-0.03, -0.05, 0.03, 0.05],
      edit: function (v) { return { find: 'TOOL CALL 13 Z S2800', put: 'TOOL CALL 13 Z S2800 DR' + sgn(v) }; } }
  };
  const POS_KINDS = ['shiftX', 'shiftY', 'slot', 'dr'];
  const DEPTH = {
    finishStep: { plant: { find: 'FN 0: Q22 = -6 ', put: 'FN 0: Q22 = -6.1' }, wrong: { find: 'FN 0: Q22 = -6 ', put: 'FN 0: Q22 = -6.05' } },
    slotDeep: { plant: { find: 'L Z-1 R0 F60', put: 'L Z-1.5 R0 F60' }, wrong: { find: 'L Z-1 R0 F60', put: 'L Z-1.25 R0 F60' } },
    slotDeep2: { plant: { find: 'L Z-1 R0 F60', put: 'L Z-1.2 R0 F60' }, wrong: { find: 'L Z-1 R0 F60', put: 'L Z-1.1 R0 F60' } }
  };
  const DEPTH_KINDS = ['finishStep', 'slotDeep', 'slotDeep2'];
  const PROC = {
    SPEED: { find: 'TOOL CALL 5 Z S900 DR+0.3', put: 'TOOL CALL 5 Z S1500 DR+0.3' },
    COOLANT: { find: 'TOOL CALL 13 Z S2800\nL Z+50 R0 FMAX M13', put: 'TOOL CALL 13 Z S2800\nL Z+50 R0 FMAX M3' },
    TIME_roughStep: { find: 'FN 0: Q22 = -4.5', put: 'FN 0: Q22 = -3  ' },
    TIME_finishFeed: { find: 'FN 0: Q24 = +220', put: 'FN 0: Q24 = +110' }
  };
  const PROC_CODES = ['SPEED', 'COOLANT', 'TIME'];        // also the order jobs.js names them in
  const TIME_KINDS = ['roughStep', 'finishFeed'];

  /* mulberry32: a 32-bit PRNG, a pure function of the seed */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = function (r, list) { return list[Math.floor(r() * list.length)]; };
  function plan(seed) {
    const r = rng(seed);
    const kind = pick(r, POS_KINDS), value = pick(r, POS[kind].values);
    const depth = pick(r, DEPTH_KINDS);
    const out = Math.floor(r() * 3), time = pick(r, TIME_KINDS);
    return { seed: seed >>> 0, position: { kind: kind, value: value, code: POS[kind].code }, depth: depth,
      process: PROC_CODES.filter(function (_c, i) { return i !== out; }), time: time };
  }
  const procEdit = function (code, p) { return code === 'TIME' ? PROC['TIME_' + p.time] : PROC[code]; };

  function stagesFor(p) {
    const pe = POS[p.position.kind], de = DEPTH[p.depth];
    return {
      p4: { edits: p.process.map(function (c) { return procEdit(c, p); }) },
      p3: { from: 'p4', edits: [de.plant] },
      handover: { from: 'p3', edits: [pe.edit(p.position.value)] },
      /* wrong fixes, for the solver tests: the shift or the offset the other way, half the depth back, one of two limits */
      posWrong: { from: 'p3', edits: [pe.edit(-p.position.value)] },
      depthWrong: { from: 'p4', edits: [de.wrong] },
      half4: { edits: [procEdit(p.process[1], p)] },
      fast: { edits: [{ find: 'FN 0: Q24 = +220', put: 'FN 0: Q24 = +300' }] },
      overfed: { edits: [{ find: 'FN 0: Q24 = +220', put: 'FN 0: Q24 = +600' }] }
    };
  }
  function unitsFor(p) {
    return [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'p3', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: p.position.code },
        { kind: 'wrongStop', stage: 'posWrong', expect: 'fail', fault: p.position.code }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'p4', expect: 'pass' },
        { kind: 'nothing', stage: 'p3', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'depthWrong', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'fast', expect: 'pass' },
        { kind: 'nothing', stage: 'p4', expect: 'fail', fault: p.process[0] },
        { kind: 'wrongStop', stage: 'half4', expect: 'fail', fault: p.process[1] },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: p.position.code }] }
    ];
  }

  /* what was planted, for the debriefs: {v} is the value with its sign, {a} its size */
  const PLANT_TEXT = {
    en: {
      shiftX: 'A DATUM SHIFT X{v} sat at the top of the program, left from the fixture of another blade. The fir-tree and the slot both moved {a} mm in X: an offset.',
      shiftY: 'A DATUM SHIFT Y{v} sat at the top of the program, left from the fixture of another blade. The fir-tree and the slot both moved {a} mm in Y: an offset.',
      slot: 'The cooling slot started at Y{y} for Y14: one feature moved, the rest in place. A position, not an offset.',
      dr: 'The finishing TOOL CALL carried DR{v}, left from a worn Ø4 on the last batch. Every flank of the fir-tree moved {a} mm, outward or inward together: the root measured too {wide} all round.',
      finishStep: 'The finishing step was -6.1 for -6: three levels reach 18.3, and the root went 0.3 below the rough floor.',
      slotDeep: 'The slot was cut 1.5 deep for 1.',
      slotDeep2: 'The slot was cut 1.2 deep for 1.',
      SPEED: 'The rougher ran at S1500: 56.5 m/min where the limit is 40.',
      COOLANT: 'The finisher was started with M3, not M13: the fir-tree was finished dry.',
      TIME_roughStep: 'The rough step was -3 for -4.5: six levels for four, and the root missed the window.',
      TIME_finishFeed: 'The finishing feed was halved, F110 for F220, and the root missed the window.'
    },
    sv: {
      shiftX: 'En DATUM SHIFT X{v} låg överst i programmet, kvar från fixturen till ett annat blad. Granen och spåret flyttade båda {a} mm i X: en nollpunkt.',
      shiftY: 'En DATUM SHIFT Y{v} låg överst i programmet, kvar från fixturen till ett annat blad. Granen och spåret flyttade båda {a} mm i Y: en nollpunkt.',
      slot: 'Kylspåret började i Y{y} i stället för Y14: ett element flyttat, resten på plats. Ett läge, inte en nollpunkt.',
      dr: 'Finfräsens TOOL CALL bar DR{v}, kvar från en sliten Ø4 i förra omgången. Varje flank på granen flyttade {a} mm, utåt eller inåt tillsammans: foten mätte för {wideSv} runt om.',
      finishStep: 'Finsteget var -6,1 i stället för -6: tre nivåer når 18,3, och foten gick 0,3 under grovbottnen.',
      slotDeep: 'Spåret frästes 1,5 djupt i stället för 1.',
      slotDeep2: 'Spåret frästes 1,2 djupt i stället för 1.',
      SPEED: 'Grovfräsen gick på S1500: 56,5 m/min där gränsen är 40.',
      COOLANT: 'Finfräsen startades med M3, inte M13: granen finfrästes torrt.',
      TIME_roughStep: 'Grovsteget var -3 i stället för -4,5: sex nivåer i stället för fyra, och foten missade fönstret.',
      TIME_finishFeed: 'Finmatningen halverades, F110 i stället för F220, och foten missade fönstret.'
    }
  };
  function plantText(lang, p) {
    const T = PLANT_TEXT[lang], v = p.position.value;
    const fill = function (s) {
      return s.replace('{v}', sgn(v)).replace('{a}', String(Math.abs(v)).replace('.', lang === 'sv' ? ',' : '.'))
        .replace('{y}', String(14 + v).replace('.', lang === 'sv' ? ',' : '.'))
        .replace('{wide}', v > 0 ? 'wide' : 'narrow').replace('{wideSv}', v > 0 ? 'bred' : 'smal');   // DR+ keeps the cutter out: the root stays big
    };
    return { u2: fill(T[p.position.kind]), u3: T[p.depth],
      u4: p.process.map(function (c) { return T[c === 'TIME' ? 'TIME_' + p.time : c]; }).join(' ') };
  }

  const job = {
    id: 'job20', n: 20, free: false, exam: true,     // the exam: one attempt = one seed; this lane issues no certificate
    machine: '430',
    material: 'turbine',                  // preset id in sim/materials.js (Inconel/Ti)
    tools: [5, 13, 9],                    // ENDMILL_12 roughs, ENDMILL_4 finishes the fir-tree, ENDMILL_3 the cooling slot
    part: { text: PROGRAM },              // no showcase file: the reference program is this text
    programName: 'JOB20',
    process: { coolant: true, vcMax: { 5: 40, 13: 40, 9: 40 } },       // this story's limits for the nickel alloy, m/min

    order: { qty: 6, priceKr: 6800, windowS: 7200, changeS: 180 },     // 6 roots, 2 h of machine, 3 min to change: 1 020 s a root
    cost: { machineKrPerHour: 1500, blankKr: 2400, toolKr: 900 },
    budget: { toolsKr: 5400, machineHours: 3.5, scrapParts: 6 },         // six cutters: the way through burns one a run until unit 4 finds why

    drawing: {
      blank: { x: 50, y: 52, z: 30 },
      /* the fir-tree group is the finishing cutter's sweep around the root: the widest lobes at X4 and X46 less and
         plus the Ø4, the tip at Y6 less 4, the top face at Y46 plus 4 (the lobes' RND R1.5 takes 0.43 off each side) */
      dims: [
        { id: 'D1', tool: 13, group: 'firtree', what: 'x0', nominal: 0.43, tol: 0.02 },
        { id: 'D2', tool: 13, group: 'firtree', what: 'x1', nominal: 49.57, tol: 0.02 },
        { id: 'D3', tool: 13, group: 'firtree', what: 'y0', nominal: 2, tol: 0.02 },
        { id: 'D4', tool: 13, group: 'firtree', what: 'y1', nominal: 50, tol: 0.02 },
        { id: 'D5', tool: 9, group: 'slot', what: 'x0', nominal: 23.5, tol: 0.05 },
        { id: 'D6', tool: 9, group: 'slot', what: 'x1', nominal: 26.5, tol: 0.05 },
        { id: 'D7', tool: 9, group: 'slot', what: 'y0', nominal: 12.5, tol: 0.05 },
        { id: 'D8', tool: 9, group: 'slot', what: 'y1', nominal: 39.5, tol: 0.05 },
        { id: 'D9', tool: 13, group: 'firtree', what: 'depth', nominal: 18, tol: 0.05 },
        { id: 'D10', tool: 9, group: 'slot', what: 'depth', nominal: 1, tol: 0.05 }
      ]
    },

    stages: null, units: null,           // filled below from seed 1; an attempt's own come from vary(seed)

    text: {
      en: {
        title: 'Exam: turbine blade root',
        blurb: 'The exam. A fir-tree root in a nickel alloy, the tightest tolerances on the list, a cutter budget and a window. Every attempt hides its faults in new places.',
        role: 'You run the TNC 430. This is the exam: nobody tells you what is wrong, the measuring does. Each attempt is planted afresh.',
        customer: 'A turbine overhaul shop: 6 blade roots for a test rig.',
        material: 'Nickel alloy (the simulator\'s turbine preset), blank 50 × 52 × 30 mm.',
        drawing: 'A fir-tree root, three lobes a side, 18 deep: the flanks over the widest lobes, the tip and the top face ±0.02, the depth ±0.05. A cooling-air slot 3 wide and 1 deep in the end face, X25 from Y14 to Y38: ±0.05, depth ±0.05.',
        due: 'The machine is booked for 2 hours. Changing a blank takes 3 minutes, so one root may take 1 020 s at most.',
        costs: 'Machine 1 500 kr an hour. A forged blank 2 400 kr. A cutter 900 kr. The customer pays 6 800 kr a root.',
        budget: 'Six cutters (5 400 kr), 3.5 machine hours (5 250 kr), six scrapped blanks (14 400 kr).',
        limits: 'This shop\'s limits in the nickel alloy: cutting speed at most 40 m/min for every cutter (vc = π × D × S / 1000), coolant on for every cut.',
        storyNumbers: 'The money, the times, the limits and the customer are this story\'s own numbers, not market prices and not an engine maker\'s drawing.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. The fir-tree\'s dimensions are the finishing cutter\'s sweep around it; speed and coolant are read off every cut.',
        whyFault: 'Why this job has no single fault: it is the exam. Four faults are planted in every attempt, one at each layer the jobs before taught you to look at and two at the last, and the seed decides which. None of them raises an alarm.',
        chipRule: 'In this job a chip-load warning, a cutting speed over the limit or a dry cut each count as a burnt cutter and a scrapped root. The engine itself only warns about chip load.',
        examNote: 'Each attempt has its own seed and its own faults. This exam issues no certificate.',
        units: {
          u1: { title: 'It runs', speaker: 'The overhaul shop\'s planner',
            text: ['The program comes from another shop with the forgings. It ran there, they say.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. A fir-tree came out. That is all you know.' },
          u2: { title: 'On the measuring machine', speaker: 'Inspection',
            text: ['The first root is on the measuring machine. Something is not where the drawing has it.', 'Everything the same way, or one thing? Find out before you touch the program.'],
            task: 'Get every position inside its tolerance: the fir-tree ±0.02, the slot ±0.05.',
            debrief: '' },
          u3: { title: 'Depth', speaker: 'Inspection',
            text: ['The positions are right. A depth is not.'],
            task: 'Get the root to 18 mm ±0.05 and the slot to 1 mm ±0.05.',
            debrief: '' },
          u4: { title: 'Cutters and the window', speaker: 'The tool crib and the planner',
            text: ['The part is right. The tool crib has cutters back, and the planner has a clock.', 'Read every spindle speed and M function against the limits, and the cycle against the window.'],
            task: 'Every cut inside the limits, the cycle under 1 020 s, no chip-load warning.',
            debrief: '' },
          u5: { title: 'The exam', speaker: 'Inspection and the office',
            text: ['The last root: every dimension measured, every cutter checked, the clock read.', 'Then the bill.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, every cut inside the limits, the cycle under 1 020 s.',
            debrief: 'The roots are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Prov: turbinbladsfot',
        blurb: 'Provet. En granfot i en nickellegering, de snävaste toleranserna på listan, en verktygsbudget och ett fönster. Varje försök gömmer sina fel på nya ställen.',
        role: 'Du kör TNC 430. Det här är provet: ingen säger vad som är fel, mätningen gör det. Varje försök planteras på nytt.',
        customer: 'En verkstad för turbinrenovering: 6 bladfötter till en provrigg.',
        material: 'Nickellegering (simulatorns turbininställning), ämne 50 × 52 × 30 mm.',
        drawing: 'En granfot, tre lober per sida, 18 djup: flankerna över de bredaste loberna, spetsen och toppytan ±0,02, djupet ±0,05. Ett kylluftsspår 3 brett och 1 djupt i ändytan, X25 från Y14 till Y38: ±0,05, djup ±0,05.',
        due: 'Maskinen är bokad i 2 timmar. Ett ämnesbyte tar 3 minuter, så en fot får ta högst 1 020 s.',
        costs: 'Maskinen 1 500 kr i timmen. Ett smitt ämne 2 400 kr. En fräs 900 kr. Kunden betalar 6 800 kr per fot.',
        budget: 'Sex fräsar (5 400 kr), 3,5 maskintimmar (5 250 kr), sex kasserade ämnen (14 400 kr).',
        limits: 'Verkstadens gränser i nickellegeringen: skärhastighet högst 40 m/min för varje fräs (vc = π × D × S / 1000), kylning på vid varje skär.',
        storyNumbers: 'Pengarna, tiderna, gränserna och kunden är berättelsens egna siffror, inte marknadspriser och inte en motortillverkares ritning.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. Granens mått är finfräsens svep runt den; hastighet och kylning läses ur varje skär.',
        whyFault: 'Varför det här jobbet inte har ett enda fel: det är provet. Fyra fel planteras i varje försök, ett i varje lager som jobben före lärde dig att titta på och två i det sista, och fröet bestämmer vilka. Inget av dem ger larm.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning, en skärhastighet över gränsen eller ett torrt skär var för sig som en bränd fräs och en kasserad fot. Motorn själv varnar bara för spånbelastning.',
        examNote: 'Varje försök har sitt eget frö och sina egna fel. Det här provet utfärdar inget intyg.',
        units: {
          u1: { title: 'Det går', speaker: 'Renoveringsverkstadens planerare',
            text: ['Programmet kommer från en annan verkstad tillsammans med smidena. Det gick där, säger de.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. En gran kom ut. Det är allt du vet.' },
          u2: { title: 'I mätmaskinen', speaker: 'Kontrollen',
            text: ['Första foten ligger i mätmaskinen. Något sitter inte där ritningen har det.', 'Allt åt samma håll, eller en sak? Ta reda på det innan du rör programmet.'],
            task: 'Få alla lägen inom tolerans: granen ±0,02, spåret ±0,05.',
            debrief: '' },
          u3: { title: 'Djup', speaker: 'Kontrollen',
            text: ['Lägena är rätt. Ett djup är det inte.'],
            task: 'Få foten till 18 mm ±0,05 och spåret till 1 mm ±0,05.',
            debrief: '' },
          u4: { title: 'Fräsar och fönstret', speaker: 'Verktygsförrådet och planeraren',
            text: ['Detaljen är rätt. Verktygsförrådet har fått tillbaka fräsar, och planeraren har en klocka.', 'Läs varje varvtal och M-funktion mot gränserna, och cykeln mot fönstret.'],
            task: 'Varje skär inom gränserna, cykeln under 1 020 s, ingen varning för spånbelastning.',
            debrief: '' },
          u5: { title: 'Provet', speaker: 'Kontrollen och kontoret',
            text: ['Sista foten: varje mått mäts, varje fräs kontrolleras, klockan läses.', 'Sedan räkningen.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, alla skär inom gränserna, cykeln under 1 020 s.',
            debrief: 'Fötterna är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  /* one attempt, the shared contract of jobs/jobs.js: vary(seed) -> {stages, solvers, text}, pure, same seed = same
     faults. The reference program is the same for every seed (vary has no edits and no dims): only the plants move.
     TNC_JOBS.program/judge/solvers/text(job, ..., seed) read it; jobs-ui.js gives each new attempt a new seed. */
  function vary(seed) {
    const p = plan(seed), units = unitsFor(p), solvers = {}, text = {};
    units.forEach(function (u) { solvers[u.id] = u.solvers; });
    ['en', 'sv'].forEach(function (l) {
      const t = plantText(l, p);
      text[l] = { units: { u2: { debrief: t.u2 }, u3: { debrief: t.u3 }, u4: { debrief: t.u4 } } };
    });
    return { stages: stagesFor(p), solvers: solvers, text: text, plan: p };
  }
  job.vary = vary;
  job.planFor = plan;            // pure: what a seed plants (the function behind vary)
  /* the job's own data, read when no seed is given (a node check, an old saved state): the attempt of seed 1 */
  (function () {
    const v = vary(1);
    job.stages = v.stages; job.units = unitsFor(v.plan);
    ['en', 'sv'].forEach(function (l) { Object.keys(v.text[l].units).forEach(function (id) { job.text[l].units[id].debrief = v.text[l].units[id].debrief; }); });
  })();

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
