// news.ts - the site's news page: what the newest version holds, what is being worked on, and the version history.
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
            sv: '<b>Fart.</b> Allt som tar tid mäts, från laddningen till varje knapptryckning, och rättas i storleksordning.',
            en: '<b>Speed.</b> Everything that takes time is being measured, from the load to every key press, and fixed biggest first.',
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
            sv: '<b>Stora program går mer än dubbelt så fort.</b> Ett program på 176 000 block: 16,0 s blev 7,2 s. Alla 2 829 riktiga program i testsamlingen ger exakt samma resultat som förut.',
            en: '<b>Big programs compile more than twice as fast.</b> A program of 176,000 blocks: 16.0 s became 7.2 s. All 2,829 real programs in the test collection give exactly the same result as before.',
          },
          {
            sv: '<b>SL-fickor</b> räknas ungefär 40 % fortare (410 ms blev 250 ms), med samma resultat.',
            en: '<b>SL pockets</b> compile about 40 % faster (410 ms became 250 ms), with the same result.',
          },
          {
            sv: '<b>Servern</b> skickar simulatorsidan på 1,6 ms i stället för 90 ms, och en omladdning hämtar ingenting i stället för 950 kB.',
            en: '<b>The server</b> sends the simulator page in 1.6 ms instead of 90 ms, and a reload fetches nothing instead of 950 kB.',
          },
          {
            sv: '<b>Sidan är 153 kB mindre</b> (2,91 MB blev 2,76 MB): bara de delar av 3D-biblioteket som används följer med.',
            en: '<b>The page is 153 kB smaller</b> (2.91 MB became 2.76 MB): only the parts of the 3-D library that are used come along.',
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

export const NEWS_CSS = `
.news-meta{color:var(--gc-ink-2);margin:0 0 var(--gc-space-4)}
.news-meta b{color:var(--gc-ink)}
.news li{margin:0 0 var(--gc-space-2)}
.news-table{overflow-x:auto}
.news-table table{border-collapse:collapse;width:100%}
.news-table th,.news-table td{text-align:left;vertical-align:top;padding:var(--gc-space-2) var(--gc-space-4);border-bottom:1px solid var(--gc-line)}
.news-table th[scope=row],.news-table td:nth-child(2){white-space:nowrap}
`;

const W: Record<string, T> = {
  title: { sv: 'Nytt · TNC 426/430-simulatorn', en: 'News · TNC 426/430 simulator' },
  h1: { sv: 'Nytt', en: 'News' },
  description: {
    sv: 'Senaste nytt om TNC 426/430-simulatorn: vad den nyaste versionen innehåller, vad som är på gång och hela versionshistoriken.',
    en: 'The latest news on the TNC 426/430 simulator: what the newest version holds, what is being worked on and the whole version history.',
  },
  version: { sv: 'Version', en: 'Version' },
  history: { sv: 'Versionshistorik', en: 'Version history' },
  date: { sv: 'Datum', en: 'Date' },
  what: { sv: 'Vad', en: 'What' },
  note: {
    sv: 'Ingen version före 1.0 är en release. Den längre berättelsen finns i simulatorn under Inställningar, Avancerat.',
    en: 'No version before 1.0 is a release. The longer story is in the simulator under Settings, Advanced.',
  },
};

/** The news page of one language: title, description, h1 and body. */
export function newsPage(lang: Lang): { title: string; description: string; h1: string; body: string } {
  const entries = NEWS.map((e) => `<section class="news" aria-labelledby="v${e.version.replace(/\./g, '-')}">
<h2 id="v${e.version.replace(/\./g, '-')}">${W.version[lang]} ${e.version}</h2>
<p class="news-meta"><b><time datetime="${e.date}">${e.date}</time></b> · ${e.state[lang]}</p>
<p>${e.lead[lang]}</p>
${e.groups.map((g) => `<h3>${g.head[lang]}</h3>\n<ul>\n${g.items.map((i) => `<li>${i[lang]}</li>`).join('\n')}\n</ul>`).join('\n')}
</section>`).join('\n');
  const rows = [...NEWS.map((e) => ({ version: e.version, date: e.date, what: e.state })), ...HISTORY]
    .map((r) => `<tr><th scope="row">${r.version}</th><td><time datetime="${r.date}">${r.date}</time></td><td>${r.what[lang]}</td></tr>`).join('\n');
  const history = `<h2>${W.history[lang]}</h2>
<div class="news-table" tabindex="0" role="region" aria-label="${W.history[lang]}"><table>
<thead><tr><th scope="col">${W.version[lang]}</th><th scope="col">${W.date[lang]}</th><th scope="col">${W.what[lang]}</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>
<p class="note">${W.note[lang]}</p>`;
  return { title: W.title[lang], description: W.description[lang], h1: W.h1[lang], body: `${entries}\n${history}` };
}
