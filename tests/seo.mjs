#!/usr/bin/env node
/* The SEO checker for the built site (P1 5, step D8 finish: "the SEO checker is green" on every page).
 *   node tests/seo.mjs [docs-folder]         one line per page, then the totals; exit 1 if any page fails
 * It reads the built HTML the way a search engine does before any script runs, and fails a page that has:
 *   - not exactly one <title> of 10 to 60 characters, or a title another page already has
 *   - not exactly one meta description of 50 to 160 characters
 *   - not exactly one <h1> with text
 *   - not exactly one canonical link, absolute, equal to the page's own address under SITE_URL
 *   - no lang on <html>, or a lang that is not the page's language (sv at the root, en under en/)
 *   - hreflang twins that are not sv, en and x-default, absolute, self-included, existing, and listing this page back
 *   - an indexable page that the sitemap does not hold, or a sitemap address with no file behind it
 *   - an internal link (or #fragment) that goes nowhere
 *   - less than 200 characters of text in the HTML itself (a page that exists only after scripts)
 *   - JSON-LD that does not parse
 * It also uses the kit's own checker (web/src/kit/seo/check.ts) for title, description, canonical and h1.
 * The app folders shop/ and sim/ are the simulator and the shop, not pages to be found; links into them must still resolve.
 * The self-test at the end runs the same rules on bad pages and demands that each one fails (red on a bad fixture, B5). */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHtml } from '../web/src/kit/seo/check.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://gigacook.github.io/tnc-sim/';
const APPS = ['shop', 'sim', 'shots', 'hero', 'kit'];

const strip = (h) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, '');
const text = (h) => strip(h).replace(/<[^>]*>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim();
const attrs = (tag) => { const o = {}; for (const m of tag.matchAll(/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) o[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''; return o; };
const tags = (h, name) => [...h.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))].map((m) => attrs(m[1]));
const dec = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

/** The address a file is served at, from its path under docs/. */
export function urlOf(rel) {
  const p = rel.replace(/\\/g, '/');
  if (p === 'index.html') return SITE_URL;
  if (p.endsWith('/index.html')) return SITE_URL + p.slice(0, -'index.html'.length);
  return SITE_URL + p;
}
const langOf = (rel) => (rel === 'index.html' || rel === '404.html' ? null : rel.startsWith('en/') ? 'en' : 'sv');

/** Check one page. `site` = { has(rel) -> bool: a file or folder index exists, ids(rel) -> Set of ids, sitemap: Set of locs, pages: Map(rel -> html), titles: Map(title -> rel) }. */
export function checkPage(rel, html, site) {
  const bad = [];
  const h = strip(html);
  const k = checkHtml(html);
  for (const m of k.missing) bad.push(`no ${m}`);
  bad.push(...k.problems);

  const title = dec(text((h.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i) ?? [])[1] ?? ''));
  if (title && (title.length < 10 || title.length > 60)) bad.push(`title is ${title.length} characters (10 to 60)`);
  if (title) { const other = site.titles.get(title); if (other && other !== rel) bad.push(`title "${title}" is also on ${other}`); else site.titles.set(title, rel); }
  const d = dec((tags(h, 'meta').find((a) => (a.name ?? '').toLowerCase() === 'description') ?? {}).content ?? '').trim();
  if (d && (d.length < 50 || d.length > 160)) bad.push(`description is ${d.length} characters (50 to 160)`);
  const h1s = [...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)];
  if (h1s.length !== 1) bad.push(`${h1s.length} h1 headings (exactly one)`);

  const self = urlOf(rel);
  const canon = tags(h, 'link').filter((a) => (a.rel ?? '').toLowerCase().split(/\s+/).includes('canonical')).map((a) => a.href);
  if (canon.length === 1 && canon[0] !== self && !(rel === '404.html' && canon[0] === SITE_URL + '404.html')) bad.push(`canonical ${canon[0]} is not the page's own address ${self}`);

  const lang = (html.match(/<html\b[^>]*\blang="([^"]*)"/i) ?? [])[1];
  if (!lang) bad.push('no lang on <html>');
  else if (langOf(rel) && lang !== langOf(rel)) bad.push(`lang="${lang}" on a ${langOf(rel)} page`);

  const noindex = tags(h, 'meta').some((a) => (a.name ?? '').toLowerCase() === 'robots' && /noindex/i.test(a.content ?? ''));
  const alts = tags(h, 'link').filter((a) => (a.rel ?? '').toLowerCase() === 'alternate' && a.hreflang);
  if (langOf(rel)) {
    const got = Object.fromEntries(alts.map((a) => [a.hreflang, a.href]));
    if (alts.length !== 3 || !got.sv || !got.en || !got['x-default']) bad.push(`hreflang must be sv, en and x-default (got ${alts.map((a) => a.hreflang).join(',') || 'none'})`);
    else {
      if (got[langOf(rel)] !== self) bad.push(`hreflang ${langOf(rel)} is not the page itself`);
      for (const l of ['sv', 'en']) {
        const trel = got[l].startsWith(SITE_URL) ? got[l].slice(SITE_URL.length) + 'index.html' : '';
        const twin = site.pages.get(trel);
        if (!twin) { bad.push(`hreflang ${l} points at ${got[l]}, which is not a page`); continue; }
        const back = tags(strip(twin), 'link').filter((a) => (a.rel ?? '').toLowerCase() === 'alternate' && a.hreflang === langOf(rel)).map((a) => a.href);
        if (back[0] !== self) bad.push(`hreflang ${l} twin does not list this page back`);
      }
    }
  }

  if (!noindex && rel !== '404.html' && !site.sitemap.has(self)) bad.push('not in the sitemap');
  if (noindex && site.sitemap.has(self)) bad.push('noindex page is in the sitemap');

  const body = text((h.match(/<body\b[\s\S]*<\/body>/i) ?? [h])[0]);
  if (body.length < 200) bad.push(`only ${body.length} characters of text in the HTML`);

  for (const m of h.matchAll(/<a\b([^>]*)>/gi)) {
    const href = attrs(m[1]).href;
    if (!href || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    const u = new URL(href, SITE_URL + dirname(rel).replace(/\\/g, '/').replace(/^\.$/, '') + (dirname(rel) === '.' ? '' : '/'));
    if (!u.href.startsWith(SITE_URL)) continue;
    const file = u.pathname.slice(new URL(SITE_URL).pathname.length);
    const frag = u.hash.slice(1);
    if (!site.has(file)) { bad.push(`broken link ${href}`); continue; }
    if (frag) { const ids = site.ids(file); if (ids && !ids.has(frag)) bad.push(`broken fragment ${href}`); }
  }

  for (const m of h.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { JSON.parse(m[1]); } catch { bad.push('JSON-LD does not parse'); } }
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { JSON.parse(m[1]); } catch { if (!bad.includes('JSON-LD does not parse')) bad.push('JSON-LD does not parse'); } }
  return bad;
}

function walk(dir, rootDir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const rel = relative(rootDir, p).replace(/\\/g, '/');
    if (statSync(p).isDirectory()) { if (!APPS.includes(rel)) walk(p, rootDir, out); }
    else if (/\.html$/i.test(n)) out.push(rel);
  }
  return out;
}

export function checkSite(docs) {
  const files = walk(docs, docs);
  const pages = new Map(files.map((f) => [f, readFileSync(join(docs, f), 'utf8')]));
  const sitemapXml = existsSync(join(docs, 'sitemap.xml')) ? readFileSync(join(docs, 'sitemap.xml'), 'utf8') : '';
  const sitemap = new Set([...sitemapXml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]));
  const idCache = new Map();
  const site = {
    pages, sitemap, titles: new Map(),
    has: (rel) => { const p = join(docs, rel); return existsSync(p) && (!statSync(p).isDirectory() || existsSync(join(p, 'index.html'))); },
    ids: (rel) => {
      const f = rel.endsWith('.html') ? rel : join(rel, 'index.html').replace(/\\/g, '/');
      if (!/\.html$/.test(f) || !existsSync(join(docs, f))) return null;
      if (!idCache.has(f)) idCache.set(f, new Set([...readFileSync(join(docs, f), 'utf8').matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])));
      return idCache.get(f);
    },
  };
  const results = files.map((rel) => ({ rel, bad: checkPage(rel, pages.get(rel), site) }));
  const extra = [];
  for (const loc of sitemap) {
    if (!loc.startsWith(SITE_URL)) { extra.push(`sitemap address outside the site: ${loc}`); continue; }
    const rel = loc.slice(SITE_URL.length);
    if (!site.has(rel)) extra.push(`sitemap address with no page: ${loc}`);
  }
  if (!existsSync(join(docs, 'robots.txt')) || !/^Sitemap:\s*https?:\/\//m.test(readFileSync(join(docs, 'robots.txt'), 'utf8'))) extra.push('robots.txt does not name the sitemap');
  return { results, extra, count: files.length };
}

// ---- the self-test: bad pages that must fail ----
const GOOD = (o = {}) => `<!doctype html><html lang="${o.lang ?? 'en'}"><head><meta charset="utf-8"><title>${o.title ?? 'A good page title here'}</title>
<meta name="description" content="${o.desc ?? 'A description that is long enough to be a real search snippet for this page.'}">
<link rel="canonical" href="${SITE_URL}en/x/">
<link rel="alternate" hreflang="sv" href="${SITE_URL}x/"><link rel="alternate" hreflang="en" href="${SITE_URL}en/x/"><link rel="alternate" hreflang="x-default" href="${SITE_URL}en/x/">
</head><body>${o.body ?? `<h1>Heading</h1><p>${'Some real words of text. '.repeat(12)}</p>`}</body></html>`;
function selfTest() {
  const twin = (lang) => GOOD({ lang }).replace(`href="${SITE_URL}en/x/">\n<link rel="alternate" hreflang="sv"`, `href="${SITE_URL}${lang === 'en' ? 'en/' : ''}x/">\n<link rel="alternate" hreflang="sv"`);
  const mk = () => ({
    pages: new Map([['en/x/index.html', GOOD()], ['x/index.html', GOOD({ lang: 'sv' }).replace(`rel="canonical" href="${SITE_URL}en/x/"`, `rel="canonical" href="${SITE_URL}x/"`)]]),
    sitemap: new Set([SITE_URL + 'en/x/', SITE_URL + 'x/']), titles: new Map(), has: (r) => r === 'en/x/index.html' || r === 'x/index.html' || r === 'en/x' || r === 'x', ids: () => new Set(['a']),
  });
  const cases = [
    ['good page', GOOD(), 0],
    ['no title', GOOD().replace(/<title>.*<\/title>/, ''), 1],
    ['title too long', GOOD({ title: 'T'.repeat(70) }), 1],
    ['description too short', GOOD({ desc: 'too short' }), 1],
    ['no description', GOOD().replace(/<meta name="description"[^>]*>/, ''), 1],
    ['two h1', GOOD({ body: `<h1>A</h1><h1>B</h1><p>${'words '.repeat(60)}</p>` }), 1],
    ['no h1', GOOD({ body: `<p>${'words '.repeat(60)}</p>` }), 1],
    ['no canonical', GOOD().replace(/<link rel="canonical"[^>]*>/, ''), 1],
    ['canonical is another page', GOOD().replace(`rel="canonical" href="${SITE_URL}en/x/"`, `rel="canonical" href="${SITE_URL}en/y/"`), 1],
    ['no lang', GOOD().replace(' lang="en"', ''), 1],
    ['wrong lang', GOOD({ lang: 'sv' }), 1],
    ['no hreflang', GOOD().replace(/<link rel="alternate"[^>]*>/g, ''), 1],
    ['hreflang twin missing', GOOD().replace(`href="${SITE_URL}x/"`, `href="${SITE_URL}nope/"`), 1],
    ['no text', GOOD({ body: '<h1>Heading</h1>' }), 1],
    ['broken link', GOOD({ body: `<h1>H</h1><p>${'words '.repeat(60)}</p><a href="../missing/">x</a>` }), 1],
    ['broken fragment', GOOD({ body: `<h1>H</h1><p>${'words '.repeat(60)}</p><a href="#nope">x</a>` }), 1],
    ['bad JSON-LD', GOOD({ body: `<h1>H</h1><p>${'words '.repeat(60)}</p><script type="application/ld+json">{bad</script>` }), 1],
  ];
  void twin;
  let wrong = 0;
  for (const [name, html, wantBad] of cases) {
    const s = mk();
    s.pages.set('en/x/index.html', html);
    const bad = checkPage('en/x/index.html', html, s);
    const ok = wantBad ? bad.length > 0 : bad.length === 0;
    if (!ok) { wrong++; console.log(`SELFTEST WRONG  ${name}: ${bad.join('; ') || 'passed but should fail'}`); }
  }
  const s = mk(); s.sitemap = new Set();
  if (!checkPage('en/x/index.html', GOOD(), s).includes('not in the sitemap')) { wrong++; console.log('SELFTEST WRONG  not in the sitemap'); }
  console.log(`self-test: ${cases.length + 1} fixtures, ${wrong} wrong`);
  return wrong;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const docs = resolve(process.argv[2] ?? join(ROOT, 'docs'));
  const { results, extra, count } = checkSite(docs);
  let failed = 0;
  for (const r of results) { if (r.bad.length) failed++; console.log(`${r.bad.length ? 'FAIL' : 'ok  '} ${r.rel}${r.bad.length ? ': ' + r.bad.join('; ') : ''}`); }
  for (const e of extra) { failed++; console.log(`FAIL ${e}`); }
  const wrong = selfTest();
  console.log(`${count} page(s), ${failed} failed, self-test ${wrong ? 'RED' : 'ok'}`);
  process.exitCode = failed || wrong || !count ? 1 : 0;
}
