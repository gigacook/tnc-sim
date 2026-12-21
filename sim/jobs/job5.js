/* ==========================================================================
 * TNC 426 simulator  --  jobs/job5.js
 * Job 5: star plaque, brass. Plain data for jobs/jobs.js. Paid plan.
 *
 * The part is the showcase program examples/showcase/05_POLAR_STAR.H: that file, unchanged, is the reference program.
 * The program the player is handed is the same file with three things planted in it, one per layer:
 *   layer 2  the ring's polar radius PR+49 for PR+46: the drawing's outside edge typed where the cutter's centre goes (R0)
 *            the ring comes out 6 mm too big across, 3 mm each side
 *   layer 3  the ring's plunge L Z-4.5 for L Z+Q1: a number where the loop's depth parameter belongs   the ring 4.5 deep for 3
 *   layer 4  every L Z+2 raised to L Z+50: each plunge then feeds 52 mm of air at F150                   the order is late
 * None of them raises an alarm: the run looks right until the part is measured.
 *
 * Money, quantities and times are this story's own numbers. They are not market prices and not a real order.
 * Text: English and Swedish. Other interface languages read the English (as the lessons do).
 * ========================================================================== */
(function () {
  'use strict';
  const JOBS = (typeof TNC_JOBS !== 'undefined' && TNC_JOBS) || (typeof require === 'function' ? require('./jobs.js') : null);
  if (!JOBS) return;

  const RING = 'LP PR+46 PA+0 R0 FMAX\n';
  const job = {
    id: 'job5', n: 5, free: false,
    machine: '426',
    material: 'brass',
    tools: [4],                              // ENDMILL_6
    part: { showcase: '05_POLAR_STAR.H' },
    programName: 'JOB5',

    order: { qty: 24, priceKr: 230, windowS: 7200, changeS: 60 },     // 24 plaques, 2 h of machine, 60 s a change: 240 s a part
    cost: { machineKrPerHour: 900, blankKr: 120, toolKr: 260 },
    budget: { toolsKr: 260, machineHours: 2.5, scrapParts: 4 },

    drawing: {
      blank: { x: 100, y: 100, z: 15 },
      /* the ring's outside is read with a caliper from outside the plate inwards; the centre ring's inside and the
         star's inner corner from the middle out; all at 2 below the top */
      dims: [
        { id: 'D1', group: 'ring', what: 'wall', at: [-10, 50], dir: '+x', z: -1, nominal: 1, tol: 0.1 },
        { id: 'D2', group: 'ring', what: 'wall', at: [110, 50], dir: '-x', z: -1, nominal: 99, tol: 0.1 },
        { id: 'D3', group: 'ring', what: 'wall', at: [50, -10], dir: '+y', z: -1, nominal: 1, tol: 0.1 },
        { id: 'D4', group: 'ring', what: 'wall', at: [50, 110], dir: '-y', z: -1, nominal: 99, tol: 0.1 },
        { id: 'D5', group: 'hub', what: 'wall', at: [50, 50], dir: '-x', z: -1, nominal: 47, tol: 0.1 },
        { id: 'D6', group: 'hub', what: 'wall', at: [50, 50], dir: '+x', z: -1, nominal: 53, tol: 0.1 },
        { id: 'D7', group: 'star', what: 'wall', at: [50, 40], dir: '-y', z: -1, nominal: 36, tol: 0.1 },
        { id: 'D8', group: 'ring', what: 'floor', at: [96, 50], nominal: 3, tol: 0.1 },
        { id: 'D9', group: 'hub', what: 'floor', at: [56, 50], nominal: 3, tol: 0.1 },
        { id: 'D10', group: 'star', what: 'floor', at: [50, 33], nominal: 3, tol: 0.1 }
      ]
    },

    stages: {
      slow: { edits: [{ find: 'L Z+2 R0 FMAX', put: 'L Z+50 R0 FMAX', all: true }] },
      deep: { from: 'slow', edits: [{ find: RING + 'L Z+Q1 R0 F150', put: RING + 'L Z-4.5 R0 F150' }] },
      handover: { from: 'deep', edits: [{ find: RING, put: RING.replace('PR+46', 'PR+49') }] },
      /* wrong fixes and other fixes, for the solver tests */
      edgeIn: { from: 'deep', edits: [{ find: RING, put: RING.replace('PR+46', 'PR+43') }] },
      fixedThree: { from: 'slow', edits: [{ find: RING + 'L Z+Q1 R0 F150', put: RING + 'L Z-3 R0 F150' }] },
      fixedHalf: { from: 'slow', edits: [{ find: RING + 'L Z+Q1 R0 F150', put: RING + 'L Z-1.5 R0 F150' }] },
      lowFive: { edits: [{ find: 'L Z+2 R0 FMAX', put: 'L Z+5 R0 FMAX', all: true }] },
      rushed: { edits: [{ find: ' F500', put: ' F1500', all: true }] }
    },

    units: [
      { id: 'u1', layer: 1, lesson: null, solvers: [
        { kind: 'reference', stage: 'handover', expect: 'pass' }] },
      { id: 'u2', layer: 2, lesson: null, solvers: [
        { kind: 'reference', stage: 'deep', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' },
        { kind: 'wrongStop', stage: 'edgeIn', expect: 'fail', fault: 'SIZE' }] },
      { id: 'u3', layer: 3, lesson: null, solvers: [
        { kind: 'reference', stage: 'slow', expect: 'pass' },
        { kind: 'nothing', stage: 'deep', expect: 'fail', fault: 'DEPTH' },
        { kind: 'other', stage: 'fixedThree', expect: 'pass' },          // right part, one plunge to full depth: the lesson missed, not the drawing
        { kind: 'wrongStop', stage: 'fixedHalf', expect: 'fail', fault: 'DEPTH' }] },
      { id: 'u4', layer: 4, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'other', stage: 'lowFive', expect: 'pass' },
        { kind: 'nothing', stage: 'slow', expect: 'fail', fault: 'TIME' },
        { kind: 'wrongStop', stage: 'rushed', expect: 'fail', fault: 'CHIP_LOAD' }] },
      { id: 'u5', layer: 5, lesson: null, solvers: [
        { kind: 'reference', stage: 'reference', expect: 'pass' },
        { kind: 'nothing', stage: 'handover', expect: 'fail', fault: 'SIZE' }] }
    ],

    text: {
      en: {
        title: 'Star plaque, brass',
        blurb: 'Twenty-four brass plaques with a star in a ring, a program somebody "corrected", and a prize-giving on Saturday.',
        role: 'You run the TNC 426. Twenty-four plaques, from the first blank to the bill.',
        customer: 'A trophy maker: 24 brass plaques, a five-pointed star inside a ring, for a sailing club\'s prizes.',
        material: 'Brass, blank 100 × 100 × 15 mm.',
        drawing: 'Grooves 6 wide and 3 deep: a ring Ø98 outside, a five-pointed star inside it, a small ring at the hub, Ø6 inside. Edges ±0.1, depths ±0.1.',
        tools: 'T4 ENDMILL_6 cuts every groove, in polar coordinates round CC X+50 Y+50, with no radius compensation (R0): the program is the cutter\'s centre.',
        drawingAlt: 'Drawing of the plaque: the square plate, a ring near its edge, a five-pointed star inside the ring and a small ring at the hub, measured from the lower left corner.',
        due: 'The prizes are given on Saturday; the machine has 2 hours for them. Changing a blank takes 60 s, so one plaque may take 240 s at most.',
        costs: 'Machine 900 kr an hour. A blank 120 kr: a scrapped part costs its blank and the machine time of its run. A Ø6 cutter 260 kr. The customer pays 230 kr a plaque.',
        budget: 'One spare cutter (260 kr), 2.5 machine hours (2 250 kr), four scrapped blanks (480 kr).',
        storyNumbers: 'The money, the times and the customer are this story\'s own numbers, not market prices.',
        measureNote: 'Measured on the simulated part: a caliper from outside the plate in to the ring, from the hub out to the small ring and to the star\'s lower inner corner, and the floors, from the engine\'s tool path and the tool table\'s radius.',
        whyFault: 'Why a ring too big is this job\'s fault: with R0 a program is the path of the cutter\'s centre, and the drawing is the edge of the cut. The two differ by the cutter\'s radius. A number checked against the drawing looks wrong when it is right, and "corrected" it runs with no alarm: a groove of the right width in the wrong place, 3 mm out all round.',
        chipRule: 'In this job a chip-load warning counts as a broken Ø6 cutter and a scrapped plaque. The engine itself only warns.',
        groups: { ring: 'Ring', hub: 'Hub', star: 'Star' },
        dims: { D1: 'outside, left', D2: 'outside, right', D3: 'outside, front', D4: 'outside, back', D5: 'inside, left', D6: 'inside, right', D7: 'lower inner corner', D8: 'floor', D9: 'floor', D10: 'floor' },
        units: {
          u1: { title: 'It runs', speaker: 'The shift lead',
            text: ['The program ran for the same club two years ago. The office checked it against the new drawing and corrected one number, they say.', 'Clamp a blank and run it.'],
            task: 'Run the program to the end with no alarm.',
            debrief: 'No alarm and no warning: a star in a ring. Nobody has measured it yet.' },
          u2: { title: 'The fault is found', speaker: 'The trophy maker',
            text: ['The first plaque does not go into its wooden frame: the ring runs off the edge of the plate.', 'Measure the ring before you touch the program: is it in the wrong place, or the wrong size?'],
            task: 'Get every edge of the ring inside ±0.1 mm.',
            debrief: 'The ring\'s pole radius was `PR+49`: the drawing\'s outside radius. With `R0` the program is the cutter\'s centre, so the outside of the groove was at 49 + 3 = 52, off the plate. 46 is right: 49 less the cutter\'s radius. Put `PR+46` back.' },
          u3: { title: 'The ring is deep', speaker: 'Inspection',
            text: ['The ring is in place now. The depth gauge drops into the ring 1.5 mm further than into the star.', 'Two passes of 1.5, the comment says. Read the ring\'s plunge.'],
            task: 'Get the ring to 3 deep ±0.1 like the star.',
            debrief: 'The ring plunged to `L Z-4.5`: a number, where the other grooves have `Z+Q1`. The loop deepens Q1 each pass; a number does not follow it. Both passes went to 4.5. Write `L Z+Q1` again.' },
          u4: { title: 'Saturday', speaker: 'The shift lead',
            text: ['The plaque is right. Twenty-four of them by Saturday, and 2 hours of machine.', 'Somebody raised every "L Z+2" to Z+50 "to clear the clamps". The plunge after it feeds at F150, and now it feeds 52 mm of air each time.'],
            task: 'Bring one plaque under 240 s. No chip-load warning: a broken Ø6 is the price of the order.',
            debrief: 'Rapid to 2 above the plate, feed only the last 2 mm. The clamps are cleared by the Z+50 at the start and the end, not between grooves on the same plate.' },
          u5: { title: 'Measured and billed', speaker: 'Inspection and the office',
            text: ['Last plaque on the table: the ring, the hub, the star and every floor are measured.', 'Then the bill: every run you made is on it.'],
            task: 'Run the finished program once more. Every dimension inside its tolerance, the cycle under 240 s.',
            debrief: 'The plaques are delivered. The bill shows what the way here cost.' }
        }
      },
      sv: {
        title: 'Stjärnplakett, mässing',
        blurb: 'Tjugofyra mässingsplaketter med en stjärna i en ring, ett program som någon "rättade", och en prisutdelning på lördag.',
        role: 'Du kör TNC 426. Tjugofyra plaketter, från första ämnet till räkningen.',
        customer: 'En pokaltillverkare: 24 mässingsplaketter, en femuddig stjärna i en ring, till en seglarklubbs priser.',
        material: 'Mässing, ämne 100 × 100 × 15 mm.',
        drawing: 'Spår 6 breda och 3 djupa: en ring Ø98 utvändigt, en femuddig stjärna innanför, en liten ring vid navet, Ø6 invändigt. Kanter ±0,1, djup ±0,1.',
        tools: 'T4 ENDMILL_6 fräser alla spår, i polära koordinater runt CC X+50 Y+50, utan radiekompensering (R0): programmet är fräsens centrum.',
        drawingAlt: 'Ritning av plaketten: den fyrkantiga plåten, en ring nära kanten, en femuddig stjärna innanför ringen och en liten ring vid navet, mätta från nedre vänstra hörnet.',
        due: 'Priserna delas ut på lördag; maskinen har 2 timmar för dem. Ett ämnesbyte tar 60 s, så en plakett får ta högst 240 s.',
        costs: 'Maskinen 900 kr i timmen. Ett ämne 120 kr: en kasserad detalj kostar sitt ämne och körningens maskintid. En Ø6-fräs 260 kr. Kunden betalar 230 kr per plakett.',
        budget: 'En reservfräs (260 kr), 2,5 maskintimmar (2 250 kr), fyra kasserade ämnen (480 kr).',
        storyNumbers: 'Pengarna, tiderna och kunden är berättelsens egna siffror, inte marknadspriser.',
        measureNote: 'Mätt på den simulerade detaljen: ett skjutmått från utanför plåten in till ringen, från navet ut till den lilla ringen och till stjärnans nedre inre hörn, och bottnarna, ur motorns verktygsbana och verktygstabellens radie.',
        whyFault: 'Varför en för stor ring är det här jobbets fel: med R0 är ett program banan för fräsens centrum, och ritningen är snittets kant. De skiljer sig med fräsens radie. Ett tal som kontrolleras mot ritningen ser fel ut när det är rätt, och "rättat" går det utan larm: ett spår med rätt bredd på fel ställe, 3 mm fel runt om.',
        chipRule: 'I det här jobbet räknas en varning för spånbelastning som en avbruten Ø6-fräs och en kasserad plakett. Motorn själv bara varnar.',
        groups: { ring: 'Ring', hub: 'Nav', star: 'Stjärna' },
        dims: { D1: 'utsida, vänster', D2: 'utsida, höger', D3: 'utsida, fram', D4: 'utsida, bak', D5: 'insida, vänster', D6: 'insida, höger', D7: 'nedre inre hörn', D8: 'botten', D9: 'botten', D10: 'botten' },
        units: {
          u1: { title: 'Det går', speaker: 'Skiftledaren',
            text: ['Programmet gick för samma klubb för två år sedan. Kontoret kontrollerade det mot den nya ritningen och rättade ett tal, säger de.', 'Spänn upp ett ämne och kör.'],
            task: 'Kör programmet till slutet utan larm.',
            debrief: 'Inget larm och ingen varning: en stjärna i en ring. Ingen har mätt den än.' },
          u2: { title: 'Felet hittas', speaker: 'Pokaltillverkaren',
            text: ['Första plaketten går inte ner i sin träram: ringen går ut över plåtens kant.', 'Mät ringen innan du rör programmet: sitter den på fel ställe, eller har den fel storlek?'],
            task: 'Få alla ringens kanter inom ±0,1 mm.',
            debrief: 'Ringens polradie var `PR+49`: ritningens ytterradie. Med `R0` är programmet fräsens centrum, så spårets utsida hamnade på 49 + 3 = 52, utanför plåten. 46 är rätt: 49 minus fräsens radie. Sätt tillbaka `PR+46`.' },
          u3: { title: 'Ringen är djup', speaker: 'Kontrollen',
            text: ['Ringen sitter rätt nu. Djupmåttet går 1,5 mm längre ner i ringen än i stjärnan.', 'Två skär på 1,5, säger kommentaren. Läs ringens nedgång.'],
            task: 'Få ringen till 3 djup ±0,1 som stjärnan.',
            debrief: 'Ringen gick ner till `L Z-4.5`: ett tal, där de andra spåren har `Z+Q1`. Loopen gör Q1 djupare varje varv; ett tal följer inte med. Båda varven gick till 4,5. Skriv `L Z+Q1` igen.' },
          u4: { title: 'Lördag', speaker: 'Skiftledaren',
            text: ['Plaketten är rätt. Tjugofyra stycken till lördag, och 2 maskintimmar.', 'Någon höjde varje "L Z+2" till Z+50 "för att gå fri från spännjärnen". Nedgången efter matar i F150, och nu matar den 52 mm luft varje gång.'],
            task: 'Få en plakett under 240 s. Ingen varning för spånbelastning: en avbruten Ø6 är priset för ordern.',
            debrief: 'Snabbtransport till 2 över plåten, mata bara de sista 2 mm. Spännjärnen klaras av Z+50 i början och slutet, inte mellan spåren på samma plåt.' },
          u5: { title: 'Mätt och fakturerad', speaker: 'Kontrollen och kontoret',
            text: ['Sista plaketten på bordet: ringen, navet, stjärnan och varje botten mäts.', 'Sedan räkningen: varje körning du gjorde står på den.'],
            task: 'Kör det färdiga programmet en gång till. Alla mått inom tolerans, cykeln under 240 s.',
            debrief: 'Plaketterna är levererade. Räkningen visar vad vägen hit kostade.' }
        }
      }
    }
  };

  JOBS.add(job);
  if (typeof module !== 'undefined') module.exports = job;
})();
