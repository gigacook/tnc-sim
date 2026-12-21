/* ==========================================================================
 * TNC 426 simulator  --  jobs/job17.js
 * Job 17: lens die, mould steel. A 3-D contour: a spherical cavity R30, 10 deep. Plain data for jobs/jobs.js. Paid.
 *
 * There is no showcase program for this part: the reference program is carried here (part.text). It roughs the
 * cavity with four stepped CIRCULAR POCKETs (Cycle 5, 426/430 manual p. 264) and finishes the sphere with a ball
 * cutter on Z levels worked out with Q parameters (formula entry, SQ and SQRT: manual 10.9). The handed-over
 * program is the same text with three things planted in it, one per layer:
 *   layer 2  the sphere's centre Q1 = +41 for +40          the finished cavity sits 1 mm off in X   (POSITION)
 *   layer 3  the last roughing pocket 2.5 deep for 2         the rougher cuts 0.5 into the sphere    (DEPTH)
 *   layer 4  the finishing feed halved, F250 for F500        the order misses its window             (TIME)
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
    'BEGIN PGM LENSDIE MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-30',
    'BLK FORM 0.2 X+80 Y+80 Z+0',
    '; LENS DIE: SPHERICAL CAVITY R30, 10 DEEP, CENTRE X+40 Y+40',
    '; ---------- T5: ROUGH, FOUR STEPPED CIRCULAR POCKETS INSIDE THE SPHERE ----------',
    'TOOL CALL 5 Z S1600',
    'L Z+50 R0 FMAX M3',
    'L X+40 Y+40 R0 FMAX M8',
    'CYCL DEF 5.0 CIRCULAR POCKET',
    'CYCL DEF 5.1 SET UP 2',
    'CYCL DEF 5.2 DEPTH -2',
    'CYCL DEF 5.3 PLNGNG 2 F80',
    'CYCL DEF 5.4 RADIUS 20',
    'CYCL DEF 5.5 F400 DR+',
    'L Z+2 R0 FMAX M99',
    'CYCL DEF 5.0 CIRCULAR POCKET',
    'CYCL DEF 5.1 SET UP 2',
    'CYCL DEF 5.2 DEPTH -2',
    'CYCL DEF 5.3 PLNGNG 2 F80',
    'CYCL DEF 5.4 RADIUS 17.5',
    'CYCL DEF 5.5 F400 DR+',
    'L Z+0 R0 FMAX M99',
    'CYCL DEF 5.0 CIRCULAR POCKET',
    'CYCL DEF 5.1 SET UP 2',
    'CYCL DEF 5.2 DEPTH -2',
    'CYCL DEF 5.3 PLNGNG 2 F80',
    'CYCL DEF 5.4 RADIUS 14.5',
    'CYCL DEF 5.5 F400 DR+',
    'L Z-2 R0 FMAX M99',
    'CYCL DEF 5.0 CIRCULAR POCKET',
    'CYCL DEF 5.1 SET UP 2',
    'CYCL DEF 5.2 DEPTH -2',
    'CYCL DEF 5.3 PLNGNG 2 F80',
    'CYCL DEF 5.4 RADIUS 10.3',
    'CYCL DEF 5.5 F400 DR+',
    'L Z-4 R0 FMAX M99',
    'L Z+50 R0 FMAX',
    '; ---------- T22: FINISH, BALL 6 ON Z LEVELS OF THE SPHERE ----------',
    'TOOL CALL 22 Z S2800',
    'L Z+50 R0 FMAX M3',
    'FN 0: Q1 = +40               ; CENTRE X',
    'FN 0: Q2 = +40               ; CENTRE Y',
    'FN 0: Q3 = +0                ; TIP DEPTH OF THE LEVEL',
    'FN 0: Q4 = -0.5              ; STEP DOWN',
    'FN 0: Q5 = -9.5              ; LAST LEVEL',
    'FN 0: Q6 = +27               ; SPHERE R30 LESS BALL R3',
    'FN 0: Q7 = +17               ; SPHERE CENTRE Z+20 LESS BALL R3',
    'L X+Q1 Y+Q2 R0 FMAX M8',
    'L Z+2 R0 FMAX',
    'CC X+Q1 Y+Q2',
    'LBL 1',
    'FN 1: Q3 = +Q3 + +Q4',
    'Q8 = SQRT (SQ Q6 - SQ (Q7 - Q3))',
    'Q9 = Q1 + Q8',
    'L X+Q9 Y+Q2 R0 F500',
    'L Z+Q3 R0 F150',
    'C X+Q9 Y+Q2 DR+ F500',
    'FN 11: IF +Q3 GT +Q5 GOTO LBL 1',
    'L X+Q1 Y+Q2 R0 F500',
    'L Z-10 R0 F150',
    'L Z+50 R0 FMAX M5 M9',
    'L Z+100 R0 FMAX M2',
    'END PGM LENSDIE MM'
  ].join('\n') + '\n';

  const LAST_POCKET = 'CYCL DEF 5.2 DEPTH -2\nCYCL DEF 5.3 PLNGNG 2 F80\nCYCL DEF 5.4 RADIUS 10.3';
  const lastPocket = function (d) { return LAST_POCKET.replace('DEPTH -2', 'DEPTH ' + d); };

  const job = {
    id: 'job17', n: 17, free: false,
    machine: '426',
    material: 'steel',                    // preset id in sim/materials.js (the closest preset to a pre-hardened mould steel)
    tools: [5, 22],                       // ENDMILL_12 roughs, BALL_6 finishes the sphere (sim/engine.js TOOLS)
    part: { text: PROGRAM },              // no showcase file: the reference program is this text
    programName: 'JOB17',

    order: { qty: 12, priceKr: 1400, windowS: 5760, changeS: 120 },   // 12 dies, 1.6 h of machine, 2 min to change a blank: 360 s a die
    cost: { machineKrPerHour: 1100, blankKr: 180, toolKr: 650 },
    budget: { toolsKr: 650, machineHours: 2.5, scrapParts: 4 },

    drawing: {
      blank: { x: 80, y: 80, z: 30 },
      /* the cavity group is where the ball's edge swept below the top face: its first level is 0.5 deep, where the
         ball's centre runs on R 20.561 about X40 Y40, so the edge reaches 40 - 20.561 - 3 = 16.439 */
      dims: [
        { id: 'D1', tool: 22, group: 'cavity', what: 'x0', nominal: 16.439, tol: 0.05 },
        { id: 'D2', tool: 22, group: 'cavity', what: 'x1', nominal: 63.561, tol: 0.05 },
        { id: 'D3', tool: 22, group: 'cavity', what: 'y0', nominal: 16.439, tol: 0.05 },
        { id: 'D4', tool: 22, group: 'cavity', what: 'y1', nominal: 63.561, tol: 0.05 },
        { id: 'D5', tool: 5, group: 'rough', what: 'x0', nominal: 20, tol: 0.2 },
        { id: 'D6', tool: 5, group: 'rough', what: 'x1', nominal: 60, tol: 0.2 },
        { id: 'D7', tool: 5, group: 'rough', what: 'y0', nominal: 20, tol: 0.2 },
        { id: 'D8', tool: 5, group: 'rough', what: 'y1', nominal: 60, tol: 0.2 },
        { id: 'D9', tool: 22, group: 'cavity', what: 'depth', nominal: 10, tol: 0.02 },
        { id: 'D10', tool: 5, group: 'rough', what: 'depth', nominal: 8, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'C X+Q9 Y+Q2 DR+ F500', put: 'C X+Q9 Y+Q2 DR+ F250' }] },
      deep: { from: 'slow', edits: [{ find: LAST_POCKET, put: lastPocket('-2.5') }] },
      handover: { from: 'deep', edits: [{ find: 'FN 0: Q1 = +40 ', put: 'FN 0: Q1 = +41 ' }] },
      /* wrong fixes, for the solver tests */
      centreBack: { from: 'deep', edits: [{ find: 'FN 0: Q1 = +40 ', put: 'FN 0: Q1 = +39 ' }] },
      shallow: { from: 'slow', edits: [{ find: LAST_POCKET, put: lastPocket('-1.5') }] },
      fast: { edits: [{ find: 'C X+Q9 Y+Q2 DR+ F500', put: 'C X+Q9 Y+Q2 DR+ F600' }] },
      overfed: { edits: [{ find: 'C X+Q9 Y+Q2 DR+ F500', put: 'C X+Q9 Y+Q2 DR+ F900' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'centreBack', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'shallow', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'fast', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' }] }
    ],

    text: {
      en: {
        title: 'Lens die, mould steel',
        blurb: 'Twelve dies with a spherical cavity, a program built on Q parameters, and a slot on the machine that ends.',
        role: 'You run the TNC 426. The program came from the toolroom office; the order is yours.',
        customer: 'An optics workshop: 12 dies for pressing the lenses of safety goggles.',
        material: 'Pre-hardened mould steel (the simulator\'s steel preset), blank 80 × 80 × 30 mm.',
        drawing: 'A spherical cavity R30, 10 deep, centred X40 Y40. Roughed in four steps 2 deep, finished with a Ø6 ball on Z levels 0.5 apart. Cavity ±0.05, its depth ±0.02; the roughing steps ±0.2, their depth ±0.1.',
        due: 'The machine is booked for 1.6 hours. Changing a blank takes 2 minutes, so one die may take 360 s at most.',
        costs: 'Machine 1 100 kr an hour. A blank 180 kr. A Ø6 ball cutter 650 kr. The customer pays 1 400 kr a die.',
        budget: 'One spare ball cutter (650 kr), 2.5 machine hours (2 750 kr), four scrapped blanks (720 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. The cavity\'s edges are the ball\'s sweep on its first level, 0.5 below the top.',
        whyFault: 'Why a centre in a Q parameter is this job\'s fault: the sphere is not drawn block by block, it is worked out. One number, Q1, places every level of it. A wrong Q1 moves the whole finished cavity and nothing else, and the control has no reason to object.',
        chipRule: 'In this job a chip-load warning counts as a broken ball cutter and a scrapped die. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The toolroom office',
            text: ['The program is new: the sphere is calculated with Q parameters, the roughing is four circular pockets.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The cavity looks like a cavity. Nobody has measured it.' },
          u2: { title: 'Off centre', speaker: 'Inspection',
            text: ['The cavity is not where the roughing is. On one side the ball left a step, on the other it cut past the roughed wall.', 'The roughing is on centre. Look at what places the sphere.'],
            task: 'Get the cavity\'s edges inside ±0.05 mm.',
            debrief: 'Q1 said +41. Every level of the sphere is placed from Q1, so the whole finished cavity sat 1 mm to the right of the roughing. It is +40 now.' },
          u3: { title: 'A step in the sphere', speaker: 'Inspection',
            text: ['On centre now. But near the bottom there is a ring the ball cannot remove: the rougher was there first, deeper than the sphere.', 'Four steps of 2: count them.'],
            task: 'Get the roughing to 8 mm ±0.1 and the cavity to 10 mm ±0.02.',
            debrief: 'The last roughing pocket was 2.5 deep: the Ø12 went 0.5 into the finished sphere, where no finishing pass can give it back.' },
          u4: { title: 'The booked hours', speaker: 'The shift lead',
            text: ['The die is right. Twelve of them have to fit in 1.6 hours.', 'Someone halved the finishing feed after a die with chatter marks. The chatter was a worn ball; it has been changed.'],
            task: 'Bring one die under 360 s. No chip-load warning: the Ø6 ball does not forgive.',
            debrief: 'The finishing feed is back where the ball takes it, and the twelve dies fit the booking.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['The last die: every dimension on the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 360 s.',
            debrief: 'The dies are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Linsverktyg, formstål',
        blurb: 'Tolv verktyg med en sfärisk kavitet, ett program byggt på Q-parametrar och en maskintid som tar slut.',
        role: 'Du kör TNC 426. Programmet kom från verktygskontoret; ordern är din.',
        customer: 'En optikverkstad: 12 verktyg för att pressa linserna till skyddsglasögon.',
        material: 'Förhärdat formstål (simulatorns stålinställning), ämne 80 × 80 × 30 mm.',
        drawing: 'En sfärisk kavitet R30, 10 djup, centrerad X40 Y40. Grovbearbetad i fyra steg om 2, finfräst med en Ø6 kulfräs på Z-nivåer 0,5 isär. Kaviteten ±0,05, dess djup ±0,02; grovstegen ±0,2, deras djup ±0,1.',
        due: 'Maskinen är bokad i 1,6 timmar. Ett ämnesbyte tar 2 minuter, så ett verktyg får ta högst 360 s.',
        costs: 'Maskinen 1 100 kr i timmen. Ett ämne 180 kr. En Ø6 kulfräs 650 kr. Kunden betalar 1 400 kr per verktyg.',
        budget: 'En reservkulfräs (650 kr), 2,5 maskintimmar (2 750 kr), fyra kasserade ämnen (720 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. Kavitetens kanter är kulans svep på första nivån, 0,5 under toppen.',
        whyFault: 'Varför ett centrum i en Q-parameter är det här jobbets fel: sfären ritas inte block för block, den räknas fram. Ett enda tal, Q1, placerar varje nivå. Ett fel Q1 flyttar hela den färdiga kaviteten och inget annat, och styrningen har inget skäl att protestera.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten kulfräs och ett kasserat verktyg. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Verktygskontoret',
            text: ['Programmet är nytt: sfären räknas fram med Q-parametrar, grovbearbetningen är fyra cirkelfickor.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Kaviteten ser ut som en kavitet. Ingen har mätt den.' },
          u2: { title: 'Ur centrum', speaker: 'Kontrollen',
            text: ['Kaviteten sitter inte där grovbearbetningen sitter. På ena sidan lämnade kulan ett steg, på andra skar den förbi den grovfrästa väggen.', 'Grovbearbetningen är i centrum. Titta på det som placerar sfären.'],
            task: 'Få kavitetens kanter inom ±0,05 mm.',
            debrief: 'Q1 sa +41. Varje nivå av sfären placeras från Q1, så hela den färdiga kaviteten satt 1 mm till höger om grovbearbetningen. Nu är den +40.' },
          u3: { title: 'Ett steg i sfären', speaker: 'Kontrollen',
            text: ['I centrum nu. Men nära botten finns en ring som kulan inte kan ta bort: grovfräsen var där först, djupare än sfären.', 'Fyra steg om 2: räkna dem.'],
            task: 'Få grovbearbetningen till 8 mm ±0,1 och kaviteten till 10 mm ±0,02.',
            debrief: 'Sista grovfickan var 2,5 djup: Ø12 gick 0,5 in i den färdiga sfären, där ingen finbearbetning kan ge tillbaka det.' },
          u4: { title: 'Den bokade tiden', speaker: 'Skiftledaren',
            text: ['Verktyget är rätt. Tolv stycken ska rymmas på 1,6 timmar.', 'Någon halverade finmatningen efter ett verktyg med vibrationsmärken. Vibrationerna kom från en sliten kula; den är bytt.'],
            task: 'Få ett verktyg under 360 s. Ingen varning för spånbelastning: Ø6-kulan förlåter inte.',
            debrief: 'Finmatningen är tillbaka där kulan tål den, och de tolv verktygen ryms i bokningen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista verktyget: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 360 s.',
            debrief: 'Verktygen är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
