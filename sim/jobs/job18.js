/* ==========================================================================
 * TNC 426 simulator  --  jobs/job18.js
 * Job 18: bearing cover, cast iron. A bearing seat to ±0.01 and four bolt holes. Plain data for jobs/jobs.js. Paid.
 *
 * There is no showcase program for this part: the reference program is carried here (part.text). It roughs the seat
 * with a CIRCULAR POCKET (Cycle 5), finishes it with CIRCULAR POCKET FINISHING (Cycle 214, 426/430 manual p. 266) and
 * drills the bolt holes with PECKING (Cycle 1). The handed-over program has three things planted in it, one per layer:
 *   layer 2  Q223 = 51.95 for 52 (finished diameter)        the seat is 0.05 small: a bearing will not go in  (POSITION)
 *   layer 3  Q201 = -15.5 for -15 (the drawing before rev B) the seat is 0.5 too deep                          (DEPTH)
 *   layer 4  Q202 = 1 for 15 (finishing infeed)              fifteen finishing passes for one                   (TIME)
 * None of them raises an alarm.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const PROGRAM = [
    'BEGIN PGM COVER MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-25',
    'BLK FORM 0.2 X+120 Y+90 Z+0',
    '; BEARING COVER: SEAT DIA 52 X 15 DEEP AT X+60 Y+45 (REV B), 4 BOLT HOLES DIA 8.5',
    '; ---------- T5: ROUGH THE SEAT, 0.3 LEFT ON THE WALL, 0.2 ON THE FLOOR ----------',
    'TOOL CALL 5 Z S1500',
    'L Z+50 R0 FMAX M3',
    'L X+60 Y+45 R0 FMAX M8',
    'CYCL DEF 5.0 CIRCULAR POCKET',
    'CYCL DEF 5.1 SET UP 2',
    'CYCL DEF 5.2 DEPTH -14.8',
    'CYCL DEF 5.3 PLNGNG 3 F100',
    'CYCL DEF 5.4 RADIUS 25.7',
    'CYCL DEF 5.5 F350 DR+',
    'L Z+2 R0 FMAX M99',
    'L Z+50 R0 FMAX',
    '; ---------- T14: FINISH THE SEAT ----------',
    'TOOL CALL 14 Z S2400',
    'L Z+50 R0 FMAX M3',
    'CYCL DEF 214 CIRCULAR POCKET FINISHING',
    '  Q200=2       ;SET-UP CLEARANCE',
    '  Q201=-15     ;DEPTH',
    '  Q206=80      ;FEED RATE FOR PLUNGING',
    '  Q202=15      ;PLUNGING DEPTH',
    '  Q207=300     ;FEED RATE FOR MILLING',
    '  Q203=+0      ;SURFACE COORDINATE',
    '  Q204=50      ;2ND SET-UP CLEARANCE',
    '  Q216=+60     ;CENTER IN 1ST AXIS',
    '  Q217=+45     ;CENTER IN 2ND AXIS',
    '  Q222=51.4    ;WORKPIECE BLANK DIA.',
    '  Q223=52      ;FINISHED PART DIA.',
    'L X+60 Y+45 R0 FMAX M8',
    'CYCL CALL',
    'L Z+50 R0 FMAX',
    '; ---------- T2: FOUR BOLT HOLES, PECKING ----------',
    'TOOL CALL 2 Z S1100',
    'L Z+50 R0 FMAX M3',
    'CYCL DEF 1.0 PECKING',
    'CYCL DEF 1.1 SET UP 2',
    'CYCL DEF 1.2 DEPTH -20',
    'CYCL DEF 1.3 PECKG 5',
    'CYCL DEF 1.4 DWELL 0',
    'CYCL DEF 1.5 F140',
    'L X+12 Y+12 R0 FMAX M8',
    'L Z+2 R0 FMAX M99',
    'L X+108 Y+12 R0 FMAX M99',
    'L X+108 Y+78 R0 FMAX M99',
    'L X+12 Y+78 R0 FMAX M99',
    'L Z+50 R0 FMAX M5 M9',
    'L Z+100 R0 FMAX M2',
    'END PGM COVER MM'
  ].join('\n') + '\n';

  const job = {
    id: 'job18', n: 18, free: false,
    machine: '426',
    material: 'cast-iron',                // preset id in sim/materials.js
    tools: [5, 14, 2],                    // ENDMILL_12 roughs, ENDMILL_8 finishes the seat, DRILL_8.5 the bolt holes
    part: { text: PROGRAM },              // no showcase file: the reference program is this text
    programName: 'JOB18',

    order: { qty: 16, priceKr: 950, windowS: 10080, changeS: 90 },    // 16 covers, 2.8 h of machine, 90 s to change: 540 s a cover
    cost: { machineKrPerHour: 950, blankKr: 260, toolKr: 480 },
    budget: { toolsKr: 480, machineHours: 3.5, scrapParts: 2 },

    drawing: {
      blank: { x: 120, y: 90, z: 25 },
      dims: [
        { id: 'D1', tool: 14, group: 'seat', what: 'x0', nominal: 34, tol: 0.01 },
        { id: 'D2', tool: 14, group: 'seat', what: 'x1', nominal: 86, tol: 0.01 },
        { id: 'D3', tool: 14, group: 'seat', what: 'y0', nominal: 19, tol: 0.01 },
        { id: 'D4', tool: 14, group: 'seat', what: 'y1', nominal: 71, tol: 0.01 },
        { id: 'D5', tool: 2, group: 'bolts', what: 'x0', nominal: 7.75, tol: 0.1 },
        { id: 'D6', tool: 2, group: 'bolts', what: 'x1', nominal: 112.25, tol: 0.1 },
        { id: 'D7', tool: 2, group: 'bolts', what: 'y0', nominal: 7.75, tol: 0.1 },
        { id: 'D8', tool: 2, group: 'bolts', what: 'y1', nominal: 82.25, tol: 0.1 },
        { id: 'D9', tool: 14, group: 'seat', what: 'depth', nominal: 15, tol: 0.02 },
        { id: 'D10', tool: 2, group: 'bolts', what: 'depth', nominal: 20, tol: 0.2 }
      ]
    },

    stages: {
      slow: { edits: [{ find: '  Q202=15      ;', put: '  Q202=1       ;' }] },
      deep: { from: 'slow', edits: [{ find: '  Q201=-15     ;', put: '  Q201=-15.5   ;' }] },
      handover: { from: 'deep', edits: [{ find: '  Q223=52      ;', put: '  Q223=51.95   ;' }] },
      /* wrong fixes, for the solver tests */
      bigger: { from: 'deep', edits: [{ find: '  Q223=52      ;', put: '  Q223=52.05   ;' }] },
      shallow: { from: 'slow', edits: [{ find: '  Q201=-15     ;', put: '  Q201=-14.9   ;' }] },
      twoPasses: { edits: [{ find: '  Q202=15      ;', put: '  Q202=7.5     ;' }] },
      overfed: { edits: [{ find: '  Q207=300     ;', put: '  Q207=900     ;' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'bigger', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'shallow', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'twoPasses', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' }] }
    ],

    text: {
      en: {
        title: 'Bearing cover, cast iron',
        blurb: 'Sixteen covers, a bearing seat to a hundredth, and a program that went through two revisions of the drawing.',
        role: 'You run the TNC 426. The program is the one the last batch ran with; the order is yours.',
        customer: 'A gearbox shop: 16 end covers, each holding a 52 mm bearing.',
        material: 'Grey cast iron (the simulator\'s cast-iron preset), blank 120 × 90 × 25 mm.',
        drawing: 'Revision B. A bearing seat Ø52, 15 deep, at X60 Y45: its wall ±0.01, its depth ±0.02. Four bolt holes Ø8.5, 20 deep, at X12/X108 and Y12/Y78: ±0.1, depth ±0.2.',
        due: 'The machine is free for 2.8 hours. Changing a cover takes 90 s, so one cover may take 540 s at most.',
        costs: 'Machine 950 kr an hour. A casting 260 kr. A Ø8 finishing cutter 480 kr. The customer pays 950 kr a cover.',
        budget: 'One spare finishing cutter (480 kr), 3.5 machine hours (3 325 kr), two scrapped castings (520 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. The seat\'s wall is the finishing cutter\'s sweep.',
        whyFault: 'Why a diameter in a cycle parameter is this job\'s fault: a finishing cycle cuts exactly the number it is given. Q223 was taken down by 0.05 once, for a cutter that cut big. The cutter is gone, the number stayed, and a bearing seat 0.05 small runs without a sound.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø8 finishing cutter and a scrapped cover. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['Same cover as the last batch, same program.', 'Clamp a casting and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The seat looks clean. Nobody has tried a bearing in it.' },
          u2: { title: 'The bearing will not go in', speaker: 'Assembly',
            text: ['The bearing stops at the edge of the seat. The bore gauge says the seat is small, the same all round.', 'The centre is right. Look at the number the finishing cycle cuts to.'],
            task: 'Get the seat\'s wall inside ±0.01 mm.',
            debrief: 'Q223, the finished diameter, said 51.95. Someone had taken 0.05 off for a cutter that cut big. That cutter was replaced; the number should have gone back to 52 with it.' },
          u3: { title: 'Revision B', speaker: 'Inspection',
            text: ['The bearing goes in. And sits too low: the seat is deeper than the drawing.', 'Check the drawing revision against the program.'],
            task: 'Get the seat to 15 mm ±0.02.',
            debrief: 'Q201 said -15.5: the depth from revision A. Revision B made the seat 15 deep.' },
          u4: { title: 'Sixteen covers', speaker: 'The shift lead',
            text: ['The cover is right. Sixteen of them have to fit in 2.8 hours.', 'The finishing cycle goes down 1 mm at a time, fifteen times around the seat.'],
            task: 'Bring one cover under 540 s. No chip-load warning: the Ø8 finishing cutter does not forgive.',
            debrief: 'The seat is finished in one pass down the wall, as cast iron and a sharp Ø8 allow, and the batch fits.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['The last cover: every dimension on the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 540 s.',
            debrief: 'The covers are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Lagerlock, gjutjärn',
        blurb: 'Sexton lock, ett lagersäte på hundradelen och ett program som har gått igenom två revisioner av ritningen.',
        role: 'Du kör TNC 426. Programmet är det som förra omgången gick med; ordern är din.',
        customer: 'En växellådsverkstad: 16 gavellock som vart och ett bär ett 52 mm lager.',
        material: 'Grått gjutjärn (simulatorns gjutjärnsinställning), ämne 120 × 90 × 25 mm.',
        drawing: 'Revision B. Ett lagersäte Ø52, 15 djupt, i X60 Y45: väggen ±0,01, djupet ±0,02. Fyra bulthål Ø8,5, 20 djupa, i X12/X108 och Y12/Y78: ±0,1, djup ±0,2.',
        due: 'Maskinen är ledig i 2,8 timmar. Ett lockbyte tar 90 s, så ett lock får ta högst 540 s.',
        costs: 'Maskinen 950 kr i timmen. Ett gjutämne 260 kr. En Ø8 finfräs 480 kr. Kunden betalar 950 kr per lock.',
        budget: 'En reservfinfräs (480 kr), 3,5 maskintimmar (3 325 kr), två kasserade gjutämnen (520 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. Sätets vägg är finfräsens svep.',
        whyFault: 'Varför en diameter i en cykelparameter är det här jobbets fel: en finbearbetningscykel skär exakt det tal den får. Q223 sänktes en gång med 0,05 för en fräs som skar stort. Fräsen är borta, talet blev kvar, och ett lagersäte 0,05 för litet går utan ett ljud.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø8 finfräs och ett kasserat lock. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Samma lock som förra omgången, samma program.', 'Spänn upp ett gjutämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Sätet ser rent ut. Ingen har provat ett lager i det.' },
          u2: { title: 'Lagret går inte i', speaker: 'Monteringen',
            text: ['Lagret tar stopp vid sätets kant. Hålmätaren säger att sätet är litet, lika mycket runt om.', 'Centrum är rätt. Titta på talet finbearbetningscykeln skär till.'],
            task: 'Få sätets vägg inom ±0,01 mm.',
            debrief: 'Q223, den färdiga diametern, sa 51,95. Någon hade tagit bort 0,05 för en fräs som skar stort. Fräsen byttes; talet skulle ha gått tillbaka till 52 samtidigt.' },
          u3: { title: 'Revision B', speaker: 'Kontrollen',
            text: ['Lagret går i. Och sitter för lågt: sätet är djupare än ritningen.', 'Jämför ritningens revision med programmet.'],
            task: 'Få sätet till 15 mm ±0,02.',
            debrief: 'Q201 sa -15,5: djupet från revision A. Revision B gjorde sätet 15 djupt.' },
          u4: { title: 'Sexton lock', speaker: 'Skiftledaren',
            text: ['Locket är rätt. Sexton stycken ska rymmas på 2,8 timmar.', 'Finbearbetningscykeln går ner 1 mm åt gången, femton varv runt sätet.'],
            task: 'Få ett lock under 540 s. Ingen varning för spånbelastning: Ø8-finfräsen förlåter inte.',
            debrief: 'Sätet finfräses i ett pass ner längs väggen, som gjutjärn och en vass Ø8 tillåter, och omgången ryms.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista locket: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 540 s.',
            debrief: 'Locken är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
