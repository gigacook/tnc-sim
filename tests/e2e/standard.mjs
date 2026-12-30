/* The interface standard (docs/UI-STANDARD.md, rules 1 to 8) on every surface of the web app, Play and the static site, measured in
 * a browser at 320 px and 390 px with a finger and at 1440 px with a mouse, in every language the surface has.
 * The simulator page has its own checks (tests/ui).
 *   node tests/e2e/standard.mjs [part of a surface id, ...]     STANDARD_JSON=<file> also writes the breaches as rows
 * Needs web/dist, dist/play, docs/ (npm --prefix web run build; npm run build:play; npm run build:kit-pages) and a tnc-server. */
import { writeFileSync } from 'node:fs';
import { browsers, open, servers, settle, VIEWS } from '../a11y/env.mjs';
import { APP, PLAY, SITE, visit } from '../a11y/surfaces.mjs';
import { checks } from './lib.mjs';

VIEWS.w320 = { width: 320, height: 640, touch: true };
const VIEW = ['w320', 'phone', 'desktop'], only = process.argv.slice(2);
const RULES = { 1: 'the main screen holds the work', 2: 'settings in one place', 3: 'explanations behind a "?"', 4: 'one component per job', 5: 'it fits the screen', 6: 'key words only with a keyboard', 7: 'a thing is said once', 8: 'newest first' };
/** surfaces that explain something: there the "?" has to be there, not only to work where it is */
const HELP = new Set(['app.library-import', 'app.program-share', 'app.program-info', 'app.tables', 'app.account', 'play.computer', 'site.calc/power', 'site.material/aluminium', 'site.verify', 'site.account-new', 'site.klartext/cycle-200', 'site.en/calc/power', 'site.en/verify', 'site.en/account-new']);

/* ---------- what one page is measured for ---------- */
const measure = ({ id, app, touch, lang }) => {
  const out = [], vw = innerWidth, vh = innerHeight, A = window.__a11y;
  const bad = (rule, e, msg) => out.push({ rule, at: e ? A.sel(e) : '', msg });
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const seen = (e) => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) || e.closest('.sr-only,.gc-sales__sr,[inert]')) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const text = (e) => (e.innerText ?? '').replace(/\s+/g, ' ').trim(), cut = (s) => (s.length > 90 ? s.slice(0, 88) + '…' : s);
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && n.matches('b,code,strong,em,i,sup') )).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const wordsIn = (s) => s.split(/\s+/).filter((w) => /\p{L}{2}/u.test(w)).length;
  const dialog = $$('[role=dialog]').filter(seen).at(-1), root = dialog ?? document.body;
  const rows = (l) => { const m = []; for (const e of l) { const t = e.getBoundingClientRect(), y = t.top + t.height / 2, row = m.find((x) => Math.abs(x.y - y) < 8); if (row) row.l.push(e); else m.push({ y, l: [e] }); } return m; };

  /* 5: nothing wider than the screen; what scrolls sideways says so */
  if (document.documentElement.scrollWidth > vw + 1) bad(5, document.documentElement, `the page is ${document.documentElement.scrollWidth} px wide on a ${vw} px screen`);
  const wide = new Set();
  for (const e of $$('*', root)) {
    if (e.closest('svg,.cm-editor,.shop-canvas,[aria-hidden=true],.skip,.skip-link') || !seen(e)) continue;
    const r = e.getBoundingClientRect(); if (r.right <= vw + 1 && r.left >= -1) continue;
    if (e.parentElement && wide.has(e.parentElement)) { wide.add(e); continue; }
    let a = e.parentElement, scroller = null; for (; a && a !== document.documentElement; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 1) { scroller = a; break; }
    wide.add(e);
    if (!scroller) bad(5, e, `"${cut(text(e))}" ends at ${Math.round(r.right)} px on a ${vw} px screen`);
    else if (!scroller.matches('[role=tablist],[data-scrolls]') && !wide.has(scroller)) { wide.add(scroller); bad(5, scroller, `scrolls sideways (${scroller.scrollWidth} px in ${scroller.clientWidth}) and does not say so`); }
  }
  /* 5: a row of tabs is one row; a row of keys has no orphan; tiles of one row are one size */
  for (const e of $$('[role=tablist],.hud-rail,header nav', root)) if (seen(e)) { const n = rows($$('button,a', e).filter(seen)); if (n.length > 1 && !(e.matches('nav:not(.hud-rail)') && n.every((x) => x.l.length === 1))) bad(5, e, `${n.length} rows of tabs`); }
  for (const e of $$('*', root)) {
    if (e.closest('[role=tablist],.hud-rail,.gc-footer,.navlist,.cm-editor') || !seen(e)) continue;
    const keys = [...e.children].filter((c) => c.matches('button,.button,.hud-btn,.gc-btn,label.choice-b') && seen(c)); if (keys.length < 3) continue;
    const n = rows(keys), last = n.at(-1).l[0].getBoundingClientRect(), box = e.getBoundingClientRect();
    if (n.length > 1 && n.at(-1).l.length === 1 && n.some((x) => x.l.length > 1) && last.width < (box.width - 40) * 0.8) bad(5, e, `one key alone on row ${n.length}: "${cut(text(n.at(-1).l[0]))}"`);
  }
  for (const e of $$('.choice,.seg,.langs,.land-lang,.hud-lang', root).filter(seen)) {
    const t = $$('button,label.choice-b', e).filter((x) => seen(x) && !x.closest('.help')), n = rows(t), b = t.map((x) => x.getBoundingClientRect()); if (t.length < 2) continue;
    if (n.length > 1 && n.some((x) => x.l.length !== n[0].l.length)) bad(5, e, `the tiles break into ${n.map((x) => x.l.length).join(' + ')}`);
    if (Math.max(...b.map((r) => r.width)) - Math.min(...b.map((r) => r.width)) > 2 || Math.max(...b.map((r) => r.height)) - Math.min(...b.map((r) => r.height)) > 2) bad(5, e, `tiles of different size: ${b.map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`).join(', ')}`);
  }
  /* 5: on a narrow screen the label is over its control, and every field has a label that shows */
  const field = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=search]),select,textarea';
  for (const c of $$(field, root)) {
    if (!seen(c) || c.closest('td,.cm-editor')) continue;
    const l = c.labels?.[0]; if (!l || !seen(l)) { bad(5, c, 'a field without a label that shows'); continue; }
    if (vw > 400) continue;
    const walk = document.createTreeWalker(l, NodeFilter.SHOW_TEXT, (n) => (n.data.trim() && !n.parentElement.closest('select,option,.help') ? 1 : 2)), n = walk.nextNode(); if (!n) continue;
    const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(), b = c.getBoundingClientRect(); if (a.bottom > b.top + 3 && a.top < b.bottom) bad(5, c, `the label "${cut(n.data.trim())}" stands beside its field`);
  }

  /* 3: text that explains a control stands behind a "?" */
  const free = 'button,a,summary,h1,h2,h3,h4,legend,label,option,[role=alert],[role=status],[data-notice],.cm-editor,.help,table,pre,.npc,.ob,.land,.diag,.meter,.gc-footer__bottom,figcaption,.st-list';   // .st-list: the state of a machine; .ob: the introduction, which is the text itself
  for (const e of app === 'site' ? [] : $$('main *, [role=dialog] *').filter((x) => root.contains(x))) {
    if (e.closest(free) || e.closest('iframe') || !seen(e)) continue; const s = own(e); if (wordsIn(s) >= 5) bad(3, e, `"${cut(s)}"`);
  }
  if (app === 'site' || id === 'app.konto') {
    for (const e of $$('.gc-help')) if (seen(e) && !e.closest('[data-notice],.help,table,details')) bad(3, e, `"${cut(text(e))}"`);
    for (const e of $$('form p, form span, form small')) if (seen(e) && !e.closest(free + ',.gc-help,output') && wordsIn(own(e)) >= 5) bad(3, e, `"${cut(own(e))}"`);
    if (/^site\.(en\/)?(calc|material|klartext)(\/|$)/.test(id)) { const first = $$('main form, main table, main .learn-list, main .learn-parts, main pre').find(seen); for (const e of $$('main > p, main > .lead')) if (first && seen(e) && !e.closest('[data-lead]') && e.compareDocumentPosition(first) & 4 && wordsIn(text(e)) >= 5) bad(3, e, `before the content: "${cut(text(e))}"`); }
  }
  for (const b of $$('.help > button')) if (seen(b) && !/\S+: \S/.test(b.getAttribute('aria-label') ?? '')) bad(3, b, 'the "?" does not say what it explains');

  /* 4: one component per job, and the chosen one looks the same everywhere */
  const foreign = (e) => e.closest('gc-account-panel,gc-account-login,gc-account-register,.gc-footer'); // the owner's kit, a synced copy: listed for the kit, not changed here
  for (const e of $$('select', root)) if (seen(e) && !foreign(e) && e.options.length <= 4 && !e.closest('[data-many]')) bad(4, e, `a list of ${e.options.length} to pick one of a few`);
  for (const e of $$('.seg,.gc-segmented,.land-lang,.hud-lang,.langs', root)) if (seen(e) && !e.matches('.choice')) bad(4, e, 'pick one of a few with a look of its own');
  for (const e of $$('input[type=checkbox]:not([role=switch])', root)) if (seen(e) && !foreign(e)) bad(4, e, 'on and off as a tick box');
  for (const e of $$('fieldset', root)) if (seen(e) && /^(På Av|On Off|Uključeno Isključeno|Da Ne)$/i.test($$('button', e).map(text).join(' '))) bad(4, e, 'on and off as two buttons');
  const probe = document.createElement('i'); probe.style.color = 'var(--gc-accent, rgb(1, 2, 3))'; document.body.append(probe); const accent = getComputedStyle(probe).color; probe.remove();
  for (const e of $$('[aria-pressed=true],[aria-selected=true],label.choice-b:has(:checked)', root)) { if (!seen(e) || e.matches('.toggle,.land-ctl:not(.land-lang *)')) continue; const c = getComputedStyle(e); if (![c.borderTopColor, c.borderBottomColor].includes(accent)) bad(4, e, `the chosen "${cut(text(e))}" is not marked in the one accent colour`); }

  /* 6: words about keys and mice */
  if (touch) {
    for (const e of $$('kbd', root)) if (seen(e)) bad(6, e, `the key "${text(e)}" on a touch screen`);
    if (app !== 'site') for (const e of $$('*', root)) { if (e.closest('.cm-editor,.npc,iframe') || !seen(e)) continue; const s = own(e); if (/\b(ESC|Esc|ENTER|SPACE|Ctrl|Shift)\b|[↵⌘]|W A S D|\b(musen|mouse|mišem|mišom|[Kk]licka|[Cc]lick|[Kk]likni|piltangenterna|arrow keys|strelice)\b|\b(tryck|press|pritisni) E\b/u.test(s)) bad(6, e, `"${cut(s)}"`); }
  }

  /* 1, 2, 7, 8: per surface */
  const top = (s) => { const e = $$(s).find(seen); return e ? e.getBoundingClientRect() : null; };
  if (id === 'app.library') { const r = top('table.programs tbody tr'); if (r && r.top > vh - 30) bad(1, document.querySelector('table.programs'), `the first program is ${Math.round(r.top)} px down on a ${vh} px screen`); }
  if (id === 'app.program' && $$('.ws-head input,.ws-head textarea').some(seen)) bad(1, document.querySelector('.ws-head'), 'a field for a note about the version above the program');
  if (/^site\.(en\/)?calc\//.test(id)) { const r = top('form input, form select'); if (r && r.top > vh - 40) bad(1, document.querySelector('form'), `the first field is ${Math.round(r.top)} px down on a ${vh} px screen`); }
  if (/^play\.(floor|character)$/.test(id)) for (const e of $$('.hud-rail [aria-pressed], .hud-rail fieldset')) if (seen(e)) bad(2, e, `"${cut(text(e))}" is set on the floor and again in the computer`);
  if (/^app\.program/.test(id) && /\b[0-9a-f]{12,}\b/.test($$('.report-head').map(text).join(' '))) bad(1, document.querySelector('.report-head'), 'the build number of the interpreter over the check');
  if (app === 'site' && !/^site\.(en\/)?terms$/.test(id) && /DR\. JOHANNES/.test(document.querySelector('main').innerText)) bad(7, document.querySelector('.gc-tm') ?? document.querySelector('main'), 'the trademark notice, which has its home in the terms');
  if (/^site\.(en\/)?help$/.test(id) && $$('main h2').some((h) => /^(Sparfil|Save file)$/.test(text(h)))) bad(7, document.querySelector('main'), 'the save file is explained here and again on the account page');
  const sorted = (l) => l.every((x, i) => !i || l[i - 1] >= x);
  const when = $$('table.programs tbody time, table.programs tbody td[title]').map((e) => e.getAttribute('datetime') ?? e.title); if (when.length && !sorted(when)) bad(8, document.querySelector('table.programs'), when.join(' '));
  if (id === 'app.program-versions') { const v = $$('.versions b').map((e) => +text(e).slice(1)).filter(Boolean); if (v.length < 2 || !sorted(v)) bad(8, document.querySelector('.versions'), `the versions stand as ${v.join(', ')}`); }

  if (!document.documentElement.lang.startsWith(app === 'site' ? document.documentElement.lang : lang)) bad(7, document.documentElement, `the page is in "${document.documentElement.lang}" for a person who chose ${lang}`);
  return out;
};

/* ---------- the "?": how it opens and closes ---------- */
async function helps(page, V, S) {
  const out = [], bad = (msg) => out.push({ rule: 3, at: '.help', msg }), all = page.locator('.help > button:visible'), n = await all.count();
  if (!n) { if (HELP.has(S.id)) bad('nothing to ask with a "?" on a page that has something to explain'); return out; }
  const tip = (b) => b.evaluate((e) => { const t = e.parentElement.querySelector('.help-tip'), r = t.getBoundingClientRect(); return { open: t.matches(':popover-open'), in: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, said: e.getAttribute('aria-expanded'), box: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` }; });
  const pause = () => page.waitForTimeout(260);
  for (let i = 0; i < Math.min(n, 3); i++) {
    const b = all.nth(i), what = await b.getAttribute('aria-label'); await b.scrollIntoViewIfNeeded(); await pause();
    const want = async (open, how) => { const t = await tip(b); if (t.open !== open || t.said !== String(open)) bad(`"${what}": ${how}, and it is ${t.open ? 'open' : 'closed'} (aria-expanded ${t.said})`); else if (open && !t.in) bad(`"${what}": the text is not wholly on the screen (${t.box})`); };
    if (V.touch) {
      const r = await b.evaluate((e) => { const x = e.getBoundingClientRect(), hit = (dx, dy) => document.elementFromPoint(x.left + x.width / 2 + dx, x.top + x.height / 2 + dy)?.closest('button') === e; return hit(-20, 0) && hit(20, 0) && hit(0, -20) && hit(0, 20); }); if (!r) bad(`"${what}": less than 44 px to hit`);
      await b.tap(); await pause(); await want(true, 'tapped'); await b.tap(); await pause(); await want(false, 'tapped again');
      await b.tap(); await pause(); await page.touchscreen.tap(2, Math.round(VIEWS[V.view].height / 2)); await pause(); await want(false, 'tapped elsewhere');
    } else {
      await b.hover(); await pause(); await want(true, 'the mouse is over it'); await page.mouse.move(2, 2); await pause(); await want(false, 'the mouse has left');
      await page.keyboard.press('Shift'); await b.focus(); await pause(); await want(true, 'it has the focus'); await page.keyboard.press('Escape'); await pause(); await want(false, 'ESC was pressed');
      if (!(await b.evaluate((e) => document.activeElement === e && !!e.closest('[role=dialog],main,form,body')))) bad(`"${what}": ESC took the focus or the dialog away`);
      await page.evaluate(() => document.activeElement?.blur()); await b.click(); await pause(); await page.mouse.move(2, 2); await pause(); await want(true, 'clicked, and the mouse has left'); await page.keyboard.press('Escape'); await pause();
    }
  }
  return out;
}

/** a card that goes through steps keeps its size and its place */
async function steps(page, S) {
  const out = [], box = (s) => page.locator(s).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
  const go = async (card, next, n, what) => { const b = [await box(card)]; for (let i = 1; i < n; i++) { await page.locator(next).click(); await settle(page, 200); b.push(await box(card)); } if (new Set(b).size > 1) out.push({ rule: 5, at: card, msg: `${what} changes size or place from step to step: ${b.join(' | ')}` }); };
  if (S.id === 'play.intro-1') await go('.ob', '.ob .hud-primary', 3, 'the introduction');
  if (S.id === 'play.character') await go('.npc', '.npc .hud-primary', 3, 'the box a character speaks in');
  return out;
}

/* ---------- the run ---------- */
const importing = { ...APP.find((s) => s.id === 'app.library'), id: 'app.library-import', go: async (p) => { const b = p.locator('[data-open=import]'); if (await b.count()) await b.click(); await settle(p, 200); } };
/** the account page opens at the log-in; the form for a new account is one button away */
const joining = SITE.filter((s) => /^site\.(en\/)?account$/.test(s.id)).map((s) => ({ ...s, id: s.id + '-new', go: async (p) => { await p.locator('gc-account-login [data-open]').click(); await settle(p, 200); } }));
const list = [...APP.filter((s) => s.id !== 'app.sim-ai'), importing, ...PLAY, ...SITE.filter((s) => s.deep), ...joining].filter((s) => !only.length || only.some((o) => s.id.includes(o)));
const jobs = list.flatMap((S) => (S.app === 'site' && S.path !== '' ? S.langs : ['sv', 'en', ...(S.app === 'site' ? [] : ['sr'])]).flatMap((lang) => VIEW.map((view) => ({ S, lang, view }))));
const c = checks('the interface standard on the web app, Play and the site'), W = await servers(['app', 'play', 'site']), found = [], ran = [];
for (const k of ['app', 'play', 'site']) if (typeof W[k] === 'string') { console.error(W[k]); process.exit(1); }
const total = jobs.length;
await Promise.all(Array.from({ length: +(process.env.STANDARD_JOBS || 8) }, async () => {
  const { chromium: b } = await browsers(['chromium']);
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const { S, lang, view } = j, srv = W[S.app], V = { view, lang, touch: !!VIEWS[view].touch }, key = `${S.id} ${lang} ${view}`;
    const page = await open(b, V, { base: srv.base ?? srv.url, cookie: S.app === 'app' && !S.signedOut ? srv.cookie : '' });
    let rows = []; page.byFinger = V.touch; // no key is pressed on the way: the page would take it for a keyboard
    try {
      await visit(page, S, W); await settle(page, 300);
      if (S.app === 'play' || S.id === 'site.index') await page.mouse.move(700, 5).catch(() => {});
      rows = await page.evaluate(measure, { id: S.id, app: S.app, touch: V.touch, lang });
      rows.push(...(await helps(page, V, S)), ...(await steps(page, S)));
      if (S.id === 'play.landing' && view === 'desktop' && !(await page.locator('.land-start kbd').isVisible())) rows.push({ rule: 6, at: '.land-start kbd', msg: 'with a mouse and a keyboard START does not show its key' });
    } catch (e) { rows.push({ rule: 0, at: '', msg: 'could not be measured: ' + String(e.message).split('\n')[0] }); }
    await page.context().close();
    ran.push(key); found.push(...rows.map((r) => ({ surface: S.id, lang, view, ...r })));
  }
  await b.close();
}));
await W.stop();

const count = Object.groupBy(found, (f) => f.rule);
for (const [n, name] of Object.entries(RULES)) {
  const l = count[n] ?? []; c.ok(!l.length, `rule ${n}, ${name}: ${total} screens`, `${l.length} breaches on ${new Set(l.map((f) => f.surface)).size} surfaces`);
  for (const f of l) console.log(`        ${f.surface} ${f.lang} ${f.view}  ${f.at}  ${f.msg}`);
}
c.ok(!count[0], 'every screen could be measured', (count[0] ?? []).map((f) => `${f.surface} ${f.lang} ${f.view}: ${f.msg}`).join(' · '));
c.ok(ran.length === total, `${total} screens measured (${list.length} surfaces)`);
if (process.env.STANDARD_JSON) writeFileSync(process.env.STANDARD_JSON, JSON.stringify(found, null, 1));
process.exit(c.done());
