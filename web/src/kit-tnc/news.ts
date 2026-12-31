// news.ts - the site's news: an index (posts newest first, then the version history), one post per version with its
// diagrams and charts, and the speed post (what is measured, what is gained, what is next).
// Pure data, Swedish and English, read by pages.ts. The newest entry's version must be the version in the root
// package.json (scripts/build-kit-pages.mjs stops when it is not). Nothing is a release before 1.0.
// Rule 7: no personal names here. The machinist who tests on a real TNC 430 is "the operator".

import type { Lang } from './site.ts';

type T = Record<Lang, string>;
interface Group { head: T; items: T[] }
interface Entry { version: string; date: string; state: T; lead: T; groups: Group[] }
interface Past { version: string; date: string; what: T }

/** Newest first. A new version is a new entry on top; the entry it replaces becomes one row of HISTORY. */
export const NEWS: Entry[] = [
  {
    version: '0.14.0',
    date: '2026-12-31',
    state: { sv: 'Pågående arbete, inte en release', en: 'Work in progress, not a release' },
    lead: {
      sv: 'Skicka in ditt eget program eller beskriv din maskin, direkt från simulatorn. Verkstaden i Play har fått tillbaka sina rätta färger, och de tre miljöerna ser nu ut som tre.',
      en: 'Send in your own program or describe your machine, straight from the simulator. The workshop in Play has its true colours back, and the three environments now look like three.',
    },
    groups: [
      {
        head: { sv: 'Nytt', en: 'New' },
        items: [
          {
            sv: '<b>Skicka in.</b> Under Inställningar, Maskin och verktyg. Ett formulär på GitHub öppnas ifyllt med programmet och dess verktyg, eller med maskinens axlar. Kommentarer och programnamn tas bort först, för där står ofta en kund. Inget skickas innan du trycker. Direkt: <a href="https://github.com/gigacook/tnc-sim/issues/new?template=program.yml">skicka ett program</a> eller <a href="https://github.com/gigacook/tnc-sim/issues/new?template=machine.yml">beskriv en maskin</a>.',
            en: '<b>Send in.</b> Under Settings, Machine and tools. A form on GitHub opens, filled in with the program and its tools, or with the axes of the machine. Comments and the program name are taken out first, since they often hold a customer. Nothing is sent before you press. Directly: <a href="https://github.com/gigacook/tnc-sim/issues/new?template=program.yml">send a program</a> or <a href="https://github.com/gigacook/tnc-sim/issues/new?template=machine.yml">describe a machine</a>.',
          },
          {
            sv: '<b>Verkstadens färger.</b> Före: väggar, balkar och golv var blå och gröna. Nu: färg och stål som de ska vara. Varför: en ljusfil från den 14 december hade kulörta lampor; nu används bara dess ljusstyrka.',
            en: '<b>The colours of the workshop.</b> Before: walls, beams and floor were blue and green. Now: paint and steel as they should be. Why: a light file from 14 December had coloured lamps; now only its brightness is used.',
          },
          {
            sv: '<b>Svart är ett eget tema.</b> Före: likadant som Workshop Night i verkstaden. Nu: en mörk hall med vitt ljus på maskinerna.',
            en: '<b>Black is a theme of its own.</b> Before: the same as Workshop Night in the workshop. Now: a dark hall with white light on the machines.',
          },
          {
            sv: '<b>Provad i telefonernas egna webbläsare.</b> Varje ny version körs i Safari i Apples iOS-simulator och i Chrome i Googles Android-emulator.',
            en: '<b>Tried in the phones\' own browsers.</b> Every new version runs in Safari in Apple\'s iOS Simulator and in Chrome in Google\'s Android emulator.',
          },
        ],
      },
      {
        head: { sv: 'Inte kontrollerat', en: 'Not checked' },
        items: [
          { sv: 'En telefon i handen, en riktig skärmläsare och en långsam bärbar dator.', en: 'A phone in the hand, a real screen reader and a slow laptop.' },
        ],
      },
    ],
  },
  {
    version: '0.13.0',
    date: '2026-12-31',
    state: { sv: 'Pågående arbete, inte en release', en: 'Work in progress, not a release' },
    lead: {
      sv: 'Gränssnittet är omgjort efter en regel: rent framtill, tungt baktill. Elva regler gäller nu överallt, i simulatorn, webbappen, Play och sidorna. Simulatorn har också blivit mycket snabbare.',
      en: 'The interface is rebuilt on one rule: clean in front, heavy in the back. Eleven rules now hold everywhere, in the simulator, the web app, Play and the pages. The simulator has also become much faster.',
    },
    groups: [
      {
        head: { sv: 'Också nytt', en: 'Also new' },
        items: [
          {
            sv: '<b>Fart.</b> Första bilden kommer på 1,6 sekunder i stället för 5,3, ett program öppnas på en tredjedel av tiden och en stilla sida låter processorn vila. Siffrorna står på <a href="../speed/">sidan om fart</a>.',
            en: '<b>Speed.</b> The first picture comes in 1.6 seconds instead of 5.3, a program opens in a third of the time and an idle page lets the processor rest. The figures are on <a href="../speed/">the speed page</a>.',
          },
          {
            sv: '<b>Simulatorn utan mus och utan syn.</b> Tillgänglighetstesten hittar inga fel kvar i simulatorn (förut 94 olika). 3D-vyn går att vrida och zooma med tangenter, raden man står på i listningen läses upp, meddelanden står kvar i minst fem sekunder, och snabbgång är streckad så att den inte bara skiljs från matning med färg.',
            en: '<b>The simulator without a mouse and without sight.</b> The accessibility test finds no faults left in the simulator (before, 94 different ones). The 3-D view can be turned and zoomed with keys, the row you stand on in the listing is spoken, messages stay for at least five seconds, and rapid moves are dashed so they do not differ from feed by colour alone.',
          },
          {
            sv: '<b>Webbappen på tre språk.</b> De inloggade sidorna finns på svenska, engelska och serbiska och följer språket som är valt i simulatorn.',
            en: '<b>The web app in three languages.</b> The signed-in pages are in Swedish, English and Serbian and follow the language chosen in the simulator.',
          },
          {
            sv: '<b>Nyheterna som inlägg</b> med diagram, och farten som ett eget inlägg.',
            en: '<b>The news as posts</b> with charts, and speed as a post of its own.',
          },
        ],
      },
      {
        head: { sv: 'Inte kontrollerat', en: 'Not checked' },
        items: [
          {
            sv: 'Allt är provat på en efterliknad telefon och i Chrome och WebKit på en dator, inte på en riktig telefon och inte med en riktig skärmläsare.',
            en: 'Everything was tried on an emulated phone and in Chrome and WebKit on a PC, not on a real phone and not with a real screen reader.',
          },
        ],
      },
    ],
  },
  {
    version: '0.12.2',
    date: '2026-12-30',
    state: { sv: 'Pågående arbete, inte en release', en: 'Work in progress, not a release' },
    lead: {
      sv: 'Mer från operatörens lista: Q-parametrarna syns nu som status under körningen, och REP räknar ner i listningen. Webbappen och sidorna går att använda med tangentbord och skärmläsare.',
      en: 'More from the operator\'s list: the Q parameters now show as a status during the run, and REP counts down in the listing. The web app and the pages can be used with a keyboard and a screen reader.',
    },
    groups: [
      {
        head: { sv: 'Nytt i den här versionen', en: 'New in this version' },
        items: [
          {
            sv: '<b>Q-parametrarna som status på skärmen.</b> En rad över 3D-vyn visar varje Q som programmet använder med sitt värde just nu, till exempel <code>Q108=6,4 verktygsradie</code>, <code>Q114=315 verktygslängd</code>, <code>Q1=1,4</code>. Den följer körningen, tidsreglaget, RESET och enkelblock, och det som blocket just ändrade är markerat.',
            en: '<b>The Q parameters as a status on screen.</b> A line above the 3-D view shows every Q the program uses with its value right now, for example <code>Q108=6.4 tool radius</code>, <code>Q114=315 tool length</code>, <code>Q1=1.4</code>. It follows the run, the time slider, RESET and single block, and what the block just changed is marked.',
          },
          {
            sv: '<b>REP räknar ner i listningen.</b> <code>CALL LBL 101 REP 5/5</code> visar 5/4, 5/3 … 5/0 medan det går, och RESET ger den programmerade texten tillbaka.',
            en: '<b>REP counts down in the listing.</b> <code>CALL LBL 101 REP 5/5</code> shows 5/4, 5/3 … 5/0 as it runs, and RESET brings the programmed text back.',
          },
          {
            sv: '<b>Cyklerna från 200 och uppåt tilldelar sina Q-parametrar</b> (<code>Q200=2</code> och så vidare), som på styrningen: de syns i Q-raden och ett senare block kan läsa dem.',
            en: '<b>The cycles from 200 up assign their Q parameters</b> (<code>Q200=2</code> and so on), as on the control: they show in the Q line and a later block can read them.',
          },
          {
            sv: '<b>Enkelblock läses upp.</b> En skärmläsare säger vilket block som gick, till exempel <code>30 CALL LBL 101 REP 5/4</code>.',
            en: '<b>Single block is spoken.</b> A screen reader says which block ran, for example <code>30 CALL LBL 101 REP 5/4</code>.',
          },
          {
            sv: '<b>Tillgänglighet i webbappen, Play och sidorna:</b> alla 29 fel som testen hittade där är rättade. Allt nås med tangentbord, fokus syns, färgerna har tillräcklig kontrast, och fel lösenord både visas och läses upp.',
            en: '<b>Accessibility in the web app, Play and the pages:</b> all 29 faults the test found there are fixed. Everything is reached by keyboard, focus is visible, the colours have enough contrast, and a wrong password is both shown and spoken.',
          },
          {
            sv: '<b>Ett jobb bedöms med samma blockhopp som skärmen visar.</b>',
            en: '<b>A job is judged with the same block skip as the screen shows.</b>',
          },
        ],
      },
      {
        head: { sv: 'På gång', en: 'Being worked on' },
        items: [
          {
            sv: '<b>Tillgänglighet i själva simulatorn.</b> Testen hittar fortfarande fel där, bland annat att piltangenterna i listningen inte läses upp och att snabbgång och matning bara skiljs åt med färg.',
            en: '<b>Accessibility in the simulator itself.</b> The test still finds faults there, among them that the arrow keys in the listing are not spoken and that rapid and feed lines differ only by colour.',
          },
          {
            sv: '<b>Fart.</b> Allt som tar tid mäts och rättas, störst först. Det har en egen sida: <a href="../speed/">Fart: mätt, rättat, mätt igen</a>.',
            en: '<b>Speed.</b> Everything that takes time is measured and fixed, biggest first. It has its own page: <a href="../speed/">Speed: measured, fixed, measured again</a>.',
          },
        ],
      },
      {
        head: { sv: 'Inte modellerat än', en: 'Not modelled yet' },
        items: [
          {
            sv: 'Avstånden i svänghuvudet är uppskattade (omkring 250 mm). Utan cykel 19 står därför verktygsspetsen kvar på X Y Z när huvudet vrids. Krockkontrollen känner hållaren men inte huvudets kroppar.',
            en: 'The distances in the swivel head are estimates (about 250 mm). Without cycle 19 the tool tip therefore stays on X Y Z when the head turns. The crash check knows the holder but not the bodies of the head.',
          },
        ],
      },
    ],
  },
  {
    version: '0.12.1',
    date: '2026-12-30',
    state: { sv: 'Pågående arbete, inte en release', en: 'Work in progress, not a release' },
    lead: {
      sv: 'Operatören som kör en riktig TNC 430 testade simulatorn med två av sina egna program och skickade en lista med fel. Den här versionen rättar felen i tolken, ritar maskinens svänghuvud och gör simulatorn snabbare. Resten av listan är på väg.',
      en: 'The operator who runs a real TNC 430 tested the simulator with two of his own programs and sent a list of faults. This version fixes the faults in the interpreter, draws the machine\'s swivel head and makes the simulator faster. The rest of the list is on its way.',
    },
    groups: [
      {
        head: { sv: 'Nytt i den här versionen', en: 'New in this version' },
        items: [
          {
            sv: '<b>Operatörens två program går som på styrningen.</b> Block med <code>/</code> kan hoppas över, Q-beräkningarna stämmer (också <code>DR+Q1</code> i TOOL CALL), <code>CALL LBL 101 REP 5/5</code> upprepar fem gånger, och felet i block 31 är borta.',
            en: '<b>The operator\'s two programs run as on the control.</b> Blocks marked <code>/</code> can be skipped, the Q calculations are right (also <code>DR+Q1</code> in a TOOL CALL), <code>CALL LBL 101 REP 5/5</code> repeats five times, and the error in block 31 is gone.',
          },
          {
            sv: '<b>Svänghuvudet på TNC 430 ritas i 3D.</b> B bär A, A sitter till vänster, och huvudet vrider sig med A och B så som operatören ritade det: A-90 B0 pekar verktyget mot Y-, A0 B-90 mot X+.',
            en: '<b>The swivel head of the TNC 430 is drawn in 3-D.</b> B carries A, A sits on the left, and the head turns with A and B the way the operator drew it: at A-90 B0 the tool points to Y-, at A0 B-90 to X+.',
          },
          {
            sv: '<b>Körningen:</b> RESET går till början och återställer bilden, ENKELBLOCK kör precis det markerade blocket, och tangenten <code>/</code> eller en softkey slår blockhopp av och på.',
            en: '<b>Running a program:</b> RESET goes to the start and resets the picture, SINGLE BLOCK runs exactly the highlighted block, and the <code>/</code> key or a soft key switches block skip on and off.',
          },
          {
            sv: '<b>Snabbtangenterna fungerar var man än klickade sist</b>, också i webbappen och skrivbordsappen. Förut dog de efter ett klick på tidsreglaget, en lista eller en lägesflik, och i apparna tills man klickade i simulatorn. Mellanslag startar och stoppar inte längre om vartannat när tangenten hålls nere.',
            en: '<b>The keyboard shortcuts work wherever the last click was</b>, also in the web app and the desktop app. Before, they died after a click on the time slider, a list or a mode tab, and in the apps until the simulator was clicked. Space no longer starts and stops in turn while the key is held.',
          },
          {
            sv: '<b>Skruvstycket</b> har tre lägen: Auto, På, Av. I Auto tas det gissade skruvstycket bort när verktygsbanan går genom backarna, så att ett rätt program inte stoppas av en gissning.',
            en: '<b>The vice</b> has three settings: Auto, On, Off. In Auto the guessed vice is taken away when the tool path runs through the jaws, so a correct program is not stopped by a guess.',
          },
          {
            sv: '<b>En liten detalj fyller bilden.</b> Ett ämne på 28 mm tar 24 % av 3D-vyn, förut 7 %.',
            en: '<b>A small part fills the picture.</b> A 28 mm blank takes 24 % of the 3-D view, before 7 %.',
          },
          {
            sv: '<b>Fel inloggning</b> säger nu "fel e-post eller lösenord" i stället för "logga in först".',
            en: '<b>A failed sign-in</b> now says "wrong e-mail or password" instead of "sign in first".',
          },
        ],
      },
    ],
  },
];

/** Older versions, newest first: one row each. */
export const HISTORY: Past[] = [
  { version: '0.12', date: '2026-12-21', what: { sv: 'Webbplatsen: startsida med simulatorn och verkstaden, lärosidor och räknare. Operatörens första lista: polära block, P-softkey.', en: 'The site: a start page with the simulator and the shop, learning pages and calculators. The operator\'s first list: polar blocks, the P soft key.' } },
  { version: '0.11', date: '2026-11-18', what: { sv: 'Två utgåvor på samma simulator: Business och Play. Manualer på svenska, engelska och serbiska.', en: 'Two editions on one simulator: Business and Play. Manuals in Swedish, English and Serbian.' } },
  { version: '0.10', date: '2026-10-17', what: { sv: 'Tolken skriven i Rust: samma kod i servern och i webbläsaren. En huvudgren. (Kallades först 1.0.)', en: 'The interpreter written in Rust: the same code in the server and in the browser. One main branch. (First called 1.0.)' } },
  { version: '0.9', date: '2026-10-03', what: { sv: 'Skrivbordsapp, telefoner, och AI som mäts mot ritningen.', en: 'Desktop app, phones, and AI that is measured against the drawing.' } },
  { version: '0.8', date: '2026-09-30', what: { sv: 'Gängfräsning, mätprob och kinematiken för TNC 430.', en: 'Thread milling, touch probe and the kinematics of the TNC 430.' } },
  { version: '0.7', date: '2026-09-27', what: { sv: 'Nytt gränssnitt, maskinprofil för TNC 430, AI påslagen.', en: 'New interface, a machine profile for the TNC 430, AI switched on.' } },
  { version: '0.5 - 0.6', date: '2026-09-27', what: { sv: 'Noggrannare tolk, profiler, material och utseende.', en: 'A more exact interpreter, profiles, materials and look.' } },
  { version: '0.3 - 0.4', date: '2026-09-21', what: { sv: 'De första publiceringarna av den riktiga simulatorn.', en: 'The first published versions of the real simulator.' } },
  { version: '0.2', date: '2026-09-21', what: { sv: 'Simulatorn på riktigt: Klartext, verktygsbana och materialavverkning.', en: 'The simulator for real: Klartext, tool path and material removal.' } },
  { version: '0.1', date: '2026-09-21', what: { sv: 'Skämtet: en TNC 426 som svävar i rymden.', en: 'The joke: a TNC 426 floating in space.' } },
];

// ---- figures: charts and diagrams, plain HTML and SVG, colours from the brand's tokens only ----

const n = (v: number, lang: Lang, d = 1) => v.toFixed(d).replace('.', lang === 'sv' ? ',' : '.').replace(/[.,]0+$/, '');

interface Pair { title: T; unit: string; before: number; after: number; digits?: number; note?: T }
const BEFORE: T = { sv: 'Förut', en: 'Before' };
const NOW: T = { sv: 'Nu', en: 'Now' };

/** One measure before and now: two bars on one scale, each with its value written out. */
function pair(p: Pair, lang: Lang): string {
  const max = Math.max(p.before, p.after) || 1;
  const row = (k: string, v: number, cls: string) => `<div class="nf-row"><span class="nf-k">${k}</span><span class="nf-track"><span class="nf-bar ${cls}" style="width:${(100 * v / max).toFixed(1)}%"></span></span><span class="nf-v">${n(v, lang, p.digits ?? 1)} ${p.unit}</span></div>`;
  const label = `${p.title[lang]}: ${BEFORE[lang].toLowerCase()} ${n(p.before, lang, p.digits ?? 1)} ${p.unit}, ${NOW[lang].toLowerCase()} ${n(p.after, lang, p.digits ?? 1)} ${p.unit}`;
  return `<figure class="nf"><figcaption>${p.title[lang]}</figcaption>
<div class="nf-bars" role="img" aria-label="${label}">
${row(BEFORE[lang], p.before, 'nf-before')}
${row(NOW[lang], p.after, 'nf-now')}
</div>${p.note ? `<p class="nf-note">${p.note[lang]}</p>` : ''}</figure>`;
}

interface Over { what: T; value: number; goal: number; unit: string; digits?: number }
/** Measured values against their goal, as "times the goal": one scale, the goal drawn as a line at 1. */
function over(title: T, rows: Over[], lang: Lang): string {
  const max = Math.max(...rows.map((r) => r.value / r.goal));
  const goal: T = { sv: 'mål', en: 'goal' };
  const times: T = { sv: 'gånger målet', en: 'times the goal' };
  const body = rows.map((r) => {
    const x = r.value / r.goal;
    return `<div class="nf-orow"><span class="nf-k">${r.what[lang]}</span><span class="nf-track nf-goal" style="--goal:${(100 / max).toFixed(2)}%"><span class="nf-bar nf-now" style="width:${(100 * x / max).toFixed(1)}%"></span></span><span class="nf-v">${n(r.value, lang, r.digits ?? 1)} ${r.unit} · ${goal[lang]} ${n(r.goal, lang, r.digits ?? 1)} ${r.unit} · ${n(x, lang)} ${times[lang]}</span></div>`;
  }).join('\n');
  return `<figure class="nf"><figcaption>${title[lang]}</figcaption>
<div class="nf-bars nf-over">
${body}
</div><p class="nf-note">${lang === 'sv' ? 'Det lodräta strecket är målet. En stapel som slutar vid strecket är i mål.' : 'The vertical line is the goal. A bar that ends at the line has reached it.'}</p></figure>`;
}

/** A row of steps with arrows between them (a sequence or a loop). */
const steps = (caption: string, items: string[], numbered = false) => numbered ? `<figure class="nf"><figcaption>${caption}</figcaption>
<ol class="nf-round">${items.map((i) => `<li>${i}</li>`).join('')}</ol></figure>` : `<figure class="nf"><figcaption>${caption}</figcaption>
<ol class="nf-steps">${items.map((i) => `<li>${i}</li>`).join('')}</ol></figure>`;

/** The swivel head: where the tool points at three settings of A and B (the operator's drawing). */
function headFigure(lang: Lang): string {
  const cap = lang === 'sv' ? 'Vart verktyget pekar, utan cykel 19' : 'Where the tool points, without cycle 19';
  const panel = (x: number, name: string, axis: string, to: string, dx: number, dy: number) => {
    const cx = x + 60; const cy = 62;
    return `<g>
<text class="nd-t" x="${cx}" y="14" text-anchor="middle">${name}</text>
<rect class="nd-l" x="${cx - 16}" y="${cy - 16}" width="32" height="32" rx="4"/>
<line class="nd-a" x1="${cx}" y1="${cy}" x2="${cx + dx * 40}" y2="${cy + dy * 40}" marker-end="url(#nd-tip)"/>
<text class="nd-t nd-s" x="${cx}" y="126" text-anchor="middle">${axis}</text>
<text class="nd-t nd-b" x="${cx}" y="144" text-anchor="middle">${to}</text>
</g>`;
  };
  const view = lang === 'sv' ? ['sedd framifrån: X åt höger', 'sedd framifrån: X åt höger', 'sedd från höger: Y åt höger'] : ['seen from the front: X to the right', 'seen from the front: X to the right', 'seen from the right: Y to the right'];
  const tool = lang === 'sv' ? 'verktyget mot' : 'tool towards';
  return `<figure class="nf"><figcaption>${cap}</figcaption>
<svg class="nd" viewBox="0 0 360 150" role="img" aria-label="${cap}: A0 B0 ${tool} Z-, A0 B-90 ${tool} X+, A-90 B0 ${tool} Y-">
<defs><marker id="nd-tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="nd-f" d="M0 0L10 5L0 10z"/></marker></defs>
${panel(0, 'A0 B0', view[0].split(':')[0], `${tool} Z−`, 0, 1)}
${panel(120, 'A0 B−90', view[1].split(':')[0], `${tool} X+`, 1, 0)}
${panel(240, 'A−90 B0', view[2].split(':')[0], `${tool} Y−`, -1, 0)}
</svg>
<p class="nf-note">${lang === 'sv' ? 'Rutan är huvudet, pilen är verktyget. De två första bilderna är sedda framifrån (X åt höger), den tredje från höger sida (Y åt höger). Så ritade operatören det.' : 'The box is the head, the arrow is the tool. The first two pictures are seen from the front (X to the right), the third from the right side (Y to the right). This is how the operator drew it.'}</p></figure>`;
}

const chips = (caption: string, items: string[], note = '') => `<figure class="nf"><figcaption>${caption}</figcaption>
<p class="nf-chips">${items.map((i) => `<code>${i}</code>`).join('')}</p>${note ? `<p class="nf-note">${note}</p>` : ''}</figure>`;

// ---- version 0.13.0: the interface standard, rule by rule (docs/UI-STANDARD.md) ----

interface Rule { name: T; before: T; now: T; why: T; img?: string }
const RULES: Rule[] = [
  { name: { sv: 'Rent framtill', en: 'Clean in front' }, img: '09',
    before: { sv: 'Under 3D-vyn låg verktygshållare, bakgrund, effekter, kodfält och text om gratis och betalt.', en: 'Under the 3-D view sat tool holder, background, effects, a code field and text about free and paid.' },
    now: { sv: 'Under vyn finns tidsreglaget och farterna. Inget annat.', en: 'Under the view are the time slider and the speeds. Nothing else.' },
    why: { sv: 'Man kom för att köra ett program. Allt annat är i vägen, mest på en telefon.', en: 'You came to run a program. Everything else is in the way, most of all on a phone.' } },
  { name: { sv: 'Tungt baktill', en: 'Heavy in the back' }, img: '14',
    before: { sv: 'Inställningar var nästan tomt, och samma val fanns på två ställen.', en: 'Settings was nearly empty, and the same choice sat in two places.' },
    now: { sv: 'Varje val finns en gång, i Inställningar: Allmänt, Utseende, Vy och effekter, Maskin och verktyg, Avancerat, Om. Menyn på en telefon länkar dit och slutar efter sin sista rad.', en: 'Every choice exists once, in Settings: General, Appearance, View and effects, Machine and tools, Advanced, About. The menu on a phone links there and ends after its last row.' },
    why: { sv: 'Ett ställe att leta på.', en: 'One place to look.' } },
  { name: { sv: 'Förklaringar bakom ett frågetecken', en: 'Explanations behind a question mark' },
    before: { sv: 'Långa meningar stod bredvid reglagen och bröts på fem rader på en telefon.', en: 'Long sentences stood beside the controls and broke into five lines on a phone.' },
    now: { sv: 'Ett reglage har en kort etikett. Förklaringen ligger bakom ett "?": peka med musen eller tryck. Varningar står kvar synliga.', en: 'A control has a short label. The explanation is behind a "?": point with the mouse or tap. Warnings stay visible.' },
    why: { sv: 'Texten behövs en gång. Sedan är den brus.', en: 'The text is needed once. After that it is noise.' } },
  { name: { sv: 'En sorts reglage för varje sak', en: 'One kind of control for each job' }, img: '05',
    before: { sv: 'Tre utseenden för "välj en": bildrutor, sammanfogade knappar och en lista. Flikar bröts på två rader.', en: 'Three looks for "pick one": picture tiles, joined buttons and a list. Tabs broke into two rows.' },
    now: { sv: 'En ruta för att välja en av några få, en strömbrytare för av och på, flikar på en rad som går att dra i sidled.', en: 'One tile to pick one of a few, one switch for on and off, tabs in one row that scrolls sideways.' },
    why: { sv: 'Man lär sig ett reglage en gång.', en: 'You learn a control once.' } },
  { name: { sv: 'Det får plats', en: 'It fits the screen' }, img: '22',
    before: { sv: 'Flikrader och verktygstabellen stack ut till höger, och kortet vid första start bytte storlek för varje steg.', en: 'Tab rows and the tool table ran off to the right, and the first-run card changed size at every step.' },
    now: { sv: 'Ingenting är bredare än skärmen från 320 punkter. Kortet håller sin storlek. Verktygstabellen visar T, namn, L och R på en telefon.', en: 'Nothing is wider than the screen from 320 points. The card keeps its size. The tool table shows T, name, L and R on a phone.' },
    why: { sv: 'Avklippta och hoppande reglage ser trasiga ut.', en: 'Clipped and jumping controls look broken.' } },
  { name: { sv: 'Tangenttext bara där det finns tangenter', en: 'Key words only where there are keys' }, img: '13',
    before: { sv: '"ESC", "SPACE" och hela tangentlistor visades på en telefon.', en: '"ESC", "SPACE" and whole key legends were shown on a phone.' },
    now: { sv: 'Tangenttips visas bara med tangentbord eller mus. På pekskärm är Stäng ett kryss.', en: 'Key hints show only with a keyboard or mouse. On a touch screen Close is an X.' },
    why: { sv: 'Ord om tangenter som inte finns är skräp.', en: 'Words about keys the device does not have are clutter.' } },
  { name: { sv: 'Säg en sak en gång', en: 'Say a thing once' },
    before: { sv: 'Manualen och tangentlistan fanns på flera ställen, och "referens" betydde två saker.', en: 'The manual and the key list sat in several places, and "reference" meant two things.' },
    now: { sv: 'Varje innehåll har ett hem, i Hjälp. Jämförelsen talar om "körning A".', en: 'Each piece of content has one home, in Help. The comparison speaks of "run A".' },
    why: { sv: 'Kopior glider isär, och ett ord med två betydelser stoppar läsaren.', en: 'Copies drift apart, and one word with two meanings stops the reader.' } },
  { name: { sv: 'Nyast först', en: 'Newest first' }, img: '01',
    before: { sv: 'Versionshistoriken började i september med det nyaste sist, i fast radbredd som bröts mitt i meningar.', en: 'The version history began in September with the newest last, in fixed-width lines that broke mid-sentence.' },
    now: { sv: 'Varje historik, logg och nyhetslista har det nyaste överst, och texten följer skärmens bredd.', en: 'Every history, log and news list has the newest on top, and the text follows the width of the screen.' },
    why: { sv: 'Man vill veta vad som ändrades sist.', en: 'You want to know what changed last.' } },
  { name: { sv: 'En lugn bild', en: 'A quiet picture' }, img: '10',
    before: { sv: 'Verktygshållaren skymde snittet, konturlinjer korsade hela vyn och spånor täckte en liten detalj.', en: 'The tool holder hid the cut, outline lines crossed the whole view and chips covered a small part.' },
    now: { sv: 'Hållaren är dold från början (krockkontrollen räknar den ändå). Detaljen fyller vyn, effekterna är glesa på liten skärm, och läget står på en rad.', en: 'The holder is hidden to begin with (the crash check still counts it). The part fills the view, effects are sparse on a small screen, and the position is one row.' },
    why: { sv: 'Bilden finns för att visa snittet.', en: 'The picture is there to show the cut.' } },
  { name: { sv: 'Det som är bra ska synas', en: 'Good things are not hidden' },
    before: { sv: 'Den lilla banritningen för ett block syntes bara i flödesvyn, på det öppna kortet.', en: 'The small path drawing of a block showed only in the flow view, on the open card.' },
    now: { sv: 'Banritningen för aktuellt block ligger över listningen, ett tryck bort, och visas från början där det finns plats.', en: 'The path drawing of the current block sits over the listing, one tap away, and shows from the start where there is room.' },
    why: { sv: 'Det var sidans bästa förklaring, och ingen hittade den.', en: 'It was the best explanation on the page, and nobody found it.' } },
  { name: { sv: 'Simulatorn gör rutinarbetet', en: 'The simulator does the routine work' }, img: '21',
    before: { sv: 'I gratisläget stoppade varje verktygsbyte körningen med en dialog: ta nyckeln, sätt i verktyget, spänn, stäng dörren.', en: 'In the free plan every tool change stopped the run with a dialog: take the wrench, seat the tool, clamp, close the door.' },
    now: { sv: 'Verktyget byts av sig självt. Byte för hand är en inställning, avstängd från början.', en: 'The tool changes by itself. Changing by hand is a setting, off to begin with.' },
    why: { sv: 'Det stoppade varje första körning med en gåta som inte har med programmet att göra.', en: 'It stopped every first run with a puzzle that has nothing to do with the program.' } },
];

/** The standard as cards: before, now, why, and a pair of phone pictures where there is one. */
function rulesFigure(lang: Lang): string {
  const sv = lang === 'sv';
  const img = sv ? '../img/' : '../../../news/img/';
  const L = { before: BEFORE[lang], now: NOW[lang], why: sv ? 'Varför' : 'Why' };
  return `<h2>${sv ? 'De elva reglerna' : 'The eleven rules'}</h2>
<p>${sv ? 'Varje regel säger hur det var förut, hur det är nu och varför. Bilderna är från en telefon.' : 'Each rule says how it was before, how it is now and why. The pictures are from a phone.'}</p>
<ol class="nr">\n${RULES.map((r) => `<li><h3>${r.name[lang]}</h3>
<dl><dt>${L.before}</dt><dd>${r.before[lang]}</dd><dt>${L.now}</dt><dd>${r.now[lang]}</dd><dt>${L.why}</dt><dd>${r.why[lang]}</dd></dl>${r.img ? `
<div class="nr-pair"><figure><img src="${img}${r.img}-before.webp" width="390" height="844" loading="lazy" alt="${L.before}: ${r.before[lang].replace(/"/g, '')}"><figcaption>${L.before}</figcaption></figure><figure><img src="${img}${r.img}-after.webp" width="390" height="844" loading="lazy" alt="${L.now}: ${r.now[lang].replace(/"/g, '')}"><figcaption>${L.now}</figcaption></figure></div>` : ''}</li>`).join('\n')}\n</ol>`;
}

/** The figures of one version's post, placed under its lead. */
function figuresOf(version: string, lang: Lang): string {
  const sv = lang === 'sv';
  if (version === '0.14.0') {
    const img = lang === 'sv' ? '../img/' : '../../../news/img/';
    const shot = (file: string, text: T) => `<figure><img src="${img}shop-${file}.webp" width="960" height="600" loading="lazy" alt="${text[lang]}"><figcaption>${text[lang]}</figcaption></figure>`;
    return `<div class="nr-pair nr-wide">${[
      shot('before', { sv: 'Före: blått och grönt ljus', en: 'Before: blue and green light' }), shot('cold-steel', { sv: 'Nu: Cold Steel', en: 'Now: Cold Steel' }),
      shot('workshop-night', { sv: 'Nu: Workshop Night', en: 'Now: Workshop Night' }), shot('black', { sv: 'Nu: Svart', en: 'Now: Black' })].join('')}</div>`;
  }
  if (version === '0.13.0') return [
    rulesFigure(lang),
    pair({ title: { sv: 'Olika fel som tillgänglighetstesten hittar i simulatorn', en: 'Different faults the accessibility test finds in the simulator' }, unit: sv ? 'fel' : 'faults', before: 94, after: 0, digits: 0 }, lang),
  ].join('\n');
  if (version === '0.12.2') return [
    chips(sv ? 'Q-raden över 3D-vyn, medan programmet går' : 'The Q line above the 3-D view, while the program runs',
      sv ? ['Q108=6,4 verktygsradie', 'Q114=315 verktygslängd', 'Q1=12,5', 'Q3=4', 'Q7=--'] : ['Q108=6.4 tool radius', 'Q114=315 tool length', 'Q1=12.5', 'Q3=4', 'Q7=--'],
      sv ? 'Ett värde som just ändrades lyser upp. <code>--</code> betyder att programmet läser parametern men aldrig har gett den ett värde.' : 'A value that has just changed lights up. <code>--</code> means the program reads the parameter but has never given it a value.'),
    steps(sv ? 'REP räknar ner i listningen, ett steg för varje varv' : 'REP counts down in the listing, one step for each pass',
      ['<code>REP 5/5</code>', '<code>5/4</code>', '<code>5/3</code>', '<code>5/2</code>', '<code>5/1</code>', '<code>5/0</code>']),
    pair({ title: { sv: 'Fel som tillgänglighetstesten hittar i webbappen, Play och sidorna', en: 'Faults the accessibility test finds in the web app, Play and the pages' }, unit: sv ? 'fel' : 'faults', before: 29, after: 0, digits: 0,
      note: { sv: 'I själva simulatorn hittar testen fortfarande fel. De står under På gång.', en: 'In the simulator itself the test still finds faults. They are listed under Being worked on.' } }, lang),
  ].join('\n');
  if (version === '0.12.1') return [
    headFigure(lang),
    pair({ title: { sv: 'Hur mycket av 3D-vyn ett ämne på 28 mm fyller', en: 'How much of the 3-D view a 28 mm blank fills' }, unit: '%', before: 7, after: 24, digits: 0 }, lang),
  ].join('\n');
  return '';
}

// ---- the speed post ----

function speedBody(lang: Lang): string {
  const sv = lang === 'sv';
  const page: Pair[] = [
    { title: { sv: 'Första besöket, till första 3D-bilden', en: 'First visit, to the first 3-D picture' }, unit: 's', before: 5.3, after: 1.6 },
    { title: { sv: 'Öppna ett program', en: 'Open a program' }, unit: 'ms', before: 325, after: 106, digits: 0 },
    { title: { sv: 'Ett enkelsteg, tills bilden har följt med', en: 'A single step, until the picture has followed' }, unit: 'ms', before: 51.7, after: 8.1 },
    { title: { sv: 'En bildruta vid 16 gånger farten', en: 'One frame at 16 times speed' }, unit: 'ms', before: 26.1, after: 4.4 },
    { title: { sv: 'Öppna ett program på 20 000 block', en: 'Open a program of 20,000 blocks' }, unit: 'ms', before: 1952, after: 632, digits: 0 },
    { title: { sv: 'Processorn när ingenting händer, i procent av en kärna', en: 'The processor when nothing happens, in per cent of one core' }, unit: '%', before: 165, after: 3.3 },
  ];
  const engine: Pair[] = [
    { title: { sv: 'Tolka ett program på 176 000 block', en: 'Compile a program of 176,000 blocks' }, unit: 's', before: 16.0, after: 7.2 },
    { title: { sv: 'Räkna en SL-ficka', en: 'Compile an SL pocket' }, unit: 'ms', before: 410, after: 250, digits: 0 },
    { title: { sv: 'Servern skickar simulatorsidan', en: 'The server sends the simulator page' }, unit: 'ms', before: 90, after: 1.6 },
    { title: { sv: 'Vad en omladdning hämtar', en: 'What a reload fetches' }, unit: 'kB', before: 950, after: 0, digits: 0 },
  ];
  const next: Over[] = [
    { what: { sv: 'Första besöket, till första 3D-bilden', en: 'First visit, to the first 3-D picture' }, value: 1.6, goal: 1.0, unit: 's' },
    { what: { sv: 'Öppna ett program på 20 000 block', en: 'Open a program of 20,000 blocks' }, value: 632, goal: 500, unit: 'ms', digits: 0 },
    { what: { sv: 'Spara ett block i ett program på 5 000 block', en: 'Store a block in a program of 5,000 blocks' }, value: 196, goal: 100, unit: 'ms', digits: 0 },
  ];
  const loop = sv
    ? ['<b>Mät</b> allt som tar tid', '<b>Sortera</b> störst först', '<b>Rätta</b> en sak', '<b>Mät om</b>, förut och nu om vartannat', '<b>Behåll</b> om det blev bättre, annars tillbaka']
    : ['<b>Measure</b> everything that takes time', '<b>Sort</b> biggest first', '<b>Fix</b> one thing', '<b>Measure again</b>, before and now by turns', '<b>Keep</b> it if it got better, else put it back'];
  return `<p class="news-meta"><b><time datetime="2026-12-30">2026-12-30</time></b> · ${sv ? 'Pågående arbete' : 'Work in progress'}</p>
<p>${sv ? 'Målet är en simulator som känns omedelbar: en knapptryckning ska ge svar inom en tiondels sekund, och första bilden ska stå där inom en sekund. Här står vad som är mätt, vad som har blivit snabbare och vad som fortfarande är för långsamt.' : 'The goal is a simulator that feels instant: a key press answers within a tenth of a second, and the first picture stands there within a second. Here is what has been measured, what has become faster and what is still too slow.'}</p>
<h2>${sv ? 'Så går arbetet till' : 'How the work is done'}</h2>
${steps(sv ? 'Varje rättning går samma varv' : 'Every fix takes the same round', loop, true)}
<p>${sv ? 'Ett mätverktyg tar tid på laddningen, på varje knapp som ändrar något, på bildrutorna medan ett program går, på tolken och på bygget. Det ritar också flamdiagram som visar var tiden går åt. En rättning som inte går att mäta som en förbättring tas tillbaka.' : 'A measuring tool times the load, every key that changes something, the frames while a program runs, the interpreter and the build. It also draws flame graphs that show where the time goes. A fix that cannot be measured as an improvement is taken back.'}</p>
<h2>${sv ? 'Sidan: det du väntar på' : 'The page: what you wait for'}</h2>
<div class="nf-grid">
${page.map((g) => pair(g, lang)).join('\n')}
</div>
<ul class="news">
<li>${sv ? '<b>Första besöket.</b> Sidan ber om alla grafikprogram på en gång, går att använda under tiden och ritar när de är klara. Rummets spegling följer med färdig i stället för att räknas ut.' : '<b>The first visit.</b> The page asks for all its graphics programs at once, can be used meanwhile and draws when they are ready. The reflection of the room comes ready-made instead of being worked out.'}</li>
<li>${sv ? '<b>Att öppna, spara och ångra.</b> Grafikprogrammen ligger kvar i stället för att kastas och byggas igen.' : '<b>Opening, storing and undoing.</b> The graphics programs stay instead of being thrown away and built again.'}</li>
<li>${sv ? '<b>Bildrutan.</b> Ytans lutning läses direkt ur höjdkartan, bara där verktyget har skurit.' : '<b>The frame.</b> The slope of the surface is read straight from the height map, only where the tool has cut.'}</li>
<li>${sv ? '<b>Långa program.</b> Listningen bygger bara de rader som syns. Resten är vanlig text, så sökning i sidan hittar dem fortfarande.' : '<b>Long programs.</b> The listing builds only the rows that show. The rest is plain text, so a search in the page still finds them.'}</li>
<li>${sv ? '<b>Stilla sida.</b> Sidan ritade 240 bilder i sekunden när ingenting hände. Nu ritar den när något har ändrats. Fräsen står därför still vid READY och efter programslut; den snurrar medan programmet går.' : '<b>An idle page.</b> The page drew 240 pictures a second when nothing happened. Now it draws when something has changed. The cutter therefore stands still at READY and after the program end; it turns while the program runs.'}</li>
</ul>
<h2>${sv ? 'Tolken och servern' : 'The interpreter and the server'}</h2>
<div class="nf-grid">
${engine.map((g) => pair(g, lang)).join('\n')}
</div>
<p>${sv ? 'Tolken ger exakt samma resultat som förut på alla 2 829 riktiga program i testsamlingen. Farten har inte kostat något i riktighet.' : 'The interpreter gives exactly the same result as before on all 2,829 real programs in the test collection. The speed has cost nothing in correctness.'}</p>
<h2>${sv ? 'Vad det kostade' : 'What it cost'}</h2>
${pair({ title: { sv: 'Sidans storlek', en: 'The size of the page' }, unit: 'MB', before: 2.91, after: 3.03, digits: 2,
    note: { sv: 'De delar av 3D-biblioteket som inte används togs bort (0,15 MB mindre). Den färdiga speglingen av rummet lades till (0,25 MB mer): den är en del av de sekunder som första besöket vann.', en: 'The parts of the 3-D library that are not used were taken out (0.15 MB less). The ready-made reflection of the room was added (0.25 MB more): it is part of the seconds the first visit gained.' } }, lang)}
<h2>${sv ? 'Fortfarande över målet' : 'Still over the goal'}</h2>
${over({ sv: 'Tre saker som tar längre tid än målet', en: 'Three things that take longer than the goal' }, next, lang)}
<p>${sv ? 'Näst på tur, störst först: tolkens tid på långa program, konturfickor med ö, och flödesvyn på program med tusentals block.' : 'Next in line, biggest first: the interpreter\'s time on long programs, contour pockets with an island, and the flow view on programs of thousands of blocks.'}</p>
<p class="note">${sv ? 'Siffrorna för sidan är medianer, mätta förut och nu om vartannat på samma dator med ett riktigt grafikkort, medan datorn också gjorde annat. De säger hur mycket som vanns, inte exakt vad en annan dator får. Långsamma bärbara datorer, telefoner och andra webbläsare än Chrome är inte mätta.' : 'The figures for the page are medians, measured before and now by turns on the same PC with a real graphics card, while the PC was also doing other work. They say how much was gained, not exactly what another computer gets. Slow laptops, phones and browsers other than Chrome have not been measured.'}</p>`;
}

// ---- pages ----

export const NEWS_CSS = `
.news-meta{color:var(--gc-ink-2);margin:0}
.news-meta b{color:var(--gc-ink)}
.news li{margin:0 0 var(--gc-space-2)}
.news li a,.nf a{text-decoration:underline}
.news-list{list-style:none;margin:0;padding:0;display:grid;gap:var(--gc-space-4);max-width:none}
.news-list li{border:1px solid var(--gc-line);border-radius:var(--gc-radius-md);padding:var(--gc-space-4);display:grid;gap:var(--gc-space-2)}
.news-list h2{margin:0}
.news-list h2 a{display:inline-flex;align-items:center;min-height:44px}
.news-list p{margin:0}
.news-hist{list-style:none;margin:0;padding:0;max-width:none}
.news-hist li{display:grid;gap:var(--gc-space-1);padding:var(--gc-space-3) 0;border-bottom:1px solid var(--gc-line)}
.news-hist p{margin:0}
.nf{margin:0;display:grid;gap:var(--gc-space-2);border:1px solid var(--gc-line);border-radius:var(--gc-radius-md);padding:var(--gc-space-4)}
.nf figcaption{font-weight:600}
.nf-grid{display:grid;gap:var(--gc-space-4);grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr))}
.nf-bars{display:grid;gap:var(--gc-space-2)}
.nf-row{display:grid;grid-template-columns:4rem 1fr 5.5rem;align-items:center;gap:var(--gc-space-2)}
.nf-orow{display:grid;gap:var(--gc-space-1);padding-bottom:var(--gc-space-2)}
.nf-k{color:var(--gc-ink-2)}
.nf-v{font-variant-numeric:tabular-nums;white-space:nowrap}
.nf-orow .nf-v{white-space:normal;color:var(--gc-ink-2)}
.nf-row .nf-v{text-align:right}
.nf-track{display:block;height:12px;position:relative}
.nf-bar{display:block;height:100%;min-width:2px;border-radius:0 4px 4px 0}
.nf-before{background:var(--gc-ink-2)}
.nf-now{background:var(--gc-chart-1)}
.nf-goal::after{content:"";position:absolute;left:var(--goal);top:-4px;bottom:-4px;border-left:2px solid var(--gc-ink)}
.nf-note{color:var(--gc-ink-2);font-size:var(--gc-text-sm);margin:0}
.nf-steps{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:var(--gc-space-2);max-width:none}
.nf-steps li{display:inline-flex;align-items:center;gap:var(--gc-space-2);margin:0}
.nf-steps li+li::before{content:"→";color:var(--gc-ink-2)}
.nf-steps li>*{border:1px solid var(--gc-line);border-radius:var(--gc-radius-sm);padding:var(--gc-space-1) var(--gc-space-2)}
.nf-steps li>b{border:0;padding:0}
.nr{list-style:none;margin:0;padding:0;display:grid;gap:var(--gc-space-4);max-width:none;counter-reset:nr}
.nr>li{counter-increment:nr;border:1px solid var(--gc-line);border-radius:var(--gc-radius-md);padding:var(--gc-space-4);display:grid;gap:var(--gc-space-3)}
.nr h3{margin:0;font:600 var(--gc-text-md)/var(--gc-leading-md) var(--gc-font-sans)}
.nr h3::before{content:counter(nr) ". "}
.nr dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:var(--gc-space-1) var(--gc-space-3)}
.nr dt{color:var(--gc-ink-2)}
.nr dd{margin:0}
.nr-pair{display:grid;grid-template-columns:1fr 1fr;gap:var(--gc-space-3);max-width:30rem}
.nr-wide{max-width:none}
.nr-pair figure{margin:0;display:grid;gap:var(--gc-space-1)}
.nr-pair img{width:100%;height:auto;border:1px solid var(--gc-line);border-radius:var(--gc-radius-sm)}
.nr-pair figcaption{color:var(--gc-ink-2);font-size:var(--gc-text-sm)}
.nf-round{margin:0;padding-left:var(--gc-space-5);display:grid;gap:var(--gc-space-1)}
.nf-chips{display:flex;flex-wrap:wrap;gap:var(--gc-space-2);margin:0;max-width:none}
.nf-chips code{border:1px solid var(--gc-line);border-radius:var(--gc-radius-sm);padding:var(--gc-space-1) var(--gc-space-2)}
.nd{width:100%;max-width:30rem;height:auto;color:var(--gc-ink-2)}
.nd-l{fill:none;stroke:currentColor;stroke-width:1.5}
.nd-a{stroke:var(--gc-chart-1);stroke-width:2.5;fill:none}
.nd-f{fill:var(--gc-chart-1)}
.nd-t{fill:var(--gc-ink);font:600 12px var(--gc-font-sans)}
.nd-s{fill:var(--gc-ink-2);font-weight:400;font-size:10px}
.nd-b{font-weight:400}
`;

const W: Record<string, T> = {
  title: { sv: 'Nytt · TNC 426/430-simulatorn', en: 'News · TNC 426/430 simulator' },
  h1: { sv: 'Nytt', en: 'News' },
  description: {
    sv: 'Senaste nytt om TNC 426/430-simulatorn: vad den nyaste versionen innehåller, hur farten mäts och förbättras, och hela versionshistoriken.',
    en: 'The latest news on the TNC 426/430 simulator: what the newest version holds, how speed is measured and improved, and the whole version history.',
  },
  version: { sv: 'Version', en: 'Version' },
  history: { sv: 'Versionshistorik', en: 'Version history' },
  date: { sv: 'Datum', en: 'Date' },
  what: { sv: 'Vad', en: 'What' },
  read: { sv: 'Läs', en: 'Read' },
  now: { sv: 'Simulatorn är nu på version', en: 'The simulator is now at version' },
  note: {
    sv: 'Ingen version före 1.0 är en release. Nyast står överst.',
    en: 'No version before 1.0 is a release. The newest is on top.',
  },
  speedTitle: { sv: 'Fart: mätt, rättat, mätt igen', en: 'Speed: measured, fixed, measured again' },
  speedLead: {
    sv: 'Första bilden kommer på 1,6 sekunder i stället för 5,3, och en stilla sida låter processorn vila. Diagram över vad som är vunnet och vad som är kvar.',
    en: 'The first picture comes in 1.6 seconds instead of 5.3, and an idle page lets the processor rest. Charts of what is gained and what is left.',
  },
};

export interface NewsPost { route: string; date: string; title: string; description: string; h1: string; lead: string; body: string }

const slug = (version: string) => `version-${version.replace(/\./g, '-')}`;

/** Every post of one language, newest first: one per version, and the speed post. */
export function newsPosts(lang: Lang): NewsPost[] {
  const versions = NEWS.map((e): NewsPost => ({
    route: `news/${slug(e.version)}`, date: e.date,
    title: `${W.version[lang]} ${e.version} · ${lang === 'sv' ? 'Nytt, TNC-simulatorn' : 'News, TNC simulator'}`,
    description: e.lead[lang].replace(/<[^>]+>/g, '').slice(0, 157).replace(/\s+\S*$/, '') + '…',
    h1: `${W.version[lang]} ${e.version}`, lead: e.lead[lang],
    body: `<p class="news-meta"><b><time datetime="${e.date}">${e.date}</time></b> · ${e.state[lang]}</p>
<p>${e.lead[lang]}</p>
${figuresOf(e.version, lang)}
<div class="news">
${e.groups.map((g) => `<h2>${g.head[lang]}</h2>\n<ul>\n${g.items.map((i) => `<li>${i[lang]}</li>`).join('\n')}\n</ul>`).join('\n')}
</div>`,
  }));
  const speed: NewsPost = {
    route: 'news/speed', date: '2026-12-30', title: `${W.speedTitle[lang]} · TNC`, description: W.speedLead[lang], h1: W.speedTitle[lang], lead: W.speedLead[lang], body: speedBody(lang),
  };
  // the newest version leads; the speed post follows it
  return [versions[0], speed, ...versions.slice(1)];
}

/** The news index of one language: the posts newest first, then the version history. */
export function newsPage(lang: Lang): { title: string; description: string; h1: string; body: string } {
  const posts = newsPosts(lang).map((p) => `<li><h2><a href="${p.route.replace(/^news\//, '')}/">${p.h1}</a></h2>
<p class="news-meta"><time datetime="${p.date}">${p.date}</time></p>
<p>${p.lead}</p></li>`).join('\n');
  const rows = [...NEWS.map((e) => ({ version: e.version, date: e.date, what: e.lead })), ...HISTORY]
    .map((r) => `<li><p class="news-meta"><b>${r.version}</b> · <time datetime="${r.date}">${r.date}</time></p><p>${r.what[lang]}</p></li>`).join('\n');
  const history = `<h2>${W.history[lang]}</h2>
<p class="note">${W.note[lang]}</p>
<ul class="news-hist">
${rows}
</ul>`;
  return { title: W.title[lang], description: W.description[lang], h1: W.h1[lang], body: `<p class="news-now">${W.now[lang]} <b>${NEWS[0].version}</b>.</p>\n<ul class="news-list">\n${posts}\n</ul>\n${history}` };
}
