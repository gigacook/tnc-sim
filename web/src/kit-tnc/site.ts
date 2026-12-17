// site.ts - tnc's own settings for the gigacook kit (P3 1a): the footer bar, the AI policy, the certificate scheme and
// the texts of the help, terms and privacy pages, in Swedish and English. Pure data: the static pages (pages.ts), the
// account page and the web app all read it. Not generated (web/src/kit/ is the synced kit copy; this folder is tnc's).

import type { FooterConfig, Lang } from '../kit/footer/footer.ts';
import type { Scheme } from '../kit/cert/cert.ts';

export type { Lang };
export const LANGS: readonly Lang[] = ['sv', 'en'];

/** The public site (GitHub Pages). An own domain comes later (P1 5f); then only this line changes. */
export const SITE_URL = 'https://gigacook.github.io/tnc-sim/';
export const SITE_NAME = 'TNC 426/430';
export const REPO_URL = 'https://github.com/gigacook/tnc-sim';
/** Feedback and contact go to the public issue list: there is no contact mail address for the product yet. */
export const ISSUES_URL = `${REPO_URL}/issues/new`;

/** The kit pages and where each lives: Swedish at the root, English under en/. */
export const PAGES = ['help', 'terms', 'privacy', 'ai-policy', 'sales', 'cert', 'verify', 'account'] as const;
export type PageId = (typeof PAGES)[number];

/** The path of a page in one language, from the site root. '' is the front page: one page that holds both languages. */
export const pagePath = (id: PageId | '', lang: Lang): string => (id ? (lang === 'en' ? 'en/' : '') + `${id}/` : '');

/** Footer config for a page at `from` (its path from the site root), so every link is relative and the site moves. */
export function footerConfig(lang: Lang, from: string, self?: PageId): FooterConfig {
  const up = '../'.repeat(from.split('/').filter(Boolean).length);
  const href = (id: PageId, l: Lang = lang) => up + pagePath(id, l);
  return {
    lang,
    site: SITE_NAME,
    links: { help: href('help'), contact: `${href('help')}#contact`, terms: href('terms'), privacy: href('privacy'), aiPolicy: href('ai-policy') },
    feedback: { endpoint: ISSUES_URL },
    languages: LANGS.map((l) => ({ lang: l, href: self ? href(self, l) : up + pagePath('', l) })),
  };
}

// ---- the certificate scheme (P1 7). Published as a draft: the exam jobs (P3 1b, step D7) are not built yet, so
// nothing is issued under it until they are, and the page says so. ----
export const SCHEME: Scheme = {
  id: `${SITE_URL}en/cert/`,
  name: 'TNC 426/430 Klartext, level 1',
  version: '0.1 (draft)',
  published: '2026-12-17',
  product: 'tnc-sim',
  tested: [
    'Reading and writing Klartext programs for the TNC 426/430: lines, arcs, cycles, tool calls and radius compensation.',
    'Setting up a job at the simulated machine: datum, tool table, material and clamping.',
    'Finding the fault in a program before it costs a tool, a part or the machine.',
  ],
  how: [
    'The task: one exam job run at the simulated machine, the turbine blade root (job 20), each attempt with a new seed.',
    'The theory: a drawn set of questions from the TNC 426/430 user manual, NC software 280 476.',
    'Every decision is saved as it is made; the record is checked by running those decisions again.',
    'Not open yet: the exam jobs are still being built, and no certificate is issued before they are.',
  ],
  task: { scenario: 'job-20', seeds: 5, need: 4, budget: "the job's tools, machine hours and scrap" },
  theory: { questions: 20, need: 16, standard: 'TNC 426/430 user manual, NC software 280 476' },
  validYears: 3,
  retest: 'a shorter re-test',
};

// ---- page texts. Plain words; nothing here is a fact about the machine (those live in the simulator's sources). ----
type Text = { title: string; description: string; h1: string; body: string };

const help: Record<Lang, Text> = {
  sv: {
    title: 'Hjälp · TNC 426/430-simulatorn',
    description: 'Så kommer du igång med TNC 426/430-simulatorn: simulatorn, verkstaden, konton, sparfiler och kontakt.',
    h1: 'Hjälp',
    body: `<h2>Kom igång</h2>
<p>Simulatorn är en HEIDENHAIN TNC 426/430 i webbläsaren. Öppna den, skriv ett Klartext-program och tryck Start. Den fungerar också som en enda HTML-fil utan nät och utan konto.</p>
<h2>Konto</h2>
<p>Du behöver inget konto för att köra simulatorn. Ett konto behövs bara för att spara jobb och prov. På den här sidan bor kontot i din webbläsare: exportera din sparfil om du byter dator eller rensar webbläsaren. På en egen TNC-server är kontot serverns.</p>
<p><a href="../account/">Öppna kontot</a></p>
<h2>Sparfil</h2>
<p>Sparfilen är en JSON-fil, låst med ett lösenord du väljer. Den läses in i ett annat konto utan att något skrivs över.</p>
<h2 id="contact">Kontakt</h2>
<p>Synpunkter och frågor går till projektets ärendelista på GitHub, som är öppen för alla att läsa: <a href="${ISSUES_URL}">skriv ett ärende</a>. Skriv inga personuppgifter där.</p>`,
  },
  en: {
    title: 'Help · the TNC 426/430 simulator',
    description: 'How to start with the TNC 426/430 simulator: the simulator, the shop, accounts, save files and contact.',
    h1: 'Help',
    body: `<h2>Getting started</h2>
<p>The simulator is a HEIDENHAIN TNC 426/430 in the browser. Open it, write a Klartext program and press Start. It also works as one HTML file with no network and no account.</p>
<h2>Account</h2>
<p>You need no account to run the simulator. An account is only for keeping jobs and exams. On this site the account lives in your browser: export your save file before you change computers or clear the browser. On your own TNC server the account is the server's.</p>
<p><a href="../account/">Open the account</a></p>
<h2>Save file</h2>
<p>The save file is a JSON file, locked with a password you choose. It reads into another account without overwriting anything.</p>
<h2 id="contact">Contact</h2>
<p>Feedback and questions go to the project's issue list on GitHub, which anyone can read: <a href="${ISSUES_URL}">open an issue</a>. Do not put personal details there.</p>`,
  },
};

const terms: Record<Lang, Text> = {
  sv: {
    title: 'Villkor · TNC 426/430-simulatorn',
    description: 'Villkoren för TNC 426/430-simulatorn: en simulator för utbildning, som den är, utan garanti.',
    h1: 'Villkor',
    body: `<p>Simulatorn är gjord för utbildning. Den är inte knuten till HEIDENHAIN.</p>
<p>Den ges som den är, utan garanti. Ett program som körs utan fel här kan ändå skada en riktig maskin: kontrollera alltid vid maskinen, enligt maskinens manual och verkstadens regler.</p>
<p>Källkoden ligger öppet på <a href="${REPO_URL}">GitHub</a> under den licens som står där.</p>
<p>Betalda planer finns ännu inte att köpa; när de gör det står priset och villkoren här innan du betalar.</p>`,
  },
  en: {
    title: 'Terms · the TNC 426/430 simulator',
    description: 'The terms of the TNC 426/430 simulator: a training simulator, as it is, with no warranty.',
    h1: 'Terms',
    body: `<p>The simulator is made for training. It is not affiliated with HEIDENHAIN.</p>
<p>It comes as it is, with no warranty. A program that runs without errors here can still harm a real machine: always check at the machine, by its manual and the shop's rules.</p>
<p>The source code is open on <a href="${REPO_URL}">GitHub</a> under the licence stated there.</p>
<p>Paid plans cannot be bought yet; when they can, the price and the terms stand here before you pay.</p>`,
  },
};

const privacy: Record<Lang, Text> = {
  sv: {
    title: 'Integritet · TNC 426/430-simulatorn',
    description: 'Vilka data TNC 426/430-simulatorn sparar och var: i din webbläsare på den här sidan, på servern i en egen installation.',
    h1: 'Integritet',
    body: `<p>På den här sidan finns ingen server som tar emot dina data. Kontot, programmen och sparraderna ligger i din webbläsares egen databas, och sparraderna är låsta med en nyckel från ditt lösenord.</p>
<p>Inga kakor för spårning, ingen reklam, ingen statistiktjänst.</p>
<p>På en egen TNC-server sparas kontot (namn, e-post, lösenordets hash), programmen och sparraderna i serverns databas. Den som driver servern ansvarar för dem.</p>
<p>Inga användardata skickas till en AI-modell. Se <a href="../ai-policy/">AI-policyn</a>.</p>
<p>Ett ärende på GitHub är offentligt och följer GitHubs villkor.</p>`,
  },
  en: {
    title: 'Privacy · the TNC 426/430 simulator',
    description: 'What data the TNC 426/430 simulator keeps and where: in your browser on this site, on the server in your own install.',
    h1: 'Privacy',
    body: `<p>This site has no server that receives your data. The account, the programs and the save rows sit in your browser's own database, and the save rows are locked with a key made from your password.</p>
<p>No tracking cookies, no ads, no analytics service.</p>
<p>On your own TNC server the account (name, e-mail, the password's hash), the programs and the save rows are kept in the server's database. Whoever runs the server is responsible for them.</p>
<p>No user data goes to an AI model. See the <a href="../ai-policy/">AI policy</a>.</p>
<p>An issue on GitHub is public and falls under GitHub's terms.</p>`,
  },
};

export const TEXTS = { help, terms, privacy } as const;

/** Titles and descriptions of the pages whose body comes from a kit builder. */
export const KIT_META: Record<'ai-policy' | 'sales' | 'cert' | 'verify' | 'account', Record<Lang, { title: string; description: string; h1?: string }>> = {
  'ai-policy': {
    sv: { title: 'AI-policy · TNC 426/430-simulatorn', description: 'Vilka delar av TNC 426/430-simulatorn som är gjorda med AI-hjälp, och hur AI-hjälpen i appen används.' },
    en: { title: 'AI policy · the TNC 426/430 simulator', description: 'Which parts of the TNC 426/430 simulator were made with AI help, and how the AI helper in the app is used.' },
  },
  sales: {
    sv: { title: 'För vem · TNC 426/430-simulatorn', description: 'Vem TNC 426/430-simulatorn är för, vad den kostar och vad som ingår.' },
    en: { title: 'Who it is for · the TNC 426/430 simulator', description: 'Who the TNC 426/430 simulator is for, what it costs and what is included.' },
  },
  cert: {
    sv: { title: 'Certifikatet · TNC 426/430-simulatorn', description: 'Provet bakom TNC 426/430-certifikatet: vad som prövas, hur, regeln för godkänt och hur länge det gäller.' },
    en: { title: 'The certificate · TNC 426/430 simulator', description: 'The scheme behind the TNC 426/430 certificate: what is tested, how, the pass rule and how long it holds.' },
  },
  verify: {
    sv: { title: 'Kontrollera ett certifikat · TNC 426/430', description: 'Kontrollera ett TNC 426/430-certifikat med dess kod eller fil.', h1: 'Kontrollera ett certifikat' },
    en: { title: 'Check a certificate · TNC 426/430', description: 'Check a TNC 426/430 certificate by its code or its file.', h1: 'Check a certificate' },
  },
  account: {
    sv: { title: 'Konto · TNC 426/430-simulatorn', description: 'Ditt konto för TNC 426/430-simulatorn: det bor i den här webbläsaren.', h1: 'Konto' },
    en: { title: 'Account · the TNC 426/430 simulator', description: 'Your account for the TNC 426/430 simulator: it lives in this browser.', h1: 'Account' },
  },
};

/** One line on the kit pages whose content is only in English so far (the sales data, the scheme, the verify form). */
export const ENGLISH_ONLY: Record<Lang, string> = {
  sv: 'Innehållet nedan finns bara på engelska än så länge.',
  en: '',
};

export const VERIFY_NOTE: Record<Lang, string> = {
  sv: 'Inget TNC-certifikat är utfärdat än: proven byggs fortfarande.',
  en: 'No TNC certificate has been issued yet: the exam jobs are still being built.',
};
