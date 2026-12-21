/* ==========================================================================
 * TNC 426 simulator  --  jobs/job12.js
 * Job 12: jig plate, cast iron, a grid of fifteen pockets from one subprogram. Plain data for jobs/jobs.js. Paid.
 *
 * The part is the showcase program examples/showcase/12_SUBPROGRAM_GRID.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with four things planted in it:
 *   layer 2  the column loop ends at LT +101, not +121     four columns, the last one never cut   (the fault of this job)
 *   layer 2  the row loop ends at LT +46, not +71          two rows, the top row never cut
 *   layer 3  the pocket subprogram plunges to Z-3.4         every pocket 0.4 too deep
 *   layer 4  the pocket feeds halved (F250, plunge F75)     the order misses the pallet
 * None of them raises an alarm: FN 12 jumps out of a loop early with no message, and the control cuts what it is told.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job12', n: 12, free: false,
    machine: '426',
    material: 'cast-iron',                 // preset id in sim/materials.js
    tools: [4],                            // ENDMILL_6 cuts every pocket (sim/engine.js TOOLS)
    part: { showcase: '12_SUBPROGRAM_GRID.H' },
    programName: 'JOB12',

    order: { qty: 40, priceKr: 260, windowS: 7200, changeS: 45 },     // 40 plates, 2 h of machine before the pallet leaves, 45 s to change a plate
    cost: { machineKrPerHour: 950, blankKr: 120, toolKr: 180 },
    budget: { toolsKr: 180, machineHours: 2, scrapParts: 4 },

    drawing: {
      blank: { x: 140, y: 90, z: 15 },
      /* the fifteen pockets Ø16 sit on a 25 mm grid, centres X20..X120, Y20..Y70: their outer edges, and the depth */
      dims: [
        { id: 'D1', tool: 4, group: 'pockets', what: 'x0', nominal: 12, tol: 0.15 },
        { id: 'D2', tool: 4, group: 'pockets', what: 'x1', nominal: 128, tol: 0.15 },
        { id: 'D3', tool: 4, group: 'pockets', what: 'y0', nominal: 12, tol: 0.15 },
        { id: 'D4', tool: 4, group: 'pockets', what: 'y1', nominal: 78, tol: 0.15 },
        { id: 'D5', tool: 4, group: 'pockets', what: 'depth', nominal: 3, tol: 0.08 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'L X+5 R0 F500', put: 'L X+5 R0 F250' }, { find: 'L Z-3 R0 F150', put: 'L Z-3 R0 F75' }] },
      deep: { from: 'slow', edits: [{ find: 'L Z-3 R0 F75', put: 'L Z-3.4 R0 F75' }] },
      rows: { from: 'deep', edits: [{ find: 'LT +71 GOTO', put: 'LT +46 GOTO' }] },
      handover: { from: 'rows', edits: [{ find: 'LT +121 GOTO', put: 'LT +101 GOTO' }] },
      /* wrong fixes, for the solver tests */
      columnsOnly: { from: 'deep', edits: [{ find: 'LT +121 GOTO', put: 'LT +101 GOTO' }] },
      sixColumns: { from: 'deep', edits: [{ find: 'LT +121 GOTO', put: 'LT +146 GOTO' }] },
      shallow: { from: 'slow', edits: [{ find: 'L Z-3 R0 F75', put: 'L Z-2.6 R0 F75' }] },
      overfed: { edits: [{ find: 'L X+5 R0 F500', put: 'L X+5 R0 F900' }] },
      fast: { edits: [{ find: 'L X+5 R0 F500', put: 'L X+5 R0 F650' }, { find: 'L Z-3 R0 F150', put: 'L Z-3 R0 F200' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'columnsOnly', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'sixColumns', expect: 'fail', fault: 'POSITION' }] },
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
        title: 'Jig plate, cast iron',
        blurb: 'Fifteen pockets from one subprogram, forty plates, and a pallet that leaves in two hours.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'An assembly line: 40 jig plates, each with fifteen round seats for the parts it holds.',
        material: 'Cast iron, blank 140 × 90 × 15 mm.',
        drawing: 'Fifteen round pockets Ø16, 3 deep, on a 25 mm grid: five columns at X20 to X120, three rows at Y20 to Y70. Measured over the pockets\' outer edges: X12 to X128, Y12 to Y78. Positions ±0.15, depth ±0.08.',
        due: 'The pallet leaves when the machine has run 2 hours. Changing a plate takes 45 s, so one plate may take 135 s at most.',
        costs: 'Machine 950 kr an hour. A blank 120 kr: a scrapped part costs its blank and the machine time of its run. A Ø6 cutter 180 kr. The customer pays 260 kr a plate.',
        budget: 'One spare cutter (180 kr), 2 machine hours (1 900 kr), four scrapped blanks (480 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a wrong loop end is this job\'s fault: the program cuts one pocket, in LBL 10, and walks it over the grid with two FN 12 loops and a datum shift. The control does not count pockets. It jumps back while Q1 is less than the number written, and stops jumping when it is not. Write the wrong number and a column or a row is simply never cut, with no message. The pockets that were cut are perfect.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø6 cutter and a scrapped plate. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program was cut down from a bigger plate last month. The day shift says it runs.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The plate is full of pockets. Nobody has counted them.' },
          u2: { title: 'Count the seats', speaker: 'The assembly line',
            text: ['The first plate went to the line. Two parts had nowhere to sit: the plate has a column and a row too few.', 'The subprogram is right, every pocket it cut is right. Look at what calls it.'],
            task: 'All fifteen pockets: every edge inside ±0.15 mm.',
            debrief: 'The columns stopped at `LT +101` and the rows at `LT +46`: the loops jumped back three and one times too few. With `LT +121` and `LT +71` the grid is five by three. Fix one loop and the other still shows.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The grid is right now. The parts sit too low in their seats.', 'The pocket is one subprogram. Whatever is wrong in it is wrong fifteen times.'],
            task: 'Get every pocket to 3 mm ±0.08 without losing the grid.',
            debrief: 'The plunge in LBL 10 went to `Z-3.4`. One block, fifteen pockets 0.4 too deep.' },
          u4: { title: 'The pallet', speaker: 'The shift lead',
            text: ['The plate is right. Forty of them, and 2 hours of machine before the pallet leaves.', 'Somebody halved the pocket feeds. At this pace the last plates stay behind.'],
            task: 'Bring one plate under 135 s. No chip-load warning: the Ø6 does not forgive.',
            debrief: 'The feeds are back inside what the Ø6 takes at S3000, and the order fits before the pallet.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last plate on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 135 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Fixturplatta, gjutjärn',
        blurb: 'Femton fickor ur ett underprogram, fyrtio plattor och en pall som går om två timmar.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En monteringslina: 40 fixturplattor, var och en med femton runda säten för detaljerna den håller.',
        material: 'Gjutjärn, ämne 140 × 90 × 15 mm.',
        drawing: 'Femton runda fickor Ø16, 3 djupa, i ett rutnät med 25 mm delning: fem kolumner X20 till X120, tre rader Y20 till Y70. Mätt över fickornas ytterkanter: X12 till X128, Y12 till Y78. Lägen ±0,15, djup ±0,08.',
        due: 'Pallen går när maskinen har gått 2 timmar. Ett plattbyte tar 45 s, så en platta får ta högst 135 s.',
        costs: 'Maskinen 950 kr i timmen. Ett ämne 120 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø6-fräs 180 kr. Kunden betalar 260 kr per platta.',
        budget: 'En reservfräs (180 kr), 2 maskintimmar (1 900 kr), fyra kasserade ämnen (480 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför fel slutvärde i en slinga är det här jobbets fel: programmet fräser en ficka, i LBL 10, och flyttar den över rutnätet med två FN 12-slingor och en nollpunktsförskjutning. Styrningen räknar inte fickor. Den hoppar tillbaka så länge Q1 är mindre än det skrivna talet och slutar hoppa när det inte är det. Skriv fel tal så blir en kolumn eller en rad helt enkelt aldrig fräst, utan meddelande. Fickorna som fräses är perfekta.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø6-fräs och en kasserad platta. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kortades ner från en större platta förra månaden. Dagskiftet säger att det går.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Plattan är full av fickor. Ingen har räknat dem.' },
          u2: { title: 'Räkna sätena', speaker: 'Monteringslinan',
            text: ['Första plattan gick till linan. Två detaljer hade ingenstans att sitta: plattan har en kolumn och en rad för lite.', 'Underprogrammet är rätt, varje ficka det fräste är rätt. Titta på det som anropar det.'],
            task: 'Alla femton fickor: varje kant inom ±0,15 mm.',
            debrief: 'Kolumnerna slutade vid `LT +101` och raderna vid `LT +46`: slingorna hoppade tillbaka tre och en gång för lite. Med `LT +121` och `LT +71` blir rutnätet fem gånger tre. Rätta en slinga så syns den andra fortfarande.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Rutnätet är rätt nu. Detaljerna sitter för lågt i sina säten.', 'Fickan är ett underprogram. Det som är fel i det är fel femton gånger.'],
            task: 'Få varje ficka till 3 mm ±0,08 utan att tappa rutnätet.',
            debrief: 'Nedmatningen i LBL 10 gick till `Z-3.4`. Ett block, femton fickor 0,4 för djupa.' },
          u4: { title: 'Pallen', speaker: 'Skiftledaren',
            text: ['Plattan är rätt. Fyrtio stycken och 2 maskintimmar innan pallen går.', 'Någon halverade fickmatningarna. I den takten blir de sista plattorna kvar.'],
            task: 'Få en platta under 135 s. Ingen varning för spånbelastning: Ø6 förlåter inte.',
            debrief: 'Matningarna är tillbaka inom det Ø6 tål vid S3000, och ordern hinner före pallen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista plattan på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 135 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
