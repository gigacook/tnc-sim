/* ==========================================================================
 * TNC 426 simulator  --  jobs/job14.js
 * Job 14: cover plate, mild steel, seven tools: face, rough and finish a pocket, spot, drill, tap M10, break the edge.
 * Plain data for jobs/jobs.js. Paid (the tool changer is paid).
 *
 * The part is the showcase program examples/showcase/14_MULTI_TOOL.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with five things planted in it:
 *   layer 2  the tapping block calls TOOL CALL 2, not 3       the drill runs the tapping cycle: no thread   (the fault of this job)
 *   layer 2  the finishing cycle 212 has Q216=+61, not +60     the finished pocket 1 mm right of the rough one
 *   layer 3  the drilling cycle has Q201=-18 changed to -15    the tap drill 3 mm short
 *   layer 3  the face mill goes to Z-0.3, not Z-0.5            the face 0.2 high
 *   layer 4  face, rough and finish feeds halved               the order misses the shipment
 * None of them raises an alarm. The TNC 426 tool table has no tool type: the control does not know T2 is a drill,
 * it runs cycle 207 with whatever tool is in the spindle.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job14', n: 14, free: false,
    machine: '426',
    material: 'steel',                     // preset id in sim/materials.js
    /* the program's own seven (sim/engine.js TOOLS): FACEMILL_50, ENDMILL_12, ENDMILL_6, SPOT_DRILL_90, DRILL_8.5, TAP_M10, CHAMFER_45 */
    tools: [6, 5, 4, 1, 2, 3, 8],
    part: { showcase: '14_MULTI_TOOL.H' },
    programName: 'JOB14',

    order: { qty: 30, priceKr: 520, windowS: 10800, changeS: 60 },    // 30 covers, 3 h of machine before the shipment, 60 s to change a part
    cost: { machineKrPerHour: 1050, blankKr: 150, toolKr: 380 },
    budget: { toolsKr: 380, machineHours: 3.25, scrapParts: 5 },

    drawing: {
      blank: { x: 120, y: 80, z: 25 },
      /* what: an edge of what that tool cut, from the blank's lower left corner; depth = below the blank top */
      dims: [
        { id: 'D1', tool: 4, group: 'pocket', what: 'x0', nominal: 24, tol: 0.08 },
        { id: 'D2', tool: 4, group: 'pocket', what: 'x1', nominal: 96, tol: 0.08 },
        { id: 'D3', tool: 4, group: 'pocket', what: 'y0', nominal: 19, tol: 0.08 },
        { id: 'D4', tool: 4, group: 'pocket', what: 'y1', nominal: 61, tol: 0.08 },
        { id: 'D5', tool: 4, group: 'pocket', what: 'depth', nominal: 8.5, tol: 0.05 },
        { id: 'D6', tool: 2, group: 'holes', what: 'x0', nominal: 7.75, tol: 0.08 },
        { id: 'D7', tool: 2, group: 'holes', what: 'x1', nominal: 112.25, tol: 0.08 },
        { id: 'D8', tool: 2, group: 'holes', what: 'y0', nominal: 7.75, tol: 0.08 },
        { id: 'D9', tool: 2, group: 'holes', what: 'y1', nominal: 72.25, tol: 0.08 },
        { id: 'D10', tool: 2, group: 'holes', what: 'depth', nominal: 18.5, tol: 0.05 },
        { id: 'D11', tool: 3, group: 'threads', what: 'x0', nominal: 7, tol: 0.08 },
        { id: 'D12', tool: 3, group: 'threads', what: 'x1', nominal: 113, tol: 0.08 },
        { id: 'D13', tool: 3, group: 'threads', what: 'y0', nominal: 7, tol: 0.08 },
        { id: 'D14', tool: 3, group: 'threads', what: 'y1', nominal: 73, tol: 0.08 },
        { id: 'D15', tool: 3, group: 'threads', what: 'depth', nominal: 14.5, tol: 0.05 },
        { id: 'D16', tool: 1, group: 'spots', what: 'depth', nominal: 3, tol: 0.05 },
        { id: 'D17', tool: 6, group: 'face', what: 'depth', nominal: 0.5, tol: 0.05 },
        { id: 'D18', tool: 8, group: 'edge', what: 'depth', nominal: 1.5, tol: 0.05 }
      ]
    },

    stages: {
      slow: { edits: [{ find: ' F900', put: ' F450', all: true }, { find: 'F800 DR+', put: 'F400 DR+' }, { find: '  Q207=500', put: '  Q207=250' }] },
      faceHigh: { from: 'slow', edits: [{ find: 'L Z-0.5 R0 FMAX', put: 'L Z-0.3 R0 FMAX' }] },
      deep: { from: 'faceHigh', edits: [{ find: '  Q201=-18', put: '  Q201=-15' }] },
      pocketRight: { from: 'deep', edits: [{ find: '  Q216=+60', put: '  Q216=+61' }] },
      handover: { from: 'pocketRight', edits: [{ find: 'TOOL CALL 3 Z S300', put: 'TOOL CALL 2 Z S300' }] },
      /* wrong fixes, for the solver tests */
      tapOnly: { from: 'deep', edits: [{ find: 'TOOL CALL 3 Z S300', put: 'TOOL CALL 2 Z S300' }] },
      toolNotHere: { from: 'deep', edits: [{ find: 'TOOL CALL 3 Z S300', put: 'TOOL CALL 7 Z S300' }] },
      overDrilled: { from: 'slow', edits: [{ find: '  Q201=-18', put: '  Q201=-21' }] },
      overfed: { edits: [{ find: 'F800 DR+', put: 'F1200 DR+' }] },
      fast: { edits: [{ find: ' F900', put: ' F1500', all: true }, { find: 'F800 DR+', put: 'F1100 DR+' }, { find: '  Q207=500', put: '  Q207=650' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: 'wrong-tool', solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'NOT_CUT' },
        { kind: 'halfFix', stage: 'pocketRight', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'tapOnly', expect: 'fail', fault: 'NOT_CUT' },
        { kind: 'wrongStop', stage: 'toolNotHere', expect: 'fail', fault: 'ERROR' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'halfFix', stage: 'faceHigh', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'overDrilled', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'fast', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'NOT_CUT' }] }
    ],

    text: {
      en: {
        title: 'Cover plate, seven tools',
        blurb: 'Face, pocket, four tapped holes and a broken edge: seven tool changes, thirty covers, three hours.',
        role: 'You are the machinist on the TNC 426 with the tool changer. The order is yours from the first blank to the bill.',
        customer: 'A gearbox shop: 30 cover plates in mild steel, a pocket for the seal and four M10 holes for the bolts.',
        material: 'Mild steel, blank 120 × 80 × 25 mm.',
        drawing: 'Faced 0.5. A pocket 72 × 42 at X60 Y40, 8 deep under the faced top (8.5 under the blank): X24 to X96, Y19 to Y61. Four holes Ø8.5 at X12/X108, Y12/Y68, 18.5 deep, spotted 3 deep, tapped M10 × 1.5 14.5 deep. Edge broken 1.5. Positions ±0.08, depths ±0.05.',
        due: 'The shipment leaves when the machine has run 3 hours. Changing a part takes 60 s, so one part may take 300 s at most.',
        costs: 'Machine 1 050 kr an hour. A blank 150 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 380 kr. The customer pays 520 kr a cover.',
        budget: 'One spare Ø12 cutter (380 kr), 3.25 machine hours (3 412.50 kr), five scrapped blanks (750 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part, tool by tool: where each cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. A tool that never cut leaves its dimensions empty.',
        whyFault: 'Why the wrong tool in a tool change is this job\'s fault: a program with seven tools has seven TOOL CALLs, and one wrong digit puts the wrong tool in the spindle. If that number is not in the table the control stops. If it is, the TNC 426 runs the cycle with it: its tool table holds length and radius, not what kind of tool it is. A drill runs a tapping cycle with no complaint, and the holes come out with no thread.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø12 cutter and a scrapped cover. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the planning office, written for this cover. Seven tools, all in the magazine.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning, seven tool changes, a cover that looks finished. Nobody has screwed a bolt into it.' },
          u2: { title: 'No thread', speaker: 'The gearbox shop\'s fitter',
            text: ['The first cover came back: an M10 bolt drops into every hole and turns freely. And the seal does not sit square in its pocket.', 'Measure tool by tool: which tool cut what, and where?'],
            task: 'Every hole and the pocket in position, every thread cut.',
            debrief: 'The tapping cycle ran with `TOOL CALL 2`, the drill. T3, the tap, never left the magazine. With `TOOL CALL 3` the threads are there. Then the pocket: the finishing cycle 212 had `Q216=+61`, so the finished pocket sat 1 mm right of the rough one. The centre is X60.' },
          u3: { title: 'Two depths', speaker: 'Inspection',
            text: ['Positions and threads are right now. The depth gauge is not: two depths are off, one under the bolts and one on top of the part.', 'A tap needs a hole deeper than its thread.'],
            task: 'Every depth inside ±0.05 mm, nothing else lost.',
            debrief: 'The drilling cycle had `Q201=-15`: the tap drill 3 mm short of the 18.5 the drawing gives. And the face mill went to `Z-0.3`, leaving the top 0.2 high.' },
          u4: { title: 'The shipment', speaker: 'The shift lead',
            text: ['The cover is right. Thirty of them and 3 hours of machine before the shipment.', 'Somebody halved the feeds of the face mill and both pocket tools. At this pace the last covers stay behind.'],
            task: 'Bring one cover under 300 s. No chip-load warning: the Ø12 roughing the pocket does not forgive.',
            debrief: 'The feeds are back inside what each cutter takes, and the order fits before the shipment.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last cover on the table: every dimension of the drawing is measured, tool by tool.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 300 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Lockplatta, sju verktyg',
        blurb: 'Planfräsning, ficka, fyra gängade hål och en bruten kant: sju verktygsbyten, trettio lock, tre timmar.',
        role: 'Du kör TNC 426 med verktygsväxlaren. Ordern är din från första ämnet till räkningen.',
        customer: 'En växellådsverkstad: 30 lockplattor i konstruktionsstål, en ficka för tätningen och fyra M10-hål för skruvarna.',
        material: 'Konstruktionsstål, ämne 120 × 80 × 25 mm.',
        drawing: 'Planfräst 0,5. En ficka 72 × 42 vid X60 Y40, 8 djup under den planade ytan (8,5 under ämnet): X24 till X96, Y19 till Y61. Fyra hål Ø8,5 vid X12/X108, Y12/Y68, 18,5 djupa, punktborrade 3 djupt, gängade M10 × 1,5 14,5 djupt. Kanten bruten 1,5. Lägen ±0,08, djup ±0,05.',
        due: 'Leveransen går när maskinen har gått 3 timmar. Ett detaljbyte tar 60 s, så en detalj får ta högst 300 s.',
        costs: 'Maskinen 1 050 kr i timmen. Ett ämne 150 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 380 kr. Kunden betalar 520 kr per lock.',
        budget: 'En reservfräs Ø12 (380 kr), 3,25 maskintimmar (3 412,50 kr), fem kasserade ämnen (750 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen, verktyg för verktyg: var varje fräs egg gick, ur motorns verktygsbana och verktygstabellens radie. Ett verktyg som aldrig skar lämnar sina mått tomma.',
        whyFault: 'Varför fel verktyg i ett verktygsbyte är det här jobbets fel: ett program med sju verktyg har sju TOOL CALL, och en fel siffra sätter fel verktyg i spindeln. Finns numret inte i tabellen stannar styrningen. Finns det, kör TNC 426 cykeln med det: verktygstabellen har längd och radie, inte vilken sorts verktyg det är. En borr kör en gängcykel utan att klaga, och hålen blir utan gänga.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och ett kasserat lock. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från planeringen, skrivet för det här locket. Sju verktyg, alla i magasinet.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning, sju verktygsbyten, ett lock som ser färdigt ut. Ingen har skruvat i en skruv.' },
          u2: { title: 'Ingen gänga', speaker: 'Växellådsverkstadens montör',
            text: ['Första locket kom tillbaka: en M10-skruv faller ner i varje hål och snurrar fritt. Och tätningen sitter inte rakt i sin ficka.', 'Mät verktyg för verktyg: vilket verktyg skar vad, och var?'],
            task: 'Varje hål och fickan i läge, varje gänga skuren.',
            debrief: 'Gängcykeln kördes med `TOOL CALL 2`, borren. T3, gängtappen, lämnade aldrig magasinet. Med `TOOL CALL 3` finns gängorna. Sedan fickan: finbearbetningscykeln 212 hade `Q216=+61`, så den färdiga fickan satt 1 mm till höger om den grova. Centrum är X60.' },
          u3: { title: 'Två djup', speaker: 'Kontrollen',
            text: ['Lägen och gängor är rätt nu. Djupmåttet är det inte: två djup är fel, ett under skruvarna och ett på detaljens ovansida.', 'En gängtapp behöver ett hål som är djupare än gängan.'],
            task: 'Alla djup inom ±0,05 mm, inget annat tappat.',
            debrief: 'Borrcykeln hade `Q201=-15`: gängborrhålet 3 mm kortare än ritningens 18,5. Och planfräsen gick till `Z-0.3`, så ovansidan blev 0,2 för hög.' },
          u4: { title: 'Leveransen', speaker: 'Skiftledaren',
            text: ['Locket är rätt. Trettio stycken och 3 maskintimmar innan leveransen går.', 'Någon halverade matningarna för planfräsen och båda fickverktygen. I den takten blir de sista locken kvar.'],
            task: 'Få ett lock under 300 s. Ingen varning för spånbelastning: Ø12 som grovfräser fickan förlåter inte.',
            debrief: 'Matningarna är tillbaka inom det varje fräs tål, och ordern hinner före leveransen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista locket på bordet: varje mått på ritningen mäts, verktyg för verktyg.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 300 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
