/* ==========================================================================
 * TNC 426 simulator  --  jobs/job3.js
 * Job 3: sensor seat, aluminium. Plain data for jobs/jobs.js. Paid plan.
 *
 * The part is the showcase program examples/showcase/03_SPIRAL_POCKET.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  the full circle after the spiral taken out ("it only cuts air")   the seat is out of round (FORM): every wall short by a different amount
 *   layer 3  the depth counter starts at Q1 = -2 for +0                         10 deep for 8
 *   layer 4  the spiral's stepover halved (IPR+0.0625, REP 463)                 twice the path: the order is late
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const CIRCLE = 'CP IPA+360 DR+ F700          ; FULL CIRCLE CLEANS THE WALL\n';
  const job = {
    id: 'job3', n: 3, free: false,
    machine: '426',
    material: 'aluminium',
    tools: [5],                              // ENDMILL_12
    part: { showcase: '03_SPIRAL_POCKET.H' },
    programName: 'JOB3',

    order: { qty: 30, priceKr: 160, windowS: 7200, changeS: 45 },     // 30 seats, 2 h of machine, 45 s to change a blank: 195 s a part
    cost: { machineKrPerHour: 900, blankKr: 70, toolKr: 520 },
    budget: { toolsKr: 520, machineHours: 2.5, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 20 },
      round: ['seat'],
      dims: [
        { id: 'D1', group: 'seat', what: 'wall', at: [50, 50], dir: '-x', z: -2, nominal: 15, tol: 0.1 },
        { id: 'D2', group: 'seat', what: 'wall', at: [50, 50], dir: '+x', z: -2, nominal: 85, tol: 0.1 },
        { id: 'D3', group: 'seat', what: 'wall', at: [50, 50], dir: '-y', z: -2, nominal: 15, tol: 0.1 },
        { id: 'D4', group: 'seat', what: 'wall', at: [50, 50], dir: '+y', z: -2, nominal: 85, tol: 0.1 },
        { id: 'D5', group: 'seat', what: 'floor', at: [50, 50], nominal: 8, tol: 0.1 },
        { id: 'D6', group: 'seat', what: 'floor', at: [80, 50], nominal: 8, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'LP IPR+0.125 IPA+10', put: 'LP IPR+0.0625 IPA+10' }, { find: 'CALL LBL 2 REP 231 ', put: 'CALL LBL 2 REP 463 ' }] },
      deep: { from: 'slow', edits: [{ find: 'FN 0: Q1 = +0 ', put: 'FN 0: Q1 = -2 ' }] },
      handover: { from: 'deep', edits: [{ find: CIRCLE, put: '' }] },
      /* wrong fixes and other fixes, for the solver tests */
      halfCircle: { from: 'deep', edits: [{ find: CIRCLE, put: 'CP IPA+180 DR+ F700\n' }] },
      oneDepth: { from: 'deep', edits: [{ find: 'CALL LBL 1 REP 1 ', put: 'CALL LBL 1 REP 0 ' }] },
      coarse: { edits: [{ find: 'LP IPR+0.125 IPA+10', put: 'LP IPR+0.25 IPA+10' }, { find: 'CALL LBL 2 REP 231 ', put: 'CALL LBL 2 REP 115 ' }] },
      rushed: { edits: [{ find: ' F700', put: ' F2500', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'FORM' },
        { kind: 'wrongStop', stage: 'halfCircle', expect: 'fail', fault: 'FORM' }] },   // half a circle: two walls right, two short
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'oneDepth', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'coarse', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'rushed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'FORM' }] }
    ],

    text: {
      en: {
        title: 'Sensor seat, aluminium',
        blurb: 'Thirty round seats milled with a spiral, a program somebody made quicker, and a valve line that needs them.',
        role: 'You run the TNC 426. Thirty seats, from the first blank to the bill.',
        customer: 'A valve maker: 30 housings with a round seat for a pressure sensor flange.',
        material: 'Aluminium 6061, blank 100 × 100 × 20 mm.',
        drawing: 'A round seat Ø70 in the middle of the block, 8 deep, with a flat floor. Walls ±0.1, floor ±0.1.',
        tools: 'T5 ENDMILL_12 mills the seat: a polar spiral out from the middle, then one full circle on the wall, two depths.',
        drawingAlt: 'Drawing of the sensor seat: the block outline with one round seat in the middle, its walls measured from the lower left corner.',
        due: 'The valve line needs the housings after 2 hours of machine. Changing a blank takes 45 s, so one seat may take 195 s at most.',
        costs: 'Machine 900 kr an hour. A blank 70 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 520 kr. The customer pays 160 kr a housing.',
        budget: 'One spare cutter (520 kr), 2.5 machine hours (2 250 kr), four scrapped blanks (280 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: a caliper from the middle of the seat out to the wall, and the floor where the cutter went deepest, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a seat that is not round is this job\'s fault: a spiral is a roughing path. Its radius grows all the way round, so it reaches the size only where it ends. The full circle at the end looks like a turn in the air, and it is the one move that makes the wall round. Take it out and the program is quicker, with no alarm, and every wall is short by a different amount.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø12 cutter and a scrapped housing. The engine itself only warns.',
        groups: { seat: 'Seat' },
        dims: { D1: 'left wall', D2: 'right wall', D3: 'front wall', D4: 'back wall', D5: 'floor, middle', D6: 'floor, near the wall' },
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program ran on this seat last month. The night shift made it quicker, they say.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning, and the seat looks round. Nobody has measured it yet.' },
          u2: { title: 'The fault is found', speaker: 'The valve line',
            text: ['The sensor flange does not go into the first seat. It catches on one side and fits on another.', 'Measure all four walls before you touch the program.'],
            task: 'Get every wall inside ±0.1 mm.',
            debrief: 'Every wall was short, each by a different amount: the spiral only reaches the full radius where it ends. The block `CP IPA+360 DR+` after the spiral, the full circle that makes the wall round, had been taken out to save 30 s. Put it back.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The seat is round now. The floor is 2 mm deeper than the drawing; the sensor sits too low.', 'Two depths of 4, the comment says.'],
            task: 'Get the floor to 8 deep ±0.1 without losing the wall.',
            debrief: 'The depth counter started at `Q1 = -2`, left from a blank that was faced first. Each pass takes 4 off Q1, so the passes were at -6 and -10. Start it at `+0`.' },
          u4: { title: 'The line is waiting', speaker: 'The shift lead',
            text: ['The seat is right. Thirty of them, and the line needs them after 2 hours of machine.', 'Somebody halved the spiral\'s stepover for a nicer floor. Twice the path, twice the time.'],
            task: 'Bring one seat under 195 s. No chip-load warning: a broken Ø12 is the price of the order.',
            debrief: 'With 4.5 mm a turn the spiral is half the length, and the floor is still flat. Feeding harder instead would have broken the cutter.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last seat on the table: every wall and the floor are measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 195 s.',
            debrief: 'The housings are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Givarsäte, aluminium',
        blurb: 'Trettio runda säten frästa med en spiral, ett program som någon gjorde snabbare, och en ventillina som behöver dem.',
        role: 'Du kör TNC 426. Trettio säten, från första ämnet till räkningen.',
        customer: 'En ventiltillverkare: 30 hus med ett runt säte för en tryckgivares fläns.',
        material: 'Aluminium 6061, ämne 100 × 100 × 20 mm.',
        drawing: 'Ett runt säte Ø70 mitt i blocket, 8 djupt, med plan botten. Väggar ±0,1, botten ±0,1.',
        tools: 'T5 ENDMILL_12 fräser sätet: en polär spiral ut från mitten, sedan ett helt varv på väggen, två djup.',
        drawingAlt: 'Ritning av givarsätet: blockets kontur med ett runt säte i mitten, väggarna mätta från nedre vänstra hörnet.',
        due: 'Ventillinan behöver husen efter 2 maskintimmar. Ett ämnesbyte tar 45 s, så ett säte får ta högst 195 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 70 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 520 kr. Kunden betalar 160 kr per hus.',
        budget: 'En reservfräs (520 kr), 2,5 maskintimmar (2 250 kr), fyra kasserade ämnen (280 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: ett skjutmått från sätets mitt ut till väggen, och botten där fräsen gick djupast, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför ett säte som inte är runt är det här jobbets fel: en spiral är en grovbana. Radien växer hela varvet, så den når måttet bara där den slutar. Det hela varvet på slutet ser ut som ett varv i luften, och det är det enda drag som gör väggen rund. Ta bort det så går programmet fortare, utan larm, och varje vägg är kort med olika mycket.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och ett kasserat hus. Motorn själv bara varnar.',
        groups: { seat: 'Säte' },
        dims: { D1: 'vänster vägg', D2: 'höger vägg', D3: 'främre vägg', D4: 'bakre vägg', D5: 'botten, mitten', D6: 'botten, vid väggen' },
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet gick på det här sätet förra månaden. Nattskiftet gjorde det snabbare, säger de.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning, och sätet ser runt ut. Ingen har mätt det än.' },
          u2: { title: 'Felet hittas', speaker: 'Ventillinan',
            text: ['Givarens fläns går inte ner i första sätet. Den tar i på ena sidan och passar på en annan.', 'Mät alla fyra väggarna innan du rör programmet.'],
            task: 'Få alla väggar inom ±0,1 mm.',
            debrief: 'Alla väggar var korta, var och en med olika mycket: spiralen når full radie bara där den slutar. Blocket `CP IPA+360 DR+` efter spiralen, det hela varvet som gör väggen rund, hade tagits bort för att spara 30 s. Sätt tillbaka det.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Sätet är runt nu. Botten är 2 mm djupare än ritningen; givaren sitter för lågt.', 'Två djup på 4, säger kommentaren.'],
            task: 'Få botten till 8 djup ±0,1 utan att tappa väggen.',
            debrief: 'Djupräknaren började på `Q1 = -2`, kvar från ett ämne som planfrästes först. Varje skär drar 4 från Q1, så skären låg på -6 och -10. Starta den på `+0`.' },
          u4: { title: 'Linan väntar', speaker: 'Skiftledaren',
            text: ['Sätet är rätt. Trettio stycken, och linan behöver dem efter 2 maskintimmar.', 'Någon halverade spiralens sidosteg för en finare botten. Dubbelt så lång bana, dubbelt så lång tid.'],
            task: 'Få ett säte under 195 s. Ingen varning för spånbelastning: en avbruten Ø12 är priset för ordern.',
            debrief: 'Med 4,5 mm per varv är spiralen hälften så lång, och botten är fortfarande plan. Att mata hårdare i stället hade brutit fräsen.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista sätet på bordet: varje vägg och botten mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 195 s.',
            debrief: 'Husen är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
