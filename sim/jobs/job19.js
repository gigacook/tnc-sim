/* ==========================================================================
 * TNC 426 simulator  --  jobs/job19.js
 * Job 19: bracket, titanium Ti-6Al-4V. A hard material: the cutting speed and the coolant decide the cutter's life.
 * Plain data for jobs/jobs.js. Paid.
 *
 * There is no showcase program for this part: the reference program is carried here (part.text). It mills a slot with
 * SLOT MILLING (Cycle 3) and drills six holes with UNIVERSAL DRILLING (Cycle 203) on a LINEAR PATTERN (Cycle 221),
 * all in the 426/430 manual. job.process names the material's limits, which jobs.js judges at layer 4:
 *   vcMax  the highest cutting speed per tool, m/min (vc = pi x D x S / 1000): over it the cutter burns out (SPEED)
 *   coolant  every cut wet: a dry cut in titanium burns the edge (COOLANT)
 * The handed-over program has four things planted in it:
 *   layer 2  hole spacing Q237 = +36 for +35 (the old bracket)   the outer holes 2 mm out       (POSITION)
 *   layer 3  slot depth -6.5 for -6                              the slot 0.5 too deep          (DEPTH)
 *   layer 4  the drill started with M3, not M13                  six holes drilled dry          (COOLANT)
 *   layer 4  the slot cutter at S2900 (aluminium's speed)        vc 73 m/min for 60             (SPEED)
 * None of them raises an alarm: the engine has no material model for speed or coolant; the job's own limits judge them.
 *
 * Money, quantities and times are this story's own numbers, and so are the limits (vcMax). They are not market
 * prices, not a cutter maker's data and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const PROGRAM = [
    'BEGIN PGM BRACKET MM',
    'BLK FORM 0.1 Z X+0 Y+0 Z-20',
    'BLK FORM 0.2 X+100 Y+60 Z+0',
    '; TITANIUM BRACKET: SLOT 50 X 10 X 6 DEEP, 6 HOLES DIA 8.5 X 12 DEEP',
    '; ---------- T14: THE SLOT, CYCLE 3 ----------',
    'TOOL CALL 14 Z S2000',
    'L Z+50 R0 FMAX M13',
    'CYCL DEF 3.0 SLOT MILLING',
    'CYCL DEF 3.1 SET UP 2',
    'CYCL DEF 3.2 DEPTH -6',
    'CYCL DEF 3.3 PLNGNG 1.5 F60',
    'CYCL DEF 3.4 X+50',
    'CYCL DEF 3.5 Y+10',
    'CYCL DEF 3.6 F240',
    'L X+29 Y+30 R0 FMAX',
    'L Z+2 R0 FMAX M99',
    'L Z+50 R0 FMAX M9',
    '; ---------- T2: SIX HOLES, UNIVERSAL DRILLING ON A LINEAR PATTERN ----------',
    'TOOL CALL 2 Z S1300',
    'L Z+50 R0 FMAX M13',
    'CYCL DEF 203 UNIVERSAL DRILLING',
    '  Q200=2       ;SET-UP CLEARANCE',
    '  Q201=-12     ;DEPTH',
    '  Q206=90      ;FEED RATE FOR PLUNGING',
    '  Q202=3       ;PLUNGING DEPTH',
    '  Q210=0       ;DWELL TIME AT TOP',
    '  Q203=+0      ;SURFACE COORDINATE',
    '  Q204=30      ;2ND SET-UP CLEARANCE',
    '  Q212=0.5     ;DECREMENT',
    '  Q213=2       ;BREAKS',
    '  Q205=1.5     ;MIN. PLUNGING DEPTH',
    '  Q211=0.2     ;DWELL TIME AT DEPTH',
    '  Q208=0       ;RETRACTION FEED RATE',
    'CYCL DEF 221 CARTESIAN PATTERN',
    '  Q225=+15     ;STARTNG PNT 1ST AXIS',
    '  Q226=+10     ;STARTNG PNT 2ND AXIS',
    '  Q237=+35     ;SPACING IN 1ST AXIS',
    '  Q238=+40     ;SPACING IN 2ND AXIS',
    '  Q242=3       ;NUMBER OF COLUMNS',
    '  Q243=2       ;NUMBER OF LINES',
    '  Q224=+0      ;ANGLE OF ROTATION',
    '  Q200=2       ;SET-UP CLEARANCE',
    '  Q203=+0      ;SURFACE COORDINATE',
    '  Q204=30      ;2ND SET-UP CLEARANCE',
    '  Q301=1       ;TRAVERSE TO CLEARANCE HEIGHT',
    'L Z+50 R0 FMAX M5 M9',
    'L Z+100 R0 FMAX M2',
    'END PGM BRACKET MM'
  ].join('\n') + '\n';

  const DRILL_ON = 'TOOL CALL 2 Z S1300\nL Z+50 R0 FMAX M13';

  const job = {
    id: 'job19', n: 19, free: false,
    machine: '426',
    material: 'titanium',                 // preset id in sim/materials.js (Ti-6Al-4V)
    tools: [14, 2],                       // ENDMILL_8 mills the slot, DRILL_8.5 the holes
    part: { text: PROGRAM },              // no showcase file: the reference program is this text
    programName: 'JOB19',
    process: { coolant: true, vcMax: { 14: 60, 2: 40 } },              // this story's limits for titanium, m/min

    order: { qty: 8, priceKr: 2600, windowS: 4320, changeS: 120 },    // 8 brackets, 1.2 h of machine, 2 min to change: 420 s a bracket
    cost: { machineKrPerHour: 1200, blankKr: 900, toolKr: 520 },
    budget: { toolsKr: 2080, machineHours: 2.5, scrapParts: 4 },     // the way through the units burns cutters until unit 4 finds why

    drawing: {
      blank: { x: 100, y: 60, z: 20 },
      dims: [
        { id: 'D1', tool: 14, group: 'slot', what: 'x0', nominal: 25, tol: 0.05 },
        { id: 'D2', tool: 14, group: 'slot', what: 'x1', nominal: 75, tol: 0.05 },
        { id: 'D3', tool: 14, group: 'slot', what: 'y0', nominal: 25, tol: 0.05 },
        { id: 'D4', tool: 14, group: 'slot', what: 'y1', nominal: 35, tol: 0.05 },
        { id: 'D5', tool: 2, group: 'holes', what: 'x0', nominal: 10.75, tol: 0.1 },
        { id: 'D6', tool: 2, group: 'holes', what: 'x1', nominal: 89.25, tol: 0.1 },
        { id: 'D7', tool: 2, group: 'holes', what: 'y0', nominal: 5.75, tol: 0.1 },
        { id: 'D8', tool: 2, group: 'holes', what: 'y1', nominal: 54.25, tol: 0.1 },
        { id: 'D9', tool: 14, group: 'slot', what: 'depth', nominal: 6, tol: 0.05 },
        { id: 'D10', tool: 2, group: 'holes', what: 'depth', nominal: 12, tol: 0.1 }
      ]
    },

    stages: {
      dry: { edits: [{ find: DRILL_ON, put: 'TOOL CALL 2 Z S1300\nL Z+50 R0 FMAX M3' }] },
      hot: { from: 'dry', edits: [{ find: 'TOOL CALL 14 Z S2000', put: 'TOOL CALL 14 Z S2900' }] },
      deep: { from: 'hot', edits: [{ find: 'CYCL DEF 3.2 DEPTH -6\n', put: 'CYCL DEF 3.2 DEPTH -6.5\n' }] },
      handover: { from: 'deep', edits: [{ find: '  Q237=+35     ;', put: '  Q237=+36     ;' }] },
      /* wrong fixes, for the solver tests */
      spacing34: { from: 'deep', edits: [{ find: '  Q237=+35     ;', put: '  Q237=+34     ;' }] },
      shallow: { from: 'hot', edits: [{ find: 'CYCL DEF 3.2 DEPTH -6\n', put: 'CYCL DEF 3.2 DEPTH -5.5\n' }] },
      cooledOnly: { edits: [{ find: 'TOOL CALL 14 Z S2000', put: 'TOOL CALL 14 Z S2900' }] },
      slower: { edits: [{ find: 'TOOL CALL 14 Z S2000', put: 'TOOL CALL 14 Z S1700' }, { find: 'CYCL DEF 3.6 F240', put: 'CYCL DEF 3.6 F200' }] },
      overfed: { edits: [{ find: 'CYCL DEF 3.6 F240', put: 'CYCL DEF 3.6 F700' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' },
        { kind: 'wrongStop', stage: 'spacing34', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'hot', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'shallow', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'slower', expect: 'pass' },
        { kind: 'nothing', stage: 'hot', expect: 'fail', fault: 'COOLANT' },
        { kind: 'wrongStop', stage: 'cooledOnly', expect: 'fail', fault: 'SPEED' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'POSITION' }] }
    ],

    text: {
      en: {
        title: 'Bracket, titanium',
        blurb: 'Eight titanium brackets, a program written for the aluminium version, and cutters that do not forgive heat.',
        role: 'You run the TNC 426. The program was copied from the aluminium bracket and edited; the order is yours.',
        customer: 'A workshop building test rigs: 8 mounting brackets in titanium.',
        material: 'Titanium Ti-6Al-4V (the simulator\'s titanium preset), blank 100 × 60 × 20 mm.',
        drawing: 'A slot 50 × 10, 6 deep, from X25 to X75 at Y25-35: ±0.05, depth ±0.05. Six holes Ø8.5, 12 deep, in three columns 35 apart from X15 and two rows 40 apart from Y10: ±0.1, depth ±0.1.',
        due: 'The machine is free for 1.2 hours. Changing a blank takes 2 minutes, so one bracket may take 420 s at most.',
        costs: 'Machine 1 200 kr an hour. A titanium blank 900 kr. A cutter 520 kr. The customer pays 2 600 kr a bracket.',
        budget: 'Four cutters from the tool crib (2 080 kr), 2.5 machine hours (3 000 kr), four scrapped blanks (3 600 kr).',
        limits: 'This shop\'s limits in titanium: cutting speed at most 60 m/min for the Ø8 end mill and 40 m/min for the Ø8.5 drill (vc = π × D × S / 1000), coolant on for every cut. Over the speed, or dry, the edge burns: the cutter is gone and the part with it.',
        storyNumbers: 'The money, the times, the limits and the customer are this story\'s own numbers, not market prices and not a cutter maker\'s data.',
        measureNote: 'Measured on the simulated part: where the cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius. Speed and coolant are read off the same path: the spindle speed and the coolant state of every cut.',
        whyFault: 'Why speed and coolant are this job\'s faults: in aluminium a cutter forgives a speed too high and a cut without coolant. Titanium holds the heat in the edge. The program runs, the control has nothing to say, and the cutter is dead after a part or two.',
        chipRule: 'In this job a chip-load warning, a cutting speed over the limit or a dry cut each count as a burnt cutter and a scrapped bracket. The engine itself only warns about chip load and says nothing about speed or coolant.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The bracket was made in aluminium before. The program was copied and edited for titanium.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The part looks right. Nobody has measured it, and nobody has looked at the cutters.' },
          u2: { title: 'The bolts will not line up', speaker: 'The customer\'s fitter',
            text: ['The bracket does not fit the rig: the middle holes line up, the outer ones do not.', 'Measure the hole pattern before you touch anything.'],
            task: 'Get every hole position inside ±0.1 mm.',
            debrief: 'Q237, the spacing in X, said 36: the aluminium bracket\'s pattern. The titanium one has its holes 35 apart.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The holes are right. The slot is deeper than the drawing.', 'The aluminium bracket was thicker.'],
            task: 'Get the slot to 6 mm ±0.05.',
            debrief: 'The slot cycle said DEPTH -6.5, from the aluminium bracket.' },
          u4: { title: 'Burnt cutters', speaker: 'The tool crib',
            text: ['Two cutters came back blue at the edge after one bracket each. The drill is worn too.', 'Read the spindle speeds and the M functions against the titanium limits on the order.'],
            task: 'Every cut inside the limits: speed under the limit for each tool, coolant on for every cut. No chip-load warning.',
            debrief: 'The slot cutter ran at S2900, the aluminium speed: 73 m/min where 60 is the limit. And the drill was started with M3, not M13, so the six holes were drilled dry.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['The last bracket: every dimension on the drawing is measured, and the cutters are checked.', 'Then the bill: every run you made is on it, and every burnt cutter.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, every cut inside the limits, the cycle under 420 s.',
            debrief: 'The brackets are delivered. The bill shows what the way here cost, cutters included.' }
        }
      },
      sv: {
        title: 'Konsol, titan',
        blurb: 'Åtta titankonsoler, ett program skrivet för aluminiumversionen och fräsar som inte förlåter värme.',
        role: 'Du kör TNC 426. Programmet kopierades från aluminiumkonsolen och ändrades; ordern är din.',
        customer: 'En verkstad som bygger provriggar: 8 fästkonsoler i titan.',
        material: 'Titan Ti-6Al-4V (simulatorns titaninställning), ämne 100 × 60 × 20 mm.',
        drawing: 'Ett spår 50 × 10, 6 djupt, från X25 till X75 i Y25-35: ±0,05, djup ±0,05. Sex hål Ø8,5, 12 djupa, i tre kolumner 35 isär från X15 och två rader 40 isär från Y10: ±0,1, djup ±0,1.',
        due: 'Maskinen är ledig i 1,2 timmar. Ett ämnesbyte tar 2 minuter, så en konsol får ta högst 420 s.',
        costs: 'Maskinen 1 200 kr i timmen. Ett titanämne 900 kr. En fräs 520 kr. Kunden betalar 2 600 kr per konsol.',
        budget: 'Fyra fräsar ur verktygsförrådet (2 080 kr), 2,5 maskintimmar (3 000 kr), fyra kasserade ämnen (3 600 kr).',
        limits: 'Verkstadens gränser i titan: skärhastighet högst 60 m/min för Ø8-pinnfräsen och 40 m/min för Ø8,5-borren (vc = π × D × S / 1000), kylvätska på vid varje skär. Över hastigheten, eller torrt, bränns eggen: fräsen är slut och detaljen med den.',
        storyNumbers: 'Pengarna, tiderna, gränserna och kunden är berättelsens egna siffror, inte marknadspriser och inte en verktygstillverkares data.',
        measureNote: 'Mätt på den simulerade detaljen: var fräsens egg gick, ur motorns verktygsbana och verktygstabellens radie. Hastighet och kylning läses ur samma bana: varvtalet och kylningen vid varje skär.',
        whyFault: 'Varför hastighet och kylning är det här jobbets fel: i aluminium förlåter en fräs ett för högt varvtal och ett skär utan kylning. Titan håller kvar värmen i eggen. Programmet går, styrningen har inget att säga, och fräsen är död efter en eller två detaljer.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning, en skärhastighet över gränsen eller ett torrt skär var för sig som en bränd fräs och en kasserad konsol. Motorn själv varnar bara för spånbelastning och säger inget om hastighet eller kylning.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Konsolen gjordes förut i aluminium. Programmet kopierades och ändrades för titan.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Detaljen ser rätt ut. Ingen har mätt den, och ingen har tittat på fräsarna.' },
          u2: { title: 'Bultarna går inte i', speaker: 'Kundens montör',
            text: ['Konsolen passar inte riggen: mittenhålen stämmer, de yttre gör det inte.', 'Mät hålbilden innan du rör något.'],
            task: 'Få alla hållägen inom ±0,1 mm.',
            debrief: 'Q237, delningen i X, sa 36: aluminiumkonsolens hålbild. Titankonsolen har hålen 35 isär.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Hålen är rätt. Spåret är djupare än ritningen.', 'Aluminiumkonsolen var tjockare.'],
            task: 'Få spåret till 6 mm ±0,05.',
            debrief: 'Spårcykeln sa DEPTH -6.5, från aluminiumkonsolen.' },
          u4: { title: 'Brända fräsar', speaker: 'Verktygsförrådet',
            text: ['Två fräsar kom tillbaka blå i eggen efter en konsol var. Borren är också sliten.', 'Läs varvtalen och M-funktionerna mot titangränserna på ordern.'],
            task: 'Varje skär inom gränserna: hastigheten under gränsen för varje verktyg, kylning på vid varje skär. Ingen varning för spånbelastning.',
            debrief: 'Spårfräsen gick på S2900, aluminiumvarvtalet: 73 m/min där gränsen är 60. Och borren startades med M3, inte M13, så de sex hålen borrades torrt.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista konsolen: varje mått på ritningen mäts, och fräsarna kontrolleras.', 'Sedan räkningen: varje körning du gjorde står på den, och varje bränd fräs.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, alla skär inom gränserna, cykeln under 420 s.',
            debrief: 'Konsolerna är levererade. Räkningen visar vad vägen hit kostade, fräsarna medräknade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
