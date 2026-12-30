// pages.ts - the kit's static pages for the GitHub Pages site (P3 1a, P1 4-7): help, terms, privacy, AI policy, sales,
// the certificate scheme, verify, the local account page, a 404, sitemap.xml and robots.txt. Swedish at the site root,
// English under en/. Every page is real HTML at build time (P1 5a) with title, description, canonical, language twins,
// breadcrumbs and the kit's footer bar. Pure: scripts/build-kit-pages.mjs bundles this and writes the files.

import { aiPolicyHtml, footerHtml, FOOTER_CSS } from '../kit/footer/footer.ts';
import { breadcrumbHtml, metaTags, esc } from '../kit/seo/meta.ts';
import type { Crumb } from '../kit/seo/meta.ts';
import { breadcrumbList, jsonLd, learningResource, softwareApplication } from '../kit/seo/schema.ts';
import type { Thing } from '../kit/seo/schema.ts';
import { robotsTxt, sitemapXml } from '../kit/seo/sitemap.ts';
import { checkHtml } from '../kit/seo/check.ts';
import { SALES_CSS } from '../kit/sales/sales.ts';
import type { SalesData } from '../kit/sales/sales.ts';
import { CERT_CSS } from '../kit/cert/scheme-page.ts';
import { VERIFY_CSS } from '../kit/cert/verify-page.ts';
import { checkScheme } from '../kit/cert/cert.ts';
import { footerConfig, KIT_META, LANGS, PAGES, pagePath, SCHEME, SITE_NAME, SITE_URL, TEXTS, VERIFY_NOTE } from './site.ts';
import type { Lang } from './site.ts';
import { learnLinks, learnPages, LEARN_CSS } from './learn.ts';
import type { Facts } from './learn.ts';
import { SALES_SV, salesBlock, schemeBody } from './sv.ts';
import { NEWS_CSS, newsPage, newsPosts } from './news.ts';
import { helpHtml } from '../lib/help.ts';

export interface OutFile {
  path: string; // from the site root (docs/), forward slashes
  text: string;
}

const must = <T>(r: { ok: true; value: T } | { ok: false; error: { message: string } }, what: string): T => {
  if (!r.ok) throw new Error(`${what}: ${r.error.message}`);
  return r.value;
};

const HOME: Record<Lang, string> = { sv: 'Start', en: 'Home' };
const SKIP: Record<Lang, string> = { sv: 'Till innehållet', en: 'Skip to content' };

/** The kit's footer bar for tnc: feedback opens a new GitHub issue (title and body filled in), so the form is a GET. */
export function tncFooter(lang: Lang, from: string, self?: string): string {
  // a warning, not an explanation: it stays in sight (docs/UI-STANDARD.md, rule 3)
  const open = { sv: 'Blir ett öppet ärende på GitHub: alla kan läsa det.', en: 'Becomes an open issue on GitHub: anyone can read it.' }[lang];
  const cfg = footerConfig(lang, from, self);
  // the whole trademark notice has one home, the terms
  const apart = { sv: 'Fristående simulator, inte knuten till HEIDENHAIN', en: 'Independent simulator, not affiliated with HEIDENHAIN' }[lang];
  return footerHtml({ ...cfg, signature: `${SITE_NAME} · made by gigacook`, handle: 'gigacook' })
    .replace(/method="post"/, 'method="get"')
    .replace(/<input type="hidden" name="subject"/, '<input type="hidden" name="title"')
    .replace(/<p class="gc-help"([^>]*>)[^<]*(<\/p>)/, `<p class="gc-help" data-notice$1${open}$2`)
    .replace('<div class="gc-footer__bottom">', `<div class="gc-footer__bottom">\n    <p><a href="${cfg.links.terms}#trademarks">${apart}</a></p>`);
}

const PAGE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; background: var(--gc-canvas); color: var(--gc-ink); }
html { scroll-padding: var(--gc-space-3); } /* what Tab brings into view comes with its ring */
body { min-height: 100dvh; display: flex; flex-direction: column; font: 400 var(--gc-text-md)/var(--gc-leading-md) var(--gc-font-sans); }
a { color: var(--gc-accent); }
:focus-visible { outline: 3px solid var(--gc-focus); outline-offset: 3px; }
/* the kit marks a field with a 1 px edge and a faint halo, half of a 2 px ring */
.gc-input:focus-visible, .gc-select:focus-visible, .gc-textarea:focus-visible { outline: 2px solid var(--gc-focus); outline-offset: 1px; }
.skip { position: absolute; left: var(--gc-space-4); top: calc(-1 * var(--gc-space-9)); display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--gc-space-4); background: var(--gc-fill); color: var(--gc-ink); }
.skip:focus { top: var(--gc-space-2); }
.wrap { width: 100%; max-width: 48rem; margin: 0 auto; padding: 0 var(--gc-space-4); }
.bar .wrap { display: flex; align-items: center; justify-content: space-between; gap: var(--gc-space-4); min-height: 56px; }
.bar a { display: inline-flex; align-items: center; min-height: 44px; color: var(--gc-ink-2); text-decoration: none; }
main { display: grid; gap: var(--gc-space-5); }
main.wrap { padding-block: var(--gc-space-5) var(--gc-space-8); }
main > * { min-width: 0; }
main .gc-table { display: block; max-width: 100%; overflow-x: auto; }
.gc-sales > * { min-width: 0; }
.gc-sales .gc-sales__roles { grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); }
main h1 { margin: 0; font: 400 var(--gc-text-2xl)/var(--gc-leading-2xl) var(--gc-font-serif); }
main h2 { margin: var(--gc-space-4) 0 0; font: 600 var(--gc-text-lg)/var(--gc-leading-lg) var(--gc-font-sans); }
main p, main ul { margin: 0; max-width: 66ch; }
main p a:not([class]) { text-decoration: underline; } /* in a sentence colour alone does not tell a link */
@media (max-width: 40rem), (pointer: coarse) { .go a { display: inline-flex; align-items: center; min-height: 44px; } } /* a link alone on its line */
.gc-cert-form .gc-field, .gc-cert-form input { min-width: 0; max-width: 100%; }
nav[aria-label="Breadcrumb"] ol { display: flex; flex-wrap: wrap; gap: var(--gc-space-2); list-style: none; margin: 0; padding: 0; font-size: var(--gc-text-sm); }
nav[aria-label="Breadcrumb"] li + li::before { content: "/"; margin-right: var(--gc-space-2); color: var(--gc-muted); }
nav[aria-label="Breadcrumb"] a { display: inline-flex; align-items: center; min-height: 44px; color: var(--gc-ink-2); }
.note { color: var(--gc-ink-2); }
.gc-label { letter-spacing: 0; text-transform: none; }
.gc-footer__bottom a { color: inherit; }
.gc-ai-policy h1 { display: none; }
.gc-footer { margin-top: auto; }
@media (min-width: 42rem) { .wrap { padding: 0 var(--gc-space-6); } }
`;

interface PageInput {
  id: string; // a page's route under the language root ('help', 'material/steel'), or '404'
  lang: Lang;
  parent?: { name: string; route: string }; // the section page above it, for the breadcrumbs
  title: string;
  description: string;
  h1: string;
  about?: string; // behind the "?" beside the h1
  body: string;
  css?: string;
  ld?: Thing[];
  scripts?: string[]; // file names next to the page's brand.css (kit/), loaded as modules
  noindex?: boolean;
}

const url = (id: string, lang: Lang) => SITE_URL + pagePath(id, lang);

export function page(p: PageInput): OutFile {
  const path = p.id === '404' ? '404.html' : `${pagePath(p.id, p.lang)}index.html`;
  const from = p.id === '404' ? '' : pagePath(p.id, p.lang);
  const up = '../'.repeat(from.split('/').filter(Boolean).length);
  const home = up + pagePath('', p.lang);
  // a 404 is served at any depth: its links are absolute
  const abs = p.id === '404';
  const self = p.id === '404' ? undefined : p.id;
  const meta = must(metaTags({
    title: p.title, description: p.description, lang: p.lang === 'sv' ? 'sv_SE' : 'en_GB', siteName: SITE_NAME,
    canonical: self ? url(self, p.lang) : SITE_URL + '404.html', noindex: p.noindex,
    twins: self ? [...LANGS.map((l) => ({ lang: l, href: url(self, l) })), { lang: 'x-default', href: url(self, 'en') }] : undefined,
  }), `${path} meta`);
  const crumbs: Crumb[] = [{ name: HOME[p.lang], url: SITE_URL + pagePath('', p.lang) }];
  if (p.parent) crumbs.push({ name: p.parent.name, url: url(p.parent.route, p.lang) });
  if (self) crumbs.push({ name: p.h1, url: url(self, p.lang) });
  const trail = self ? must(breadcrumbHtml(crumbs), `${path} crumbs`) : '';
  const ld = [...(self ? [must(breadcrumbList(crumbs), 'breadcrumbs')] : []), ...(p.ld ?? [])];
  const base = abs ? SITE_URL : up;
  const footer = abs
    ? tncFooter(p.lang, '').replace(/href="(?!https?:|mailto:|#)([^"]*)"/g, (_m, h: string) => `href="${SITE_URL}${h}"`)
    : tncFooter(p.lang, from, self);
  const h1 = p.about ? `<div class="with-help"><h1>${esc(p.h1)}</h1>${helpHtml(p.lang, 'about', p.h1, esc(p.about))}</div>` : `<h1>${esc(p.h1)}</h1>`;
  const scripts = [...(p.scripts ?? []), ...(/class="help"/.test(h1 + p.body) ? ['help.js'] : [])];
  const html = `<!doctype html>
<html lang="${p.lang}" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${meta}
<link rel="icon" href="${base}shop/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}kit/brand.css">
<link rel="stylesheet" href="${base}kit/controls.css">
<style>${PAGE_CSS}${FOOTER_CSS}${p.css ?? ''}</style>
${ld.length ? jsonLd(...ld) : ''}
${scripts.map((s) => `<script type="module" src="${base}kit/${s}"></script>`).join('\n')}
</head>
<body>
<a class="skip" href="#main">${SKIP[p.lang]}</a>
<header class="bar"><div class="wrap"><a href="${abs ? SITE_URL + pagePath('', p.lang) : home}">${SITE_NAME}</a></div></header>
<main id="main" class="wrap">
${trail}
${h1}
${p.body}
</main>
${footer}
</body>
</html>
`;
  return { path, text: html };
}

/** Every file of the kit pages and the learning pages. `sales` is the kit's sales.json; `facts` come from scripts/learn-facts.mjs. */
export function buildPages(sales: SalesData, lastmod: string, facts: Facts): OutFile[] {
  must(checkScheme(SCHEME), 'scheme');
  const out: OutFile[] = [];
  const routes: string[] = [];
  for (const lang of LANGS) {
    for (const id of ['help', 'terms', 'privacy'] as const) {
      const t = TEXTS[id][lang];
      out.push(page({ id, lang, title: t.title, description: t.description, h1: t.h1, body: t.body }));
    }
    out.push(page({ id: 'news', lang, ...newsPage(lang), css: NEWS_CSS }));
    for (const n of newsPosts(lang)) {
      out.push(page({ id: n.route, lang, parent: { name: newsPage(lang).h1, route: 'news' }, title: n.title, description: n.description, h1: n.h1, body: n.body, css: NEWS_CSS }));
      if (lang === 'en') routes.push(n.route);
    }
    const m = (id: keyof typeof KIT_META) => KIT_META[id][lang];
    out.push(page({
      id: 'ai-policy', lang, ...m('ai-policy'), h1: lang === 'sv' ? 'AI-policy' : 'AI policy',
      body: aiPolicyHtml({ lang, site: SITE_NAME, helper: { serverOnly: true, onAsk: true } }).replace(/<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i, ''),
    }));
    const shop = '../'.repeat(pagePath('sales', lang).split('/').filter(Boolean).length) + 'shop/';
    const contact = `../help/#contact`;
    out.push(page({
      id: 'sales', lang, ...m('sales'), h1: lang === 'sv' ? 'TNC 426/430-simulatorn' : 'The TNC 426/430 simulator', css: `${SALES_CSS}${LEARN_CSS}@media (min-width: 40rem) { .gc-sales__roles > :last-child:nth-child(odd) { grid-column: 1 / -1; } }\n`,
      body: salesBlock(lang === 'sv' ? SALES_SV : sales, 'tnc', { links: { start: shop, class: contact, company: contact } }, lang) + learnLinks(lang, 'sales'),
      ld: [must(softwareApplication({ name: 'TNC 426/430 simulator', description: m('sales').description, url: SITE_URL, lang,
        offer: { price: 0, currency: 'SEK' } }), 'SoftwareApplication')],
    }));
    out.push(page({
      id: 'cert', lang, ...m('cert'), h1: lang === 'sv' ? 'Certifikatet' : 'The certificate', css: CERT_CSS + LEARN_CSS,
      body: schemeBody(SCHEME, lang, { verifyHref: '../verify/' }),
      ld: [must(learningResource({ name: SCHEME.name, description: m('cert').description, url: url('cert', lang), lang,
        type: 'assessment scheme', teaches: ['HEIDENHAIN TNC 426/430 Klartext programming'] }), 'LearningResource')],
    }));
    out.push(page({
      id: 'verify', lang, ...m('verify'), h1: m('verify').h1!, css: CERT_CSS + VERIFY_CSS + LEARN_CSS, scripts: ['verify.js'],
      body: `<p class="note">${VERIFY_NOTE[lang]}</p>\n<gc-cert-verify></gc-cert-verify>`,
    }));
    out.push(page({
      id: 'account', lang, ...m('account'), h1: m('account').h1!, css: 'gc-account-help { display: block; margin-top: var(--gc-space-6); }\n', scripts: ['account.js'], noindex: true,
      body: `<div id="kit-account" data-lang="${lang}"><noscript>${lang === 'sv' ? 'Kontot behöver JavaScript. Simulatorn gör det inte.' : 'The account needs JavaScript. The simulator does not.'}</noscript></div>`,
    }));
  }
  // the learning pages: materials, Klartext words and cycles, calculators, with their three index pages
  for (const p of learnPages(facts)) {
    out.push(page({ id: p.route, lang: p.lang, title: p.title, description: p.description, h1: p.h1, about: p.about, body: p.body, parent: p.parent, scripts: p.scripts,
      css: LEARN_CSS + (p.css ?? ''),
      ld: p.ld ? [must(learningResource({ name: p.h1, description: p.description, url: url(p.route, p.lang), lang: p.lang, type: p.ld.kind, teaches: p.ld.teaches }), 'LearningResource')] : undefined }));
    if (p.lang === 'en') routes.push(p.route);
  }
  out.push(page({ id: '404', lang: 'en', title: `Not found · ${SITE_NAME}`, description: 'This page does not exist on the TNC 426/430 simulator site. Go back to the start page to find what you were looking for.', h1: 'Not found',
    body: `<p>This page does not exist. <a href="${SITE_URL}">Back to the start</a>.</p>`, noindex: true }));

  const found = [...PAGES.filter((id) => id !== 'account'), ...routes];
  out.push({ path: 'sitemap.xml', text: must(sitemapXml([
    { loc: SITE_URL, lastmod }, // the front door holds both languages on one page
    ...found.flatMap((id) => LANGS.map((l) => ({ loc: url(id, l), lastmod, twins: [...LANGS.map((x) => ({ lang: x, href: url(id, x) })), { lang: 'x-default', href: url(id, 'en') }] }))),
  ]), 'sitemap') });
  // robots.txt only counts at a host's root: it takes effect when the site moves to its own domain (P1 5f)
  out.push({ path: 'robots.txt', text: must(robotsTxt({ sitemaps: [`${SITE_URL}sitemap.xml`], disallow: ['/account/', '/en/account/'] }), 'robots') });

  for (const f of out) if (f.path.endsWith('.html')) {
    const c = checkHtml(f.text);
    if (!c.ok) throw new Error(`${f.path} fails the SEO check: ${[...c.missing, ...c.problems].join(', ')}`);
  }
  return out;
}
