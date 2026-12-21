/* ==========================================================================
 * TNC 426 simulator  --  jobs/job1.js
 * Job 1: nameplate, aluminium (P3 part 1b-1d). Plain data for jobs/jobs.js. Free: no account, also in the offline file.
 *
 * The part is the showcase program examples/showcase/01_NAMEPLATE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  a datum shift left from another order      every feature 2 mm off in X      (the fault of this job)
 *   layer 3  REP 2 where REP 1 is meant                 three passes, 2.25 deep for 1.5  (lesson rep-off-by-one)
 *   layer 4  half the engraving feed                    the order misses the truck       (lesson chip-load is the limit)
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Why a wrong offset and not a feed that rubs or a crash in a rapid: see text.*.whyFault below.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job1', n: 1, free: true,
    machine: '426',
    material: 'aluminium',                 // preset id in sim/materials.js
    tools: [9, 4],                         // ENDMILL_3 engraves, ENDMILL_6 mills the frame (sim/engine.js TOOLS)
    part: { showcase: '01_NAMEPLATE.H' },  // the reference program, as it is on disk
    programName: 'JOB1',

    order: { qty: 20, priceKr: 190, windowS: 7200, changeS: 30 },      // 20 plates, 2 h of machine before the truck, 30 s to change a plate
    cost: { machineKrPerHour: 900, blankKr: 45, toolKr: 240 },         // per run: its machine time; per scrapped part: its blank; per broken cutter
    budget: { toolsKr: 240, machineHours: 2.75, scrapParts: 4 },       // one spare cutter, the machine hours, four blanks to lose

    drawing: {
      blank: { x: 180, y: 60, z: 10 },
      /* what: x0 / x1 / y0 / y1 = an edge of what the tool cut, from the blank's lower left corner; depth = below the top face */
      dims: [
        { id: 'D1', tool: 9, group: 'lettering', what: 'x0', nominal: 23, tol: 0.2 },
        { id: 'D2', tool: 9, group: 'lettering', what: 'x1', nominal: 157, tol: 0.2 },
        { id: 'D3', tool: 9, group: 'lettering', what: 'y0', nominal: 12.5, tol: 0.2 },
        { id: 'D4', tool: 9, group: 'lettering', what: 'y1', nominal: 41.5, tol: 0.2, draw: 'left' },
        { id: 'D5', tool: 4, group: 'frame', what: 'x0', nominal: 3, tol: 0.2, draw: 'bottom' },
        { id: 'D6', tool: 4, group: 'frame', what: 'x1', nominal: 177, tol: 0.2, draw: 'bottom' },
        { id: 'D7', tool: 4, group: 'frame', what: 'y0', nominal: 3, tol: 0.2, draw: 'none' },
        { id: 'D8', tool: 4, group: 'frame', what: 'y1', nominal: 57, tol: 0.2, draw: 'none' },
        { id: 'D9', tool: 9, group: 'lettering', what: 'depth', nominal: 1.5, tol: 0.1 },
        { id: 'D10', tool: 4, group: 'frame', what: 'depth', nominal: 1, tol: 0.1 }
      ]
    },

    /* the stages of the program: each is the one before it with one thing planted */
    stages: {
      slow: { edits: [{ find: ' F280', put: ' F140', all: true }] },
      deep: { from: 'slow', edits: [{ find: 'CALL LBL 1 REP 1 ', put: 'CALL LBL 1 REP 2 ' }] },
      handover: { from: 'deep', edits: [{ find: '; NAMEPLATE\n', put: '; NAMEPLATE\nCYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X+2\n' }] },
      /* wrong fixes, for the solver tests */
      shiftBack: { from: 'deep', edits: [{ find: '; NAMEPLATE\n', put: '; NAMEPLATE\nCYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 X-2\n' }] },
      shallow: { from: 'slow', edits: [{ find: 'CALL LBL 1 REP 1 ', put: 'CALL LBL 1 REP 0 ' }] },
      overfed: { edits: [{ find: ' F280', put: ' F900', all: true }] },
      fast: { edits: [{ find: 'TOOL CALL 9 Z S2500', put: 'TOOL CALL 9 Z S8000' }, { find: ' F280', put: ' F900', all: true }] }
    },

    /* five units. layer: how deep the unit looks (1 engine, 2 position, 3 depth, 4 time, 5 everything and the bill).
       lesson: the BREAK IT lesson of sim/lessons.js that this unit is built from. solvers: stage -> verdict (tests/jobs.js). */
    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'OFFSET' },
        { kind: 'wrongStop', stage: 'shiftBack', expect: 'fail', fault: 'OFFSET' }] },
      { id: 'u3', layer: 3, lesson: 'rep-off-by-one', solvers: [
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
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'OFFSET' }] }
    ],

    text: {
      en: {
        title: 'Nameplate, aluminium',
        blurb: 'Twenty engraved plates, a program that ran fine last time, and a truck in two hours.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A pump workshop: 20 nameplates reading KLARTEXT for its control cabinets.',
        material: 'Aluminium 6061, blank 180 × 60 × 10 mm.',
        drawing: 'Lettering and underline 3 wide and 1.5 deep, a frame groove 6 wide and 1 deep, 3 mm inside the edge. Positions ±0.2, depths ±0.1.',
        tools: 'T9 ENDMILL_3 engraves, T4 ENDMILL_6 mills the frame.',
        drawingAlt: 'Drawing of the nameplate: the plate outline, the frame groove, the lettering and its underline, with the dimensions measured from the lower left corner.',
        groups: { lettering: 'Lettering', frame: 'Frame' },
        due: 'The truck leaves when the machine has run 2 hours. Changing a plate takes 30 s, so one plate may take 330 s at most.',
        costs: 'Machine 900 kr an hour. A blank 45 kr: a scrapped part costs its blank and the machine time of its run. A Ø3 cutter 240 kr. The customer pays 190 kr a plate.',
        budget: 'One spare cutter (240 kr), 2.75 machine hours (2 475 kr), four scrapped blanks (180 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a wrong offset is this job\'s fault: a nameplate is a shallow engraving on a flat plate in soft aluminium. Nothing stands up for a rapid to hit, and aluminium does not harden under a light feed the way stainless does. What a nameplate has is position: it is read against its edge. A zero 2 mm off runs with no alarm and looks right until someone measures.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø3 cutter and a scrapped plate. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the last order of the same plate. The night shift says it ran fine.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning, and the plate looks right. Nobody has measured it yet.' },
          u2: { title: 'The fault is found', speaker: 'Goods-in at the customer',
            text: ['The first plate came back. Laid on the drawing, the lettering does not sit where the drawing puts it.', 'Measure before you touch the program: is one letter wrong, or is everything wrong the same way?'],
            task: 'Get every position inside ±0.2 mm. Find what moves all of it at once.',
            debrief: 'Every feature sat 2 mm to the right. The shapes were right, the zero was wrong: `CYCL DEF 7 DATUM SHIFT` with `X+2` was left in from an order that sat against another stop. Take the two blocks out, or set `X+0`.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The position is right now. The depth gauge is not happy: the lettering is deeper than the drawing allows.', 'The comment in the program says two passes.'],
            task: 'Get the engraving to 1.5 mm ±0.1 without losing the position.',
            debrief: 'Three passes of 0.75 were cut, not two.' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The plate is right. The order is 20 of them and the machine has 2 hours before the truck.', 'Somebody halved the engraving feed to be on the safe side. At this pace the last plates miss the truck.'],
            task: 'Bring one plate under 330 s. No chip-load warning: the Ø3 does not forgive.',
            debrief: 'The feed is back inside what the Ø3 takes at this speed, and the order fits before the truck.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last plate on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 330 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Namnskylt, aluminium',
        blurb: 'Tjugo graverade skyltar, ett program som gick bra förra gången och en lastbil om två timmar.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En pumpverkstad: 20 namnskyltar med texten KLARTEXT till sina styrskåp.',
        material: 'Aluminium 6061, ämne 180 × 60 × 10 mm.',
        drawing: 'Text och understrykning 3 breda och 1,5 djupa, ett ramspår 6 brett och 1 djupt, 3 mm innanför kanten. Lägen ±0,2, djup ±0,1.',
        tools: 'T9 ENDMILL_3 graverar, T4 ENDMILL_6 fräser ramen.',
        drawingAlt: 'Ritning av namnskylten: plåtens kontur, ramspåret, texten och dess understrykning, med måtten räknade från nedre vänstra hörnet.',
        groups: { lettering: 'Text', frame: 'Ram' },
        due: 'Lastbilen går när maskinen har gått 2 timmar. Ett skyltbyte tar 30 s, så en skylt får ta högst 330 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 45 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø3-fräs 240 kr. Kunden betalar 190 kr per skylt.',
        budget: 'En reservfräs (240 kr), 2,75 maskintimmar (2 475 kr), fyra kasserade ämnen (180 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför fel nollpunkt är det här jobbets fel: en namnskylt är en grund gravyr på en plan plåt i mjukt aluminium. Inget sticker upp som ett snabbtransportdrag kan träffa, och aluminium hårdnar inte under lätt matning som rostfritt gör. Det en namnskylt har är läge: den läses mot sin kant. En nollpunkt 2 mm fel går utan larm och ser rätt ut tills någon mäter.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø3-fräs och en kasserad skylt. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från förra ordern på samma skylt. Nattskiftet säger att det gick bra.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning, och skylten ser rätt ut. Ingen har mätt den än.' },
          u2: { title: 'Felet hittas', speaker: 'Kundens ankomstkontroll',
            text: ['Första skylten kom tillbaka. Lagd på ritningen sitter texten inte där ritningen har den.', 'Mät innan du rör programmet: är en bokstav fel, eller är allt fel på samma sätt?'],
            task: 'Få alla lägen inom ±0,2 mm. Hitta det som flyttar allt på en gång.',
            debrief: 'Allt satt 2 mm åt höger. Formerna var rätt, nollpunkten var fel: `CYCL DEF 7 DATUM SHIFT` med `X+2` låg kvar från en order som låg mot ett annat anslag. Ta bort de två blocken eller sätt `X+0`.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Läget är rätt nu. Djupmåttet är inte nöjt: texten är djupare än ritningen tillåter.', 'Kommentaren i programmet säger två skär.'],
            task: 'Få gravyren till 1,5 mm ±0,1 utan att tappa läget.',
            debrief: 'Tre skär på 0,75 frästes, inte två.' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Skylten är rätt. Ordern är 20 stycken och maskinen har 2 timmar före lastbilen.', 'Någon halverade gravyrmatningen för säkerhets skull. I den takten missar de sista skyltarna lastbilen.'],
            task: 'Få en skylt under 330 s. Ingen varning för spånbelastning: Ø3 förlåter inte.',
            debrief: 'Matningen är tillbaka inom det Ø3 tål vid det här varvtalet, och ordern hinner före lastbilen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista skylten på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 330 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
