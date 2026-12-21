/* ==========================================================================
 * TNC 426 simulator  --  jobs/job10.js
 * Job 10: coolant manifold plate, titanium. Plain data for jobs/jobs.js, on job 1's shape.
 *
 * The part is the showcase program examples/showcase/10_COOLANT_SWEEP.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  cycle 230 Q218=140 (the part's length) for 200    the face stops 5 mm short of the far end  (the fault of this job)
 *   layer 3  the groove at Z-3 for Z-3.5                        3 deep from the blank's top, 2.5 from the faced top
 *   layer 4  Q240=6 facing cuts for 3                           130 s a plate for 105
 * None of them raises an alarm: the run looks right until the part is measured.
 * Coolant: titanium is cut under coolant (job.process.coolant), so a dry cut is judged COOLANT at layer 4. It is not
 * planted in the handed-over program (each dry run would burn a cutter on the plain way through, and the story's fault
 * is the face); it is the u4 wrong fix "dryFace": the M8 block before cycle 230 taken out as a wasted block.
 *
 * The face cutter's sweep ends are measured with a one-sided meaning: it must run off both ends of the blank
 * (nominal = the reference, tolerance 50 mm: anything from 5 mm past the end on is a full face).
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job10', n: 10,
    machine: '426',
    material: 'titanium',                     // preset id in sim/materials.js (Ti-6Al-4V)
    tools: [6, 22],                           // FACEMILL_50 faces (cycle 230), BALL_6 mills the groove
    part: { showcase: '10_COOLANT_SWEEP.H' }, // the reference program, as it is on disk
    programName: 'JOB10',

    order: { qty: 40, priceKr: 760, windowS: 4800, changeS: 15 },     // 40 plates, 1 h 20 min of machine, 15 s to change a plate
    cost: { machineKrPerHour: 900, blankKr: 650, toolKr: 310 },
    budget: { toolsKr: 310, machineHours: 1.3, scrapParts: 4 },

    drawing: {
      blank: { x: 140, y: 80, z: 20 },
      dims: [
        { id: 'D1', tool: 6, group: 'face', what: 'x0', nominal: -55, tol: 50, draw: 'none' },    // off the blank: in the table only
        { id: 'D2', tool: 6, group: 'face', what: 'x1', nominal: 195, tol: 50, draw: 'none' },
        { id: 'D3', tool: 6, group: 'face', what: 'depth', nominal: 0.5, tol: 0.05 },
        { id: 'D4', tool: 22, group: 'groove', what: 'x0', nominal: 12, tol: 0.1 },
        { id: 'D5', tool: 22, group: 'groove', what: 'x1', nominal: 128, tol: 0.1 },
        { id: 'D6', tool: 22, group: 'groove', what: 'y0', nominal: 17, tol: 0.1 },
        { id: 'D7', tool: 22, group: 'groove', what: 'y1', nominal: 63, tol: 0.1 },
        { id: 'D8', tool: 22, group: 'groove', what: 'depth', nominal: 3.5, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: '  Q240=3\n', put: '  Q240=6\n' }] },
      deep: { from: 'slow', edits: [{ find: 'L Z-3.5 R0 F150', put: 'L Z-3 R0 F150' }] },
      handover: { from: 'deep', edits: [{ find: '  Q218=200\n', put: '  Q218=140\n' }] },
      /* wrong fixes, for the solver tests */
      flush: { from: 'deep', edits: [{ find: '  Q218=200\n', put: '  Q218=145\n' }] },
      faceDown: { from: 'slow', edits: [{ find: 'L Z-3.5 R0 F150', put: 'L Z-3 R0 F150' }, { find: '  Q227=-0.5\n', put: '  Q227=-1\n' }] },
      overfed: { edits: [{ find: 'L X+115 R0 F500', put: 'L X+115 R0 F1500' }] },
      /* "the M8 block is a wasted block": taken out, the face runs dry (cycle 230 has no coolant of its own; M08 is a
         block of its own, 426/430 manual 7.2) and the groove gets coolant from its own M8 */
      dryFace: { edits: [{ find: 'L Z+50 R0 FMAX M3\nM8\n', put: 'L Z+50 R0 FMAX M3\n' }] }
    },
    process: { coolant: true },               // titanium is cut under coolant: a dry cut is judged (COOLANT, layer 4)

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'flush', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'faceDown', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' },
        { kind: 'wrongStop', stage: 'dryFace', expect: 'fail', fault: 'COOLANT' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' }] }
    ],

    text: {
      en: {
        title: 'Coolant manifold plate, titanium',
        blurb: 'Forty titanium plates: face the top, then one serpentine groove with a ball cutter, under coolant all the way.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A medical-device workshop: 40 manifold plates, the groove carries coolant under a lid that is bonded on.',
        material: 'Titanium Ti-6Al-4V, blank 140 × 80 × 20 mm. Titanium is cut under coolant (M8): the program has it.',
        drawing: 'The top faced 0.5 all over with a Ø50 (cycle 230): the cutter runs off both ends of the plate. Then a serpentine groove with a ball Ø6, 3 deep from the faced top (Z-3.5), three runs joined by R10 arcs, from X12 to X128 and Y17 to Y63. The lid is bonded to the faced top: an unfaced strip lets it leak. Groove ±0.1, face 0.5 ±0.05.',
        due: 'The truck leaves when the machine has run 1 hour 20 minutes. Changing a plate takes 15 s, so one plate may take 105 s at most.',
        costs: 'Machine 900 kr an hour. A blank 650 kr: a scrapped part costs its blank and the machine time of its run. A ball Ø6 cutter 310 kr. The customer pays 760 kr a plate.',
        budget: 'One spare cutter (310 kr), 1.3 machine hours (1 170 kr), four scrapped blanks (2 600 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where each cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. For the face: how far past each end of the plate the Ø50 ran (at least 5 mm counts as faced).',
        whyFault: 'Why a facing length is this job\'s fault: in cycle 230 Q218 is the length of the pass from the starting point Q225, not the length of the part. The program starts the Ø50 30 mm before the plate so it enters off the titanium. With Q218=140, the plate\'s length, its centre stops at X110 and its edge at X135: a 5 mm strip at the far end keeps its skin. A legal cycle, a clean run, and a lid that will not seal.',
        chipRule: 'In this job a chip-load warning, or a cut in titanium without coolant, counts as a broken cutter and a scrapped plate. The engine itself only warns about chip load.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the last batch: face with the Ø50, groove with the ball Ø6, coolant on for both.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning, a bright faced top and a clean groove. Nobody has bonded a lid on yet.' },
          u2: { title: 'The fault is found', speaker: 'Assembly at the customer',
            text: ['The lid leaks at one end. Under the lamp a strip at the far end is dull: it was never faced.', 'The plate is 140 long. Read what the facing cycle\'s parameters measure from.'],
            task: 'Make the Ø50 run off both ends of the plate, at least 5 mm past each.',
            debrief: 'Cycle 230\'s `Q218` was 140, the plate\'s length. It is the length from `Q225` (X-30): the face ended at X135. `Q218=200` runs the Ø50 off the far end. `Q218=145` only touches it.' },
          u3: { title: 'Too shallow', speaker: 'Inspection',
            text: ['The plate seals now. The flow test is short: the groove is 2.5 deep under the faced top, the drawing says 3.', 'Someone "corrected" the groove to Z-3, because the drawing says 3 deep.'],
            task: 'Get the groove to 3.5 mm below the blank\'s top (3 below the face) ±0.1, the face still 0.5.',
            debrief: 'The drawing measures the groove from the faced top, Z-0.5. Z-3 is 3 from the blank\'s top. Back to `L Z-3.5`. Facing deeper to make the groove look deeper takes the face out of its tolerance.' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The plate is right. The order is 40 of them and the machine has 1 hour 20 minutes before the truck.', 'Someone set six facing cuts instead of three, to go easy on the titanium. At this pace the last plates miss the truck.'],
            task: 'Bring one plate under 105 s. No chip-load warning.',
            debrief: '`Q240=3`: three cuts cover the 50 mm with a Ø50. Six cuts was the same face twice over.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last plate on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 105 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Kylkanalplatta, titan',
        blurb: 'Fyrtio titanplattor: planfräs ovansidan, sedan ett slingrande spår med kulfräs, med kylvätska hela vägen.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En verkstad för medicinteknik: 40 fördelarplattor, spåret leder kylvätska under ett lock som limmas på.',
        material: 'Titan Ti-6Al-4V, ämne 140 × 80 × 20 mm. Titan bearbetas med kylvätska (M8): programmet har det.',
        drawing: 'Ovansidan planfräst 0,5 överallt med en Ø50 (cykel 230): fräsen går ut över plattans båda ändar. Sedan ett slingrande spår med kulfräs Ø6, 3 djupt från den planfrästa ytan (Z-3.5), tre drag hopkopplade med R10-bågar, från X12 till X128 och Y17 till Y63. Locket limmas mot den planfrästa ytan: en ofräst remsa läcker. Spår ±0,1, planfräsning 0,5 ±0,05.',
        due: 'Lastbilen går när maskinen har gått 1 timme 20 minuter. Ett plattbyte tar 15 s, så en platta får ta högst 105 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 650 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En kulfräs Ø6 310 kr. Kunden betalar 760 kr per platta.',
        budget: 'En reservfräs (310 kr), 1,3 maskintimmar (1 170 kr), fyra kasserade ämnen (2 600 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var varje fräs egg gick, ur motorns verktygsbana och verktygstabellens radie. För planfräsningen: hur långt förbi plattans ändar Ø50 gick (minst 5 mm räknas som planfräst).',
        whyFault: 'Varför en planfräsningslängd är det här jobbets fel: i cykel 230 är Q218 dragets längd från startpunkten Q225, inte detaljens längd. Programmet startar Ø50 30 mm före plattan så att den går in utanför titanet. Med Q218=140, plattans längd, stannar dess centrum på X110 och dess egg på X135: en remsa på 5 mm i bortre änden behåller sitt skinn. En tillåten cykel, en ren körning, och ett lock som inte tätar.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning, eller ett skär i titan utan kylvätska, som en avbruten fräs och en kasserad platta. Motorn själv varnar bara för spånbelastning.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från förra satsen: planfräs med Ø50, spår med kulfräs Ø6, kylvätska på för båda.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning, en blank planfräst yta och ett rent spår. Ingen har limmat på ett lock än.' },
          u2: { title: 'Felet hittas', speaker: 'Monteringen hos kunden',
            text: ['Locket läcker i ena änden. Under lampan är en remsa i bortre änden matt: den blev aldrig planfräst.', 'Plattan är 140 lång. Läs vad planfräscykelns parametrar mäter från.'],
            task: 'Få Ø50 att gå ut över plattans båda ändar, minst 5 mm förbi varje.',
            debrief: 'Cykel 230:s `Q218` var 140, plattans längd. Den är längden från `Q225` (X-30): planfräsningen slutade på X135. `Q218=200` kör Ø50 ut över bortre änden. `Q218=145` bara nuddar den.' },
          u3: { title: 'För grunt', speaker: 'Kontrollen',
            text: ['Plattan tätar nu. Flödestestet når inte upp: spåret är 2,5 djupt under den planfrästa ytan, ritningen säger 3.', 'Någon "rättade" spåret till Z-3, eftersom ritningen säger 3 djupt.'],
            task: 'Få spåret 3,5 mm under ämnets ovansida (3 under planytan) ±0,1, planfräsningen fortfarande 0,5.',
            debrief: 'Ritningen mäter spåret från den planfrästa ytan, Z-0.5. Z-3 är 3 från ämnets ovansida. Tillbaka till `L Z-3.5`. Att planfräsa djupare för att spåret ska se djupare ut tar planfräsningen ur sin tolerans.' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Plattan är rätt. Ordern är 40 stycken och maskinen har 1 timme 20 minuter före lastbilen.', 'Någon satte sex planfräsdrag i stället för tre, för att vara snäll mot titanet. I den takten missar de sista plattorna lastbilen.'],
            task: 'Få en platta under 105 s. Ingen varning för spånbelastning.',
            debrief: '`Q240=3`: tre drag täcker de 50 mm med en Ø50. Sex drag var samma yta två gånger om.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista plattan på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 105 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
