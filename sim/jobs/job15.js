/* ==========================================================================
 * TNC 426 simulator  --  jobs/job15.js
 * Job 15: angle bracket, 7075, on the TNC 430 with the swivel head: a face sloped 30 degrees and two holes square to it.
 * Plain data for jobs/jobs.js. Paid.
 *
 * The part is the showcase program examples/showcase/15_430_SWIVEL.H: that file, unchanged, is the reference program.
 * It runs on the machine '430' of sim/machines.js (the swivel head, its B limits, S max 3000).
 * The program the player is handed is the same file with four things planted in it:
 *   layer 2  the face section tilts B-25, not B-30          the sloped face at the wrong angle   (the fault of this job)
 *   layer 2  the drilling section's datum shift has Y+41    both holes 1 mm off in Y
 *   layer 3  the drilling cycle has Q201=-10, not -12       the holes 2 mm short along their axis
 *   layer 4  the face feed and the drilling feed halved      the order misses the courier
 * None of them raises an alarm: B-25 is inside the head's travel, and the faces it cuts stay in the blank.
 * (B+30, the sign flipped, is not: the control stops on LIMIT SWITCH B+. That is a wrong fix below.)
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const FACE = 'CYCL DEF 19.1 A+0 B-30 C+0\n; ----------';                       // the face section's tilt (the first one)
  const HOLES = 'CYCL DEF 7.2 Y+40\nCYCL DEF 7.3 Z-20\nCYCL DEF 19.0 WORKING PLANE\nCYCL DEF 19.1 A+0 B-30 C+0\nL X-20';   // the drilling section's datum

  const job = {
    id: 'job15', n: 15, free: false,
    machine: '430',
    material: 'aerospace',                 // preset id in sim/materials.js (7075-T6)
    tools: [15, 2],                        // ENDMILL_16 cuts the face, DRILL_8.5 the two holes (sim/engine.js TOOLS)
    part: { showcase: '15_430_SWIVEL.H' },
    programName: 'JOB15',

    order: { qty: 16, priceKr: 780, windowS: 5400, changeS: 45 },     // 16 brackets, 1.5 h of machine before the courier, 45 s to change a part
    cost: { machineKrPerHour: 1400, blankKr: 260, toolKr: 450 },
    budget: { toolsKr: 450, machineHours: 2, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 80, z: 40 },
      /* the face is cut in a plane tilted about Y, so these are the judge's box round what each tool cut, in machine X Y Z:
         the face cutter's reach on the top (x0) and its lowest point; the holes' far edge in X, their edges in Y, their lowest point */
      dims: [
        { id: 'D1', tool: 15, group: 'face', what: 'x0', nominal: 62.56, tol: 0.06 },
        { id: 'D2', tool: 15, group: 'face', what: 'depth', nominal: 21, tol: 0.04 },
        { id: 'D3', tool: 2, group: 'holes', what: 'x1', nominal: 87.93, tol: 0.06 },
        { id: 'D4', tool: 2, group: 'holes', what: 'y0', nominal: 15.75, tol: 0.06 },
        { id: 'D5', tool: 2, group: 'holes', what: 'y1', nominal: 64.25, tol: 0.06 },
        { id: 'D6', tool: 2, group: 'holes', what: 'depth', nominal: 20.39, tol: 0.04 }
      ]
    },

    stages: {
      slow: { edits: [{ find: ' F600', put: ' F300', all: true }, { find: '  Q206=150', put: '  Q206=75' }] },
      deep: { from: 'slow', edits: [{ find: '  Q201=-12', put: '  Q201=-10' }] },
      holesY: { from: 'deep', edits: [{ find: HOLES, put: HOLES.replace('Y+40', 'Y+41') }] },
      handover: { from: 'holesY', edits: [{ find: FACE, put: FACE.replace('B-30', 'B-25') }] },
      /* wrong fixes, for the solver tests */
      planeOnly: { from: 'deep', edits: [{ find: FACE, put: FACE.replace('B-30', 'B-25') }] },
      signFlipped: { from: 'holesY', edits: [{ find: FACE, put: FACE.replace('B-30', 'B+30') }] },
      overDrilled: { from: 'slow', edits: [{ find: '  Q201=-12', put: '  Q201=-14' }] },
      overfed: { edits: [{ find: ' F600', put: ' F1500', all: true }] },
      fast: { edits: [{ find: ' F600', put: ' F1000', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'holesY', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'planeOnly', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'signFlipped', expect: 'fail', fault: 'ERROR' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'overDrilled', expect: 'fail', fault: 'DEPTH' }] },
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
        title: 'Angle bracket, swivel head',
        blurb: 'A face at 30 degrees, two holes square to it, the TNC 430 tilting the plane, and a courier in ninety minutes.',
        role: 'You are the machinist on the TNC 430 with the swivel head. The order is yours from the first blank to the bill.',
        customer: 'An instrument maker: 16 angle brackets in 7075, a sensor bolted square to the sloped face.',
        material: 'Aluminium 7075-T6, blank 100 × 80 × 40 mm.',
        drawing: 'The X+100 end cut away at 30 degrees: a sloped face from the top down to Z-20 at the end, milled with the Ø16 in the plane tilted B-30. Two holes Ø8.5 square to that face, 12 deep along their axis, at Y20 and Y60. Measured in the machine\'s axes: the face cutter\'s reach on the top X62.56 and its lowest point 21; the holes\' far edge X87.93, their edges Y15.75 and Y64.25, their lowest point 20.39. Positions ±0.06, depths ±0.04.',
        due: 'The courier comes when the machine has run 1.5 hours. Changing a part takes 45 s, so one part may take 292 s at most.',
        costs: 'Machine 1 400 kr an hour. A blank 260 kr: a scrapped part costs its blank and the machine time of its run. A Ø16 cutter 450 kr. The customer pays 780 kr a bracket.',
        budget: 'One spare Ø16 cutter (450 kr), 2 machine hours (2 800 kr), four scrapped blanks (1 040 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where each cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius, as a box in the machine\'s X, Y and Z. On a tilted face that box is how the judge reads the part, not a caliper reading along the face.',
        whyFault: 'Why a wrong plane is this job\'s fault: cycle 19 tilts the working plane, and every move after it is read in that plane. A wrong angle that the head can reach runs with no alarm: the cutter does exactly what the program says, on a face that is not the one on the drawing. And the program sets its datum twice, once per tool: a number typed differently in the second one moves only the holes.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø16 cutter and a scrapped bracket. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the same bracket in another size. It was changed for this one and run once on the 430.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The head tilts, the face is cut, two holes go in. Nobody has measured it yet.' },
          u2: { title: 'The sensor does not sit', speaker: 'The instrument maker',
            text: ['The first bracket came back: the sensor rocks on the face, and its bolts do not line up with the holes.', 'Two sections, two tilts, two datum shifts. Compare them line by line.'],
            task: 'Face and holes in position: every edge inside ±0.06 mm.',
            debrief: 'The face section tilted `B-25`: the face came out at 25 degrees. The drawing and the drilling section say `B-30`. Flipping the sign to `B+30` is not a fix: the head has no travel there. Then the holes: their datum shift had `Y+41`, the face\'s has `Y+40`.' },
          u3: { title: 'Short holes', speaker: 'Inspection',
            text: ['Face and positions are right now. The bolts bottom out before they pull the sensor down.', 'The depth of a hole square to a tilted face is a depth along its own axis.'],
            task: 'Every depth inside ±0.04 mm, nothing else lost.',
            debrief: 'The drilling cycle had `Q201=-10`: in the tilted plane that is 10 along the hole\'s axis, 2 short of the 12 on the drawing.' },
          u4: { title: 'The courier', speaker: 'The shift lead',
            text: ['The bracket is right. Sixteen of them and 90 minutes of machine before the courier.', 'Somebody halved the face feed and the drilling feed. At this pace the last brackets stay behind.'],
            task: 'Bring one bracket under 292 s. No chip-load warning: the Ø16 does not forgive.',
            debrief: 'The feeds are back inside what the cutter takes at S2500, and the order fits before the courier.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last bracket on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 292 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Vinkelkonsol, svänghuvud',
        blurb: 'En yta i 30 grader, två hål vinkelräta mot den, TNC 430 som lutar planet, och ett bud om nittio minuter.',
        role: 'Du kör TNC 430 med svänghuvudet. Ordern är din från första ämnet till räkningen.',
        customer: 'En instrumenttillverkare: 16 vinkelkonsoler i 7075, en givare skruvad vinkelrätt mot den lutande ytan.',
        material: 'Aluminium 7075-T6, ämne 100 × 80 × 40 mm.',
        drawing: 'X+100-änden bortfräst i 30 grader: en lutande yta från ovansidan ner till Z-20 vid änden, fräst med Ø16 i planet lutat B-30. Två hål Ø8,5 vinkelräta mot ytan, 12 djupa längs sin axel, vid Y20 och Y60. Mätt i maskinens axlar: planfräsens räckvidd på ovansidan X62,56 och dess lägsta punkt 21; hålens bortre kant X87,93, deras kanter Y15,75 och Y64,25, deras lägsta punkt 20,39. Lägen ±0,06, djup ±0,04.',
        due: 'Budet kommer när maskinen har gått 1,5 timmar. Ett detaljbyte tar 45 s, så en detalj får ta högst 292 s.',
        costs: 'Maskinen 1 400 kr i timmen. Ett ämne 260 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø16-fräs 450 kr. Kunden betalar 780 kr per konsol.',
        budget: 'En reservfräs Ø16 (450 kr), 2 maskintimmar (2 800 kr), fyra kasserade ämnen (1 040 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var varje fräs egg gick, ur motorns verktygsbana och verktygstabellens radie, som en låda i maskinens X, Y och Z. På en lutande yta är den lådan hur domaren läser detaljen, inte ett skjutmått längs ytan.',
        whyFault: 'Varför fel plan är det här jobbets fel: cykel 19 lutar bearbetningsplanet, och varje rörelse efter den läses i det planet. En fel vinkel som huvudet når går utan larm: fräsen gör precis det programmet säger, på en yta som inte är ritningens. Och programmet sätter sin nollpunkt två gånger, en gång per verktyg: ett tal som skrivits annorlunda i den andra flyttar bara hålen.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø16-fräs och en kasserad konsol. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från samma konsol i en annan storlek. Det ändrades för den här och kördes en gång i 430:n.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Huvudet lutar, ytan fräses, två hål borras. Ingen har mätt den än.' },
          u2: { title: 'Givaren sitter inte', speaker: 'Instrumenttillverkaren',
            text: ['Första konsolen kom tillbaka: givaren vickar på ytan, och dess skruvar går inte i linje med hålen.', 'Två avsnitt, två lutningar, två nollpunktsförskjutningar. Jämför dem rad för rad.'],
            task: 'Yta och hål i läge: varje kant inom ±0,06 mm.',
            debrief: 'Planfräsningen lutade `B-25`: ytan blev 25 grader. Ritningen och borravsnittet säger `B-30`. Att vända tecknet till `B+30` är ingen lösning: huvudet har inget slag där. Sedan hålen: deras nollpunktsförskjutning hade `Y+41`, ytans har `Y+40`.' },
          u3: { title: 'Korta hål', speaker: 'Kontrollen',
            text: ['Yta och lägen är rätt nu. Skruvarna bottnar innan de drar ner givaren.', 'Djupet på ett hål vinkelrätt mot en lutande yta är ett djup längs hålets egen axel.'],
            task: 'Alla djup inom ±0,04 mm, inget annat tappat.',
            debrief: 'Borrcykeln hade `Q201=-10`: i det lutade planet är det 10 längs hålets axel, 2 kortare än ritningens 12.' },
          u4: { title: 'Budet', speaker: 'Skiftledaren',
            text: ['Konsolen är rätt. Sexton stycken och 90 maskinminuter innan budet kommer.', 'Någon halverade planmatningen och borrmatningen. I den takten blir de sista konsolerna kvar.'],
            task: 'Få en konsol under 292 s. Ingen varning för spånbelastning: Ø16 förlåter inte.',
            debrief: 'Matningarna är tillbaka inom det fräsen tål vid S2500, och ordern hinner före budet.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista konsolen på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 292 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
