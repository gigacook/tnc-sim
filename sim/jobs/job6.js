/* ==========================================================================
 * TNC 426 simulator  --  jobs/job6.js
 * Job 6: rounded cover plate, aluminium. Plain data for jobs/jobs.js. Paid plan.
 *
 * The part is the showcase program examples/showcase/06_ROUNDED_PLATE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  RR for RL on the outline's APPR LCT: the cutter runs inside the contour   the plate 12 mm smaller each side
 *            (lesson wrong-side)
 *   layer 3  the drilling cycle's surface Q203 = +0 for -0.5: the face cut came later, the cycle still thinks the top
 *            is at 0                                                                     holes 12.0 deep from the top for 12.5
 *   layer 4  the outline in 2 mm steps (Q1 - 2, REP 3) for 4 mm steps (Q1 - 4, REP 1)    four passes for two: the order is late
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
    id: 'job6', n: 6, free: false,
    machine: '426',
    material: 'aluminium',
    tools: [6, 5, 2],                        // FACEMILL_50, ENDMILL_12, DRILL_8.5
    part: { showcase: '06_ROUNDED_PLATE.H' },
    programName: 'JOB6',

    order: { qty: 30, priceKr: 210, windowS: 7200, changeS: 60 },     // 30 lids, 2 h of machine, 60 s a change: 180 s a part
    cost: { machineKrPerHour: 900, blankKr: 85, toolKr: 520 },
    budget: { toolsKr: 520, machineHours: 2.5, scrapParts: 4 },

    drawing: {
      blank: { x: 120, y: 80, z: 20 },
      /* the plate's edges are read with a caliper from the middle of the plate out to the outline's groove, 4 below the
         top, counting only the end mill; the holes' centres across each hole, counting only the drill */
      dims: [
        { id: 'D1', group: 'outline', tool: 5, what: 'wall', at: [60, 40], dir: '-x', z: -4, nominal: 6, tol: 0.1 },
        { id: 'D2', group: 'outline', tool: 5, what: 'wall', at: [60, 40], dir: '+x', z: -4, nominal: 114, tol: 0.1 },
        { id: 'D3', group: 'outline', tool: 5, what: 'wall', at: [60, 40], dir: '-y', z: -4, nominal: 6, tol: 0.1 },
        { id: 'D4', group: 'outline', tool: 5, what: 'wall', at: [60, 40], dir: '+y', z: -4, nominal: 74, tol: 0.1 },
        { id: 'D5', group: 'holes', tool: 2, what: 'cx', at: [26, 26], z: -6, nominal: 26, tol: 0.1 },
        { id: 'D6', group: 'holes', tool: 2, what: 'cy', at: [26, 26], z: -6, nominal: 26, tol: 0.1 },
        { id: 'D7', group: 'holes', tool: 2, what: 'cx', at: [94, 54], z: -6, nominal: 94, tol: 0.1 },
        { id: 'D8', group: 'holes', tool: 2, what: 'cy', at: [94, 54], z: -6, nominal: 54, tol: 0.1 },
        { id: 'D9', group: 'face', tool: 6, what: 'floor', at: [60, 40], nominal: 0.5, tol: 0.05 },
        { id: 'D10', group: 'outline', tool: 5, what: 'floor', at: [60, 2], nominal: 8.5, tol: 0.1 },
        { id: 'D11', group: 'holes', tool: 2, what: 'floor', at: [26, 26], nominal: 12.5, tol: 0.2 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'FN 2: Q1 = +Q1 - +4', put: 'FN 2: Q1 = +Q1 - +2' }, { find: 'CALL LBL 1 REP 1', put: 'CALL LBL 1 REP 3' }] },
      deep: { from: 'slow', edits: [{ find: '  Q203=-0.5\n', put: '  Q203=+0\n' }] },
      handover: { from: 'deep', edits: [{ find: 'R4 RL F600', put: 'R4 RR F600' }] },
      /* wrong fixes and other fixes, for the solver tests */
      noComp: { from: 'deep', edits: [{ find: 'R4 RL F600', put: 'R4 R0 F600' }] },
      deeperHoles: { from: 'slow', edits: [{ find: '  Q203=-0.5\n', put: '  Q203=+0\n' }, { find: '  Q201=-12\n', put: '  Q201=-12.5\n' }] },
      halfHoles: { from: 'slow', edits: [{ find: '  Q203=-0.5\n', put: '  Q203=-1\n' }] },
      rushed: { edits: [{ find: ' F600', put: ' F2400', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: 'wrong-side', solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'noComp', expect: 'fail', fault: 'SIZE' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'other', stage: 'deeperHoles', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'halfHoles', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'rushed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Cover plate, aluminium',
        blurb: 'Thirty rounded lids, faced, profiled and drilled, from a program that was "made safe", for an electronics box.',
        role: 'You run the TNC 426. Thirty lids, from the first blank to the bill.',
        customer: 'A control-box maker: 30 lids with rounded corners and four screw holes.',
        material: 'Aluminium 6061, blank 120 × 80 × 20 mm.',
        drawing: 'Top faced 0.5. The lid\'s outline 108 × 68 with R12 corners, its edge milled 8 deep below the face, 6 in from the blank\'s edge. Four holes Ø8.5 at X26/94 Y26/54, 12 deep below the face. Edges and holes ±0.1, face ±0.05, depths ±0.1 and ±0.2.',
        tools: 'T6 FACEMILL_50 faces the top, T5 ENDMILL_12 mills the outline (APPR LCT with RL, climb milling), T2 DRILL_8.5 drills the four holes (Cycle 200).',
        drawingAlt: 'Drawing of the cover plate: the blank, the rounded outline inside it and four holes near its corners, measured from the lower left corner.',
        due: 'The boxes ship after 2 hours of machine. Changing a blank takes 60 s, so one lid may take 180 s at most.',
        costs: 'Machine 900 kr an hour. A blank 85 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 520 kr. The customer pays 210 kr a lid.',
        budget: 'One spare cutter (520 kr), 2.5 machine hours (2 250 kr), four scrapped blanks (340 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: a caliper from the middle of the lid out to its milled edge, across each hole for its centre, and the floors, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why compensation on the wrong side is this job\'s fault: with RL or RR the program is the drawing\'s contour and the control puts the cutter beside it. Which side is one letter. RR on an outside contour run clockwise puts the cutter on the inside: the same moves, no alarm, and a lid a cutter\'s diameter smaller all round.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø12 cutter and a scrapped lid. The engine itself only warns.',
        groups: { outline: 'Outline', holes: 'Holes', face: 'Face' },
        dims: { D1: 'left edge', D2: 'right edge', D3: 'front edge', D4: 'back edge', D5: 'hole 1, centre X', D6: 'hole 1, centre Y', D7: 'hole 3, centre X', D8: 'hole 3, centre Y', D9: 'faced top', D10: 'depth of the edge', D11: 'hole depth' },
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program is last year\'s. Somebody "made it safe" after a broken cutter: smaller steps, and a letter changed on the outline.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning: a faced lid, a rounded edge, four holes. Nobody has measured it yet.' },
          u2: { title: 'The fault is found', speaker: 'The box maker',
            text: ['The first lid drops into the box with room all round, and the screw holes in the box are outside the lid\'s edge.', 'Measure the lid before you touch the program: is it in the wrong place, or the wrong size?'],
            task: 'Get every edge of the lid inside ±0.1 mm.',
            debrief: 'The outline\'s approach said `RR`: the cutter ran inside the contour, so every edge moved in by the cutter\'s diameter, 12 mm, and the departure arc on the wrong side bit 8 mm further into the left edge. Clockwise round an outside contour, the material is on the right and the cutter must be on the left: `RL`.' },
          u3: { title: 'Holes too shallow', speaker: 'Inspection',
            text: ['The lid fits. The screws bottom out: each hole is half a millimetre short.', 'The drawing measures the holes from the faced top.'],
            task: 'Get the holes to 12.5 below the blank\'s top ±0.2.',
            debrief: 'The drilling cycle had `Q203=+0`: the surface before facing. The face cut took 0.5 off, so the holes were 0.5 short of the drawing, measured from the face. `Q203=-0.5`, the real surface, puts them right.' },
          u4: { title: 'The boxes ship', speaker: 'The shift lead',
            text: ['The lid is right. Thirty of them, and the boxes ship after 2 hours of machine.', 'The outline is cut in 2 mm steps: four passes round the lid where two would do.'],
            task: 'Bring one lid under 180 s. No chip-load warning: a broken Ø12 is the price of the order.',
            debrief: 'Two passes of 4 mm for a Ø12 in aluminium is light work. The cutter that broke last year broke on something else.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last lid on the table: the edges, the holes, the face and every depth are measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 180 s.',
            debrief: 'The lids are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Täckplåt, aluminium',
        blurb: 'Trettio rundade lock, planfrästa, konturfrästa och borrade, från ett program som "gjorts säkert", till en elektroniklåda.',
        role: 'Du kör TNC 426. Trettio lock, från första ämnet till räkningen.',
        customer: 'En tillverkare av styrlådor: 30 lock med rundade hörn och fyra skruvhål.',
        material: 'Aluminium 6061, ämne 120 × 80 × 20 mm.',
        drawing: 'Ovansidan planfräst 0,5. Lockets kontur 108 × 68 med R12 i hörnen, kanten fräst 8 djupt under planytan, 6 in från ämnets kant. Fyra hål Ø8,5 på X26/94 Y26/54, 12 djupa under planytan. Kanter och hål ±0,1, planytan ±0,05, djup ±0,1 och ±0,2.',
        tools: 'T6 FACEMILL_50 planfräser ovansidan, T5 ENDMILL_12 fräser konturen (APPR LCT med RL, medfräsning), T2 DRILL_8.5 borrar de fyra hålen (cykel 200).',
        drawingAlt: 'Ritning av täckplåten: ämnet, den rundade konturen innanför och fyra hål nära hörnen, mätta från nedre vänstra hörnet.',
        due: 'Lådorna skickas efter 2 maskintimmar. Ett ämnesbyte tar 60 s, så ett lock får ta högst 180 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 85 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 520 kr. Kunden betalar 210 kr per lock.',
        budget: 'En reservfräs (520 kr), 2,5 maskintimmar (2 250 kr), fyra kasserade ämnen (340 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: ett skjutmått från lockets mitt ut till den frästa kanten, tvärs över varje hål för dess centrum, och bottnarna, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför kompensering på fel sida är det här jobbets fel: med RL eller RR är programmet ritningens kontur och styrningen lägger fräsen bredvid. Vilken sida är en bokstav. RR på en utvändig kontur medurs lägger fräsen på insidan: samma rörelser, inget larm, och ett lock en fräsdiameter mindre runt om.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och ett kasserat lock. Motorn själv bara varnar.',
        groups: { outline: 'Kontur', holes: 'Hål', face: 'Planyta' },
        dims: { D1: 'vänster kant', D2: 'höger kant', D3: 'främre kant', D4: 'bakre kant', D5: 'hål 1, centrum X', D6: 'hål 1, centrum Y', D7: 'hål 3, centrum X', D8: 'hål 3, centrum Y', D9: 'planfräst ovansida', D10: 'kantens djup', D11: 'håldjup' },
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet är från i fjol. Någon "gjorde det säkert" efter en avbruten fräs: mindre steg, och en bokstav ändrad på konturen.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning: ett planfräst lock, en rundad kant, fyra hål. Ingen har mätt det än.' },
          u2: { title: 'Felet hittas', speaker: 'Lådtillverkaren',
            text: ['Första locket ramlar ner i lådan med glipa runt om, och lådans skruvhål ligger utanför lockets kant.', 'Mät locket innan du rör programmet: sitter det på fel ställe, eller har det fel storlek?'],
            task: 'Få alla lockets kanter inom ±0,1 mm.',
            debrief: 'Konturens framkörning sa `RR`: fräsen gick på insidan av konturen, så varje kant flyttade in en fräsdiameter, 12 mm, och frånkörningens båge på fel sida bet 8 mm till i vänsterkanten. Medurs runt en utvändig kontur ligger materialet till höger och fräsen ska vara till vänster: `RL`.' },
          u3: { title: 'För grunda hål', speaker: 'Kontrollen',
            text: ['Locket passar. Skruvarna bottnar: varje hål är en halv millimeter för kort.', 'Ritningen mäter hålen från den planfrästa ytan.'],
            task: 'Få hålen till 12,5 under ämnets ovansida ±0,2.',
            debrief: 'Borrcykeln hade `Q203=+0`: ytan före planfräsningen. Planfräsningen tog 0,5, så hålen blev 0,5 för korta mätt från planytan. `Q203=-0.5`, den verkliga ytan, gör dem rätt.' },
          u4: { title: 'Lådorna skickas', speaker: 'Skiftledaren',
            text: ['Locket är rätt. Trettio stycken, och lådorna skickas efter 2 maskintimmar.', 'Konturen fräses i steg om 2 mm: fyra varv runt locket där två räcker.'],
            task: 'Få ett lock under 180 s. Ingen varning för spånbelastning: en avbruten Ø12 är priset för ordern.',
            debrief: 'Två varv på 4 mm för en Ø12 i aluminium är lätt arbete. Fräsen som gick av i fjol gick av på något annat.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista locket på bordet: kanterna, hålen, planytan och varje djup mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 180 s.',
            debrief: 'Locken är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
