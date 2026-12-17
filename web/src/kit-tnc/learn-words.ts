// learn-words.ts - the Klartext words of the learning pages (P1 5b: "each Klartext word and cycle"), in English and Swedish.
// Every word here is one the engine really runs (server/crates/tnc-core/src/parse.rs: the block kinds), each with ONE small
// complete program. tests/learn.test.mjs reads the built pages and feeds each program to the engine; `expect` is the
// last position the program must end at, so the page's claim is checked and not only "no error".
// The cycles (CYCL DEF numbers) are not listed here: their names, parameters and example values come from sim/dialogs.js
// through scripts/learn-facts.mjs; only their prose (CYCLE_TEXT) and the group names are written here.
// The Swedish is written for this site: HEIDENHAIN's own Swedish dialog wording is not public (sim/i18n.js says the same).

export type Lang = 'sv' | 'en';
export interface Txt { lead: string; parts: [string, string][]; note?: string }
export interface Word {
  id: string;
  group: 'program' | 'tool' | 'contour' | 'flow' | 'param';
  name: string; // what a programmer types
  short: { en: string; sv: string };
  en: Txt;
  sv: Txt;
  body: string[]; // the lines between the frame's TOOL CALL and END PGM
  tool?: string; // TOOL DEF's L and R words when the example needs another cutter
  expect?: { x?: number; y?: number; z?: number }; // where the program's last move ends
  mustRun?: boolean; // true (default): the engine runs it without an error
}

/** The frame every word example sits in: the same head for each, so a page shows exactly what the engine ran. */
export function wordProgram(w: Pick<Word, 'id' | 'body' | 'tool'>): string {
  const name = w.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'EX';
  return ['BEGIN PGM ' + name + ' MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-40', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL DEF 1 ' + (w.tool ?? 'L+0 R+5'), 'TOOL CALL 1 Z S3000', ...w.body, 'END PGM ' + name + ' MM'].join('\n');
}

const START = ['L Z+50 R0 FMAX', 'L X+10 Y+10 R0 FMAX', 'L Z-5 R0 F500 M3'];
const END = ['L Z+50 R0 FMAX M2'];

export const WORDS: Word[] = [
  {
    id: 'begin-end-pgm', group: 'program', name: 'BEGIN PGM / END PGM', short: { en: 'program start and end', sv: 'programmets början och slut' },
    en: { lead: 'Every program starts with BEGIN PGM and ends with END PGM. Both carry the program name and the unit, MM or INCH.',
      parts: [['BEGIN PGM NAME MM', 'opens the program NAME; MM sets millimetres (INCH sets inches)'], ['END PGM NAME MM', 'closes it; the name and the unit must be the same as in BEGIN PGM']] },
    sv: { lead: 'Varje program börjar med BEGIN PGM och slutar med END PGM. Båda bär programnamnet och måttenheten, MM eller INCH.',
      parts: [['BEGIN PGM NAMN MM', 'öppnar programmet NAMN; MM ger millimeter (INCH ger tum)'], ['END PGM NAMN MM', 'stänger det; namn och enhet ska vara samma som i BEGIN PGM']] },
    body: [...START.slice(0, 1), 'L X+50 Y+50 R0 FMAX', ...END], expect: { x: 50, y: 50, z: 50 },
  },
  {
    id: 'blk-form', group: 'program', name: 'BLK FORM', short: { en: 'the blank', sv: 'råämnet' },
    en: { lead: 'BLK FORM describes the workpiece blank as a box: block 0.1 gives one corner (the minimum point), block 0.2 the opposite corner (the maximum point).',
      parts: [['BLK FORM 0.1 Z X+0 Y+0 Z-40', 'the spindle axis Z and the corner with the lowest X, Y and Z'], ['BLK FORM 0.2 X+100 Y+100 Z+0', 'the opposite corner: here a blank 100 x 100 mm and 40 mm deep, top face at Z+0']],
      note: 'Every example on this site starts with these two blocks; the simulator draws the blank from them.' },
    sv: { lead: 'BLK FORM beskriver råämnet som en låda: block 0.1 anger det ena hörnet (minimipunkten), block 0.2 det motsatta hörnet (maximipunkten).',
      parts: [['BLK FORM 0.1 Z X+0 Y+0 Z-40', 'spindelaxeln Z och hörnet med lägst X, Y och Z'], ['BLK FORM 0.2 X+100 Y+100 Z+0', 'det motsatta hörnet: här ett ämne på 100 x 100 mm och 40 mm djupt, ovansidan i Z+0']],
      note: 'Varje exempel på den här sidan börjar med de två blocken; simulatorn ritar ämnet efter dem.' },
    body: [...START.slice(0, 1), 'L X+20 Y+20 R0 FMAX', ...END], expect: { x: 20, y: 20, z: 50 },
  },
  {
    id: 'tool-def', group: 'tool', name: 'TOOL DEF', short: { en: 'define a tool', sv: 'definiera ett verktyg' },
    en: { lead: 'TOOL DEF gives a tool its number, its length L and its radius R. The control uses the radius for radius compensation and the length for the Z position.',
      parts: [['TOOL DEF 1', 'the tool number'], ['L+0', 'the tool length against the zero tool, here 0'], ['R+5', 'the tool radius, here 5 mm (a 10 mm cutter)']] },
    sv: { lead: 'TOOL DEF ger ett verktyg sitt nummer, sin längd L och sin radie R. Styrningen använder radien för radiekompenseringen och längden för Z-läget.',
      parts: [['TOOL DEF 1', 'verktygsnumret'], ['L+0', 'verktygslängden mot nollverktyget, här 0'], ['R+5', 'verktygsradien, här 5 mm (en fräs på 10 mm)']] },
    body: [...START.slice(0, 1), 'L X+30 Y+30 R0 FMAX', ...END], expect: { x: 30, y: 30, z: 50 },
  },
  {
    id: 'tool-call', group: 'tool', name: 'TOOL CALL', short: { en: 'call a tool', sv: 'anropa ett verktyg' },
    en: { lead: 'TOOL CALL puts a defined tool into the spindle, names the spindle axis and sets the spindle speed S in revolutions per minute.',
      parts: [['TOOL CALL 1', 'the number given in TOOL DEF'], ['Z', 'the tool axis'], ['S3000', 'spindle speed 3000 rpm; M3 in a later block starts the spindle']] },
    sv: { lead: 'TOOL CALL sätter in ett definierat verktyg i spindeln, anger verktygsaxeln och ställer in spindelvarvtalet S i varv per minut.',
      parts: [['TOOL CALL 1', 'numret från TOOL DEF'], ['Z', 'verktygsaxeln'], ['S3000', 'spindelvarvtal 3000 varv/min; M3 i ett senare block startar spindeln']] },
    body: [...START.slice(0, 1), 'L X+30 Y+60 R0 FMAX', ...END], expect: { x: 30, y: 60, z: 50 },
  },
  {
    id: 'l', group: 'contour', name: 'L', short: { en: 'straight line', sv: 'rätlinje' },
    en: { lead: 'L moves the tool in a straight line to the position given. Words you leave out keep their value from the block before.',
      parts: [['L', 'the line (linear) block'], ['X+90 Y+10', 'the end point; + or - is the sign, IX or IY would be an incremental step'], ['R0', 'no radius compensation (RL and RR switch it on)'], ['F300', 'the feed rate in mm/min; FMAX is rapid traverse'], ['M3', 'an optional miscellaneous function, here the spindle on']] },
    sv: { lead: 'L flyttar verktyget i en rät linje till den angivna positionen. Ord du utelämnar behåller sitt värde från blocket före.',
      parts: [['L', 'rätlinjeblocket'], ['X+90 Y+10', 'slutpunkten; + eller - är tecknet, IX eller IY vore ett inkrementellt steg'], ['R0', 'ingen radiekompensering (RL och RR slår på den)'], ['F300', 'matningen i mm/min; FMAX är snabbtransport'], ['M3', 'en valfri hjälpfunktion, här spindeln på']] },
    body: [...START, 'L X+90 Y+10 R0 F300', 'L X+90 Y+90', ...END], expect: { x: 90, y: 90, z: 50 },
  },
  {
    id: 'lp', group: 'contour', name: 'LP', short: { en: 'straight line in polar coordinates', sv: 'rätlinje i polära koordinater' },
    en: { lead: 'LP is a straight line whose end point is given by a polar radius PR and a polar angle PA around the pole set with CC.',
      parts: [['CC X+50 Y+50', 'the pole: the centre the polar coordinates count from'], ['PR+40', 'the distance from the pole in mm'], ['PA+90', 'the angle from the X axis in degrees, counter-clockwise positive']] },
    sv: { lead: 'LP är en rätlinje vars slutpunkt anges med en polär radie PR och en polär vinkel PA kring polen som sätts med CC.',
      parts: [['CC X+50 Y+50', 'polen: den mittpunkt de polära koordinaterna räknas från'], ['PR+40', 'avståndet från polen i mm'], ['PA+90', 'vinkeln från X-axeln i grader, moturs är positivt']] },
    body: ['CC X+50 Y+50', 'L Z+50 R0 FMAX', 'LP PR+40 PA+0 R0 FMAX', 'L Z-5 R0 F500 M3', 'LP PA+90 R0 F300', 'LP PA+180', ...END], expect: { x: 10, y: 50, z: 50 },
  },
  {
    id: 'cc', group: 'contour', name: 'CC', short: { en: 'circle centre', sv: 'cirkelcentrum' },
    en: { lead: 'CC sets the circle centre (and the pole of the polar coordinates). It moves nothing by itself; the arc blocks C, CP and CT after it use it.',
      parts: [['CC X+50 Y+50', 'the centre point in the working plane'], ['C X+50 Y+80 DR+', 'an arc around that centre, counter-clockwise, from the start point to X50 Y80']] },
    sv: { lead: 'CC anger cirkelcentrum (och polen för de polära koordinaterna). Blocket flyttar ingenting själv; bågblocken C, CP och CT efter det använder det.',
      parts: [['CC X+50 Y+50', 'mittpunkten i arbetsplanet'], ['C X+50 Y+80 DR+', 'en båge kring den mittpunkten, moturs, från startpunkten till X50 Y80']] },
    body: ['L Z+50 R0 FMAX', 'L X+80 Y+50 R0 FMAX', 'L Z-5 R0 F500 M3', 'CC X+50 Y+50', 'C X+50 Y+80 DR+ F300', ...END], expect: { x: 50, y: 80, z: 50 },
  },
  {
    id: 'c', group: 'contour', name: 'C', short: { en: 'circular arc around a centre', sv: 'cirkelbåge kring ett centrum' },
    en: { lead: 'C draws a circular arc to the end point around the centre set by CC. DR gives the direction: DR+ counter-clockwise, DR- clockwise. With the end point equal to the start point it draws a full circle.',
      parts: [['C X+80 DR+', 'the end point X80 with Y left out: it equals the start, so this is a full circle'], ['DR+', 'counter-clockwise (DR- is clockwise)']] },
    sv: { lead: 'C ritar en cirkelbåge till slutpunkten kring centrum som satts med CC. DR anger riktningen: DR+ moturs, DR- medurs. Är slutpunkten lika med startpunkten blir det en hel cirkel.',
      parts: [['C X+80 DR+', 'slutpunkten X80 där Y utelämnats: den är lika med starten, så det blir en hel cirkel'], ['DR+', 'moturs (DR- är medurs)']] },
    body: ['CC X+50 Y+50', 'L Z+50 R0 FMAX', 'L X+80 Y+50 R0 FMAX', 'L Z-5 R0 F500 M3', 'C X+80 DR+ F300', ...END], expect: { x: 80, y: 50, z: 50 },
  },
  {
    id: 'cr', group: 'contour', name: 'CR', short: { en: 'circular arc with a radius', sv: 'cirkelbåge med radie' },
    en: { lead: 'CR draws a circular arc from the end point and the radius, with no centre needed. The sign of R says which of the two possible arcs: R+ the one under 180 degrees, R- the one over.',
      parts: [['CR X+40 Y+10', 'the end point of the arc'], ['R+25', 'the arc radius in mm (plus: smaller arc)'], ['DR+', 'the direction of rotation']] },
    sv: { lead: 'CR ritar en cirkelbåge utifrån slutpunkt och radie, utan att något centrum behövs. Tecknet på R väljer vilken av de två möjliga bågarna: R+ den under 180 grader, R- den över.',
      parts: [['CR X+40 Y+10', 'bågens slutpunkt'], ['R+25', 'bågens radie i mm (plus: den mindre bågen)'], ['DR+', 'rotationsriktningen']] },
    body: [...START, 'CR X+40 Y+10 R+25 DR+ F300', ...END], expect: { x: 40, y: 10, z: 50 },
  },
  {
    id: 'ct', group: 'contour', name: 'CT', short: { en: 'tangential arc', sv: 'tangentiell båge' },
    en: { lead: 'CT draws a circular arc that joins the previous element tangentially, so the path continues without a corner. The previous block can be a line or an arc.',
      parts: [['L X+40 Y+10', 'the line before sets the direction the arc leaves in'], ['CT X+60 Y+30', 'the arc to X60 Y30; the control finds the centre so the arc is tangent']] },
    sv: { lead: 'CT ritar en cirkelbåge som ansluter tangentiellt till föregående element, så att banan fortsätter utan hörn. Föregående block kan vara en linje eller en båge.',
      parts: [['L X+40 Y+10', 'linjen före bestämmer riktningen bågen lämnar i'], ['CT X+60 Y+30', 'bågen till X60 Y30; styrningen hittar centrum så att bågen blir tangent']] },
    body: [...START, 'L X+40 Y+10 R0 F300', 'CT X+60 Y+30', ...END], expect: { x: 60, y: 30, z: 50 },
  },
  {
    id: 'cp', group: 'contour', name: 'CP', short: { en: 'circular arc in polar coordinates', sv: 'cirkelbåge i polära koordinater' },
    en: { lead: 'CP draws a circular arc around the pole set with CC, to the polar angle PA. The radius is the distance the tool already has from the pole. With IPA the angle is incremental, and IZ adds a helix.',
      parts: [['CC X+50 Y+50', 'the pole'], ['CP PA+90', 'the arc to the angle 90 degrees'], ['DR+', 'counter-clockwise']] },
    sv: { lead: 'CP ritar en cirkelbåge kring polen som satts med CC, till den polära vinkeln PA. Radien är det avstånd verktyget redan har från polen. Med IPA är vinkeln inkrementell, och IZ lägger till en skruvlinje.',
      parts: [['CC X+50 Y+50', 'polen'], ['CP PA+90', 'bågen till vinkeln 90 grader'], ['DR+', 'moturs']] },
    body: ['CC X+50 Y+50', 'L Z+50 R0 FMAX', 'LP PR+30 PA+0 R0 FMAX', 'L Z-5 R0 F500 M3', 'CP PA+90 DR+ F300', ...END], expect: { x: 50, y: 80, z: 50 },
  },
  {
    id: 'ctp', group: 'contour', name: 'CTP', short: { en: 'tangential arc in polar coordinates', sv: 'tangentiell båge i polära koordinater' },
    en: { lead: 'CTP is the tangential arc of CT with its end point given in polar coordinates, PR and PA, around the pole set with CC.',
      parts: [['CC X+50 Y+50', 'the pole'], ['CTP PR+30 PA+90', 'the arc, tangent to the line before, to the point 30 mm from the pole at 90 degrees']] },
    sv: { lead: 'CTP är den tangentiella bågen CT med slutpunkten angiven i polära koordinater, PR och PA, kring polen som satts med CC.',
      parts: [['CC X+50 Y+50', 'polen'], ['CTP PR+30 PA+90', 'bågen, tangent mot linjen före, till punkten 30 mm från polen vid 90 grader']] },
    body: ['CC X+50 Y+50', ...START, 'L X+10 Y+50 R0 F300', 'L X+30 Y+50', 'CTP PR+30 PA+90', ...END], expect: { x: 50, y: 80, z: 50 },
  },
  {
    id: 'rnd', group: 'contour', name: 'RND', short: { en: 'corner rounding', sv: 'hörnavrundning' },
    en: { lead: 'RND rounds the corner between the block before and the block after it with a tangential arc of the radius R. Put it between the two blocks that form the corner.',
      parts: [['L X+90 Y+10', 'the first side of the corner'], ['RND R10', 'a rounding arc of radius 10 mm at the corner'], ['L X+90 Y+90', 'the second side']] },
    sv: { lead: 'RND rundar hörnet mellan blocket före och blocket efter med en tangentiell båge med radien R. Lägg det mellan de två block som bildar hörnet.',
      parts: [['L X+90 Y+10', 'hörnets första sida'], ['RND R10', 'en rundningsbåge med radie 10 mm i hörnet'], ['L X+90 Y+90', 'den andra sidan']] },
    body: [...START, 'L X+90 Y+10 R0 F300', 'RND R10', 'L X+90 Y+90', ...END], expect: { x: 90, y: 90, z: 50 },
  },
  {
    id: 'chf', group: 'contour', name: 'CHF', short: { en: 'chamfer', sv: 'fasning' },
    en: { lead: 'CHF cuts the corner between the block before and the block after it with a straight chamfer. The number is the length of the chamfer side along each element.',
      parts: [['L X+90 Y+10', 'the first side of the corner'], ['CHF 10', 'a chamfer, 10 mm along each side'], ['L X+90 Y+90', 'the second side']] },
    sv: { lead: 'CHF kapar hörnet mellan blocket före och blocket efter med en rak fas. Talet är fasens sidlängd längs vartdera elementet.',
      parts: [['L X+90 Y+10', 'hörnets första sida'], ['CHF 10', 'en fas, 10 mm längs varje sida'], ['L X+90 Y+90', 'den andra sidan']] },
    body: [...START, 'L X+90 Y+10 R0 F300', 'CHF 10', 'L X+90 Y+90', ...END], expect: { x: 90, y: 90, z: 50 },
  },
  {
    id: 'appr', group: 'contour', name: 'APPR', short: { en: 'approach the contour', sv: 'inkörning mot konturen' },
    en: { lead: 'APPR moves the tool onto the contour on a line or an arc, and switches radius compensation on in the same block, so the tool meets the first contour point without a mark.',
      parts: [['APPR LCT', 'a line and a tangential arc (LT: line tangent, LN: line normal, CT: arc tangent)'], ['X+5 Y+5', 'the first contour point'], ['R5', 'the radius of the approach arc'], ['RL', 'radius compensation, tool left of the contour'], ['F300', 'the feed rate for the approach']] },
    sv: { lead: 'APPR för verktyget in på konturen längs en linje eller en båge och slår på radiekompenseringen i samma block, så att verktyget möter den första konturpunkten utan märke.',
      parts: [['APPR LCT', 'en linje och en tangentiell båge (LT: tangentiell linje, LN: normal linje, CT: tangentiell båge)'], ['X+5 Y+5', 'den första konturpunkten'], ['R5', 'inkörningsbågens radie'], ['RL', 'radiekompensering, verktyget till vänster om konturen'], ['F300', 'matningen under inkörningen']] },
    body: ['L Z+50 R0 FMAX', 'L X-10 Y-10 R0 FMAX', 'L Z-5 R0 F1000 M3', 'APPR LCT X+5 Y+5 R5 RL F300', 'L Y+85', 'L X+85', 'L Z+50 R0 FMAX M2'], tool: 'L+0 R+10',
  },
  {
    id: 'dep', group: 'contour', name: 'DEP', short: { en: 'depart from the contour', sv: 'utkörning från konturen' },
    en: { lead: 'DEP leaves the contour on a line or an arc and switches radius compensation off, so the tool is lifted off the finished wall without a mark.',
      parts: [['DEP LCT', 'a line and a tangential arc away from the contour'], ['X-20 Y-20', 'the point to leave to'], ['R5', 'the radius of the departure arc'], ['F1000', 'the feed rate of the departure']] },
    sv: { lead: 'DEP lämnar konturen längs en linje eller en båge och slår av radiekompenseringen, så att verktyget lyfts från den färdiga väggen utan märke.',
      parts: [['DEP LCT', 'en linje och en tangentiell båge bort från konturen'], ['X-20 Y-20', 'punkten verktyget lämnar till'], ['R5', 'utkörningsbågens radie'], ['F1000', 'matningen under utkörningen']] },
    body: ['L Z+50 R0 FMAX', 'L X-10 Y-10 R0 FMAX', 'L Z-5 R0 F1000 M3', 'APPR LCT X+5 Y+5 R5 RL F300', 'L Y+85', 'L X+85', 'DEP LCT X+120 Y+120 R5 F1000', 'L Z+50 R0 FMAX M2'], tool: 'L+0 R+10',
  },
  {
    id: 'rl-rr', group: 'contour', name: 'RL / RR / R0', short: { en: 'tool radius compensation', sv: 'verktygsradiekompensering' },
    en: { lead: 'RL and RR make the control move the tool centre offset from the programmed contour by the tool radius, so you program the part and not the cutter. RL: the tool runs left of the contour in the travel direction; RR: right. R0 switches it off.',
      parts: [['L X+10 Y+10 RL F300', 'switches RL on at this block, in the direction of the next one'], ['L X+90 ...', 'the following blocks are offset by the radius from TOOL DEF'], ['L X+50 Y+50 R0', 'R0 switches the compensation off again']],
      note: 'Going from RL straight to RR is refused; pass through R0 between them.' },
    sv: { lead: 'RL och RR gör att styrningen flyttar verktygscentrum förskjutet från den programmerade konturen med verktygsradien, så att du programmerar detaljen och inte fräsen. RL: verktyget går till vänster om konturen i färdriktningen; RR: till höger. R0 slår av kompenseringen.',
      parts: [['L X+10 Y+10 RL F300', 'slår på RL i det här blocket, i riktning mot nästa'], ['L X+90 ...', 'följande block förskjuts med radien från TOOL DEF'], ['L X+50 Y+50 R0', 'R0 slår av kompenseringen igen']],
      note: 'Att gå direkt från RL till RR avvisas; gå via R0 emellan.' },
    body: ['L X+50 Y+50 R0 FMAX', 'L Z-5 F500 M3', 'L X+10 Y+10 RL F300', 'L X+90', 'L Y+90', 'L X+10', 'L Y+10', 'L X+50 Y+50 R0', 'L Z+50 R0 FMAX M2'], expect: { x: 50, y: 50, z: 50 },
  },
  {
    id: 'lbl', group: 'flow', name: 'LBL / CALL LBL', short: { en: 'labels, repeats and subprograms', sv: 'etiketter, upprepningar och underprogram' },
    en: { lead: 'LBL gives a place in the program a number. CALL LBL jumps to it: with REP it repeats the blocks between the label and the call, without REP it runs a subprogram that ends at LBL 0 and then returns.',
      parts: [['LBL 1', 'sets label 1'], ['CALL LBL 1 REP 3/3', 'repeats the blocks from LBL 1 three more times'], ['CALL LBL 10', 'runs the subprogram at LBL 10'], ['LBL 0', 'ends a subprogram; the program goes back to the block after the call']] },
    sv: { lead: 'LBL ger ett ställe i programmet ett nummer. CALL LBL hoppar dit: med REP upprepas blocken mellan etiketten och anropet, utan REP körs ett underprogram som slutar vid LBL 0 och sedan återvänder.',
      parts: [['LBL 1', 'sätter etikett 1'], ['CALL LBL 1 REP 3/3', 'upprepar blocken från LBL 1 tre gånger till'], ['CALL LBL 10', 'kör underprogrammet vid LBL 10'], ['LBL 0', 'avslutar ett underprogram; programmet går tillbaka till blocket efter anropet']] },
    body: ['L Z+50 R0 FMAX', 'L X+10 Y+10 R0 FMAX', 'LBL 1', 'L IX+10 R0 FMAX', 'CALL LBL 1 REP 3/3', 'CALL LBL 10', 'L Z+50 R0 FMAX M2', 'LBL 10', 'L IY+20 R0 FMAX', 'LBL 0'], expect: { x: 50, y: 30, z: 50 },
  },
  {
    id: 'cycl-call', group: 'flow', name: 'CYCL CALL', short: { en: 'run the defined cycle', sv: 'kör den definierade cykeln' },
    en: { lead: 'CYCL DEF only defines a cycle. CYCL CALL runs it at the position the tool is at. M99 at the end of a positioning block does the same.',
      parts: [['CYCL DEF 200 DRILLING', 'defines the cycle and its Q parameters'], ['L X+50 Y+50 R0 FMAX', 'moves to the hole position'], ['CYCL CALL', 'runs the cycle there']] },
    sv: { lead: 'CYCL DEF definierar bara en cykel. CYCL CALL kör den där verktyget befinner sig. M99 i slutet av ett positioneringsblock gör detsamma.',
      parts: [['CYCL DEF 200 DRILLING', 'definierar cykeln och dess Q-parametrar'], ['L X+50 Y+50 R0 FMAX', 'flyttar till hålläget'], ['CYCL CALL', 'kör cykeln där']] },
    body: ['L Z+50 R0 FMAX M3', 'CYCL DEF 200 DRILLING', ' Q200=2', ' Q201=-15', ' Q206=150', ' Q202=5', ' Q210=0', ' Q203=+0', ' Q204=50', ' Q211=0', 'L X+50 Y+50 R0 FMAX', 'CYCL CALL', 'L Z+50 R0 FMAX M2'], expect: { x: 50, y: 50, z: 50 },
  },
  {
    id: 'stop', group: 'flow', name: 'STOP', short: { en: 'program stop', sv: 'programstopp' },
    en: { lead: 'STOP halts the program run at that block. The operator can look at the part, change something and start again.',
      parts: [['STOP', 'the program stops before the next block']] },
    sv: { lead: 'STOP stoppar programkörningen vid det blocket. Operatören kan titta på detaljen, ändra något och starta igen.',
      parts: [['STOP', 'programmet stannar före nästa block']] },
    body: ['L Z+50 R0 FMAX', 'L X+30 Y+30 R0 FMAX', 'STOP', 'L X+60 Y+60 R0 FMAX', ...END], expect: { x: 60, y: 60, z: 50 },
  },
  {
    id: 'q', group: 'param', name: 'Q parameters', short: { en: 'variables and formulas', sv: 'variabler och formler' },
    en: { lead: 'A Q parameter holds a number. You assign one with Q1 = ..., calculate with + - * / and functions such as SQRT, SIN and COS, and use it in place of a number in a block: X+Q2.',
      parts: [['Q1 = 20', 'puts 20 in Q1'], ['Q2 = Q1 * 2 + 5', 'a formula: 45'], ['Q3 = COS 60 * 40', 'functions work on the number after them: 20'], ['L X+Q2 Y+Q3', 'a parameter in place of a coordinate']] },
    sv: { lead: 'En Q-parameter innehåller ett tal. Du tilldelar den med Q1 = ..., räknar med + - * / och funktioner som SQRT, SIN och COS, och använder den i stället för ett tal i ett block: X+Q2.',
      parts: [['Q1 = 20', 'lägger 20 i Q1'], ['Q2 = Q1 * 2 + 5', 'en formel: 45'], ['Q3 = COS 60 * 40', 'funktioner verkar på talet efter dem: 20'], ['L X+Q2 Y+Q3', 'en parameter i stället för en koordinat']] },
    body: ['Q1 = 20', 'Q2 = Q1 * 2 + 5', 'Q3 = COS 60 * 40', 'L Z+50 R0 FMAX', 'L X+Q2 Y+Q3 R0 FMAX', ...END], expect: { x: 45, y: 20, z: 50 },
  },
  {
    id: 'fn-arith', group: 'param', name: 'FN 0 to FN 5', short: { en: 'arithmetic on Q parameters', sv: 'räkning med Q-parametrar' },
    en: { lead: 'The FN functions 0 to 5 do one calculation each and store the result in a Q parameter: assign, add, subtract, multiply, divide and square root.',
      parts: [['FN 0: Q1 = +50', 'assign'], ['FN 1: Q2 = +Q1 + +10', 'add: 60'], ['FN 2: Q3 = +Q2 - +20', 'subtract: 40'], ['FN 3: Q4 = +Q3 * +2', 'multiply: 80'], ['FN 4: Q5 = +Q4 DIV +4', 'divide: 20'], ['FN 5: Q6 = SQRT +16', 'square root: 4']] },
    sv: { lead: 'FN-funktionerna 0 till 5 gör en räkning vardera och lagrar resultatet i en Q-parameter: tilldela, addera, subtrahera, multiplicera, dividera och kvadratrot.',
      parts: [['FN 0: Q1 = +50', 'tilldela'], ['FN 1: Q2 = +Q1 + +10', 'addera: 60'], ['FN 2: Q3 = +Q2 - +20', 'subtrahera: 40'], ['FN 3: Q4 = +Q3 * +2', 'multiplicera: 80'], ['FN 4: Q5 = +Q4 DIV +4', 'dividera: 20'], ['FN 5: Q6 = SQRT +16', 'kvadratrot: 4']] },
    body: ['FN 0: Q1 = +50', 'FN 1: Q2 = +Q1 + +10', 'FN 2: Q3 = +Q2 - +20', 'FN 3: Q4 = +Q3 * +2', 'FN 4: Q5 = +Q4 DIV +4', 'FN 5: Q6 = SQRT +16', 'L Z+50 R0 FMAX', 'L X+Q5 Y+Q6 R0 FMAX', ...END], expect: { x: 20, y: 4, z: 50 },
  },
  {
    id: 'fn-trig', group: 'param', name: 'FN 6, 7, 8 and 13', short: { en: 'sine, cosine, length and angle', sv: 'sinus, cosinus, längd och vinkel' },
    en: { lead: 'FN 6 and FN 7 give the sine and cosine of an angle in degrees. FN 8 gives the length of the diagonal, the square root of the sum of two squares. FN 13 gives the angle of a vector.',
      parts: [['FN 6: Q1 = SIN +30', 'sine of 30 degrees: 0.5'], ['FN 7: Q2 = COS +60', 'cosine of 60 degrees: 0.5'], ['FN 8: Q3 = +3 LEN +4', 'the root of 3 squared plus 4 squared: 5'], ['FN 13: Q4 = +4 ANG +4', 'the angle of the vector 4, 4: 45 degrees']] },
    sv: { lead: 'FN 6 och FN 7 ger sinus och cosinus för en vinkel i grader. FN 8 ger diagonalens längd, kvadratroten ur summan av två kvadrater. FN 13 ger en vektors vinkel.',
      parts: [['FN 6: Q1 = SIN +30', 'sinus för 30 grader: 0,5'], ['FN 7: Q2 = COS +60', 'cosinus för 60 grader: 0,5'], ['FN 8: Q3 = +3 LEN +4', 'roten ur 3 i kvadrat plus 4 i kvadrat: 5'], ['FN 13: Q4 = +4 ANG +4', 'vinkeln för vektorn 4, 4: 45 grader']] },
    body: ['FN 6: Q1 = SIN +30', 'FN 7: Q2 = COS +60', 'FN 8: Q3 = +3 LEN +4', 'FN 13: Q4 = +4 ANG +4', 'L Z+50 R0 FMAX', 'L X+Q3 Y+Q4 R0 FMAX', ...END], expect: { x: 5, y: 45, z: 50 },
  },
  {
    id: 'fn-jump', group: 'param', name: 'FN 9 to FN 12', short: { en: 'conditional jumps', sv: 'villkorliga hopp' },
    en: { lead: 'FN 9 to FN 12 jump to a label if a comparison holds: equal (EQU), not equal (NE), greater than (GT) and less than (LT). With a jump back to an earlier label the program loops.',
      parts: [['FN 9: IF +Q1 EQU +Q2 GOTO LBL 1', 'jump if Q1 equals Q2'], ['FN 10 ... NE', 'jump if they differ'], ['FN 11 ... GT', 'jump if the first is greater'], ['FN 12: IF +Q1 LT +40 GOTO LBL 1', 'jump if Q1 is less than 40: here the loop runs until Q1 reaches 40']] },
    sv: { lead: 'FN 9 till FN 12 hoppar till en etikett om en jämförelse stämmer: lika (EQU), skilda (NE), större än (GT) och mindre än (LT). Med ett hopp bakåt till en tidigare etikett blir programmet en slinga.',
      parts: [['FN 9: IF +Q1 EQU +Q2 GOTO LBL 1', 'hoppa om Q1 är lika med Q2'], ['FN 10 ... NE', 'hoppa om de skiljer sig'], ['FN 11 ... GT', 'hoppa om det första är större'], ['FN 12: IF +Q1 LT +40 GOTO LBL 1', 'hoppa om Q1 är mindre än 40: här går slingan tills Q1 nått 40']] },
    body: ['FN 0: Q1 = +0', 'L Z+50 R0 FMAX', 'LBL 1', 'FN 1: Q1 = +Q1 + +10', 'L X+Q1 Y+10 R0 FMAX', 'FN 12: IF +Q1 LT +40 GOTO LBL 1', ...END], expect: { x: 40, y: 10, z: 50 },
  },
  {
    id: 'fn-error', group: 'param', name: 'FN 14', short: { en: 'raise an error', sv: 'framkalla ett fel' },
    en: { lead: 'FN 14 stops the program with an error message and a number you choose, so a program can refuse bad input itself. The example guards it with a jump: the error is only reached when the test fails.',
      parts: [['FN 12: IF +Q1 LT +10 GOTO LBL 99', 'Q1 is fine: skip the error'], ['FN 14: ERROR = 1000', 'would stop the run with error 1000'], ['LBL 99', 'where the program goes on']] },
    sv: { lead: 'FN 14 stoppar programmet med ett felmeddelande och ett nummer du väljer, så att ett program självt kan vägra dåliga värden. Exemplet skyddar det med ett hopp: felet nås bara när testet misslyckas.',
      parts: [['FN 12: IF +Q1 LT +10 GOTO LBL 99', 'Q1 är i ordning: hoppa över felet'], ['FN 14: ERROR = 1000', 'skulle stoppa körningen med fel 1000'], ['LBL 99', 'där programmet fortsätter']] },
    body: ['FN 0: Q1 = +5', 'FN 12: IF +Q1 LT +10 GOTO LBL 99', 'FN 14: ERROR = 1000', 'LBL 99', 'L Z+50 R0 FMAX', 'L X+30 Y+30 R0 FMAX', ...END], expect: { x: 30, y: 30, z: 50 },
  },
];

export const GROUP_NAME: Record<Word['group'] | 'cycle', Record<Lang, string>> = {
  program: { en: 'The program frame', sv: 'Programramen' },
  tool: { en: 'Tools', sv: 'Verktyg' },
  contour: { en: 'Contour: lines, arcs and compensation', sv: 'Kontur: linjer, bågar och kompensering' },
  flow: { en: 'Program flow', sv: 'Programflöde' },
  param: { en: 'Q parameters and FN functions', sv: 'Q-parametrar och FN-funktioner' },
  cycle: { en: 'Cycles (CYCL DEF)', sv: 'Cykler (CYCL DEF)' },
};

export const CYCLE_GROUP: Record<string, Record<Lang, string>> = {
  DRILL: { en: 'Drilling and boring', sv: 'Borrning och urborrning' },
  TAP: { en: 'Tapping and threads', sv: 'Gängning och gängfräsning' },
  POCKET: { en: 'Pockets, studs and slots', sv: 'Fickor, tappar och spår' },
  PATTERN: { en: 'Point patterns', sv: 'Punktmönster' },
  SURFACE: { en: 'Surface milling', sv: 'Ytfräsning' },
  TRANSF: { en: 'Coordinate transformation', sv: 'Koordinattransformering' },
  SPECIAL: { en: 'Special cycles', sv: 'Specialcykler' },
  SL: { en: 'SL cycles (contour pockets)', sv: 'SL-cykler (konturfickor)' },
};

/** One sentence per cycle: what it does. [English, Swedish]. */
export const CYCLE_TEXT: Record<number, [string, string]> = {
  1: ['The older peck-drilling cycle: drills to the depth in steps, retracting between them.', 'Den äldre pickborrningscykeln: borrar till djupet i steg och backar mellan stegen.'],
  2: ['The older tapping cycle for a floating tap holder: feeds in to the depth and back out.', 'Den äldre gängningscykeln för flytande gänghållare: matar in till djupet och ut igen.'],
  3: ['Mills a straight slot: roughs it in plunging steps and finishes the contour at the floor.', 'Fräser ett rakt spår: skrubbar det i nedmatningssteg och slutbearbetar konturen på botten.'],
  4: ['Mills a rectangular pocket in layers, from the middle out to the walls.', 'Fräser en rektangulär ficka i lager, från mitten och ut mot väggarna.'],
  5: ['Mills a circular pocket: plunges at the centre and spirals out, layer by layer.', 'Fräser en rund ficka: matar ned i centrum och spiralar utåt, lager för lager.'],
  7: ['Shifts the datum (the zero point) by the values given; later blocks count from the new datum.', 'Flyttar nollpunkten med de angivna värdena; senare block räknas från den nya nollpunkten.'],
  8: ['Mirrors the contour about the axes named; later blocks run as a mirror image.', 'Spegelvänder konturen kring de angivna axlarna; senare block körs spegelvända.'],
  9: ['Holds the program for a set time in seconds.', 'Håller programmet stilla en angiven tid i sekunder.'],
  10: ['Rotates the working plane about the datum by an angle; later blocks run rotated.', 'Vrider arbetsplanet kring nollpunkten med en vinkel; senare block körs vridna.'],
  11: ['Scales the contour by a factor about the datum; later blocks run enlarged or reduced.', 'Skalar konturen med en faktor kring nollpunkten; senare block körs förstorade eller förminskade.'],
  14: ['Names the label numbers of the contour subprograms that make up the pocket and its islands, for the SL cycles.', 'Anger etikettnumren på de konturunderprogram som bildar fickan och dess öar, för SL-cyklerna.'],
  17: ['The older rigid-tapping cycle: the feed follows the spindle through the pitch, no floating holder.', 'Den äldre styva gängningscykeln: matningen följer spindeln via stigningen, ingen flytande hållare.'],
  18: ['Cuts a thread at the spindle speed and the pitch; it starts the spindle itself and stops it at the depth.', 'Skär en gänga med spindelvarvtal och stigning; den startar spindeln själv och stoppar den vid djupet.'],
  19: ['Tilts the working plane with the angles A, B and C, on a machine whose head or table can swivel.', 'Lutar arbetsplanet med vinklarna A, B och C, på en maskin vars huvud eller bord kan svängas.'],
  20: ['The contour data the SL cycles share: milling depth, path overlap, allowances, clearance height and direction.', 'De konturdata som SL-cyklerna delar: fräsdjup, banöverlapp, bearbetningsmån, säkerhetshöjd och riktning.'],
  21: ['Pilot drilling for an SL pocket: drills the holes where the rough-out tool will plunge.', 'Förborrning för en SL-ficka: borrar hålen där skrubbverktyget ska matas ned.'],
  22: ['Rough-out of an SL pocket: clears the area inside the contours layer by layer.', 'Skrubbning av en SL-ficka: tar bort materialet innanför konturerna lager för lager.'],
  23: ['Floor finishing of an SL pocket: finishes the bottom left by the rough-out.', 'Bottenslutbearbetning av en SL-ficka: slutbearbetar botten efter skrubbningen.'],
  24: ['Side finishing of an SL pocket: finishes the walls along the contour.', 'Sidoslutbearbetning av en SL-ficka: slutbearbetar väggarna längs konturen.'],
  25: ['Contour train: mills along a contour, open or closed, with the radius compensation of the contour subprogram.', 'Konturdragning: fräser längs en kontur, öppen eller sluten, med radiekompenseringen i konturunderprogrammet.'],
  32: ['Sets the tolerance allowed when the control smooths the path.', 'Anger den tolerans som tillåts när styrningen jämnar ut banan.'],
  200: ['Drills in steps of the plunging depth, with an optional dwell at the top and at the bottom.', 'Borrar i steg om nedmatningsdjupet, med valfri väntetid överst och på botten.'],
  201: ['Reams a hole to the depth, dwells at the bottom and retracts at its own feed.', 'Brotschar ett hål till djupet, väntar på botten och backar med egen matning.'],
  202: ['Bores a hole with a boring tool, then turns the spindle to an angle and lifts the tool off the wall before it retracts.', 'Borrar ur ett hål med ett urborrningsverktyg, vrider sedan spindeln till en vinkel och lyfter verktyget från väggen innan det backar.'],
  203: ['Drills like cycle 200 and adds a decrement, chip breaking and a smallest plunging depth.', 'Borrar som cykel 200 och lägger till minskning av steget, spånbrytning och ett minsta nedmatningsdjup.'],
  204: ['Back boring: the tool passes through the hole off-centre, is centred on the far side and bores back toward the surface.', 'Frånsidesborrning: verktyget går genom hålet förskjutet, centreras på baksidan och borrar tillbaka mot ytan.'],
  205: ['Peck drilling for deep holes: a decrement per peck, chip breaking and advanced stop distances.', 'Pickborrning för djupa hål: minskande steg, spånbrytning och förstoppavstånd.'],
  206: ['Tapping with a floating tap holder: feeds in to the depth, dwells and feeds out.', 'Gängning med flytande gänghållare: matar in till djupet, väntar och matar ut.'],
  207: ['Rigid tapping with no floating holder: the feed follows the spindle through the pitch.', 'Styv gängning utan flytande hållare: matningen följer spindeln via stigningen.'],
  208: ['Bore milling: an end mill cuts the hole to the nominal diameter along a helix.', 'Hålfräsning: en skaftfräs fräser hålet till nominell diameter längs en skruvlinje.'],
  209: ['Rigid tapping that backs off a little at set depths to break the chips.', 'Styv gängning som backar något vid angivna djup för att bryta spånorna.'],
  210: ['Mills a straight slot with a reciprocating plunge: roughs and finishes it in one cycle.', 'Fräser ett rakt spår med pendlande nedmatning: skrubbar och slutbearbetar det i en cykel.'],
  211: ['Mills a slot along an arc (a circular slot) in one cycle.', 'Fräser ett spår längs en cirkelbåge (ett cirkulärt spår) i en cykel.'],
  212: ['Finishes the walls and the floor of a rectangular pocket that is already roughed.', 'Slutbearbetar väggar och botten i en rektangulär ficka som redan är skrubbad.'],
  213: ['Finishes a rectangular stud (an island) that is already roughed.', 'Slutbearbetar en rektangulär tapp (en ö) som redan är skrubbad.'],
  214: ['Finishes a circular pocket that is already roughed.', 'Slutbearbetar en rund ficka som redan är skrubbad.'],
  215: ['Finishes a circular stud that is already roughed.', 'Slutbearbetar en rund tapp som redan är skrubbad.'],
  220: ['Repeats the last defined machining cycle at points on a circle (a pitch circle); needs a cycle defined before it.', 'Upprepar den senast definierade bearbetningscykeln i punkter på en cirkel (en delningscirkel); kräver en cykel definierad före.'],
  221: ['Repeats the last defined machining cycle at points in a grid of columns and lines; needs a cycle defined before it.', 'Upprepar den senast definierade bearbetningscykeln i punkter i ett rutnät av kolumner och rader; kräver en cykel definierad före.'],
  230: ['Faces a flat rectangular surface in several parallel passes.', 'Planfräser en plan rektangulär yta i flera parallella drag.'],
  231: ['Mills a ruled surface that runs between four points.', 'Fräser en linjerad yta som sträcker sig mellan fyra punkter.'],
  247: ['Sets the datum from a numbered row of the datum (preset) table.', 'Sätter nollpunkten från en numrerad rad i nollpunktstabellen.'],
  262: ['Thread milling with a thread mill on a helix; the sign of the pitch gives right-hand or left-hand thread.', 'Gängfräsning med gängfräs längs en skruvlinje; stigningens tecken ger höger- eller vänstergänga.'],
  263: ['Thread milling with a countersink chamfer at the front, in one cycle.', 'Gängfräsning med försänkningsfas i fronten, i en cykel.'],
  264: ['Drills the hole, then thread-mills it, in one cycle.', 'Borrar hålet och gängfräser det sedan, i en cykel.'],
  265: ['Mills the thread along one continuous helix, going down.', 'Fräser gängan längs en enda sammanhängande skruvlinje, nedåt.'],
  267: ['Mills an external thread on a stud.', 'Fräser en utvändig gänga på en tapp.'],
};
