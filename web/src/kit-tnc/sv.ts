// sv.ts - the Swedish (and the plain English) text of the kit pages whose kit builders write English only: the sales page,
// the certificate scheme page and the verify page. The kit under web/src/kit/ is a synced copy and is not edited; these
// builders take its data and checks and write the same markup in either language. The Swedish was written for this site.
// Numbers stay the kit's: the Swedish sales data holds the same numbers and the same source links as web/src/kit/sales/sales.json
// (tests/learn.test.mjs compares them), so a number never loses its source in translation.

import { FEATURES, PLANS, planAllows } from '../kit/accounts/ports.ts';
import type { Feature, Plan } from '../kit/accounts/ports.ts';
import { checkSales } from '../kit/sales/sales.ts';
import type { Line, SalesData, SalesOptions } from '../kit/sales/sales.ts';
import { passRuleText } from '../kit/cert/cert.ts';
import type { Scheme } from '../kit/cert/cert.ts';
import type { Lang } from './site.ts';

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const NB = ' ';

/** The tnc part of the kit's sales.json, in Swedish. Same slots, same numbers (spaces for thousands), same sources. */
export const SALES_SV: SalesData = {
  version: 1,
  sources: {
    'owner-prices': { label: 'Priser satta av tillverkaren', href: '#gc-sales-note', owner: true, ref: 'userhistory-fableut.md P6 point 4, line 1407' },
    'owner-tnc-free': { label: 'Planinnehåll satt av tillverkaren', href: '#gc-sales-note', owner: true, ref: 'userhistory-fableut.md P3 part 2, lines 1197-1206' },
    'bls-machinists': {
      label: 'US Bureau of Labor Statistics, Occupational Outlook Handbook: Machinists and Tool and Die Makers (på engelska)',
      href: 'https://www.bls.gov/ooh/production/machinists-and-tool-and-die-makers.htm', ref: 'userhistory-fableut.md P1 part 6c, line 1083',
    },
  },
  products: {
    tnc: {
      name: 'tnc-sim',
      lead: 'En styrning i HEIDENHAIN-stil och dess maskin, i webbläsaren.',
      roles: [
        { role: 'Operatörer och inställare som byter till en HEIDENHAIN-styrning', pitch: 'Kör Klartext på den simulerade styrningen innan du står vid maskinen.', to: 'start' },
        { role: 'Lärlingar', pitch: 'Gör misstagen här. En krasch i simulatorn kostar ingenting.', to: 'start' },
        { role: 'Yrkesskolor', pitch: 'Klassplanen, med lärarvy.', to: 'class' },
        { role: 'CAM-programmerare som måste läsa Klartext vid maskinen', pitch: 'Läs programmet så som operatören ser det, block för block.', to: 'start' },
        { role: 'Verkstäder som lär upp ny personal', pitch: 'Lär upp nya människor utan att ta en maskin från golvet.', to: 'company' },
      ],
      facts: [
        { text: 'Cirka {0} lediga jobb per år i USA för maskinoperatörer och verktygsmakare, {1} till {2}.',
          nums: [{ v: `34${NB}200`, src: 'bls-machinists' }, { v: '2024', src: 'bls-machinists' }, { v: '2034', src: 'bls-machinists' }] },
      ],
      free: { text: 'Jobb {0} och {1}, bara realtid, verktygsbyte för hand.', nums: [{ v: '1', src: 'owner-tnc-free' }, { v: '2', src: 'owner-tnc-free' }] },
      paid: { text: 'Alla {0} jobb, verktygsväxlaren och certifikatet.', nums: [{ v: '20', src: 'owner-tnc-free' }] },
    },
  },
  prices: [
    { plan: 'free', price: { text: 'Gratis', nums: [] }, for: { text: 'Alla med ett konto.', nums: [] } },
    { plan: 'pro', price: { text: '{0} kr i månaden eller {1} kr om året', nums: [{ v: '99', src: 'owner-prices' }, { v: '790', src: 'owner-prices' }] },
      for: { text: 'En enskild person, per produkt. Båda produkterna: {0} kr om året.', nums: [{ v: `1${NB}190`, src: 'owner-prices' }] } },
    { plan: 'class', price: { text: '{0} kr om året', nums: [{ v: `4${NB}900`, src: 'owner-prices' }] },
      for: { text: 'En klass med {0} platser, med lärarvy.', nums: [{ v: '30', src: 'owner-prices' }] } },
    { plan: 'company', price: { text: '{0} kr om året per plats', nums: [{ v: `1${NB}900`, src: 'owner-prices' }] },
      for: { text: 'Personalutbildning, med övervakat certifikat.', nums: [] } },
  ],
};

const PLAN_LABEL: Record<Lang, Record<Plan, string>> = {
  sv: { free: 'Gratis', pro: 'Pro', class: 'Klass', company: 'Företag' },
  en: { free: 'Free', pro: 'Pro', class: 'Class', company: 'Company' },
};
const FEATURE_LABEL: Record<Lang, Record<Feature, string>> = {
  sv: { save: 'Sparar i ditt konto', export: 'En sparfil ut och in', 'no-wait': 'Ingen byggväntan', 'no-ads': 'Aldrig en annons', 'teacher-view': 'Lärarvy', seats: 'Flera personer på planen', supervise: 'Signera ett övervakat certifikat' },
  en: { save: 'Saves in your account', export: 'A save file out and in', 'no-wait': 'No build wait', 'no-ads': 'Never an ad', 'teacher-view': 'Teacher view', seats: 'Several people on the plan', supervise: 'Sign a Supervised certificate' },
};
const SALES_TEXT = {
  sv: { who: 'Vem det är för', why: 'Varför nu', price: 'Pris', compare: 'Planerna jämförda', sources: 'Källor', plan: 'Plan', priceCol: 'Pris', forCol: 'För', what: 'Vad du får', content: 'Innehåll', yes: 'Ingår', no: 'Ingår inte', source: 'Källa',
    note: (n: string) => `Priser och planinnehåll sätts av tillverkaren av ${n}: det är priserna du betalar.` },
  en: { who: 'Who it is for', why: 'Why now', price: 'Price', compare: 'Plans compared', sources: 'Sources', plan: 'Plan', priceCol: 'Price', forCol: 'For', what: 'What you get', content: 'Content', yes: 'Included', no: 'Not included', source: 'Source',
    note: (n: string) => `Prices and plan contents are set by the maker of ${n}: they are the prices you pay.` },
};

/** The sales block, as the kit's salesHtml writes it, with the words of the language. Refuses data that fails the kit's own check. */
export function salesBlock(d: SalesData, productId: string, o: SalesOptions, lang: Lang): string {
  const bad = checkSales(d);
  if (bad.length) throw new Error(`sales data (${lang}): ${bad.join('; ')}`);
  const p = d.products[productId];
  if (!p) throw new Error(`no product ${productId}`);
  const L = SALES_TEXT[lang];
  const order: string[] = [];
  const href = (id: string) => (d.sources[id]!.owner ? o.ownerHref ?? '#gc-sales-note' : d.sources[id]!.href);
  const cite = (id: string) => {
    if (!order.includes(id)) order.push(id);
    const s = d.sources[id]!;
    return `<a class="gc-sales__src" data-src href="${esc(href(id))}"${s.owner ? '' : ' rel="noopener"'} aria-label="${L.source}: ${esc(s.label)}">[${order.indexOf(id) + 1}]</a>`;
  };
  const line = (l: Line) => esc(l.text).replace(/\{(\d+)\}/g, (_, i) => {
    const n = l.nums[Number(i)]!;
    return `<span class="gc-sales__num" data-num>${esc(n.v)}</span>${cite(n.src)}`;
  });
  const roles = p.roles.map((r) => `<li class="gc-sales__role">
      <a class="gc-sales__who" href="${esc(o.links[r.to])}">${esc(r.role)}</a>
      <p>${esc(r.pitch)}${r.src ? ` ${cite(r.src)}` : ''}</p>
    </li>`);
  const facts = p.facts.map((f) => `<li>${line(f)}</li>`);
  const prices = d.prices.map((r) => `<tr><th scope="row">${PLAN_LABEL[lang][r.plan]}</th><td>${line(r.price)}</td><td>${line(r.for)}</td></tr>`);
  const yes = `<span aria-hidden="true">✓</span><span class="gc-sales__sr">${L.yes}</span>`;
  const no = `<span aria-hidden="true">—</span><span class="gc-sales__sr">${L.no}</span>`;
  const compare = (FEATURES as readonly Feature[]).map((f) => `<tr><th scope="row">${FEATURE_LABEL[lang][f]}</th>${PLANS.map((pl) => `<td class="gc-sales__mark">${planAllows(pl, f) ? yes : no}</td>`).join('')}</tr>`);
  const content = `<tr><th scope="row">${L.content}</th><td class="gc-sales__content">${line(p.free)}</td><td class="gc-sales__content" colspan="${PLANS.length - 1}">${line(p.paid)}</td></tr>`;
  const sources = order.map((id) => `<li><a href="${esc(href(id))}"${d.sources[id]!.owner ? '' : ' rel="noopener"'}>${esc(d.sources[id]!.label)}</a></li>`);
  return `<div class="gc-sales" data-product="${esc(productId)}">
  <section class="gc-sales__sec" aria-labelledby="gc-sales-who"><h2 id="gc-sales-who">${L.who}</h2><ul class="gc-sales__roles">${roles.join('\n')}</ul></section>
  <section class="gc-sales__sec" aria-labelledby="gc-sales-why"><h2 id="gc-sales-why">${L.why}</h2><ul class="gc-sales__facts">${facts.join('\n')}</ul></section>
  <section class="gc-sales__sec" aria-labelledby="gc-sales-price"><h2 id="gc-sales-price">${L.price}</h2>
    <table class="gc-table gc-sales__prices"><thead><tr><th scope="col">${L.plan}</th><th scope="col">${L.priceCol}</th><th scope="col">${L.forCol}</th></tr></thead><tbody>${prices.join('\n')}</tbody></table></section>
  <section class="gc-sales__sec" aria-labelledby="gc-sales-compare"><h2 id="gc-sales-compare">${L.compare}</h2>
    <table class="gc-table gc-sales__compare"><thead><tr><th scope="col"><span class="gc-sales__sr">${L.what}</span></th>${PLANS.map((pl) => `<th scope="col">${PLAN_LABEL[lang][pl]}</th>`).join('')}</tr></thead><tbody>${content}${compare.join('\n')}</tbody></table></section>
  <section class="gc-sales__sec gc-sales__sources" aria-labelledby="gc-sales-src" data-sources><h2 id="gc-sales-src">${L.sources}</h2><ol>${sources.join('\n')}</ol>
    <p class="gc-help" id="gc-sales-note">${L.note(p.name)}</p></section>
</div>`;
}

// ---- the certificate scheme page ----
export interface SchemeText { name: string; version: string; tested: string[]; how: string[]; retest: string }
export const SCHEME_TEXT_SV: SchemeText = {
  name: 'TNC 426/430 Klartext, nivå 1',
  version: '0.1 (utkast)',
  tested: [
    'Att läsa och skriva Klartext-program för TNC 426/430: rader, bågar, cykler, verktygsanrop och radiekompensering.',
    'Att ställa in ett jobb vid den simulerade maskinen: nollpunkt, verktygstabell, material och spänning.',
    'Att hitta felet i ett program innan det kostar ett verktyg, en detalj eller maskinen.',
  ],
  how: [
    'Uppgiften: ett provjobb körs vid den simulerade maskinen, turbinbladets rot (jobb 20), och varje försök får ett nytt slumptal (seed).',
    'Teorin: en dragen frågeuppsättning ur användarhandboken för TNC 426/430, NC-programvara 280 476.',
    'Varje beslut sparas när det fattas; protokollet kontrolleras genom att besluten körs igen.',
    'Inte öppet än: provjobben byggs fortfarande, och inget certifikat utfärdas innan de är klara.',
  ],
  retest: 'ett kortare omprov',
};

const SCHEME_UI = {
  sv: { published: 'publicerad', scheme: 'schema', status: 'Inte öppet än: provjobben byggs fortfarande, och inget certifikat utfärdas innan de är klara.',
    tested: 'Vad som prövas', how: 'Hur', pass: 'Regel för godkänt', replay: 'En server kör dina sparade beslut igen med samma slumptal och signerar bara om resultatet stämmer.',
    levels: 'Nivåer', completed: 'Genomfört, utan tillsyn', completedD: 'Gjort ensam, och det står så.', supervised: 'Övervakat', supervisedD: 'En lärare eller en arbetsgivare skriver in en kod och signerar.',
    valid: 'Hur länge det gäller', not: 'Vad det inte är', verify: 'Kontrollera ett certifikat',
    notOutside: 'Ingen utomstående organisation har signerat eller granskat det här provet.', notAlone: 'Ett resultat som är Genomfört, utan tillsyn gjordes ensam: ingen tittade på.',
    notSigned: 'Ett resultat från en enhet utan utfärdarens signatur är inte signerat: det säger Genomfört, utan tillsyn och inget mer.' },
  en: { published: 'published', scheme: 'scheme', status: 'Not open yet: the exam jobs are still being built, and no certificate is issued before they are.',
    tested: 'What is tested', how: 'How', pass: 'Pass rule', replay: 'A server runs your saved decisions again with the same seed and signs only if the result matches.',
    levels: 'Levels', completed: 'Completed, unsupervised', completedD: 'Done alone, and it says so.', supervised: 'Supervised', supervisedD: 'A teacher or an employer enters a code and signs.',
    valid: 'How long it holds', not: 'What it is not', verify: 'Check a certificate',
    notOutside: 'It is not signed by any outside body, and no outside body has checked this scheme.', notAlone: 'A Completed, unsupervised record was done alone: no one watched.',
    notSigned: 'A record made on a device without the issuer\'s signature is not signed: it says Completed, unsupervised and nothing more.' },
} as const;

/** The scheme page body in either language. The page's own h1 is the page title (the kit's schemeHtml carries a second h1, which this does not). */
export function schemeBody(s: Scheme, lang: Lang, o: { verifyHref: string }): string {
  const u = SCHEME_UI[lang];
  const t = lang === 'sv' ? SCHEME_TEXT_SV : { name: s.name, version: s.version, tested: s.tested, how: s.how, retest: s.retest };
  const li = (xs: string[]) => xs.map((x) => `<li>${esc(x)}</li>`).join('');
  const how = t.how.filter((h) => !/^(Not open yet|Inte öppet än)/.test(h));
  const pass = lang === 'sv'
    ? `Nå målet inom budgeten (${s.task.budget === "the job's tools, machine hours and scrap" ? 'jobbets verktyg, maskintimmar och kassation' : s.task.budget}) på ${s.task.need} av ${s.task.seeds} slumptal, vart och ett nytt, och svara rätt på ${s.theory.need} av ${s.theory.questions} dragna frågor.`
    : passRuleText(s);
  const years = lang === 'sv' ? `${s.validYears} år från datumet på det, sedan ${t.retest}.` : `${s.validYears} years from the date on it, then ${t.retest}.`;
  const accredited = s.accreditedBy ? `<div><dt>${lang === 'sv' ? 'Ackrediterat av' : 'Accredited by'} ${esc(s.accreditedBy)}</dt><dd>${lang === 'sv' ? 'Signerat av den organisationen och av utfärdaren.' : 'Signed by that body as well as the issuer.'}</dd></div>` : '';
  const notOutside = s.accreditedBy ? '' : `<li>${u.notOutside}</li>`;
  return `<article class="gc-cert gc-cert-scheme">
  <p class="gc-cert__status" role="status"><b>${esc(u.status)}</b></p>
  <p class="gc-meta">${esc(t.name)} · ${u.scheme} <b>${esc(t.version)}</b> · ${u.published} <time datetime="${esc(s.published)}">${esc(s.published)}</time></p>
  <section aria-labelledby="gc-cert-tested"><h2 id="gc-cert-tested" class="gc-cert__h">${u.tested}</h2><ul class="gc-cert__list">${li(t.tested)}</ul></section>
  <section aria-labelledby="gc-cert-how"><h2 id="gc-cert-how" class="gc-cert__h">${u.how}</h2><ul class="gc-cert__list">${li(how)}</ul></section>
  <section aria-labelledby="gc-cert-pass"><h2 id="gc-cert-pass" class="gc-cert__h">${u.pass}</h2>
    <p class="gc-cert__rule">${esc(pass)}</p><p class="gc-cert__line">${u.replay}</p></section>
  <section aria-labelledby="gc-cert-levels"><h2 id="gc-cert-levels" class="gc-cert__h">${u.levels}</h2>
    <dl class="gc-kv gc-cert__kv"><div><dt>${u.completed}</dt><dd>${u.completedD}</dd></div><div><dt>${u.supervised}</dt><dd>${u.supervisedD}</dd></div>${accredited}</dl></section>
  <section aria-labelledby="gc-cert-valid"><h2 id="gc-cert-valid" class="gc-cert__h">${u.valid}</h2><p class="gc-cert__line">${esc(years)}</p></section>
  <section aria-labelledby="gc-cert-not"><h2 id="gc-cert-not" class="gc-cert__h">${u.not}</h2><ul class="gc-cert__list">${notOutside}<li>${u.notAlone}</li><li>${u.notSigned}</li></ul></section>
  <p class="gc-cert__out"><a class="gc-btn gc-btn--secondary" href="${esc(o.verifyHref)}">${u.verify}</a></p>
</article>`;
}

// ---- the verify page in Swedish ----
const REASON_SV: [RegExp, string][] = [
  [/^Paste a certificate code or choose a certificate file\.$/, 'Klistra in en certifikatkod eller välj en certifikatfil.'],
  [/^Not a certificate code: it has characters a code never has\.$/, 'Inte en certifikatkod: den har tecken som en kod aldrig har.'],
  [/^Not a certificate code or file: it does not read as one\.$/, 'Inte en certifikatkod eller fil: den läses inte som en.'],
  [/^Not configured: no scoring function or issuer keys\.$/, 'Inte inställd: ingen poängfunktion och inga utfärdarnycklar.'],
];
export const reasonSv = (r: string): string => REASON_SV.find(([re]) => re.test(r))?.[1] ?? `Skäl (på engelska): ${r}`;

export const VERIFY_SV = {
  code: 'Certifikatkod', codeHelp: 'Koden under certifikatet, eller dess fil nedan.', file: 'Certifikatfil', submit: 'Kontrollera certifikatet',
  valid: 'Giltigt', unsigned: 'Osignerat', refused: 'Avvisat', completed: 'Genomfört, utan tillsyn',
  name: 'Namn', level: 'Nivå', date: 'Datum', scheme: 'Schema', version: 'version', score: 'Poäng', until: 'Giltigt till', issuer: 'Utfärdare', id: 'Id',
  attempts: 'Försök så som protokollet listar dem', part: 'Del', seed: 'Slumptal', goal: 'Mål', reached: 'nått', missed: 'missat',
} as const;
