/* ==========================================================================
 * TNC 426 simulator  --  jobs/job4.js
 * Job 4: flange with a bolt circle, mild steel. Plain data for jobs/jobs.js. Paid plan.
 *
 * The part is the showcase program examples/showcase/04_BOLT_CIRCLE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  the drilling pattern's start and stop angles Q245 = +22.5, Q246 = +382.5 for +0 and +360 (copied from a flange whose
 *            holes straddle the centre lines): the eight holes sit between the axes, the spot marks are still on them
 *   layer 3  the spot drill's depth Q201 = -5.5 for -2.5 ("so the drill does not wander")   a spot 5.5 deep for 2.5
 *   layer 4  the drill's pecking depth Q202 = 0.5 for 5                                      32 pecks a hole for 4
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const STRADDLE = ['  Q245=+0\n  Q246=+360\n', '  Q245=+22.5\n  Q246=+382.5\n'];
  const job = {
    id: 'job4', n: 4, free: false,
    machine: '426',
    material: 'steel',
    tools: [1, 2, 5],                        // SPOT_DRILL_90, DRILL_8.5, ENDMILL_12
    part: { showcase: '04_BOLT_CIRCLE.H' },
    programName: 'JOB4',

    order: { qty: 36, priceKr: 240, windowS: 7200, changeS: 40 },     // 36 flanges, 2 h of machine, 40 s a change: 160 s a part
    cost: { machineKrPerHour: 900, blankKr: 110, toolKr: 180 },
    budget: { toolsKr: 180, machineHours: 2.5, scrapParts: 4 },

    drawing: {
      blank: { x: 120, y: 120, z: 20 },
      /* the holes' inner edges are read with a caliper from the middle out, counting only the drill's cuts;
         the bore's walls from the middle out, counting only the end mill's */
      dims: [
        { id: 'D1', group: 'holes', tool: 2, what: 'wall', at: [60, 60], dir: '-x', z: -8, nominal: 22.25, tol: 0.1 },
        { id: 'D2', group: 'holes', tool: 2, what: 'wall', at: [60, 60], dir: '+x', z: -8, nominal: 97.75, tol: 0.1 },
        { id: 'D3', group: 'holes', tool: 2, what: 'wall', at: [60, 60], dir: '-y', z: -8, nominal: 22.25, tol: 0.1 },
        { id: 'D4', group: 'holes', tool: 2, what: 'wall', at: [60, 60], dir: '+y', z: -8, nominal: 97.75, tol: 0.1 },
        { id: 'D5', group: 'bore', tool: 5, what: 'wall', at: [60, 60], dir: '-x', z: -5, nominal: 44, tol: 0.05 },
        { id: 'D6', group: 'bore', tool: 5, what: 'wall', at: [60, 60], dir: '+x', z: -5, nominal: 76, tol: 0.05 },
        { id: 'D7', group: 'bore', tool: 5, what: 'wall', at: [60, 60], dir: '-y', z: -5, nominal: 44, tol: 0.05 },
        { id: 'D8', group: 'bore', tool: 5, what: 'wall', at: [60, 60], dir: '+y', z: -5, nominal: 76, tol: 0.05 },
        { id: 'D9', group: 'spots', tool: 1, what: 'floor', at: [102, 60], nominal: 2.5, tol: 0.2 },
        { id: 'D10', group: 'holes', tool: 2, what: 'floor', at: [102, 60], nominal: 16, tol: 0.2 },
        { id: 'D11', group: 'bore', tool: 5, what: 'floor', at: [60, 60], nominal: 10, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: '  Q202=5\n', put: '  Q202=0.5\n' }] },
      deep: { from: 'slow', edits: [{ find: '  Q201=-2.5\n', put: '  Q201=-5.5\n' }] },
      handover: { from: 'deep', edits: [{ find: STRADDLE[0], put: STRADDLE[1], nth: 2 }] },
      /* wrong fixes and other fixes, for the solver tests */
      startOnly: { from: 'deep', edits: [{ find: STRADDLE[0], put: '  Q245=+0\n  Q246=+382.5\n', nth: 2 }] },
      onePitch: { from: 'deep', edits: [{ find: STRADDLE[0], put: '  Q245=+45\n  Q246=+405\n', nth: 2 }] },
      spotFlat: { from: 'slow', edits: [{ find: '  Q201=-2.5\n', put: '  Q201=-0.5\n' }] },
      twoPecks: { edits: [{ find: '  Q202=5\n', put: '  Q202=8\n' }] },
      boreRushed: { edits: [{ find: '  Q206=400\n', put: '  Q206=1800\n' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'other', stage: 'onePitch', expect: 'pass' },             // turned by one whole pitch: the same eight holes
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'NOT_CUT' },
        { kind: 'wrongStop', stage: 'startOnly', expect: 'fail', fault: 'NOT_CUT' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'spotFlat', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'twoPecks', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'boreRushed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'NOT_CUT' }] }
    ],

    text: {
      en: {
        title: 'Bolt circle flange, mild steel',
        blurb: 'Thirty-six flanges with eight holes on a circle and a bore, a program that was "tidied up", and a pump that waits for them.',
        role: 'You run the TNC 426. Thirty-six flanges, from the first blank to the bill.',
        customer: 'A pump builder: 36 flanges that bolt a motor to a pump body.',
        material: 'Mild steel, blank 120 × 120 × 20 mm.',
        drawing: 'Eight holes Ø8.5, 16 deep, on a pitch circle Ø84 round the middle, each spotted 2.5 deep first. A bore Ø32, 10 deep, in the middle. Holes ±0.1, bore ±0.05, spot and hole depth ±0.2, bore depth ±0.1.',
        tools: 'T1 SPOT_DRILL_90 spots the eight holes, T2 DRILL_8.5 drills them (Cycle 200 on the polar pattern Cycle 220), T5 ENDMILL_12 mills the bore (Cycle 208).',
        drawingAlt: 'Drawing of the flange: the plate outline, eight holes on a circle and a bore in the middle, measured from the lower left corner.',
        due: 'The pump line takes the flanges after 2 hours of machine. Changing a blank takes 40 s, so one flange may take 160 s at most.',
        costs: 'Machine 900 kr an hour. A blank 110 kr: a scrapped part costs its blank and the machine time of its run. A broken tool 180 kr. The customer pays 240 kr a flange.',
        budget: 'One spare tool (180 kr), 2.5 machine hours (2 250 kr), four scrapped blanks (440 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: a caliper from the middle out to the first hole and to the bore wall, counting one tool at a time, and the floors, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why holes turned off the axes are this job\'s fault: a bolt circle is drawn either with holes on the centre lines or straddling them, and the two look alike on a busy drawing. On Cycle 220 the difference is two numbers, the start and stop angles Q245 and Q246. Copied from the other kind of flange, the pattern runs with no alarm: eight good holes on the right circle, turned half a pitch. The spot drill had its own pattern and was right, so the spots sit where the holes should be.',
        chipRule: 'In this job a chip-load warning counts as a broken tool and a scrapped flange. The engine itself only warns.',
        groups: { holes: 'Holes', bore: 'Bore', spots: 'Spots' },
        dims: { D1: 'left hole, inner edge', D2: 'right hole, inner edge', D3: 'front hole, inner edge', D4: 'back hole, inner edge', D5: 'left wall', D6: 'right wall', D7: 'front wall', D8: 'back wall', D9: 'spot depth', D10: 'hole depth', D11: 'floor' },
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program is the old one for this flange. The programmer "tidied it up" on Friday: new comments, and the drilling pattern pasted from the flange that runs next week.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning: eight holes and a bore. Nobody has measured them yet.' },
          u2: { title: 'The fault is found', speaker: 'The pump line',
            text: ['The motor will not bolt on: the holes in the first flange are on the right circle, but between the motor\'s holes. And there are eight spot marks with no hole in them.', 'Measure across the holes on the centre lines before you touch the program.'],
            task: 'Get a hole on each centre line again, inside ±0.1 mm.',
            debrief: 'The drilling pattern had `Q245=+22.5` and `Q246=+382.5`, copied from a flange whose holes straddle the centre lines: every hole turned 22.5°, half a pitch. The spot drill\'s pattern still started at 0. Make the drill\'s `Q245=+0` and `Q246=+360`. (Putting back only the start is not enough: from 0 to 382.5 is no full circle, and the TNC spreads the eight holes over that arc.)' },
          u3: { title: 'Cones round the holes', speaker: 'Inspection',
            text: ['The holes are on the circle now. Each one has a cone round its top, wider than the hole: the drawing has none.', 'The spot depth is in the first cycle.'],
            task: 'Get the spot to 2.5 deep ±0.2 without losing the holes.',
            debrief: 'The spot drill went 5.5 deep, `Q201=-5.5`, "so the drill does not wander". A 90° spot 5.5 deep is 11 wide, wider than the Ø8.5 hole: it leaves a chamfer the drawing does not want. 2.5 is enough to start the drill.' },
          u4: { title: 'The pump line is waiting', speaker: 'The shift lead',
            text: ['The flange is right. Thirty-six of them, and the line needs them after 2 hours of machine.', 'The drill pecks 0.5 mm at a time, out to the clearance and back, every time. That is 32 trips for every hole.'],
            task: 'Bring one flange under 160 s. No chip-load warning: a broken tool is the price of the order.',
            debrief: 'A peck of 5 in mild steel, about half the drill\'s diameter, takes four trips a hole, not 32. The order fits.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last flange on the table: the holes, the bore and every depth are measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 160 s.',
            debrief: 'The flanges are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Fläns med hålcirkel, konstruktionsstål',
        blurb: 'Trettiosex flänsar med åtta hål på en cirkel och ett hål i mitten, ett program som "städats", och en pump som väntar på dem.',
        role: 'Du kör TNC 426. Trettiosex flänsar, från första ämnet till räkningen.',
        customer: 'En pumptillverkare: 36 flänsar som skruvar fast en motor på ett pumphus.',
        material: 'Konstruktionsstål, ämne 120 × 120 × 20 mm.',
        drawing: 'Åtta hål Ø8,5, 16 djupa, på en hålcirkel Ø84 runt mitten, var och ett förborrat 2,5 djupt med centrumborr. Ett hål Ø32, 10 djupt, i mitten. Hål ±0,1, mitthål ±0,05, centrum- och håldjup ±0,2, mitthålets djup ±0,1.',
        tools: 'T1 SPOT_DRILL_90 centrumborrar de åtta hålen, T2 DRILL_8.5 borrar dem (cykel 200 på hålmönstret cykel 220), T5 ENDMILL_12 fräser mitthålet (cykel 208).',
        drawingAlt: 'Ritning av flänsen: plåtens kontur, åtta hål på en cirkel och ett hål i mitten, mätta från nedre vänstra hörnet.',
        due: 'Pumplinan tar flänsarna efter 2 maskintimmar. Ett ämnesbyte tar 40 s, så en fläns får ta högst 160 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 110 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. Ett avbrutet verktyg 180 kr. Kunden betalar 240 kr per fläns.',
        budget: 'Ett reservverktyg (180 kr), 2,5 maskintimmar (2 250 kr), fyra kasserade ämnen (440 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: ett skjutmått från mitten ut till första hålet och till mitthålets vägg, ett verktyg i taget, och bottnarna, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför hål som vridits från axlarna är det här jobbets fel: en hålcirkel ritas antingen med hålen på centrumlinjerna eller mellan dem, och de två ser lika ut på en full ritning. I cykel 220 är skillnaden två tal, start- och slutvinkeln Q245 och Q246. Kopierat från den andra sortens fläns går mönstret utan larm: åtta bra hål på rätt cirkel, vridna en halv delning. Centrumborren hade sitt eget mönster och var rätt, så körnmärkena sitter där hålen skulle vara.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som ett avbrutet verktyg och en kasserad fläns. Motorn själv bara varnar.',
        groups: { holes: 'Hål', bore: 'Mitthål', spots: 'Centrum' },
        dims: { D1: 'vänster hål, inre kant', D2: 'höger hål, inre kant', D3: 'främre hål, inre kant', D4: 'bakre hål, inre kant', D5: 'vänster vägg', D6: 'höger vägg', D7: 'främre vägg', D8: 'bakre vägg', D9: 'centrumdjup', D10: 'håldjup', D11: 'botten' },
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet är det gamla för den här flänsen. Programmeraren "städade" det i fredags: nya kommentarer, och borrmönstret inklistrat från flänsen som går nästa vecka.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning: åtta hål och ett mitthål. Ingen har mätt dem än.' },
          u2: { title: 'Felet hittas', speaker: 'Pumplinan',
            text: ['Motorn går inte att skruva fast: hålen i första flänsen sitter på rätt cirkel, men mellan motorns hål. Och det finns åtta körnmärken utan hål i.', 'Mät tvärs över hålen på centrumlinjerna innan du rör programmet.'],
            task: 'Få ett hål på varje centrumlinje igen, inom ±0,1 mm.',
            debrief: 'Borrmönstret hade `Q245=+22.5` och `Q246=+382.5`, kopierat från en fläns där hålen sitter mellan centrumlinjerna: varje hål vridet 22,5°, en halv delning. Centrumborrens mönster började fortfarande på 0. Sätt borrens `Q245=+0` och `Q246=+360`. (Att bara ställa tillbaka starten räcker inte: från 0 till 382,5 är inget helt varv, och TNC:n sprider de åtta hålen över den bågen.)' },
          u3: { title: 'Koner runt hålen', speaker: 'Kontrollen',
            text: ['Hålen sitter på cirkeln nu. Vart och ett har en kon runt toppen, bredare än hålet: ritningen har ingen.', 'Centrumdjupet står i första cykeln.'],
            task: 'Få centrumborrningen till 2,5 djup ±0,2 utan att tappa hålen.',
            debrief: 'Centrumborren gick 5,5 djupt, `Q201=-5.5`, "så att borren inte vandrar". En 90° centrumborrning 5,5 djup är 11 bred, bredare än hålet Ø8,5: den lämnar en fas som ritningen inte vill ha. 2,5 räcker för att starta borren.' },
          u4: { title: 'Pumplinan väntar', speaker: 'Skiftledaren',
            text: ['Flänsen är rätt. Trettiosex stycken, och linan behöver dem efter 2 maskintimmar.', 'Borren stegar 0,5 mm åt gången, ut till säkerhetsavståndet och tillbaka, varje gång. Det är 32 turer för varje hål.'],
            task: 'Få en fläns under 160 s. Ingen varning för spånbelastning: ett avbrutet verktyg är priset för ordern.',
            debrief: 'Ett steg på 5 i konstruktionsstål, ungefär halva borrdiametern, ger fyra turer per hål, inte 32. Ordern ryms.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista flänsen på bordet: hålen, mitthålet och varje djup mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 160 s.',
            debrief: 'Flänsarna är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
