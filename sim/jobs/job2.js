/* ==========================================================================
 * TNC 426 simulator  --  jobs/job2.js
 * Job 2: stepped nest, mild steel. Plain data for jobs/jobs.js. Free: no account, also in the offline file.
 *
 * The part is the showcase program examples/showcase/02_STEPPED_POCKET.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  step 2's pocket length typed Y+65 for Y+56     step 2 is 9 mm too long in Y      (two digits swapped)
 *   layer 3  SET UP 0 on step 3's pocket cycle               the floor is 16 deep, not 18      (the old cycles count the
 *            depth from the start position less the set-up clearance: the 426/430 manual, Cycle 4, "Set-up clearance 1")
 *   layer 4  PLNGNG 1 for PLNGNG 3 on every step             six passes per step for two: the order misses its day
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const STEP3 = 'L Z-10 R0 FMAX\nCYCL DEF 4.0 POCKET MILLING\nCYCL DEF 4.1 SET UP 2\n';
  const job = {
    id: 'job2', n: 2, free: true,
    machine: '426',
    material: 'steel',                       // preset id in sim/materials.js: mild steel
    tools: [5],                              // ENDMILL_12 (sim/engine.js TOOLS)
    part: { showcase: '02_STEPPED_POCKET.H' },
    programName: 'JOB2',

    order: { qty: 10, priceKr: 420, windowS: 7200, changeS: 60 },     // 10 nests, 2 h of machine today, 60 s to change a blank
    cost: { machineKrPerHour: 900, blankKr: 95, toolKr: 520 },
    budget: { toolsKr: 520, machineHours: 3, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 30 },
      /* the walls are read with a caliper from the middle of the nest outwards, each at a height inside its own step;
         the floors at a point of each step */
      dims: [
        { id: 'D1', group: 'step1', what: 'wall', at: [50, 50], dir: '-x', z: -3, nominal: 10, tol: 0.1 },
        { id: 'D2', group: 'step1', what: 'wall', at: [50, 50], dir: '+x', z: -3, nominal: 90, tol: 0.1 },
        { id: 'D3', group: 'step1', what: 'wall', at: [50, 50], dir: '-y', z: -3, nominal: 10, tol: 0.1 },
        { id: 'D4', group: 'step1', what: 'wall', at: [50, 50], dir: '+y', z: -3, nominal: 90, tol: 0.1 },
        { id: 'D5', group: 'step2', what: 'wall', at: [50, 50], dir: '-x', z: -9, nominal: 22, tol: 0.1 },
        { id: 'D6', group: 'step2', what: 'wall', at: [50, 50], dir: '+x', z: -9, nominal: 78, tol: 0.1 },
        { id: 'D7', group: 'step2', what: 'wall', at: [50, 50], dir: '-y', z: -9, nominal: 22, tol: 0.1 },
        { id: 'D8', group: 'step2', what: 'wall', at: [50, 50], dir: '+y', z: -9, nominal: 78, tol: 0.1 },
        { id: 'D9', group: 'step3', what: 'wall', at: [50, 50], dir: '-x', z: -15, nominal: 34, tol: 0.1 },
        { id: 'D10', group: 'step3', what: 'wall', at: [50, 50], dir: '+x', z: -15, nominal: 66, tol: 0.1 },
        { id: 'D11', group: 'step1', what: 'floor', at: [15, 50], nominal: 6, tol: 0.1 },
        { id: 'D12', group: 'step2', what: 'floor', at: [28, 50], nominal: 12, tol: 0.1 },
        { id: 'D13', group: 'step3', what: 'floor', at: [50, 50], nominal: 18, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'PLNGNG 3 F200', put: 'PLNGNG 1 F200', all: true }] },
      deep: { from: 'slow', edits: [{ find: STEP3, put: STEP3.replace('SET UP 2', 'SET UP 0') }] },
      handover: { from: 'deep', edits: [{ find: 'CYCL DEF 4.5 Y+56', put: 'CYCL DEF 4.5 Y+65' }] },
      /* wrong fixes, for the solver tests */
      wrongAxis: { from: 'deep', edits: [{ find: 'CYCL DEF 4.4 X+56', put: 'CYCL DEF 4.4 X+65' }, { find: 'CYCL DEF 4.5 Y+56', put: 'CYCL DEF 4.5 Y+65' }] },
      lowered: { from: 'slow', edits: [{ find: STEP3, put: STEP3.replace('SET UP 2', 'SET UP 0').replace('L Z-10', 'L Z-12') }] },
      deeper: { from: 'slow', edits: [{ find: STEP3 + 'CYCL DEF 4.2 DEPTH -6', put: STEP3.replace('SET UP 2', 'SET UP 0') + 'CYCL DEF 4.2 DEPTH -8' }] },
      overcut: { from: 'slow', edits: [{ find: STEP3 + 'CYCL DEF 4.2 DEPTH -6', put: STEP3 + 'CYCL DEF 4.2 DEPTH -8' }] },
      oneBite: { edits: [{ find: 'PLNGNG 3 F200', put: 'PLNGNG 6 F200', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'wrongAxis', expect: 'fail', fault: 'SIZE' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'other', stage: 'lowered', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'other', stage: 'deeper', expect: 'pass' },
        { kind: 'wrongStop', stage: 'overcut', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'oneBite', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Stepped nest, mild steel',
        blurb: 'Ten fixture nests with three steps, a program from the drawing office, and a fitter waiting for them.',
        role: 'You run the TNC 426. Ten nests, from the first blank to the bill.',
        customer: 'An assembly line: 10 stepped nests that hold a housing while it is screwed together.',
        material: 'Mild steel, blank 100 × 100 × 30 mm.',
        drawing: 'Three square steps in the middle of the block: 80 × 80 to 6 deep, 56 × 56 to 12 deep, 32 × 32 to 18 deep. Walls ±0.1, floors ±0.1.',
        tools: 'T5 ENDMILL_12 cuts all three steps with the pocket cycle.',
        drawingAlt: 'Drawing of the nest: the block outline with three square steps nested in the middle, the walls measured from the lower left corner.',
        due: 'The fitter starts tomorrow; the machine has 2 hours today. Changing a blank takes 60 s, so one nest may take 660 s at most.',
        costs: 'Machine 900 kr an hour. A blank 95 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 520 kr. The customer pays 420 kr a nest.',
        budget: 'One spare cutter (520 kr), 3 machine hours (2 700 kr), four scrapped blanks (380 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: a caliper along the cutter\'s path from the middle out, and the floor where the cutter went deepest, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a wrong size is this job\'s fault: a pocket cycle is three numbers, length, width and depth, typed in by hand. Two digits swapped run without a word: the cycle cuts the pocket it was given. The middle stays where it was, only the walls move, one each way. A nest that holds a housing is judged by its walls.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø12 cutter and a scrapped nest. The engine itself only warns.',
        groups: { step1: 'Step 1', step2: 'Step 2', step3: 'Step 3' },
        dims: { D1: 'left wall', D2: 'right wall', D3: 'front wall', D4: 'back wall', D5: 'left wall', D6: 'right wall', D7: 'front wall', D8: 'back wall', D9: 'left wall', D10: 'right wall', D11: 'floor', D12: 'floor', D13: 'floor' },
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program came from the drawing office this morning. It has been checked on the screen, they say.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. Three steps, one inside the other. Nobody has measured them yet.' },
          u2: { title: 'The fault is found', speaker: 'The fitter',
            text: ['The housing drops into the first nest, and it rattles: there is a gap at the front and at the back of the middle step.', 'Measure before you touch the program: is the step in the wrong place, or the wrong size?'],
            task: 'Get every wall inside ±0.1 mm. Find out which number makes the step too long.',
            debrief: 'Step 2 was 65 long in Y for 56: `CYCL DEF 4.5 Y+65`, two digits swapped. Its middle was right, its front and back walls each 4.5 mm out. Type `Y+56` and read the cycle back against the drawing.' },
          u3: { title: 'The floor is high', speaker: 'Inspection',
            text: ['The walls are right now. The depth gauge is not: the bottom step is 2 mm short of the drawing.', 'The cycle says DEPTH -6, the same as the other two steps.'],
            task: 'Get the bottom step to 18 deep ±0.1 without touching the walls.',
            debrief: 'Step 3 had `SET UP 0`. The pocket cycle counts its depth from the start position less the set-up clearance: with the tool at Z-10 and no clearance, the control took Z-10 for the surface and cut to Z-16. Put `SET UP 2` back (or start the tool 2 mm lower).' },
          u4: { title: 'The fitter is waiting', speaker: 'The shift lead',
            text: ['The nest is right. Ten of them, and the machine has 2 hours today.', 'Somebody set the plunging depth to 1 mm on every step, to be kind to the cutter. At this pace half the nests are late.'],
            task: 'Bring one nest under 660 s. No chip-load warning: a broken Ø12 is the price of the order.',
            debrief: 'Plunging 3 mm at a time takes two passes per step, not six. The order fits in the day.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last nest on the table: every wall and every floor of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 660 s.',
            debrief: 'The nests are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Stegad fixtur, konstruktionsstål',
        blurb: 'Tio fixturbon med tre steg, ett program från ritkontoret och en montör som väntar på dem.',
        role: 'Du kör TNC 426. Tio fixturbon, från första ämnet till räkningen.',
        customer: 'En monteringslina: 10 stegade fixturbon som håller ett hus medan det skruvas ihop.',
        material: 'Konstruktionsstål, ämne 100 × 100 × 30 mm.',
        drawing: 'Tre fyrkantiga steg mitt i blocket: 80 × 80 till 6 djup, 56 × 56 till 12 djup, 32 × 32 till 18 djup. Väggar ±0,1, bottnar ±0,1.',
        tools: 'T5 ENDMILL_12 fräser alla tre stegen med fickcykeln.',
        drawingAlt: 'Ritning av fixturbon: blockets kontur med tre fyrkantiga steg i varandra i mitten, väggarna mätta från nedre vänstra hörnet.',
        due: 'Montören börjar i morgon; maskinen har 2 timmar i dag. Ett ämnesbyte tar 60 s, så ett bo får ta högst 660 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 95 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 520 kr. Kunden betalar 420 kr per bo.',
        budget: 'En reservfräs (520 kr), 3 maskintimmar (2 700 kr), fyra kasserade ämnen (380 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: ett skjutmått längs fräsens bana från mitten och utåt, och botten där fräsen gick djupast, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför fel mått är det här jobbets fel: en fickcykel är tre tal, längd, bredd och djup, inskrivna för hand. Två omkastade siffror går utan ett ord: cykeln fräser den ficka den fick. Mitten står kvar, bara väggarna flyttar sig, en åt vardera hållet. Ett fixturbo som håller ett hus bedöms på sina väggar.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och ett kasserat bo. Motorn själv bara varnar.',
        groups: { step1: 'Steg 1', step2: 'Steg 2', step3: 'Steg 3' },
        dims: { D1: 'vänster vägg', D2: 'höger vägg', D3: 'främre vägg', D4: 'bakre vägg', D5: 'vänster vägg', D6: 'höger vägg', D7: 'främre vägg', D8: 'bakre vägg', D9: 'vänster vägg', D10: 'höger vägg', D11: 'botten', D12: 'botten', D13: 'botten' },
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kom från ritkontoret i morse. Det är kontrollerat på skärmen, säger de.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Tre steg, ett i det andra. Ingen har mätt dem än.' },
          u2: { title: 'Felet hittas', speaker: 'Montören',
            text: ['Huset ramlar ner i första boet, och det skramlar: det är en glipa fram och bak i mittensteget.', 'Mät innan du rör programmet: sitter steget på fel ställe, eller har det fel mått?'],
            task: 'Få alla väggar inom ±0,1 mm. Hitta talet som gör steget för långt.',
            debrief: 'Steg 2 var 65 långt i Y i stället för 56: `CYCL DEF 4.5 Y+65`, två omkastade siffror. Mitten var rätt, främre och bakre väggen var 4,5 mm fel var. Skriv `Y+56` och läs cykeln mot ritningen.' },
          u3: { title: 'Botten ligger högt', speaker: 'Kontrollen',
            text: ['Väggarna är rätt nu. Djupmåttet är det inte: nedersta steget är 2 mm grundare än ritningen.', 'Cykeln säger DEPTH -6, samma som de andra två stegen.'],
            task: 'Få nedersta steget till 18 djupt ±0,1 utan att röra väggarna.',
            debrief: 'Steg 3 hade `SET UP 0`. Fickcykeln räknar djupet från startläget minus säkerhetsavståndet: med verktyget på Z-10 och inget avstånd tog styrningen Z-10 för ytan och fräste till Z-16. Sätt tillbaka `SET UP 2` (eller starta verktyget 2 mm lägre).' },
          u4: { title: 'Montören väntar', speaker: 'Skiftledaren',
            text: ['Boet är rätt. Tio stycken, och maskinen har 2 timmar i dag.', 'Någon satte skärdjupet till 1 mm på alla steg för att skona fräsen. I den takten blir halva ordern sen.'],
            task: 'Få ett bo under 660 s. Ingen varning för spånbelastning: en avbruten Ø12 är priset för ordern.',
            debrief: '3 mm per skär ger två skär per steg, inte sex. Ordern ryms i dagen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista boet på bordet: varje vägg och varje botten på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 660 s.',
            debrief: 'Fixturbona är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
