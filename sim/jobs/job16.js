/* ==========================================================================
 * TNC 426 simulator  --  jobs/job16.js
 * Job 16: the 5511 badge, brass: outline, numerals, frame, stars and rivet marks, four tools.
 * Plain data for jobs/jobs.js. Paid.
 *
 * The part is the showcase program examples/showcase/16_5511_SHOWCASE.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with five things planted in it:
 *   layer 2  a DATUM SHIFT Y+1.5 at the top                 outline, numerals and frame 1.5 high; the rivets right,
 *                                                         because the stars' own shifts end in X+0 Y+0   (the fault of this job)
 *   layer 2  the right rivet column at X+136, not X+138     two rivet marks 2 mm in
 *   layer 3  the numerals' pass depth Q1 = -1.8, not -1.5   two passes, 3.6 deep for 3
 *   layer 3  the frame plunge to Z-1.3, not Z-1             the frame 0.3 deep
 *   layer 4  every contour feed halved                       the order misses the ceremony
 * None of them raises an alarm.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const TOP = '; THE 5511 BADGE\n';
  const shift = (y) => ({ find: TOP, put: TOP + 'CYCL DEF 7.0 DATUM SHIFT\nCYCL DEF 7.1 Y' + y + '\n' });

  const job = {
    id: 'job16', n: 16, free: false,
    machine: '426',
    material: 'brass',                     // preset id in sim/materials.js
    tools: [5, 4, 9, 1],                   // ENDMILL_12 outline, ENDMILL_6 numerals, ENDMILL_3 frame and stars, SPOT_DRILL_90 rivet marks
    part: { showcase: '16_5511_SHOWCASE.H' },
    programName: 'JOB16',

    order: { qty: 25, priceKr: 640, windowS: 10800, changeS: 60 },    // 25 badges, 3 h of machine before the ceremony, 60 s to change a blank
    cost: { machineKrPerHour: 1050, blankKr: 140, toolKr: 240 },
    budget: { toolsKr: 240, machineHours: 3.5, scrapParts: 5 },

    drawing: {
      blank: { x: 160, y: 110, z: 15 },
      /* what: an edge of what that tool cut, from the blank's lower left corner; depth = below the blank top */
      dims: [
        { id: 'D1', tool: 4, group: 'numerals', what: 'x0', nominal: 21, tol: 0.05 },
        { id: 'D2', tool: 4, group: 'numerals', what: 'x1', nominal: 133.5, tol: 0.05 },
        { id: 'D3', tool: 4, group: 'numerals', what: 'y0', nominal: 35, tol: 0.05 },
        { id: 'D4', tool: 4, group: 'numerals', what: 'y1', nominal: 81, tol: 0.05 },
        { id: 'D5', tool: 4, group: 'numerals', what: 'depth', nominal: 3, tol: 0.03 },
        { id: 'D6', tool: 9, group: 'frame', what: 'x0', nominal: 11.5, tol: 0.05 },
        { id: 'D7', tool: 9, group: 'frame', what: 'x1', nominal: 148.5, tol: 0.05 },
        { id: 'D8', tool: 9, group: 'frame', what: 'y0', nominal: 11.5, tol: 0.05 },
        { id: 'D9', tool: 9, group: 'frame', what: 'y1', nominal: 98.5, tol: 0.05 },
        { id: 'D10', tool: 9, group: 'frame', what: 'depth', nominal: 1, tol: 0.03 },
        { id: 'D11', tool: 1, group: 'rivets', what: 'x0', nominal: 19, tol: 0.05 },
        { id: 'D12', tool: 1, group: 'rivets', what: 'x1', nominal: 141, tol: 0.05 },
        { id: 'D13', tool: 1, group: 'rivets', what: 'y0', nominal: 19, tol: 0.05 },
        { id: 'D14', tool: 1, group: 'rivets', what: 'y1', nominal: 91, tol: 0.05 },
        { id: 'D15', tool: 1, group: 'rivets', what: 'depth', nominal: 2, tol: 0.03 },
        { id: 'D16', tool: 5, group: 'outline', what: 'depth', nominal: 4, tol: 0.03 }
      ]
    },

    stages: {
      slow: { edits: [{ find: ' F600', put: ' F300', all: true }, { find: ' F500', put: ' F250', all: true }, { find: ' F280', put: ' F140', all: true }] },
      frameDeep: { from: 'slow', edits: [{ find: 'L Z-1 R0 F120', put: 'L Z-1.3 R0 F120' }] },          // the first one is the frame's
      deep: { from: 'frameDeep', edits: [{ find: 'FN 0: Q1 = -1.5', put: 'FN 0: Q1 = -1.8' }] },
      rivets: { from: 'deep', edits: [{ find: 'L X+138 Y+88 R0 FMAX M99', put: 'L X+136 Y+88 R0 FMAX M99' }, { find: 'L X+138 Y+22 R0 FMAX M99', put: 'L X+136 Y+22 R0 FMAX M99' }] },
      handover: { from: 'rivets', edits: [shift('+1.5')] },
      /* wrong fixes, for the solver tests */
      shiftLeft: { from: 'deep', edits: [shift('+1.5')] },
      shiftBack: { from: 'deep', edits: [shift('-1.5')] },
      onePass: { from: 'slow', edits: [{ find: 'FN 0: Q1 = -1.5', put: 'FN 0: Q1 = -1.8' }, { find: 'CALL LBL 1 REP 1', put: 'CALL LBL 1 REP 0' }] },
      overfed: { edits: [{ find: ' F280', put: ' F600', all: true }] },
      fast: { edits: [{ find: ' F600', put: ' F1000', all: true }, { find: ' F500', put: ' F650', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'shiftLeft', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'rivets', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'shiftBack', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'halfFix', stage: 'frameDeep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'onePass', expect: 'fail', fault: 'DEPTH' }] },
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
        title: 'The 5511 badge, brass',
        blurb: 'Four tools, five faults, the tightest drawing yet, and twenty-five badges for a ceremony.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A railway club: 25 brass badges with the number of its old locomotive, 5511, for an anniversary.',
        material: 'Brass, blank 160 × 110 × 15 mm.',
        drawing: 'A badge outline 150 × 100 with R15 corners, 4 deep (Ø12, climb). Numerals 5511 cut 3 deep in two passes with the Ø6: X21 to X133.5, Y35 to Y81. A frame groove with R8 corners, an underline and two stars, 1 deep with the Ø3: frame X11.5 to X148.5, Y11.5 to Y98.5. Four rivet marks spotted 2 deep at X22/X138, Y22/Y88: X19 to X141, Y19 to Y91. Positions ±0.05, depths ±0.03.',
        due: 'The badges are collected when the machine has run 3 hours. Changing a blank takes 60 s, so one badge may take 372 s at most.',
        costs: 'Machine 1 050 kr an hour. A blank 140 kr: a scrapped part costs its blank and the machine time of its run. A Ø3 cutter 240 kr. The customer pays 640 kr a badge.',
        budget: 'One spare Ø3 cutter (240 kr), 3.5 machine hours (3 675 kr), five scrapped blanks (700 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part, tool by tool: where each cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a datum shift that does not reach the end is this job\'s fault: cycle 7 is absolute. The stars are cut with their own shifts, X+40 Y+25 and X+120 Y+25, and the program ends them with X+0 Y+0. So a shift of Y+1.5 left at the top moves everything before the stars, and nothing after them: the rivet marks come out right and make the rest look like the error is somewhere else. No alarm, and not one offset but two parts of the badge that disagree.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø3 cutter and a scrapped badge. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program is the shop\'s showpiece, borrowed for this order and changed by three people since.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. Four tools, a badge that shines. Nobody has measured it.' },
          u2: { title: 'Crooked on the plate', speaker: 'The railway club',
            text: ['The first badge came back: the numbers and the frame sit high against the rivets, and the rivet marks on the right are not where the mounting plate has its holes.', 'Measure tool by tool. What is wrong for one tool and right for another?'],
            task: 'Every edge of numerals, frame and rivet marks inside ±0.05 mm.',
            debrief: 'A `CYCL DEF 7` with `Y+1.5` sat at the top. It moved outline, numerals and frame; the stars\' own shifts end with `X+0 Y+0`, so the rivets were right. Take the two blocks out. Then the rivet column on the right: `X+136`, where the drawing has X138.' },
          u3: { title: 'Too deep, twice', speaker: 'Inspection',
            text: ['Positions are right now. The depth gauge is not: the numerals and the frame are both deeper than the drawing.', 'The numerals are two passes of one subprogram. The frame is one plunge.'],
            task: 'Every depth inside ±0.03 mm, nothing else lost.',
            debrief: 'The pass depth was `Q1 = -1.8`: two passes of 1.8 cut 3.6, the drawing has two of 1.5. And the frame plunged to `Z-1.3`. One pass of 1.8 is not the fix either.' },
          u4: { title: 'The ceremony', speaker: 'The shift lead',
            text: ['The badge is right. Twenty-five of them and 3 hours of machine before they are collected.', 'Somebody halved every contour feed because the brass is for a ceremony. At this pace the last badges are not there.'],
            task: 'Bring one badge under 372 s. No chip-load warning: the Ø3 does not forgive.',
            debrief: 'The feeds are back inside what each cutter takes, and the order fits before the ceremony.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last badge on the table: every dimension of the drawing is measured, tool by tool.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 372 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: '5511-märket, mässing',
        blurb: 'Fyra verktyg, fem fel, den snävaste ritningen hittills och tjugofem märken till en högtid.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En järnvägsförening: 25 märken i mässing med numret på dess gamla lok, 5511, till ett jubileum.',
        material: 'Mässing, ämne 160 × 110 × 15 mm.',
        drawing: 'En märkeskontur 150 × 100 med R15-hörn, 4 djup (Ø12, medfräsning). Siffrorna 5511 frästa 3 djupt i två skär med Ø6: X21 till X133,5, Y35 till Y81. Ett ramspår med R8-hörn, en understrykning och två stjärnor, 1 djupt med Ø3: ramen X11,5 till X148,5, Y11,5 till Y98,5. Fyra nitmärken punktborrade 2 djupt vid X22/X138, Y22/Y88: X19 till X141, Y19 till Y91. Lägen ±0,05, djup ±0,03.',
        due: 'Märkena hämtas när maskinen har gått 3 timmar. Ett ämnesbyte tar 60 s, så ett märke får ta högst 372 s.',
        costs: 'Maskinen 1 050 kr i timmen. Ett ämne 140 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø3-fräs 240 kr. Kunden betalar 640 kr per märke.',
        budget: 'En reservfräs Ø3 (240 kr), 3,5 maskintimmar (3 675 kr), fem kasserade ämnen (700 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen, verktyg för verktyg: var varje fräs egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför en nollpunktsförskjutning som inte når slutet är det här jobbets fel: cykel 7 är absolut. Stjärnorna fräses med egna förskjutningar, X+40 Y+25 och X+120 Y+25, och programmet avslutar dem med X+0 Y+0. En förskjutning Y+1,5 som ligger kvar överst flyttar därför allt före stjärnorna och inget efter dem: nitmärkena blir rätt och får resten att se ut som om felet är någon annanstans. Inget larm, och inte en förskjutning utan två delar av märket som inte stämmer med varandra.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø3-fräs och ett kasserat märke. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet är verkstadens visningsbit, lånat till den här ordern och ändrat av tre personer sedan dess.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Fyra verktyg, ett märke som glänser. Ingen har mätt det.' },
          u2: { title: 'Snett på plåten', speaker: 'Järnvägsföreningen',
            text: ['Första märket kom tillbaka: siffrorna och ramen sitter högt mot nitarna, och nitmärkena till höger är inte där monteringsplåten har sina hål.', 'Mät verktyg för verktyg. Vad är fel för ett verktyg och rätt för ett annat?'],
            task: 'Varje kant på siffror, ram och nitmärken inom ±0,05 mm.',
            debrief: 'En `CYCL DEF 7` med `Y+1.5` låg överst. Den flyttade kontur, siffror och ram; stjärnornas egna förskjutningar slutar med `X+0 Y+0`, så nitarna blev rätt. Ta bort de två blocken. Sedan nitkolumnen till höger: `X+136`, där ritningen har X138.' },
          u3: { title: 'För djupt, två gånger', speaker: 'Kontrollen',
            text: ['Lägena är rätt nu. Djupmåttet är det inte: siffrorna och ramen är båda djupare än ritningen.', 'Siffrorna är två skär med ett underprogram. Ramen är en nedmatning.'],
            task: 'Alla djup inom ±0,03 mm, inget annat tappat.',
            debrief: 'Skärdjupet var `Q1 = -1.8`: två skär på 1,8 gav 3,6, ritningen har två på 1,5. Och ramen matades ner till `Z-1.3`. Ett skär på 1,8 är inte heller lösningen.' },
          u4: { title: 'Högtiden', speaker: 'Skiftledaren',
            text: ['Märket är rätt. Tjugofem stycken och 3 maskintimmar innan de hämtas.', 'Någon halverade alla konturmatningar eftersom mässingen är till en högtid. I den takten blir de sista märkena inte klara.'],
            task: 'Få ett märke under 372 s. Ingen varning för spånbelastning: Ø3 förlåter inte.',
            debrief: 'Matningarna är tillbaka inom det varje fräs tål, och ordern hinner före högtiden.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista märket på bordet: varje mått på ritningen mäts, verktyg för verktyg.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 372 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
