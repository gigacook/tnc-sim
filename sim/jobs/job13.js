/* ==========================================================================
 * TNC 426 simulator  --  jobs/job13.js
 * Job 13: stepped boss, stainless, three passes round one square: RR outside, R0 on the line, RL inside.
 * Plain data for jobs/jobs.js. Paid.
 *
 * The part is the showcase program examples/showcase/13_RADIUS_COMP.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with four things planted in it:
 *   layer 2  the outside pass starts with RL, not RR        the cutter rides inside the line     (the fault of this job)
 *   layer 2  TOOL CALL 4 Z S3000 DR+0.5                     a radius oversize left from roughing; hidden behind the first
 *   layer 3  the R0 pass goes to Z-7, not Z-4               the middle step 1 deeper than the outside
 *   layer 4  the contour feeds halved (F250, plunges F75)   the order misses the van
 * None of them raises an alarm: RL and RR are both legal on this contour, and DR is a value the control simply adds.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const job = {
    id: 'job13', n: 13, free: false,
    machine: '426',
    material: 'stainless',                 // preset id in sim/materials.js
    tools: [4],                            // ENDMILL_6, R3, cuts all three passes (sim/engine.js TOOLS)
    part: { showcase: '13_RADIUS_COMP.H' },
    programName: 'JOB13',

    order: { qty: 60, priceKr: 210, windowS: 7200, changeS: 25 },     // 60 parts, 2 h of machine before the van, 25 s to change a part
    cost: { machineKrPerHour: 950, blankKr: 85, toolKr: 180 },
    budget: { toolsKr: 180, machineHours: 2, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 20 },
      /* the outside pass: the square X30..X70 Y30..Y70, the cutter riding outside it, 6 deep. Its groove's outer edges. */
      dims: [
        { id: 'D1', tool: 4, group: 'outside', what: 'x0', nominal: 24, tol: 0.1 },
        { id: 'D2', tool: 4, group: 'outside', what: 'x1', nominal: 76, tol: 0.1 },
        { id: 'D3', tool: 4, group: 'outside', what: 'y0', nominal: 24, tol: 0.1 },
        { id: 'D4', tool: 4, group: 'outside', what: 'y1', nominal: 76, tol: 0.1 },
        { id: 'D5', tool: 4, group: 'outside', what: 'depth', nominal: 6, tol: 0.05 }
      ]
    },

    stages: {
      slow: { edits: [{ find: ' F500', put: ' F250', all: true }, { find: ' F150', put: ' F75', all: true }] },
      deep: { from: 'slow', edits: [{ find: 'L Z-4 R0 F75', put: 'L Z-7 R0 F75' }] },
      oversize: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000', put: 'TOOL CALL 4 Z S3000 DR+0.5' }] },
      handover: { from: 'oversize', edits: [{ find: 'L X+50 Y+30 RR F250', put: 'L X+50 Y+30 RL F250' }] },
      /* wrong fixes, for the solver tests */
      outsideR0: { from: 'oversize', edits: [{ find: 'L X+50 Y+30 RR F250', put: 'L X+50 Y+30 R0 F250' }] },
      deeperOutside: { from: 'deep', edits: [{ find: 'L Z-6 R0 F75', put: 'L Z-7 R0 F75' }] },
      middleAt6: { from: 'slow', edits: [{ find: 'L Z-4 R0 F75', put: 'L Z-6 R0 F75' }] },
      overfed: { edits: [{ find: ' F500', put: ' F900', all: true }] },
      fast: { edits: [{ find: ' F500', put: ' F650', all: true }, { find: ' F150', put: ' F200', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: 'wrong-side', solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'halfFix', stage: 'oversize', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'outsideR0', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'other', stage: 'middleAt6', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'deeperOutside', expect: 'fail', fault: 'DEPTH' }] },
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
        title: 'Stepped boss, stainless',
        blurb: 'One square, three passes round it, three compensations, and a van in two hours.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A valve maker: 60 stepped bosses in stainless, the outside step a sliding fit in a square socket.',
        material: 'Stainless 304, blank 100 × 100 × 20 mm.',
        drawing: 'A square X30 to X70, Y30 to Y70, milled three times with the Ø6: outside it 6 deep (RR), on the line 4 deep (R0), inside it 2 deep (RL). Measured: the outside groove\'s outer edges X24 to X76, Y24 to Y76, and the deepest point, 6. Positions ±0.1, depth ±0.05.',
        due: 'The van leaves when the machine has run 2 hours. Changing a part takes 25 s, so one part may take 95 s at most.',
        costs: 'Machine 950 kr an hour. A blank 85 kr: a scrapped part costs its blank and the machine time of its run. A Ø6 cutter 180 kr. The customer pays 210 kr a part.',
        budget: 'One spare cutter (180 kr), 2 machine hours (1 900 kr), four scrapped blanks (340 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why the wrong compensation side is this job\'s fault: RL and RR do not mean inside and outside, they mean left and right of the direction of travel. This contour runs anticlockwise, so RR rides outside the line and RL inside it. Both are legal, both run with no alarm, and the part comes out two radii off on every edge. A DR left in the TOOL CALL is the same kind of quiet: the control adds it to the radius and says nothing.',
        chipRule: 'In this job a chip-load warning counts as a snapped Ø6 cutter and a scrapped part. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from a training piece and was used for a test part last week. It runs.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. Three steps round a square, the way the drawing has them. Nobody has measured them.' },
          u2: { title: 'It does not fit', speaker: 'The valve maker\'s fitter',
            text: ['The first boss came back: the outside step falls through the socket. It is millimetres small, not hundredths.', 'Two things in this program change the size of a contour. Look for both.'],
            task: 'Get the outside step\'s edges inside ±0.1 mm.',
            debrief: 'The outside pass started with `RL`: on an anticlockwise contour that is inside the line. With `RR` it rides outside. Then the boss was 1 mm too big across: `DR+0.5` in the TOOL CALL, left from a roughing pass. Take it out.' },
          u3: { title: 'The wrong step', speaker: 'Inspection',
            text: ['The size is right now. The depth gauge finds a step deeper than the drawing\'s deepest.', 'Three passes, three depths. The comments say which is which.'],
            task: 'Get the deepest point to 6 mm ±0.05 without losing the size.',
            debrief: 'The R0 pass on the line went to `Z-7`, under the outside step. The comment says Z-4.' },
          u4: { title: 'The van', speaker: 'The shift lead',
            text: ['The part is right. Sixty of them, and 2 hours of machine before the van.', 'Somebody halved the feeds for the stainless. At this pace the last parts stay behind.'],
            task: 'Bring one part under 95 s. No chip-load warning: the Ø6 does not forgive.',
            debrief: 'The feeds are back inside what the Ø6 takes at S3000, and the order fits before the van.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last part on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 95 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Stegad tapp, rostfritt',
        blurb: 'En kvadrat, tre varv runt den, tre kompenseringar och en skåpbil om två timmar.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En ventiltillverkare: 60 stegade tappar i rostfritt, det yttre steget en glidpassning i ett fyrkantigt säte.',
        material: 'Rostfritt 304, ämne 100 × 100 × 20 mm.',
        drawing: 'En kvadrat X30 till X70, Y30 till Y70, fräst tre gånger med Ø6: utanför den 6 djupt (RR), på linjen 4 djupt (R0), innanför den 2 djupt (RL). Mätt: det yttre spårets ytterkanter X24 till X76, Y24 till Y76, och djupaste punkten, 6. Lägen ±0,1, djup ±0,05.',
        due: 'Skåpbilen går när maskinen har gått 2 timmar. Ett detaljbyte tar 25 s, så en detalj får ta högst 95 s.',
        costs: 'Maskinen 950 kr i timmen. Ett ämne 85 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø6-fräs 180 kr. Kunden betalar 210 kr per detalj.',
        budget: 'En reservfräs (180 kr), 2 maskintimmar (1 900 kr), fyra kasserade ämnen (340 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför fel kompenseringssida är det här jobbets fel: RL och RR betyder inte innanför och utanför, de betyder vänster och höger om färdriktningen. Den här konturen går moturs, så RR går utanför linjen och RL innanför. Båda är tillåtna, båda går utan larm, och detaljen blir två radier fel på varje kant. Ett DR som ligger kvar i TOOL CALL är lika tyst: styrningen lägger det till radien och säger ingenting.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø6-fräs och en kasserad detalj. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från en övningsdetalj och användes till en provdetalj förra veckan. Det går.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Tre steg runt en kvadrat, så som ritningen har dem. Ingen har mätt dem.' },
          u2: { title: 'Den passar inte', speaker: 'Ventiltillverkarens montör',
            text: ['Första tappen kom tillbaka: det yttre steget faller igenom sätet. Det är millimeter för litet, inte hundradelar.', 'Två saker i det här programmet ändrar storleken på en kontur. Leta efter båda.'],
            task: 'Få det yttre stegets kanter inom ±0,1 mm.',
            debrief: 'Det yttre varvet började med `RL`: på en kontur som går moturs är det innanför linjen. Med `RR` går fräsen utanför. Sedan var tappen 1 mm för stor över: `DR+0.5` i TOOL CALL, kvar från en grovbearbetning. Ta bort det.' },
          u3: { title: 'Fel steg', speaker: 'Kontrollen',
            text: ['Storleken är rätt nu. Djupmåttet hittar ett steg som är djupare än ritningens djupaste.', 'Tre varv, tre djup. Kommentarerna säger vilket som är vilket.'],
            task: 'Få djupaste punkten till 6 mm ±0,05 utan att tappa storleken.',
            debrief: 'R0-varvet på linjen gick till `Z-7`, under det yttre steget. Kommentaren säger Z-4.' },
          u4: { title: 'Skåpbilen', speaker: 'Skiftledaren',
            text: ['Detaljen är rätt. Sextio stycken och 2 maskintimmar innan skåpbilen går.', 'Någon halverade matningarna för det rostfria. I den takten blir de sista detaljerna kvar.'],
            task: 'Få en detalj under 95 s. Ingen varning för spånbelastning: Ø6 förlåter inte.',
            debrief: 'Matningarna är tillbaka inom det Ø6 tål vid S3000, och ordern hinner före skåpbilen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista detaljen på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 95 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
