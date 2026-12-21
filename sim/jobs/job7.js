/* ==========================================================================
 * TNC 426 simulator  --  jobs/job7.js
 * Job 7: bearing seat, mild steel. Plain data for jobs/jobs.js, on job 1's shape.
 *
 * The part is the showcase program examples/showcase/07_HELIX_BORE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  IZ+5 where IZ-5 is meant on the counterbore helix   the helix climbs into the air: no counterbore (the fault of this job)
 *   layer 3  the L Z+1 before each bore helix taken out          the incremental helix starts 1 mm higher: bore 17 deep for 18
 *   layer 4  helix pitch halved (twice the turns, same IZ)       407 s a part for the 255 s the order allows
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job7', n: 7,
    machine: '426',
    material: 'steel',                     // preset id in sim/materials.js (mild steel)
    tools: [5],                            // ENDMILL_12 mills every helix (sim/engine.js TOOLS)
    part: { showcase: '07_HELIX_BORE.H' }, // the reference program, as it is on disk
    programName: 'JOB7',

    order: { qty: 24, priceKr: 260, windowS: 7200, changeS: 45 },     // 24 plates, 2 h of machine, 45 s to change a plate
    cost: { machineKrPerHour: 900, blankKr: 120, toolKr: 420 },
    budget: { toolsKr: 420, machineHours: 2.25, scrapParts: 4 },

    drawing: {
      blank: { x: 80, y: 80, z: 30 },
      /* one cutter: its box is the counterbore (Ø56 round X40 Y40), its deepest point the bore floor */
      dims: [
        { id: 'D1', tool: 5, group: 'counterbore', what: 'x0', nominal: 12, tol: 0.1 },
        { id: 'D2', tool: 5, group: 'counterbore', what: 'x1', nominal: 68, tol: 0.1 },
        { id: 'D3', tool: 5, group: 'counterbore', what: 'y0', nominal: 12, tol: 0.1 },
        { id: 'D4', tool: 5, group: 'counterbore', what: 'y1', nominal: 68, tol: 0.1 },
        { id: 'D5', tool: 5, group: 'bore', what: 'depth', nominal: 18, tol: 0.1 },
        /* the bore inside the counterbore, which the box cannot see: a caliper across it at Z-10 */
        { id: 'D6', tool: 5, group: 'bore', what: 'dia', at: [40, 40], z: -10, axis: 'x', nominal: 40, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'CP IPA+3420 IZ-19', put: 'CP IPA+6840 IZ-19', all: true }, { find: 'CP IPA+900 IZ-5', put: 'CP IPA+1800 IZ-5' }] },
      deep: { from: 'slow', edits: [{ find: 'L Z+1 R0 FMAX\nCP IPA+6840 IZ-19', put: 'CP IPA+6840 IZ-19', all: true }] },
      handover: { from: 'deep', edits: [{ find: 'CP IPA+1800 IZ-5 DR+', put: 'CP IPA+1800 IZ+5 DR+' }] },
      /* wrong and other fixes, for the solver tests */
      turnBack: { from: 'deep', edits: [{ find: 'CP IPA+1800 IZ-5 DR+', put: 'CP IPA-1800 IZ+5 DR-' }] },
      /* the counterbore right, but the bore's wall helix "tidied" to PR+13: the bore Ø38 inside a good counterbore */
      boreSmall: { from: 'deep', edits: [{ find: '; ---------- WALL HELIX, RADIUS 14 = BORE 40 ----------\nLP PR+14', put: '; ---------- WALL HELIX, RADIUS 14 = BORE 40 ----------\nLP PR+13' }] },
      overDeep: { from: 'slow', edits: [{ find: 'L Z+1 R0 FMAX\nCP IPA+6840 IZ-19', put: 'CP IPA+6840 IZ-21', all: true }] },
      longer: { from: 'slow', edits: [{ find: 'L Z+1 R0 FMAX\nCP IPA+6840 IZ-19', put: 'CP IPA+6840 IZ-20', all: true }] },
      steep: { edits: [{ find: 'CP IPA+3420 IZ-19', put: 'CP IPA+2280 IZ-19', all: true }, { find: 'CP IPA+900 IZ-5', put: 'CP IPA+600 IZ-5' }] },
      overfed: { edits: [{ find: ' F500', put: ' F1200', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'turnBack', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'boreSmall', expect: 'fail', fault: 'SIZE' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'other', stage: 'longer', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'overDeep', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'steep', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Bearing seat, mild steel',
        blurb: 'Twenty-four bearing plates, one Ø12 cutter, and every hole milled as a helix.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A conveyor builder: 24 bearing plates, each with a seat for a flanged bearing.',
        material: 'Mild steel, blank 80 × 80 × 30 mm.',
        drawing: 'In the middle of the plate (X40 Y40): a bore Ø40, 18 deep, and a counterbore Ø56, 4 deep, for the bearing\'s flange. All of it milled with one Ø12 cutter on helix blocks. Measured: the counterbore\'s edges 12 mm from each side of the plate ±0.1, the bore Ø40 ±0.1 across X at 10 deep, the bore floor 18 deep ±0.1.',
        due: 'The truck leaves when the machine has run 2 hours. Changing a plate takes 45 s, so one plate may take 255 s at most.',
        costs: 'Machine 900 kr an hour. A blank 120 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 420 kr. The customer pays 260 kr a plate.',
        budget: 'One spare cutter (420 kr), 2.25 machine hours (2 025 kr), four scrapped blanks (480 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. One cutter cuts it all, so its widest sweep is the counterbore and its deepest point the bore floor. The bore inside the counterbore is measured with a caliper across it, 10 mm down.',
        whyFault: 'Why a helix climbing the wrong way is this job\'s fault: a helix is one CP block, and its IZ is incremental: a distance from where the tool is, with a sign. IZ+5 is a legal block. The tool spirals up from Z+1 to Z+6 in the air, at feed, with the spindle on: no alarm, no noise, no chips. Turning the other way round (IPA-, DR-) changes how it goes round, never whether it goes up or down.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø12 cutter and a scrapped plate. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program milled the same plate for the last order. One cutter, three helixes, no drill.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm, no warning, a bore in the middle of the plate. Nobody has put a bearing in it yet.' },
          u2: { title: 'The fault is found', speaker: 'Assembly at the customer',
            text: ['The bearing goes into the bore, but its flange sits on the top face: there is no counterbore.', 'The program has a counterbore helix. Read what it does in Z.'],
            task: 'Get the counterbore\'s edges 12 mm from each side, ±0.1.',
            debrief: 'The counterbore helix read `CP IPA+1800 IZ+5`. IZ is incremental: from Z+1 the tool climbed to Z+6, cutting air. `IZ-5` takes it down to Z-4.' },
          u3: { title: 'Too shallow', speaker: 'Inspection',
            text: ['The counterbore is there now. The depth gauge says the bore is 17 deep: the drawing says 18.', 'Someone tidied the program: the `L Z+1` before each helix looked like a wasted move after `L Z+2`.'],
            task: 'Get the bore floor to 18 mm ±0.1 without losing the counterbore.',
            debrief: 'A helix\'s IZ counts from where the tool is when the CP block starts. Without `L Z+1` it started at Z+2 and ended at Z-17. Put `L Z+1` back (or make it `IZ-20`).' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The plate is right. The order is 24 of them and the machine has 2 hours before the truck.', 'Somebody halved the helix pitch to be gentle in steel: twice the turns for the same depth. At this pace the last plates miss the truck.'],
            task: 'Bring one plate under 255 s. No chip-load warning.',
            debrief: 'Back to 2 mm a turn (`IPA+3420` for `IZ-19`): the same depth in half the turns, at a feed the Ø12 takes in steel.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last plate on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 255 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Lagersäte, konstruktionsstål',
        blurb: 'Tjugofyra lagerplattor, en Ø12-fräs, och varje hål fräst som en helix.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En transportbandstillverkare: 24 lagerplattor, var och en med ett säte för ett flänslager.',
        material: 'Konstruktionsstål, ämne 80 × 80 × 30 mm.',
        drawing: 'Mitt på plattan (X40 Y40): ett hål Ø40, 18 djupt, och en försänkning Ø56, 4 djup, för lagrets fläns. Allt fräst med en Ø12-fräs i helixblock. Mäts: försänkningens kanter 12 mm från plattans alla sidor ±0,1, hålet Ø40 ±0,1 tvärs X på 10 djup, hålets botten 18 djup ±0,1.',
        due: 'Lastbilen går när maskinen har gått 2 timmar. Ett plattbyte tar 45 s, så en platta får ta högst 255 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 120 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 420 kr. Kunden betalar 260 kr per platta.',
        budget: 'En reservfräs (420 kr), 2,25 maskintimmar (2 025 kr), fyra kasserade ämnen (480 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. En fräs skär allt, så dess bredaste svep är försänkningen och dess djupaste punkt hålets botten. Hålet innanför försänkningen mäts med skjutmått tvärs över, 10 mm ner.',
        whyFault: 'Varför en helix som går åt fel håll är det här jobbets fel: en helix är ett CP-block, och dess IZ är inkrementell: ett avstånd från där verktyget står, med tecken. IZ+5 är ett tillåtet block. Verktyget skruvar sig uppåt från Z+1 till Z+6 i luften, med matning och spindeln igång: inget larm, inget ljud, inga spån. Att vrida åt andra hållet (IPA-, DR-) ändrar hur den går runt, aldrig om den går upp eller ner.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och en kasserad platta. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet frästa samma platta förra ordern. En fräs, tre helixar, ingen borr.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm, ingen varning, ett hål mitt i plattan. Ingen har satt i ett lager än.' },
          u2: { title: 'Felet hittas', speaker: 'Monteringen hos kunden',
            text: ['Lagret går ner i hålet, men flänsen ligger på ovansidan: det finns ingen försänkning.', 'Programmet har en helix för försänkningen. Läs vad den gör i Z.'],
            task: 'Få försänkningens kanter 12 mm från alla sidor, ±0,1.',
            debrief: 'Försänkningens helix var `CP IPA+1800 IZ+5`. IZ är inkrementell: från Z+1 klättrade verktyget till Z+6 och skar luft. `IZ-5` tar det ner till Z-4.' },
          u3: { title: 'För grunt', speaker: 'Kontrollen',
            text: ['Försänkningen finns nu. Djupmåttet säger att hålet är 17 djupt: ritningen säger 18.', 'Någon städade programmet: `L Z+1` före varje helix såg ut som ett onödigt drag efter `L Z+2`.'],
            task: 'Få hålets botten till 18 mm ±0,1 utan att tappa försänkningen.',
            debrief: 'En helix IZ räknas från där verktyget står när CP-blocket börjar. Utan `L Z+1` började den på Z+2 och slutade på Z-17. Sätt tillbaka `L Z+1` (eller skriv `IZ-20`).' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Plattan är rätt. Ordern är 24 stycken och maskinen har 2 timmar före lastbilen.', 'Någon halverade helixens stigning för att vara snäll mot stålet: dubbelt så många varv för samma djup. I den takten missar de sista plattorna lastbilen.'],
            task: 'Få en platta under 255 s. Ingen varning för spånbelastning.',
            debrief: 'Tillbaka till 2 mm per varv (`IPA+3420` för `IZ-19`): samma djup på halva varven, med en matning som Ø12 tål i stål.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista plattan på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 255 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
