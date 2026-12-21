/* ==========================================================================
 * TNC 426 simulator  --  jobs/job9.js
 * Job 9: gear blank, brass. Plain data for jobs/jobs.js, on job 1's shape.
 *
 * The part is the showcase program examples/showcase/09_GEAR_OUTLINE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  the tooth section's CC from the old drawing (Y+61)   every tooth 1 mm off the hub: run-out   (the fault of this job)
 *   layer 3  FN 0: Q1 = +0 taken out before the tooth loop         Q1 goes on from the first tool's -6: teeth 12 deep for 6
 *   layer 4  1.5 mm steps in four passes for 3 mm in two           342 s a gear for 243
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * The finishing cutter's sweep is measured where it is the teeth: left, bottom and top (its right edge is the lead-in).
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job9', n: 9,
    machine: '426',
    material: 'brass',                       // preset id in sim/materials.js
    tools: [5, 4],                           // ENDMILL_12 clears the ring and mills the hub bore, ENDMILL_6 the tooth outline
    part: { showcase: '09_GEAR_OUTLINE.H' }, // the reference program, as it is on disk
    programName: 'JOB9',

    order: { qty: 25, priceKr: 440, windowS: 7200, changeS: 45 },     // 25 gears, 2 h of machine, 45 s to change a blank
    cost: { machineKrPerHour: 900, blankKr: 300, toolKr: 260 },
    budget: { toolsKr: 260, machineHours: 2.1, scrapParts: 4 },

    drawing: {
      blank: { x: 120, y: 120, z: 20 },
      /* the Ø6's sweep round the tooth tips (flat tips 47.82 from the centre X60 Y60, plus the cutter's Ø6), the tooth height,
         and the hub bore's depth (the Ø12's deepest point) */
      dims: [
        { id: 'D1', tool: 4, group: 'teeth', what: 'x0', nominal: 6.183, tol: 0.05 },
        { id: 'D2', tool: 4, group: 'teeth', what: 'y0', nominal: 6.183, tol: 0.05 },
        { id: 'D3', tool: 4, group: 'teeth', what: 'y1', nominal: 113.817, tol: 0.05 },
        { id: 'D4', tool: 4, group: 'teeth', what: 'depth', nominal: 6, tol: 0.1 },
        { id: 'D5', tool: 5, group: 'hub', what: 'depth', nominal: 6, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'FN 2: Q1 = +Q1 - +3\nLP PR+58 PA-20', put: 'FN 2: Q1 = +Q1 - +1.5\nLP PR+58 PA-20' }, { find: 'CALL LBL 2 REP 1', put: 'CALL LBL 2 REP 3' }] },
      deep: { from: 'slow', edits: [{ find: 'CC X+60 Y+60\nFN 0: Q1 = +0\nLBL 2', put: 'CC X+60 Y+60\nLBL 2' }] },
      handover: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\nCC X+60 Y+60', put: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\nCC X+60 Y+61' }] },
      /* wrong and other fixes, for the solver tests */
      ccOther: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\nCC X+60 Y+60', put: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\nCC X+60 Y+59' }] },
      ccModal: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\nCC X+60 Y+60\n', put: 'TOOL CALL 4 Z S3000\nL Z+50 R0 FMAX M3\n' }] },
      repZero: { from: 'deep', edits: [{ find: 'CALL LBL 2 REP 3', put: 'CALL LBL 2 REP 0' }] },
      overfed: { edits: [{ find: 'R3 RR F500', put: 'R3 RR F1200' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'other', stage: 'ccModal', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'ccOther', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'repZero', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' }] }
    ],

    text: {
      en: {
        title: 'Gear blank, brass',
        blurb: 'Twenty-five brass gears, twelve teeth each, and two sections that each set their own pole.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A clockwork-display maker: 25 brass drive gears that mesh with a pinion on a fixed shaft.',
        material: 'Brass, blank 120 × 120 × 20 mm.',
        drawing: 'Centre X60 Y60. A Ø12 clears a ring round the gear and mills a hub bore Ø20, 6 deep. A Ø6 mills twelve teeth 6 high on the outside (RR), tips flat 47.82 from the centre, roots 38. Measured: the Ø6\'s sweep round the tips at left, bottom and top ±0.05 (the teeth round the hub), the tooth height and the bore depth ±0.1.',
        due: 'The truck leaves when the machine has run 2 hours. Changing a blank takes 45 s, so one gear may take 243 s at most.',
        costs: 'Machine 900 kr an hour. A blank 300 kr: a scrapped part costs its blank and the machine time of its run. A Ø6 cutter 260 kr. The customer pays 440 kr a gear.',
        budget: 'One spare cutter (260 kr), 2.1 machine hours (1 890 kr), four scrapped blanks (1 200 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where each cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a wrong CC is this job\'s fault: LP and CP are measured from the last CC, not from where the drawing puts the centre. This program sets a CC in each section. One copied from the old drawing, where the hub sat 1 mm higher, puts every tooth 1 mm off the hub. The gear runs out 1 mm: tight on one side of the pinion, loose on the other. On the screen it is twelve perfect teeth and a perfect hub, not round the same centre.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø6 cutter and a scrapped gear. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the last batch. Ø12 for the ring and the hub, Ø6 for the teeth.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. Twelve teeth, a clean hub. Nobody has put it on a shaft yet.' },
          u2: { title: 'The fault is found', speaker: 'Assembly at the customer',
            text: ['On the shaft the gear binds once a turn and rattles half a turn later.', 'The teeth are each fine. Measure where they sit against the hub, and read where each section puts its pole.'],
            task: 'Get the tooth sweep inside ±0.05 mm at left, bottom and top.',
            debrief: 'The tooth section\'s `CC` read `Y+61`, from drawing revision A. The ring and the hub used `Y+60`. Polar blocks go round the last CC: write `CC X+60 Y+60`, or leave it out and the first one still holds.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The gear runs true now. The height gauge says the teeth are 12 high: the drawing says 6.', 'The program uses `Q1` as the depth in both sections.'],
            task: 'Get the teeth to 6 mm ±0.1.',
            debrief: 'Q parameters keep their value. The first section left `Q1` at -6, and with `FN 0: Q1 = +0` gone the tooth loop went on from there. Reset it before `LBL 2`.' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The gear is right. The order is 25 of them and the machine has 2 hours before the truck.', 'Someone made the tooth passes 1.5 mm, four of them, to be on the safe side. At this pace the last gears miss the truck.'],
            task: 'Bring one gear under 243 s. No chip-load warning.',
            debrief: 'Brass cuts freely: 3 mm a pass in two passes (`- +3`, `REP 1`) is what the Ø6 takes here.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last gear on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 243 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Kugghjulsämne, mässing',
        blurb: 'Tjugofem kugghjul i mässing, tolv kuggar var, och två avsnitt som sätter var sin pol.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En tillverkare av urverksdisplayer: 25 drevhjul i mässing som griper i ett drev på en fast axel.',
        material: 'Mässing, ämne 120 × 120 × 20 mm.',
        drawing: 'Centrum X60 Y60. En Ø12 rensar en ring runt hjulet och fräser ett navhål Ø20, 6 djupt. En Ø6 fräser tolv kuggar 6 höga på utsidan (RR), topparna plana 47,82 från centrum, rötterna 38. Mäts: Ø6:ans svep runt topparna till vänster, nedtill och upptill ±0,05 (kuggarna runt navet), kugghöjden och hålets djup ±0,1.',
        due: 'Lastbilen går när maskinen har gått 2 timmar. Ett ämnesbyte tar 45 s, så ett hjul får ta högst 243 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 300 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø6-fräs 260 kr. Kunden betalar 440 kr per hjul.',
        budget: 'En reservfräs (260 kr), 2,1 maskintimmar (1 890 kr), fyra kasserade ämnen (1 200 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var varje fräs egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför fel CC är det här jobbets fel: LP och CP mäts från senaste CC, inte från där ritningen har centrum. Det här programmet sätter en CC i varje avsnitt. En som kopierats från den gamla ritningen, där navet satt 1 mm högre, lägger varje kugg 1 mm från navet. Hjulet kastar 1 mm: trångt mot drevet på ena sidan, glapp på den andra. På skärmen är det tolv perfekta kuggar och ett perfekt nav, inte runt samma centrum.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø6-fräs och ett kasserat hjul. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från förra satsen. Ø12 för ringen och navet, Ø6 för kuggarna.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Tolv kuggar, ett rent nav. Ingen har satt det på en axel än.' },
          u2: { title: 'Felet hittas', speaker: 'Monteringen hos kunden',
            text: ['På axeln kärvar hjulet en gång per varv och skramlar ett halvt varv senare.', 'Varje kugg är fin. Mät var de sitter mot navet, och läs var varje avsnitt lägger sin pol.'],
            task: 'Få kuggsvepet inom ±0,05 mm till vänster, nedtill och upptill.',
            debrief: 'Kuggavsnittets `CC` hade `Y+61`, från ritningsrevision A. Ringen och navet använde `Y+60`. Polära block går runt senaste CC: skriv `CC X+60 Y+60`, eller ta bort den så gäller den första fortfarande.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Hjulet går rakt nu. Höjdmåttet säger att kuggarna är 12 höga: ritningen säger 6.', 'Programmet använder `Q1` som djup i båda avsnitten.'],
            task: 'Få kuggarna till 6 mm ±0,1.',
            debrief: 'Q-parametrar behåller sitt värde. Första avsnittet lämnade `Q1` på -6, och utan `FN 0: Q1 = +0` fortsatte kuggslingan därifrån. Nollställ den före `LBL 2`.' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Hjulet är rätt. Ordern är 25 stycken och maskinen har 2 timmar före lastbilen.', 'Någon gjorde kuggskären 1,5 mm, fyra stycken, för säkerhets skull. I den takten missar de sista hjulen lastbilen.'],
            task: 'Få ett hjul under 243 s. Ingen varning för spånbelastning.',
            debrief: 'Mässing skär lätt: 3 mm per skär i två skär (`- +3`, `REP 1`) är vad Ø6 tål här.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista hjulet på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 243 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
