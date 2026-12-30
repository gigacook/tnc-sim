// learn.ts - the learning pages of the site (P1 5b, P3 1a): one page per material the simulator's force table has, one per
// Klartext word and cycle the engine runs, and the calculators, each in Swedish (root) and English (en/). Pure: it takes the
// facts (scripts/learn-facts.mjs reads them from the repo's own files) and returns page descriptions; pages.ts renders them.
// Nothing here invents a number: a material's values are the table's, "unknown" where the table has none; a calculator's
// worked example is computed by calc.ts from the numbers it prints.

import { CALCS, fmt, kienzle } from './calc.ts';
import type { CalcId, Field, OutDef } from './calc.ts';
import { CYCLE_GROUP, CYCLE_TEXT, GROUP_NAME, WORDS, wordProgram } from './learn-words.ts';
import type { Lang, Word } from './learn-words.ts';
import { esc } from '../kit/seo/meta.ts';

export interface Material {
  id: string; label: string; iso: string; kc11: number; mc: number | null; source: string;
  check: { lo: number; hi: number; source: string } | null;
  presets: { id: string; label: string }[];
}
export interface CycleFact { num: number; name: string; group: string; groupName: string; params: { q: number; label: string; value: string }[]; program: string; focus: string[] }
export interface Facts { materials: Material[]; sources: Record<string, string>; cycles: CycleFact[] }

/** One page for pages.ts to wrap: `route` is the folder under the language root (no slashes at the ends). */
export interface LearnPage {
  route: string; lang: Lang; title: string; description: string; h1: string; body: string;
  parent?: { name: string; route: string }; scripts?: string[]; css?: string;
  ld?: { type: 'LearningResource'; teaches: string[]; kind: string };
}

const T = <A, B>(lang: Lang, en: A, sv: B): A | B => (lang === 'sv' ? sv : en);

export const SECTIONS = {
  material: { en: 'Materials', sv: 'Material' },
  klartext: { en: 'Klartext words', sv: 'Klartext-ord' },
  calc: { en: 'Calculators', sv: 'Kalkylatorer' },
} as const;

const TM: Record<Lang, string> = {
  en: 'HEIDENHAIN and TNC are trademarks of DR. JOHANNES HEIDENHAIN GmbH. This is an independent simulator: it is not made, checked or endorsed by them, and the names are used only to say which control it imitates.',
  sv: 'HEIDENHAIN och TNC är varumärken som tillhör DR. JOHANNES HEIDENHAIN GmbH. Det här är en oberoende simulator: den är inte gjord, granskad eller godkänd av dem, och namnen används bara för att säga vilken styrning den efterliknar.',
};
const tm = (lang: Lang) => `<p class="gc-help gc-tm">${esc(TM[lang])}</p>`;

/** A description of 50 to 160 characters: the text cut at a word, with an ellipsis, when it is longer. */
export function clip(s: string, max = 155): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.;:\s]+$/, '') + '…';
}
const firstSentence = (s: string) => (s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s);

// ---- shared bits ----
const SITE = 'TNC 426/430';
const sim = (lang: Lang, route: string) => `${'../'.repeat(route.split('/').length + (lang === 'en' ? 1 : 0))}sim/`;
const rel = (from: string, route: string) => `${'../'.repeat(from.split('/').length)}${route}/`;

function list(items: { href: string; text: string; sub?: string }[]): string {
  return `<ul class="learn-list">${items.map((i) => `<li><a href="${esc(i.href)}">${esc(i.text)}</a>${i.sub ? ` <span class="gc-muted">${esc(i.sub)}</span>` : ''}</li>`).join('')}</ul>`;
}

// ---- materials ----
const ISO_GROUP: Record<string, Record<Lang, string>> = {
  P: { en: 'P, steel', sv: 'P, stål' },
  M: { en: 'M, stainless steel', sv: 'M, rostfritt stål' },
  K: { en: 'K, cast iron', sv: 'K, gjutjärn' },
  N: { en: 'N, non-ferrous metals', sv: 'N, icke-järnmetaller' },
  S: { en: 'S, heat-resistant alloys and titanium', sv: 'S, värmebeständiga legeringar och titan' },
  H: { en: 'H, hardened steel', sv: 'H, härdat stål' },
};
const MAT_NAME: Record<string, Record<Lang, string>> = {
  'mild-steel': { en: 'Mild steel', sv: 'Mjukt stål' },
  'low-alloy-steel': { en: 'Low-alloy steel', sv: 'Låglegerat stål' },
  'stainless-304': { en: 'Stainless steel 304', sv: 'Rostfritt stål 304' },
  'cast-iron': { en: 'Cast iron', sv: 'Gjutjärn' },
  aluminium: { en: 'Aluminium 6061, 7075-T6', sv: 'Aluminium 6061, 7075-T6' },
  brass: { en: 'Brass', sv: 'Mässing' },
  titanium: { en: 'Titanium Ti-6Al-4V', sv: 'Titan Ti-6Al-4V' },
  inconel: { en: 'Inconel (nickel based)', sv: 'Inconel (nickelbaserad)' },
  'hardened-steel-55hrc': { en: 'Hardened steel 55 HRC', sv: 'Härdat stål 55 HRC' },
};
export const matName = (m: Material, lang: Lang) => MAT_NAME[m.id]?.[lang] ?? m.label;
const g = (x: number, lang: Lang, d = 1) => fmt(x, d, lang);

function materialPage(m: Material, lang: Lang, srcs: Record<string, string>): LearnPage {
  const name = matName(m, lang);
  const unknown = T(lang, 'unknown', 'okänt');
  const row = { kc11: m.kc11, mc: m.mc, lo: m.check?.lo ?? null, hi: m.check?.hi ?? null };
  const k = m.mc === null ? null : kienzle(row, { hm: 0.1, ap: 1, ae: 1, vf: 1, n: 1, rake: 0 });
  const disagree = !!m.check && (m.kc11 < m.check.lo || m.kc11 > m.check.hi);
  const srcName = (s: string) => s.split(':')[0]!.trim();
  const rows: [string, string][] = [
    [T(lang, 'Material group', 'Materialgrupp'), ISO_GROUP[m.iso]?.[lang] ?? m.iso],
    [T(lang, 'kc1.1, specific cutting force at a chip 1 mm thick', 'kc1.1, specifik skärkraft vid 1 mm spåntjocklek'), `${g(m.kc11, lang, 0)} N/mm²`],
    [T(lang, 'mc, chip thickness exponent', 'mc, spåntjockleksexponent'), m.mc === null ? `${unknown} (${T(lang, 'the source gives none', 'källan anger inget')})` : g(m.mc, lang, 2)],
    [T(lang, 'Source of the row, as the table gives it', 'Radens källa, så som tabellen anger den'), m.source],
    [T(lang, 'Second source, same group', 'Andra källan, samma grupp'), m.check ? `${m.check.source} (${g(m.check.lo, lang, 0)} to ${g(m.check.hi, lang, 0)} N/mm²)`.replace(' to ', T(lang, ' to ', ' till ')) : unknown],
    [T(lang, 'Where the simulator uses it', 'Var simulatorn använder den'), m.presets.length ? m.presets.map((p) => p.label).join(', ') : T(lang, 'the force model only; no stock preset uses this row', 'bara kraftmodellen; ingen råämnesförinställning använder den här raden')],
  ];
  const agree = !m.check ? '' : disagree
    ? T(lang, `<p>The two sources disagree: ${esc(srcName(m.source))} gives ${g(m.kc11, lang, 0)}, the second source ${g(m.check.lo, lang, 0)} to ${g(m.check.hi, lang, 0)}. The simulator therefore shows a band between ${g(Math.min(m.kc11, m.check.lo), lang, 0)} and ${g(Math.max(m.kc11, m.check.hi), lang, 0)} N/mm², not one number.</p>`,
      `<p>De två källorna är oeniga: ${esc(srcName(m.source))} anger ${g(m.kc11, lang, 0)}, den andra källan ${g(m.check.lo, lang, 0)} till ${g(m.check.hi, lang, 0)}. Simulatorn visar därför ett intervall mellan ${g(Math.min(m.kc11, m.check.lo), lang, 0)} och ${g(Math.max(m.kc11, m.check.hi), lang, 0)} N/mm², inte ett enda tal.</p>`)
    : T(lang, `<p>The two sources agree: kc1.1 lies inside the second source's range.</p>`, `<p>De två källorna stämmer överens: kc1.1 ligger inom den andra källans intervall.</p>`);
  const worked = m.mc === null
    ? T(lang, `<p>This row has no mc, so the force model has no answer for it: it says <b>unknown</b> and does not guess. A sourced mc would settle it.</p>`,
      `<p>Den här raden saknar mc, så kraftmodellen har inget svar: den säger <b>okänt</b> och gissar inte. Ett källbelagt mc skulle avgöra saken.</p>`)
    : T(lang, `<p>The model: kc = kc1.1 × hm<sup>−mc</sup> × (1 − rake/100). With hm = 0.1 mm and no rake: kc = ${g(m.kc11, lang, 0)} × 0.1<sup>−${g(m.mc, lang, 2)}</sup> = <b>${g(k!.kc, lang, 1)} N/mm²</b>. This is the formula worked from the two numbers above, not a measurement.</p>`,
      `<p>Modellen: kc = kc1.1 × hm<sup>−mc</sup> × (1 − spånvinkel/100). Med hm = 0,1 mm och ingen spånvinkel: kc = ${g(m.kc11, lang, 0)} × 0,1<sup>−${g(m.mc, lang, 2)}</sup> = <b>${g(k!.kc, lang, 1)} N/mm²</b>. Det är formeln räknad på de två talen ovan, inte en mätning.</p>`);
  const body = `<p class="lead">${T(lang,
    `The simulator's cutting-force table has one row for ${esc(name)}. These are its numbers and where each one comes from.`,
    `Simulatorns tabell över skärkrafter har en rad för ${esc(name)}. Här är dess tal och var vart och ett kommer från.`)}</p>
<h2>${T(lang, 'The row', 'Raden')}</h2>
<table class="gc-table learn-table learn-kv"><tbody>
${rows.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('\n')}
</tbody></table>
<h2>${T(lang, 'Do the two sources agree?', 'Stämmer källorna överens?')}</h2>
${agree}
<h2>${T(lang, 'What the table does not say', 'Vad tabellen inte säger')}</h2>
<p>${T(lang,
    'Cutting speed, feed per tooth and tool life for this material: unknown here. The table holds kc1.1 and mc only, so this page gives no cutting data. Take speeds and feeds from your tool maker.',
    'Skärhastighet, matning per tand och verktygslivslängd för det här materialet: okänt här. Tabellen innehåller bara kc1.1 och mc, så den här sidan ger inga skärdata. Hämta hastigheter och matningar från verktygstillverkaren.')}</p>
<h2>${T(lang, 'Force from this row', 'Kraft från den här raden')}</h2>
${worked}
<p class="go"><a href="${rel(`material/${m.id}`, 'calc/power')}?m=${esc(m.id)}">${T(lang, 'Open the power and force calculator with this material', 'Öppna effekt- och kraftkalkylatorn med det här materialet')}</a></p>
<h2>${T(lang, 'Sources of the table', 'Tabellens källor')}</h2>
<ul class="go">${Object.values(srcs).map((v) => { const u = /,\s*(https?:\/\/\S+)$/.exec(v); return `<li>${u ? `<a href="${esc(u[1]!)}" rel="noopener">${esc(v.slice(0, u.index))}</a>` : esc(v)}</li>`; }).join('')}</ul>
${tm(lang)}`;
  return {
    route: `material/${m.id}`, lang, parent: { name: SECTIONS.material[lang], route: 'material' },
    title: T(lang, `${name}: kc1.1 and mc · ${SITE}`, `${name}: kc1.1 och mc · ${SITE}`),
    description: clip(T(lang, `${name} in the simulator's cutting-force table: kc1.1 ${g(m.kc11, lang, 0)} N/mm², mc ${m.mc === null ? 'unknown' : g(m.mc, lang, 2)}, with the source of each number.`,
      `${name} i simulatorns tabell över skärkrafter: kc1.1 ${g(m.kc11, lang, 0)} N/mm², mc ${m.mc === null ? 'okänt' : g(m.mc, lang, 2)}, med källan till varje tal.`)),
    h1: name, body,
  };
}

// ---- Klartext words and cycles ----
function wordPage(w: Word, lang: Lang): LearnPage {
  const t = w[lang];
  const h1 = `${w.name}: ${w.short[lang]}`;
  const body = `<p class="lead">${esc(t.lead)}</p>
<h2>${T(lang, 'The words in the block', 'Orden i blocket')}</h2>
<dl class="learn-parts">${t.parts.map(([c, e]) => `<div><dt><code>${esc(c)}</code></dt><dd>${esc(e)}</dd></div>`).join('')}</dl>
${t.note ? `<p class="note">${esc(t.note)}</p>` : ''}
<h2>${T(lang, 'Example', 'Exempel')}</h2>
<p>${T(lang, 'A whole program. The simulator\'s engine runs it with no error.', 'Ett helt program. Simulatorns motor kör det utan fel.')}</p>
<pre class="gc-code" data-example="${esc(w.id)}"><code>${esc(wordProgram(w))}</code></pre>
<p class="go"><a href="${sim(lang, `klartext/${w.id}`)}">${T(lang, 'Open the simulator and type it in', 'Öppna simulatorn och skriv in det')}</a></p>
${tm(lang)}`;
  return {
    route: `klartext/${w.id}`, lang, parent: { name: SECTIONS.klartext[lang], route: 'klartext' },
    title: `${w.name}: ${w.short[lang]} · Klartext · ${SITE}`.length <= 60 ? `${w.name}: ${w.short[lang]} · Klartext · ${SITE}` : `${w.name} · ${T(lang, 'Klartext word', 'Klartext-ord')} · ${SITE}`,
    description: clip(`${firstSentence(t.lead)} ${T(lang, 'With a program that runs on the simulator.', 'Med ett program som körs i simulatorn.')}`),
    h1, body, ld: { type: 'LearningResource', teaches: [`Klartext ${w.name}`], kind: 'Klartext word' },
  };
}

const cycId = (c: CycleFact) => `cycle-${c.num}`;
function cyclePage(c: CycleFact, lang: Lang): LearnPage {
  const [en, sv] = CYCLE_TEXT[c.num] ?? ['', ''];
  const lead = T(lang, en, sv);
  const h1 = `CYCL DEF ${c.num} ${c.name}`;
  const group = CYCLE_GROUP[c.group]?.[lang] ?? c.groupName;
  const params = c.params.length ? `<h2>${T(lang, 'Parameters in the example', 'Parametrar i exemplet')}</h2>
<p>${T(lang, "The names are the control's own labels, as the simulator's dialog shows them. The values are the example's.", 'Namnen är styrningens egna beteckningar, så som simulatorns dialog visar dem. Värdena är exemplets.')}</p>
<table class="gc-table learn-table"><thead><tr><th scope="col">Q</th><th scope="col">${T(lang, 'Label', 'Beteckning')}</th><th scope="col" class="num">${T(lang, 'Example value', 'Värde i exemplet')}</th></tr></thead><tbody>
${c.params.map((p) => `<tr><th scope="row">Q${p.q}</th><td>${esc(p.label)}</td><td class="num">${esc(p.value)}</td></tr>`).join('\n')}
</tbody></table>` : `<h2>${T(lang, 'How it is written', 'Så skrivs den')}</h2>
<p>${T(lang, 'This cycle is written as numbered sub-blocks, CYCL DEF with a decimal number for each value; the example shows them.', 'Cykeln skrivs som numrerade delblock, CYCL DEF med ett decimalnummer för varje värde; exemplet visar dem.')}</p>`;
  const body = `<p class="lead">${esc(lead)}</p>
<p><span class="gc-tag">${esc(group)}</span></p>
${params}
<h2>${T(lang, 'Example', 'Exempel')}</h2>
<p>${T(lang, 'A whole program with the cycle defined from the example values. The simulator\'s engine runs it with no error.', 'Ett helt program där cykeln definieras med exemplets värden. Simulatorns motor kör det utan fel.')}</p>
<pre class="gc-code" data-example="${esc(cycId(c))}"><code>${esc(c.program)}</code></pre>
<p class="go"><a href="${sim(lang, `klartext/${cycId(c)}`)}">${T(lang, 'Open the simulator and type it in', 'Öppna simulatorn och skriv in det')}</a></p>
${tm(lang)}`;
  const title = T(lang, `Cycle ${c.num} ${c.name} · Klartext · ${SITE}`, `Cykel ${c.num} ${c.name} · Klartext · ${SITE}`);
  return {
    route: `klartext/${cycId(c)}`, lang, parent: { name: SECTIONS.klartext[lang], route: 'klartext' },
    title, description: clip(`${lead} ${T(lang, 'With a program that runs on the simulator.', 'Med ett program som körs i simulatorn.')}`), h1, body,
    ld: { type: 'LearningResource', teaches: [`Klartext cycle ${c.num} ${c.name}`], kind: 'Klartext cycle' },
  };
}

// ---- calculators ----
interface CalcPage { id: string; forms: CalcId[]; en: { h1: string; title: string; lead: string; why: string; src: [string, string][] }; sv: { h1: string; title: string; lead: string; why: string } }
const SANDVIK = 'https://www.sandvik.coromant.com/en-gb/knowledge/machining-formulas-definitions/milling-formulas-definitions';
const HANDBOOK = 'https://online.flippingbook.com/view/954192180/1380/';
const KIENZLE = 'https://en.wikipedia.org/wiki/Cutting_force_(machining)';
export const CALC_PAGES: CalcPage[] = [
  { id: 'cutting-speed', forms: ['rpm', 'vc'],
    en: { h1: 'Cutting speed and spindle speed', title: `Cutting speed and rpm calculator · ${SITE}`, lead: 'Turn a cutting speed in m/min into the spindle speed S in rpm for a cutter of a given diameter, and back.',
      why: 'The cutting speed vc is how fast the edge travels past the material; the spindle speed n is what you type after S in TOOL CALL. They are tied by the diameter: n = vc × 1000 / (π × D) and vc = π × D × n / 1000.', src: [['Sandvik Coromant, milling formulas', SANDVIK]] },
    sv: { h1: 'Skärhastighet och spindelvarvtal', title: `Skärhastighet och varvtal, kalkylator · ${SITE}`, lead: 'Räkna om en skärhastighet i m/min till spindelvarvtalet S i varv/min för en fräs med given diameter, och tillbaka.',
      why: 'Skärhastigheten vc är hur snabbt eggen rör sig förbi materialet; spindelvarvtalet n är det du skriver efter S i TOOL CALL. De hänger ihop via diametern: n = vc × 1000 / (π × D) och vc = π × D × n / 1000.' } },
  { id: 'feed', forms: ['feed', 'fz'],
    en: { h1: 'Feed rate and feed per tooth', title: `Feed rate calculator, F and fz · ${SITE}`, lead: 'Turn the feed per tooth into the table feed F in mm/min for the program, and back.',
      why: 'The F word of an L block is the table feed vf in mm/min. It follows from the feed per tooth fz, the number of teeth z and the spindle speed n: vf = fz × z × n.', src: [['Sandvik Coromant, milling formulas', SANDVIK]] },
    sv: { h1: 'Matning och matning per tand', title: `Matningskalkylator, F och fz · ${SITE}`, lead: 'Räkna om matningen per tand till bordsmatningen F i mm/min för programmet, och tillbaka.',
      why: 'F-ordet i ett L-block är bordsmatningen vf i mm/min. Den följer av matningen per tand fz, antalet tänder z och spindelvarvtalet n: vf = fz × z × n.' } },
  { id: 'chip-thickness', forms: ['chip'],
    en: { h1: 'Mean chip thickness', title: `Mean chip thickness calculator · ${SITE}`, lead: 'The mean chip thickness hm of a milling cut from the feed per tooth, the width of the cut and the cutter.',
      why: 'The simulator\'s force model needs hm, not fz. With the radial width ae and the diameter D the engagement angle is AE = arccos(1 − 2 × ae/D) for a cutter on one side of the cut, or arccos(1 − 2 × (ae/D)²) centred; then hm = fz × (ae/D) × (360/π) / AE × sin kr. The same formula runs in the simulator.', src: [["Machinery's Handbook, equivalent chip thickness", HANDBOOK], ['Sandvik Coromant, milling formulas (entering angle)', SANDVIK]] },
    sv: { h1: 'Medelspåntjocklek', title: `Medelspåntjocklek, kalkylator · ${SITE}`, lead: 'Medelspåntjockleken hm i ett fräsdrag, utifrån matning per tand, snittbredd och fräs.',
      why: 'Simulatorns kraftmodell behöver hm, inte fz. Med radiellt ingrepp ae och diametern D är ingreppsvinkeln AE = arccos(1 − 2 × ae/D) för en fräs vid ena sidan av snittet, eller arccos(1 − 2 × (ae/D)²) centrerad; sedan är hm = fz × (ae/D) × (360/π) / AE × sin kr. Samma formel körs i simulatorn.' } },
  { id: 'power', forms: ['power'],
    en: { h1: 'Cutting force, power and torque', title: `Cutting force, power and torque calculator · ${SITE}`, lead: 'The force per tooth, the cutting power and the spindle torque of a milling cut, for a material in the simulator\'s table.',
      why: 'Kienzle: kc = kc1.1 × hm^−mc × (1 − rake/100); force per tooth F = kc × ap × hm; power Pc = ae × ap × vf × kc / (60 × 10⁶) kW; torque Mc = Pc × 30 × 10³ / (π × n) Nm. The same formulas run in the simulator. Where the table\'s two sources disagree about kc1.1 the answer is a band, and where the table has no mc the answer is unknown.', src: [['Wikipedia, Cutting force (machining)', KIENZLE], ['Sandvik Coromant, milling formulas', SANDVIK]] },
    sv: { h1: 'Skärkraft, effekt och vridmoment', title: `Skärkraft, effekt och moment, kalkylator · ${SITE}`, lead: 'Kraften per tand, skäreffekten och spindelns vridmoment i ett fräsdrag, för ett material i simulatorns tabell.',
      why: 'Kienzle: kc = kc1.1 × hm^−mc × (1 − spånvinkel/100); kraft per tand F = kc × ap × hm; effekt Pc = ae × ap × vf × kc / (60 × 10⁶) kW; moment Mc = Pc × 30 × 10³ / (π × n) Nm. Samma formler körs i simulatorn. Där tabellens två källor är oeniga om kc1.1 blir svaret ett intervall, och där tabellen saknar mc blir svaret okänt.' } },
];
// the English page's sources apply to the Swedish page too
const calcSrc = (p: CalcPage): [string, string][] => p.en.src;

const FORM_TITLE: Record<CalcId, Record<Lang, string>> = {
  rpm: { en: 'From cutting speed to spindle speed', sv: 'Från skärhastighet till spindelvarvtal' },
  vc: { en: 'From spindle speed to cutting speed', sv: 'Från spindelvarvtal till skärhastighet' },
  feed: { en: 'From feed per tooth to table feed', sv: 'Från matning per tand till bordsmatning' },
  fz: { en: 'From table feed to feed per tooth', sv: 'Från bordsmatning till matning per tand' },
  chip: { en: 'Mean chip thickness', sv: 'Medelspåntjocklek' },
  power: { en: 'Force, power and torque', sv: 'Kraft, effekt och moment' },
};

function fieldHtml(c: CalcId, f: Field, lang: Lang): string {
  const id = `${c}-${f.name}`;
  const label = `${f[lang]}${f.unit ? ` (${f.unit})` : ''}`;
  if (f.name === 'engage') {
    return `<div class="gc-field"><label class="gc-label" for="${id}">${esc(f[lang])}</label>
  <select class="gc-select" id="${id}" name="engage"><option value="0" selected>${T(lang, 'On one side of the cut (end mill)', 'Vid ena sidan av snittet (skaftfräs)')}</option><option value="1">${T(lang, 'Centred on the cut (face mill)', 'Centrerad över snittet (planfräs)')}</option></select></div>`;
  }
  return `<div class="gc-field"><label class="gc-label" for="${id}">${esc(label)}</label>
  <input class="gc-input" id="${id}" name="${f.name}" type="text" inputmode="decimal" autocomplete="off" value="${fmt(f.value, 4, lang).replace(/(\.|,)?0+$/, '')}"></div>`;
}

function outRows(outs: OutDef[], vals: Record<string, number> | null, lang: Lang, suffix = ''): string {
  return outs.map((o) => `<div><dt>${esc(o[lang])}</dt><dd><output name="${o.name}${suffix}" data-digits="${o.digits}">${vals && Number.isFinite(vals[o.name + suffix]!) ? fmt(vals[o.name + suffix]!, o.digits, lang) : '–'}</output> ${esc(o.unit)}</dd></div>`).join('\n');
}

function calcForm(c: CalcId, lang: Lang, mats: Material[]): string {
  const calc = CALCS[c];
  const vals: Record<string, number> = Object.fromEntries(calc.fields.map((f) => [f.name, f.value]));
  let matSel = '';
  if (c === 'power') {
    const a = mats.find((m) => m.id === 'aluminium') ?? mats[0]!;
    Object.assign(vals, { kc11: a.kc11, mc: a.mc ?? NaN, lo: a.check?.lo ?? NaN, hi: a.check?.hi ?? NaN });
    matSel = `<div class="gc-field"><label class="gc-label" for="power-material">${T(lang, 'Material (the simulator\'s force table)', 'Material (simulatorns kraftabell)')}</label>
  <select class="gc-select" id="power-material" name="material">${mats.map((m) => `<option value="${esc(m.id)}" data-kc11="${m.kc11}" data-mc="${m.mc ?? ''}" data-lo="${m.check?.lo ?? ''}" data-hi="${m.check?.hi ?? ''}"${m.id === a.id ? ' selected' : ''}>${esc(matName(m, lang))}${m.mc === null ? T(lang, ' (no mc: unknown)', ' (inget mc: okänt)') : ''}</option>`).join('')}</select></div>`;
  }
  const out = calc.run(vals);
  const band = c === 'power' && out && Number.isFinite(out.powerLo!);
  const bandRows = c === 'power' ? `<div data-band${band ? '' : ' hidden'}>
  <h3>${T(lang, 'Range while the two sources disagree about kc1.1', 'Intervall medan de två källorna är oeniga om kc1.1')}</h3>
  <dl class="gc-calc__out">
${calc.outs.map((o) => `<div><dt>${esc(o[lang])}</dt><dd><output name="${o.name}Lo" data-digits="${o.digits}">${out && Number.isFinite(out[o.name + 'Lo']!) ? fmt(out[o.name + 'Lo']!, o.digits, lang) : '–'}</output> – <output name="${o.name}Hi" data-digits="${o.digits}">${out && Number.isFinite(out[o.name + 'Hi']!) ? fmt(out[o.name + 'Hi']!, o.digits, lang) : '–'}</output> ${esc(o.unit)}</dd></div>`).join('\n')}
  </dl></div>
<p class="note" data-unknown${out ? ' hidden' : ''}>${T(lang, 'Unknown: this row of the table has no mc, or a number is not positive. The model gives no answer and does not guess.', 'Okänt: den här raden i tabellen saknar mc, eller så är ett tal inte positivt. Modellen ger inget svar och gissar inte.')}</p>` : `<p class="note" data-unknown${out ? ' hidden' : ''}>${T(lang, 'Enter positive numbers.', 'Skriv in positiva tal.')}</p>`;
  return `<form class="gc-calc" data-calc="${c}" novalidate>
<h2>${esc(FORM_TITLE[c][lang])}</h2>
${matSel}
<div class="gc-calc__fields">
${calc.fields.map((f) => fieldHtml(c, f, lang)).join('\n')}
</div>
<dl class="gc-calc__out" aria-live="polite">
${outRows(calc.outs, out, lang)}
</dl>
${bandRows}
</form>`;
}

/** The worked example, in words: the same numbers the form starts with, computed by calc.ts. */
function worked(c: CalcId, lang: Lang, mats: Material[]): string {
  const calc = CALCS[c];
  const v: Record<string, number> = Object.fromEntries(calc.fields.map((f) => [f.name, f.value]));
  if (c === 'power') { const a = mats.find((m) => m.id === 'aluminium') ?? mats[0]!; Object.assign(v, { kc11: a.kc11, mc: a.mc ?? NaN, lo: a.check?.lo ?? NaN, hi: a.check?.hi ?? NaN }); }
  const o = calc.run(v);
  if (!o) return '';
  const d = (x: number, n = 4) => fmt(x, n, lang).replace(/(\.|,)?0+$/, '');
  switch (c) {
    case 'rpm': return T(lang, `vc = ${d(v.vc!)} m/min on D = ${d(v.d!)} mm: n = ${d(v.vc!)} × 1000 / (π × ${d(v.d!)}) = ${fmt(o.n!, 1, lang)} rpm.`, `vc = ${d(v.vc!)} m/min på D = ${d(v.d!)} mm: n = ${d(v.vc!)} × 1000 / (π × ${d(v.d!)}) = ${fmt(o.n!, 1, lang)} varv/min.`);
    case 'vc': return T(lang, `n = ${d(v.n!)} rpm on D = ${d(v.d!)} mm: vc = π × ${d(v.d!)} × ${d(v.n!)} / 1000 = ${fmt(o.vc!, 1, lang)} m/min.`, `n = ${d(v.n!)} varv/min på D = ${d(v.d!)} mm: vc = π × ${d(v.d!)} × ${d(v.n!)} / 1000 = ${fmt(o.vc!, 1, lang)} m/min.`);
    case 'feed': return T(lang, `fz = ${d(v.fz!)} mm, z = ${d(v.z!)} teeth, n = ${d(v.n!)} rpm: vf = ${d(v.fz!)} × ${d(v.z!)} × ${d(v.n!)} = ${fmt(o.vf!, 1, lang)} mm/min, so the block says F${Math.round(o.vf!)}.`, `fz = ${d(v.fz!)} mm, z = ${d(v.z!)} tänder, n = ${d(v.n!)} varv/min: vf = ${d(v.fz!)} × ${d(v.z!)} × ${d(v.n!)} = ${fmt(o.vf!, 1, lang)} mm/min, så blocket får F${Math.round(o.vf!)}.`);
    case 'fz': return T(lang, `vf = ${d(v.vf!)} mm/min, z = ${d(v.z!)}, n = ${d(v.n!)} rpm: fz = ${d(v.vf!)} / (${d(v.z!)} × ${d(v.n!)}) = ${fmt(o.fz!, 4, lang)} mm.`, `vf = ${d(v.vf!)} mm/min, z = ${d(v.z!)}, n = ${d(v.n!)} varv/min: fz = ${d(v.vf!)} / (${d(v.z!)} × ${d(v.n!)}) = ${fmt(o.fz!, 4, lang)} mm.`);
    case 'chip': return T(lang, `fz = ${d(v.fz!)} mm with the cut as wide as the cutter (ae = D = ${d(v.d!)} mm) and kr = ${d(v.kr!)}°: hm = ${fmt(o.hm!, 4, lang)} mm. This is the check in Machinery's Handbook: 0.108 mm for fz 0.17 mm when ae/D = 1.`,
      `fz = ${d(v.fz!)} mm med snittet lika brett som fräsen (ae = D = ${d(v.d!)} mm) och kr = ${d(v.kr!)}°: hm = ${fmt(o.hm!, 4, lang)} mm. Det är kontrollen i Machinery's Handbook: 0,108 mm för fz 0,17 mm när ae/D = 1.`);
    case 'power': return T(lang, `Aluminium (kc1.1 ${d(v.kc11!)}, mc ${d(v.mc!)}), hm = ${d(v.hm!)} mm, ap = ${d(v.ap!)} mm, ae = ${d(v.ae!)} mm, vf = ${d(v.vf!)} mm/min, n = ${d(v.n!)} rpm: kc = ${fmt(o.kc!, 1, lang)} N/mm², F = ${fmt(o.force!, 1, lang)} N, Pc = ${fmt(o.power!, 3, lang)} kW, Mc = ${fmt(o.torque!, 2, lang)} Nm. The table's two sources disagree about aluminium, so the true values lie in a band (below).`,
      `Aluminium (kc1.1 ${d(v.kc11!)}, mc ${d(v.mc!)}), hm = ${d(v.hm!)} mm, ap = ${d(v.ap!)} mm, ae = ${d(v.ae!)} mm, vf = ${d(v.vf!)} mm/min, n = ${d(v.n!)} varv/min: kc = ${fmt(o.kc!, 1, lang)} N/mm², F = ${fmt(o.force!, 1, lang)} N, Pc = ${fmt(o.power!, 3, lang)} kW, Mc = ${fmt(o.torque!, 2, lang)} Nm. Tabellens två källor är oeniga om aluminium, så de sanna värdena ligger i ett intervall (nedan).`);
  }
}

function calcPage(p: CalcPage, lang: Lang, mats: Material[]): LearnPage {
  const t = p[lang];
  const body = `<p class="lead">${esc(t.lead)}</p>
<p>${esc(t.why)}</p>
${p.forms.map((c) => calcForm(c, lang, mats)).join('\n')}
<h2>${T(lang, 'A worked example', 'Ett räknat exempel')}</h2>
${p.forms.map((c) => `<p>${esc(worked(c, lang, mats))}</p>`).join('\n')}
<h2>${T(lang, 'Where the formulas come from', 'Varifrån formlerna kommer')}</h2>
<ul class="go">${calcSrc(p).map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener">${esc(n)}</a></li>`).join('')}</ul>
<p>${T(lang, 'These are textbook starting points for a simulator and for learning. For a real job take the speeds, feeds and limits from your tool maker and your machine.', 'Det här är lärobokens utgångspunkter för en simulator och för att lära sig. För ett verkligt jobb: hämta hastigheter, matningar och gränser från verktygstillverkaren och maskinen.')}</p>
${tm(lang)}`;
  return {
    route: `calc/${p.id}`, lang, parent: { name: SECTIONS.calc[lang], route: 'calc' }, title: t.title,
    description: clip(t.lead), h1: t.h1, body, scripts: ['calc.js'], css: CALC_CSS,
    ld: { type: 'LearningResource', teaches: [t.h1], kind: 'calculator' },
  };
}

export const CALC_CSS = `
.gc-calc { display: grid; gap: var(--gc-space-4); padding: var(--gc-space-4); border: 1px solid var(--gc-line); border-radius: var(--gc-radius-md); background: var(--gc-surface); }
.gc-calc h2, .gc-calc h3 { margin: 0; }
.gc-calc__fields { display: grid; gap: var(--gc-space-3); grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); }
.gc-calc .gc-input, .gc-calc .gc-select { min-height: 44px; }
.gc-calc__out { display: grid; gap: var(--gc-space-2); margin: 0; }
.gc-calc__out > div { display: flex; flex-wrap: wrap; gap: var(--gc-space-2); justify-content: space-between; border-top: 1px solid var(--gc-line); padding-top: var(--gc-space-2); }
.gc-calc__out dt { color: var(--gc-ink-2); }
.gc-calc__out dd { margin: 0; font-variant-numeric: tabular-nums; font-weight: 600; }
.gc-calc output { font-variant-numeric: tabular-nums; }
`;

export const LEARN_CSS = `
.lead { font-size: var(--gc-text-lg); line-height: var(--gc-leading-lg); color: var(--gc-ink); }
.learn-list { list-style: none; padding: 0; display: grid; gap: 0; }
.learn-list li { border-top: 1px solid var(--gc-line); }
.learn-list a { display: inline-flex; align-items: center; min-height: 44px; }
@media (max-width: 40rem), (pointer: coarse) { .learn-list a { min-width: 44px; } } /* "L" alone is 8 px wide */
.learn-table th[scope="row"] { font-weight: 600; color: var(--gc-ink); }
@media (max-width: 40rem) { .learn-kv, .learn-kv tbody, .learn-kv tr { display: block; } .learn-kv tr { padding-block: var(--gc-space-2); border-bottom: 1px solid var(--gc-line); } .learn-kv th, .learn-kv td { display: block; border: 0; padding-inline: 0; padding-block: var(--gc-space-1); } }
.learn-table td, .learn-table th { vertical-align: top; overflow-wrap: anywhere; }
.learn-parts { display: grid; gap: var(--gc-space-3); margin: 0; }
.learn-parts > div { display: grid; gap: var(--gc-space-1); border-top: 1px solid var(--gc-line); padding-top: var(--gc-space-2); }
.learn-parts dd { margin: 0; color: var(--gc-ink-2); }
pre.gc-code { max-width: 100%; }
.gc-tm { color: var(--gc-muted); }
.gc-sales__src { text-decoration: underline; }
.gc-cert__kv { display: grid; gap: var(--gc-space-3); margin: 0; }
.gc-cert__kv > div { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: var(--gc-space-3); border-top: 1px solid var(--gc-line); padding-top: var(--gc-space-2); }
.gc-cert__kv dt { font-weight: 600; color: var(--gc-ink); }
.gc-cert__kv dd { margin: 0; color: var(--gc-ink-2); }
@media (max-width: 40rem) { .gc-cert__kv > div { grid-template-columns: 1fr; gap: var(--gc-space-1); } }
.gc-cert__status { padding: var(--gc-space-3) var(--gc-space-4); border: 1px solid var(--gc-line-strong); border-radius: var(--gc-radius-md); background: var(--gc-surface); }
main h3 { margin: 0; font: 600 var(--gc-text-md)/var(--gc-leading-md) var(--gc-font-sans); }
`;

// ---- the section index pages ----
function indexPages(f: Facts, lang: Lang): LearnPage[] {
  const out: LearnPage[] = [];
  out.push({
    route: 'material', lang, title: T(lang, `Materials in the force table · ${SITE}`, `Material i kraftabellen · ${SITE}`),
    description: T(lang, 'The materials in the simulator\'s cutting-force table, each with its kc1.1, mc and the source of every number.', 'Materialen i simulatorns tabell över skärkrafter, var och en med kc1.1, mc och källan till varje tal.'),
    h1: SECTIONS.material[lang],
    body: `<p class="lead">${T(lang, 'One page for each material the simulator\'s force table has. Where the table has no value the page says unknown.', 'En sida för varje material som simulatorns kraftabell har. Där tabellen saknar värde står det okänt.')}</p>
${list(f.materials.map((m) => ({ href: `${m.id}/`, text: matName(m, lang), sub: `kc1.1 ${g(m.kc11, lang, 0)} N/mm², mc ${m.mc === null ? T(lang, 'unknown', 'okänt') : g(m.mc, lang, 2)}` })))}
${tm(lang)}`,
  });
  const byGroup = new Map<string, { href: string; text: string; sub?: string }[]>();
  const add = (grp: string, item: { href: string; text: string; sub?: string }) => { if (!byGroup.has(grp)) byGroup.set(grp, []); byGroup.get(grp)!.push(item); };
  for (const w of WORDS) add(GROUP_NAME[w.group][lang], { href: `${w.id}/`, text: w.name, sub: w.short[lang] });
  for (const c of f.cycles) add(`${GROUP_NAME.cycle[lang]}: ${CYCLE_GROUP[c.group]?.[lang] ?? c.groupName}`, { href: `${cycId(c)}/`, text: `CYCL DEF ${c.num} ${c.name}` });
  out.push({
    route: 'klartext', lang, title: T(lang, `Klartext words and cycles · ${SITE}`, `Klartext-ord och cykler · ${SITE}`),
    description: T(lang, 'Every Klartext word and cycle the simulator runs, each with one small program that the engine accepts.', 'Varje Klartext-ord och varje cykel som simulatorn kör, var och en med ett litet program som motorn godtar.'),
    h1: SECTIONS.klartext[lang],
    body: `<p class="lead">${T(lang, 'The block and cycle words the simulator\'s engine really runs. Each page has one whole program that the engine runs with no error.', 'De block- och cykelord som simulatorns motor verkligen kör. Varje sida har ett helt program som motorn kör utan fel.')}</p>
${[...byGroup].map(([name, items]) => `<h2>${esc(name)}</h2>\n${list(items)}`).join('\n')}
${tm(lang)}`,
  });
  out.push({
    route: 'calc', lang, title: T(lang, `Calculators for milling · ${SITE}`, `Kalkylatorer för fräsning · ${SITE}`),
    description: T(lang, 'Calculators for cutting speed, feed, chip thickness, force, power and torque, with the same formulas as the simulator.', 'Kalkylatorer för skärhastighet, matning, spåntjocklek, kraft, effekt och moment, med samma formler som simulatorn.'),
    h1: SECTIONS.calc[lang],
    body: `<p class="lead">${T(lang, 'Four calculators. The chip and force ones use the same formulas as the simulator; each page shows a worked example.', 'Fyra kalkylatorer. Spån- och kraftkalkylatorerna använder samma formler som simulatorn; varje sida visar ett räknat exempel.')}</p>
${list(CALC_PAGES.map((p) => ({ href: `${p.id}/`, text: p[lang].h1 })))}
${tm(lang)}`,
  });
  return out;
}

/** Every learning page, both languages. */
export function learnPages(f: Facts): LearnPage[] {
  const out: LearnPage[] = [];
  for (const lang of ['sv', 'en'] as const) {
    out.push(...indexPages(f, lang));
    for (const m of f.materials) out.push(materialPage(m, lang, f.sources));
    for (const w of WORDS) out.push(wordPage(w, lang));
    for (const c of f.cycles) out.push(cyclePage(c, lang));
    for (const p of CALC_PAGES) out.push(calcPage(p, lang, f.materials));
  }
  return out;
}

/** The links to the three sections, for the sales page. */
export function learnLinks(lang: Lang, from: string): string {
  return `<section class="gc-learn" aria-labelledby="gc-learn-h"><h2 id="gc-learn-h">${T(lang, 'Learn Klartext', 'Lär dig Klartext')}</h2>
${list((['material', 'klartext', 'calc'] as const).map((s) => ({ href: rel(from, s), text: SECTIONS[s][lang] })))}</section>`;
}
