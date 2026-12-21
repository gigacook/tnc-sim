/* ==========================================================================
 * TNC 426 simulator  --  jobs/job8.js
 * Job 8: valve-body pocket with two islands, stainless. Plain data for jobs/jobs.js, on job 1's shape.
 *
 * The part is the showcase program examples/showcase/08_CONTOUR_ISLAND.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  DR+0.2 left in the finishing cutter's TOOL CALL      every finished wall 0.2 short of the drawing  (the fault of this job)
 *   layer 3  Q5 SURFACE COORDINATE -2 (from faced blanks)          the floor 10 deep for 8
 *   layer 4  Q2 TOOL PATH OVERLAP 0.5 for 1                        half the stepover: 797 s a part for 540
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
    id: 'job8', n: 8,
    machine: '426',
    material: 'stainless',                    // preset id in sim/materials.js (Stainless 304)
    tools: [5, 4],                            // ENDMILL_12 roughs (cycle 22), ENDMILL_6 finishes floor and sides (cycles 23, 24)
    part: { showcase: '08_CONTOUR_ISLAND.H' }, // the reference program, as it is on disk
    programName: 'JOB8',

    order: { qty: 16, priceKr: 420, windowS: 9600, changeS: 60 },     // 16 bodies, 2 h 40 min of machine, 60 s to change a part
    cost: { machineKrPerHour: 900, blankKr: 260, toolKr: 380 },
    budget: { toolsKr: 380, machineHours: 3.4, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 20 },
      /* the finished pocket: what the Ø6 finisher's edge reached (the walls) and its floor */
      dims: [
        { id: 'D1', tool: 4, group: 'pocket', what: 'x0', nominal: 8, tol: 0.05 },
        { id: 'D2', tool: 4, group: 'pocket', what: 'x1', nominal: 92, tol: 0.05 },
        { id: 'D3', tool: 4, group: 'pocket', what: 'y0', nominal: 15, tol: 0.05 },
        { id: 'D4', tool: 4, group: 'pocket', what: 'y1', nominal: 85, tol: 0.05 },
        { id: 'D5', tool: 4, group: 'pocket', what: 'depth', nominal: 8, tol: 0.05 },
        /* the islands inside the pocket, which the box cannot see: a caliper along Y50, 4 mm down, from the pocket floor
           to each island's wall (the round island Ø18 round X35, the diamond X59 to X77) */
        { id: 'D6', group: 'island', what: 'wall', at: [20, 50], dir: '+x', z: -4, nominal: 26, tol: 0.05 },
        { id: 'D7', group: 'island', what: 'wall', at: [50, 50], dir: '-x', z: -4, nominal: 44, tol: 0.05 },
        { id: 'D8', group: 'diamond', what: 'wall', at: [50, 50], dir: '+x', z: -4, nominal: 59, tol: 0.05 },
        { id: 'D9', group: 'diamond', what: 'wall', at: [86, 50], dir: '-x', z: -4, nominal: 77, tol: 0.05 }
      ]
    },

    stages: {
      slow: { edits: [{ find: '  Q2=1 ;TOOL PATH OVERLAP', put: '  Q2=0.5 ;TOOL PATH OVERLAP' }] },
      deep: { from: 'slow', edits: [{ find: '  Q5=+0 ;WORKPIECE SURFACE COORD.', put: '  Q5=-2 ;WORKPIECE SURFACE COORD.' }] },
      handover: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000', put: 'TOOL CALL 4 Z S3000 DR+0.2' }] },
      /* wrong fixes, for the solver tests */
      drMinus: { from: 'deep', edits: [{ find: 'TOOL CALL 4 Z S3000', put: 'TOOL CALL 4 Z S3000 DR-0.2' }] },
      /* the DR taken out, and the round island "corrected" to CC X+36: the pocket right, the island 1 mm off */
      islandMoved: { from: 'deep', edits: [{ find: 'CC X+35 Y+50\nL X+26 Y+50 RL\nC X+26 DR-', put: 'CC X+36 Y+50\nL X+27 Y+50 RL\nC X+27 DR-' }] },
      upside: { from: 'slow', edits: [{ find: '  Q5=+0 ;WORKPIECE SURFACE COORD.', put: '  Q5=+2 ;WORKPIECE SURFACE COORD.' }] },
      overfed: { edits: [{ find: '  Q12=700 ;FEED RATE FOR MILLING', put: '  Q12=1400 ;FEED RATE FOR MILLING' }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'drMinus', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'islandMoved', expect: 'fail', fault: 'POSITION' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'wrongStop', stage: 'upside', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: 'chip-load', solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'overfed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Valve body pocket, stainless',
        blurb: 'Sixteen stainless bodies, a pocket with two islands, and a finishing cutter that carries a note from the last job.',
        role: 'You are the machinist on the TNC 426. The order is yours from the first blank to the bill.',
        customer: 'A food-machine maker: 16 valve bodies in stainless, the pocket takes a moulded seal.',
        material: 'Stainless 304, blank 100 × 100 × 20 mm.',
        drawing: 'A pocket from X8 to X92 and Y15 to Y85, corners R10, 8 deep, round a Ø18 island and a diamond island. Roughed with a Ø12 (SL cycles 20 and 22), finished with a Ø6 (cycles 23 and 24). Walls ±0.05 (the seal is moulded to it), floor 8 deep ±0.05. The islands are measured along Y50: the round one from X26 to X44, the diamond from X59 to X77, ±0.05.',
        due: 'The truck leaves when the machine has run 2 hours 40 minutes. Changing a part takes 60 s, so one body may take 540 s at most.',
        costs: 'Machine 900 kr an hour. A blank 260 kr: a scrapped part costs its blank and the machine time of its run. A Ø12 cutter 380 kr. The customer pays 420 kr a body.',
        budget: 'One spare cutter (380 kr), 3.4 machine hours (3 060 kr), four scrapped blanks (1 040 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: where the finishing cutter\'s edge went, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a DR in the TOOL CALL is this job\'s fault: DR is a delta the control adds to the tool table\'s radius whenever it compensates (RL, RR, the SL cycles). DR+0.2 makes it keep the real Ø6 0.2 further from every wall. In stainless that is a common trick: leave 0.2 and take it with a last sharp pass, because a blunt cutter rubbing work-hardens the wall. Left in, every wall is 0.2 short, the pocket 0.4 small each way, and nothing on the screen says so: the tool table is right, the TOOL CALL is not.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø12 cutter and a scrapped body. The engine itself only warns.',
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program comes from the last batch of the same body. Rough with the Ø12, finish floor and sides with the Ø6.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning. The islands stand, the floor is clean. Nobody has tried the seal yet.' },
          u2: { title: 'The fault is found', speaker: 'Assembly at the customer',
            text: ['The seal will not go in: the pocket is tight all round, the same on every wall.', 'Every wall out by the same small amount is not a wrong line in the contour. Look at what the finisher is told about itself.'],
            task: 'Get every wall of the pocket inside ±0.05 mm.',
            debrief: 'The Ø6\'s TOOL CALL read `DR+0.2`: left from a batch that took the last 0.2 in a separate pass. The control kept the cutter 0.2 off every wall. Take the DR out. `DR-0.2` moves every wall 0.2 the other way.' },
          u3: { title: 'Too deep', speaker: 'Inspection',
            text: ['The seal fits now. The depth gauge says 10: the drawing says 8.', 'The last batch came on blanks faced 2 mm in another machine. These are not faced.'],
            task: 'Get the floor to 8 mm ±0.05.',
            debrief: 'Cycle 20\'s `Q5` is the Z of the workpiece surface; the depth `Q1` is counted from it. Q5=-2 put the floor at Z-10. Here the top is Z+0: `Q5=+0`.' },
          u4: { title: 'The truck', speaker: 'The shift lead',
            text: ['The body is right. The order is 16 of them and the machine has 2 hours 40 minutes before the truck.', 'Someone set the roughing overlap to half, to go easy on the stainless. At this pace the last bodies miss the truck.'],
            task: 'Bring one body under 540 s. No chip-load warning.',
            debrief: '`Q2=1` is a stepover of one tool radius again. Half the stepover was not easier on the cutter, only twice the path and twice the rubbing in a work-hardening material.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last body on the table: every dimension of the drawing is measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 540 s.',
            debrief: 'The order is delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Ventilhusficka, rostfritt',
        blurb: 'Sexton rostfria ventilhus, en ficka med två öar, och en finfräs som bär med sig en lapp från förra jobbet.',
        role: 'Du kör TNC 426. Ordern är din från första ämnet till räkningen.',
        customer: 'En livsmedelsmaskintillverkare: 16 ventilhus i rostfritt, fickan tar en gjuten tätning.',
        material: 'Rostfritt 304, ämne 100 × 100 × 20 mm.',
        drawing: 'En ficka från X8 till X92 och Y15 till Y85, hörn R10, 8 djup, runt en ö Ø18 och en rombformad ö. Grovfräst med Ø12 (SL-cykel 20 och 22), finfräst med Ø6 (cykel 23 och 24). Väggar ±0,05 (tätningen är gjuten efter dem), botten 8 djup ±0,05. Öarna mäts längs Y50: den runda från X26 till X44, den rombformade från X59 till X77, ±0,05.',
        due: 'Lastbilen går när maskinen har gått 2 timmar 40 minuter. Ett detaljbyte tar 60 s, så ett hus får ta högst 540 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 260 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø12-fräs 380 kr. Kunden betalar 420 kr per hus.',
        budget: 'En reservfräs (380 kr), 3,4 maskintimmar (3 060 kr), fyra kasserade ämnen (1 040 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: var finfräsens egg gick, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför ett DR i TOOL CALL är det här jobbets fel: DR är ett tillägg som styrsystemet lägger på verktygstabellens radie så fort det kompenserar (RL, RR, SL-cyklerna). DR+0.2 får det att hålla den riktiga Ø6 0,2 längre från varje vägg. I rostfritt är det ett vanligt knep: lämna 0,2 och ta det med ett sista skarpt skär, för en slö fräs som gnider kallhärdar väggen. Ligger det kvar blir varje vägg 0,2 kort, fickan 0,4 liten åt båda håll, och inget på skärmen säger det: verktygstabellen är rätt, TOOL CALL är det inte.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø12-fräs och ett kasserat hus. Motorn själv bara varnar.',
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet kommer från förra satsen av samma hus. Grovfräs med Ø12, finfräs botten och sidor med Ø6.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning. Öarna står, botten är ren. Ingen har provat tätningen än.' },
          u2: { title: 'Felet hittas', speaker: 'Monteringen hos kunden',
            text: ['Tätningen går inte i: fickan är trång runt om, lika mycket på varje vägg.', 'Varje vägg fel lika lite är inte en fel rad i konturen. Titta på vad finfräsen får veta om sig själv.'],
            task: 'Få varje vägg i fickan inom ±0,05 mm.',
            debrief: 'Ø6:ans TOOL CALL hade `DR+0.2`: kvar från en sats som tog sista 0,2 i ett eget skär. Styrsystemet höll fräsen 0,2 från varje vägg. Ta bort DR. `DR-0.2` flyttar varje vägg 0,2 åt andra hållet.' },
          u3: { title: 'För djupt', speaker: 'Kontrollen',
            text: ['Tätningen passar nu. Djupmåttet säger 10: ritningen säger 8.', 'Förra satsen kom på ämnen som planfrästs 2 mm i en annan maskin. De här är inte planfrästa.'],
            task: 'Få botten till 8 mm ±0,05.',
            debrief: 'Cykel 20:s `Q5` är arbetsstyckets ovanyta i Z; djupet `Q1` räknas från den. Q5=-2 lade botten på Z-10. Här är ovansidan Z+0: `Q5=+0`.' },
          u4: { title: 'Lastbilen', speaker: 'Skiftledaren',
            text: ['Huset är rätt. Ordern är 16 stycken och maskinen har 2 timmar 40 minuter före lastbilen.', 'Någon satte grovfräsningens överlapp till hälften, för att vara snäll mot det rostfria. I den takten missar de sista husen lastbilen.'],
            task: 'Få ett hus under 540 s. Ingen varning för spånbelastning.',
            debrief: '`Q2=1` är en sidoförflyttning på en verktygsradie igen. Halva sidoförflyttningen var inte snällare mot fräsen, bara dubbelt så lång bana och dubbelt så mycket gnidning i ett material som kallhärdar.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista huset på bordet: varje mått på ritningen mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 540 s.',
            debrief: 'Ordern är levererad. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
