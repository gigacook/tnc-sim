/* ==========================================================================
 * TNC 426 simulator  --  jobs/job11.js
 * Job 11: engraved rosette badge, cast iron. Plain data for jobs/jobs.js, on job 1's shape.
 *
 * The part is the showcase program examples/showcase/11_Q_PATTERN.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  LBL 20 works its result in Q5, the caller's amplitude   the lobes die after the first point: a circle  (the fault of this job)
 *   layer 3  FN 2: Q8 = +Q8 - +2.5 added after the amplitude step   every ring 2.5 deeper than the last: 6 deep for 1
 *   layer 4  the angle loop runs to 720 for 360                      every ring cut twice: 254 s a badge for 180
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * The box of one Ø3's sweep sees the outer ring; the inner rings are inside it, so a caliper measures each inner ring
 * where it crosses its mean radius (15°), and its floor there.
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const SCRATCH = [{ find: 'FN 3: Q12 = +Q12 * +Q5', put: 'FN 3: Q5 = +Q12 * +Q5' }, { find: 'FN 1: Q13 = +Q4 + +Q12', put: 'FN 1: Q13 = +Q4 + +Q5' }];

  const job = {
    id: 'job11', n: 11,
    machine: '426',
    material: 'cast-iron',                 // preset id in sim/materials.js
    tools: [9],                            // ENDMILL_3 engraves every ring (sim/engine.js TOOLS)
    part: { showcase: '11_Q_PATTERN.H' },  // the reference program, as it is on disk
    programName: 'JOB11',

    order: { qty: 30, priceKr: 290, windowS: 6000, changeS: 20 },     // 30 badges, 1 h 40 min of machine, 20 s to change a blank
    cost: { machineKrPerHour: 900, blankKr: 140, toolKr: 240 },
    budget: { toolsKr: 240, machineHours: 1.8, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 15 },
      /* the outer ring: radius 32 ± 8 in six lobes round X50 Y50, its sweep with the Ø3; the engraving depth */
      dims: [
        { id: 'D1', tool: 9, group: 'rosette', what: 'x0', nominal: 8.5, tol: 0.1 },
        { id: 'D2', tool: 9, group: 'rosette', what: 'x1', nominal: 91.5, tol: 0.1 },
        { id: 'D3', tool: 9, group: 'rosette', what: 'y0', nominal: 13.209, tol: 0.1 },
        { id: 'D4', tool: 9, group: 'rosette', what: 'y1', nominal: 86.791, tol: 0.1 },
        { id: 'D5', tool: 9, group: 'rosette', what: 'depth', nominal: 1, tol: 0.1 },
        /* the inner rings, inside the outer ring's box: a caliper across each groove along X where the ring is at its
           mean radius (15°: the lobe term is zero, so the amplitude does not move it), and the floor there */
        { id: 'D6', tool: 9, group: 'rings', what: 'cx', at: [69.18, 55.435], z: -0.5, nominal: 69.182, tol: 0.1, draw: 'none' },
        { id: 'D7', tool: 9, group: 'rings', what: 'cx', at: [59, 52.588], z: -0.5, nominal: 59.004, tol: 0.1, draw: 'none' },
        { id: 'D8', tool: 9, group: 'rings', what: 'floor', at: [69.18, 55.435], nominal: 1, tol: 0.1 },
        { id: 'D9', tool: 9, group: 'rings', what: 'floor', at: [59, 52.588], nominal: 1, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'FN 12: IF +Q10 LT +360 GOTO LBL 11', put: 'FN 12: IF +Q10 LT +720 GOTO LBL 11' }] },
      deep: { from: 'slow', edits: [{ find: 'FN 2: Q5 = +Q5 - +2.5', put: 'FN 2: Q5 = +Q5 - +2.5\nFN 2: Q8 = +Q8 - +2.5' }] },
      handover: { from: 'deep', edits: SCRATCH },
      /* wrong and other fixes, for the solver tests */
      ownScratch: { from: 'deep', edits: [{ find: 'FN 3: Q12 = +Q12 * +Q5', put: 'FN 3: Q16 = +Q12 * +Q5' }, { find: 'FN 1: Q13 = +Q4 + +Q12', put: 'FN 1: Q13 = +Q4 + +Q16' }] },
      resetRing: { from: 'deep', edits: SCRATCH.concat([{ find: 'LBL 10\nFN 0: Q10 = +0', put: 'LBL 10\nFN 0: Q5 = +8\nFN 0: Q10 = +0' }]) },
      startHigh: { from: 'deep', edits: [{ find: 'FN 0: Q8 = -1 ', put: 'FN 0: Q8 = -0.5 ' }] },
      /* the lobes fixed, and the ring step "corrected" to 10: the outer ring right, the inner rings 1 and 2 mm out */
      ringStep: { from: 'deep', edits: [{ find: 'FN 2: Q4 = +Q4 - +11', put: 'FN 2: Q4 = +Q4 - +10' }] },
      overfed: { edits: [{ find: ' F280', put: ' F900' }] },
      fast: { edits: [{ find: 'TOOL CALL 9 Z S2500', put: 'TOOL CALL 9 Z S8000' }, { find: ' F280', put: ' F900' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'other', stage: 'ownScratch', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'resetRing', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'ringStep', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'startHigh', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'fast', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Rosette badge, cast iron',
        blurb: 'Thirty cast-iron badges, one rosette worked out point by point in Q parameters, and a subprogram from somewhere else.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A foundry\'s own museum shop: 30 cast-iron badges with its rosette, three rings of six lobes.',
        material: 'Cast iron, blank 100 × 100 × 15 mm.',
        drawing: 'Round X50 Y50, three rings of six lobes, engraved 1 deep with a Ø3: radius 32 ±8, 21 ±5.5, 10 ±3, one point every 3°. Measured: the outer ring\'s sweep, 8.5 from the left and right edges and 13.21 from the bottom and top, ±0.1, and the depth 1 ±0.1. The inner rings: the middle of each groove at 15°, where the ring is at its mean radius (X69.18 on Y55.44, X59.00 on Y52.59) ±0.1, and the floor there 1 ±0.1.',
        due: 'The truck leaves when the machine has run 1 hour 40 minutes. Changing a blank takes 20 s, so one badge may take 180 s at most.',
        costs: 'Machine 900 kr an hour. A blank 140 kr: a scrapped part costs its blank and the machine time of its run. A Ø3 cutter 240 kr. The customer pays 290 kr a badge.',
        budget: 'One spare cutter (240 kr), 1.8 machine hours (1 620 kr), four scrapped blanks (560 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. The outer ring sets the box; the inner rings lie inside it and are measured across their grooves.',
        whyFault: 'Why an overwritten Q parameter is this job\'s fault: Q parameters are global. A subprogram (LBL) has none of its own: whatever it writes, the caller sees. LBL 20 was swapped for the shop\'s library version, which keeps its working value in Q5. In this program Q5 is the caller\'s amplitude. The first point is right; every later point uses the last result as its amplitude, and within a few degrees the lobes are gone. Every block is a legal calculation: no alarm, a clean round ring, the wrong part.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø3 cutter and a scrapped badge. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program is the rosette from the last batch. Someone tidied it and put in the library\'s point subprogram.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. Three engraved rings. Nobody has held it next to the drawing yet.' },
          u2: { title: 'The fault is found', speaker: 'The customer',
            text: ['The badge came back: the outer ring is a plain circle, no lobes.', 'The main program sets the amplitude once per ring. Follow Q5 through every block that writes it.'],
            task: 'Get the outer ring\'s sweep inside ±0.1 mm on all four sides, and the inner rings where the drawing has them.',
            debrief: 'LBL 20 wrote `FN 3: Q5 = +Q12 * +Q5`: its working value went into the caller\'s amplitude. Give the subprogram a parameter of its own (Q12 as it was, or one nobody else uses). Setting Q5 again at the start of each ring only saves the first point.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The lobes are back. The depth gauge finds 6 mm in the middle: the drawing says 1, for every ring.', 'Between rings the program changes its parameters. Read which ones, and which of them should change at all.'],
            task: 'Get every ring to 1 mm ±0.1.',
            debrief: '`FN 2: Q8 = +Q8 - +2.5` had been added after the amplitude step: a copy of `FN 2: Q5 = +Q5 - +2.5` with one digit changed, and every ring went 2.5 deeper than the last. Take the line out. Starting shallower only moves the error.' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The badge is right. The order is 30 of them and the machine has 1 hour 40 minutes before the truck.', 'Someone set the angle loop to run to 720, "so the ring is sure to close". At this pace the last badges miss the truck.'],
            task: 'Bring one badge under 180 s. No chip-load warning: the Ø3 does not forgive.',
            debrief: 'The loop runs while `Q10 LT +360`: 120 points of 3° close the ring. To 720 every ring was cut twice in the same groove.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last badge on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 180 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Rosettemblem, gjutjärn',
        blurb: 'Trettio emblem i gjutjärn, en rosett uträknad punkt för punkt i Q-parametrar, och ett underprogram från någon annanstans.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'Ett gjuteris egen museibutik: 30 emblem i gjutjärn med dess rosett, tre ringar med sex blad.',
        material: 'Gjutjärn, ämne 100 × 100 × 15 mm.',
        drawing: 'Runt X50 Y50, tre ringar med sex blad, graverade 1 djupt med en Ø3: radie 32 ±8, 21 ±5,5, 10 ±3, en punkt var 3:e grad. Mäts: yttre ringens svep, 8,5 från vänster och höger kant och 13,21 från under- och överkant, ±0,1, och djupet 1 ±0,1. De inre ringarna: mitten av varje spår vid 15°, där ringen ligger på sin medelradie (X69,18 vid Y55,44, X59,00 vid Y52,59) ±0,1, och botten där 1 ±0,1.',
        due: 'Lastbilen går när maskinen har gått 1 timme 40 minuter. Ett ämnesbyte tar 20 s, så ett emblem får ta högst 180 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 140 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø3-fräs 240 kr. Kunden betalar 290 kr per emblem.',
        budget: 'En reservfräs (240 kr), 1,8 maskintimmar (1 620 kr), fyra kasserade ämnen (560 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. Yttre ringen ger lådans mått; de inre ringarna ligger innanför och mäts tvärs över sina spår.',
        whyFault: 'Varför en överskriven Q-parameter är det här jobbets fel: Q-parametrar är globala. Ett underprogram (LBL) har inga egna: det det skriver ser anroparen. LBL 20 byttes mot verkstadens biblioteksversion, som håller sitt arbetsvärde i Q5. I det här programmet är Q5 anroparens amplitud. Första punkten blir rätt; varje senare punkt använder förra resultatet som amplitud, och inom några grader är bladen borta. Varje block är en tillåten beräkning: inget larm, en ren rund ring, fel detalj.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø3-fräs och ett kasserat emblem. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet är rosetten från förra satsen. Någon städade den och satte in bibliotekets punktunderprogram.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Tre graverade ringar. Ingen har hållit det mot ritningen än.' },
          u2: { title: 'Felet hittas', speaker: 'Kunden',
            text: ['Emblemet kom tillbaka: yttre ringen är en slät cirkel, inga blad.', 'Huvudprogrammet sätter amplituden en gång per ring. Följ Q5 genom varje block som skriver den.'],
            task: 'Få yttre ringens svep inom ±0,1 mm på alla fyra sidor, och de inre ringarna där ritningen har dem.',
            debrief: 'LBL 20 skrev `FN 3: Q5 = +Q12 * +Q5`: dess arbetsvärde hamnade i anroparens amplitud. Ge underprogrammet en egen parameter (Q12 som förut, eller en som ingen annan använder). Att sätta Q5 igen i början av varje ring räddar bara första punkten.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Bladen är tillbaka. Djupmåttet hittar 6 mm i mitten: ritningen säger 1, för varje ring.', 'Mellan ringarna ändrar programmet sina parametrar. Läs vilka, och vilka av dem som alls ska ändras.'],
            task: 'Få varje ring till 1 mm ±0,1.',
            debrief: '`FN 2: Q8 = +Q8 - +2.5` hade lagts till efter amplitudsteget: en kopia av `FN 2: Q5 = +Q5 - +2.5` med en siffra ändrad, och varje ring gick 2,5 djupare än den förra. Ta bort raden. Att börja grundare flyttar bara felet.' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Emblemet är rätt. Ordern är 30 stycken och maskinen har 1 timme 40 minuter före lastbilen.', 'Någon satte vinkelslingan att gå till 720, "så att ringen säkert sluter sig". I den takten missar de sista emblemen lastbilen.'],
            task: 'Få ett emblem under 180 s. Ingen varning för spånbelastning: Ø3 förlåter inte.',
            debrief: 'Slingan går så länge `Q10 LT +360`: 120 punkter à 3° sluter ringen. Till 720 frästes varje ring två gånger i samma spår.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista emblemet på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 180 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
