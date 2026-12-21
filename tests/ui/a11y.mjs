#!/usr/bin/env node
/* Accessibility faults from the wide test of 2026-12-14, one check group each (red before the fix, green after):
 *   1  the mode buttons work from the keyboard (one radiogroup: one Tab stop, arrows, Space and Enter choose, visible focus)
 *   2  on a phone (390 px): no text under 12 px, the run-position slider is a 44 px tall target
 *   3  nothing interactive sits under the header at any scroll position (phone and desktop, every workspace)
 *   4  /shop/ START shows a focus ring on arrival, and the ring contrasts with its background
 *   5  the simulator copy inside the shop is the same file as docs/sim/ (the generator was run)
 *   6  docs/BUILD_SPEC.md no longer says that personal scenes stay out of the repository
 *   7  the tool holder and background choices under the 3-D view (2026-12-21) and the Black environment: named radio groups,
 *      one Tab stop each, arrows and Space choose, the choice is announced, a visible focus ring (3:1) in Black, text 4.5:1 in
 *      Black, the checked one marked by more than colour, 44 px targets on a phone, no transition under reduced motion
 * Then axe on /sim/ and /shop/ at 390 and 1440, listed by rule, so a run before and after can be compared.
 *
 *   python build.py && node scripts/build-site.mjs && node tests/ui/a11y.mjs
 *
 * The simulator is read from docs/sim/ and docs/shop/sim/ over a small server on 127.0.0.1 (TNC_A11Y_PORT, default 5444; take a
 * free one from the catalog: node %USERPROFILE%\gigacook\core\infra\scripts\catalog.mjs --free dev). PW_CHROMIUM=<chrome exe> when
 * Playwright's pinned Chromium is missing. ONLY=3,axe runs only those groups (1 to 7, axe). Exit 1 on any failure.
 */
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = join(ROOT, 'docs');
const PORT = +(process.env.TNC_A11Y_PORT || 5444);
const BASE = `http://127.0.0.1:${PORT}/tnc-sim`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let f = normalize(join(DOCS, decodeURIComponent(q.url.split('?')[0]).replace(/^\/tnc-sim/, '')));
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!f.startsWith(DOCS) || !existsSync(f)) { r.writeHead(404); r.end('not found'); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
});
await new Promise((res, rej) => { server.once('error', rej); server.listen(PORT, '127.0.0.1', res); });

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, detail = '') {
  if (cond) { pass++; console.log('  ok    ' + name); }
  else { fail++; failures.push(name + (detail ? ' - ' + detail : '')); console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); }
}

const exe = process.env.PW_CHROMIUM;
const browser = await chromium.launch({ ...(exe && existsSync(exe) ? { executablePath: exe } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/* a page as an operator who has been here before (first-run card done), motion reduced; touch = a phone with a finger */
async function open(url, { width, height, touch = width <= 900, setup = true, lang = 'en', extra = {} }) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch || undefined, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(([setup, lang, extra]) => { try {
    if (setup && localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: 1, ...extra }));
  } catch {} }, [setup, lang, extra]);
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  return { page, ctx };
}
const SIM = `${BASE}/sim/`, SHOP = `${BASE}/shop/`;

/* ---------- 1  the modes from the keyboard ---------- */
async function modesKeyboard(width, height) {
  const L = `${width}px`;
  const { page, ctx } = await open(SIM, { width, height, touch: false });
  const st = () => page.evaluate(() => {
    const rs = [...document.querySelectorAll('#modes [data-m]')], a = document.activeElement;
    return { checked: rs.filter((r) => r.getAttribute('aria-checked') === 'true' || r.getAttribute('aria-pressed') === 'true').map((r) => r.dataset.m).join(),
      mode: window.TNC_UI.state.mode, tab: rs.map((r) => r.tabIndex).join(), focus: a?.dataset?.m || '' };
  });
  // one Tab stop: Tab from the last control before the group lands on exactly one mode button, the next Tab leaves the group
  await page.focus('#modes .mode[data-m="test"]');
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  let s = await st();
  ok(s.focus === 'test', `${L}: Tab reaches the current mode button`, JSON.stringify(s));
  await page.keyboard.press('Tab');
  s = await st();
  ok(!['edit', 'test', 'single', 'full'].includes(s.focus), `${L}: the group is one Tab stop (the next Tab leaves it)`, JSON.stringify(s));
  // visible focus on the mode button reached by keyboard
  await page.focus('#modes .mode[data-m="test"]'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return { o: c.outlineStyle, w: parseFloat(c.outlineWidth), sh: c.boxShadow }; });
  ok((ring.o !== 'none' && ring.w > 0) || ring.sh !== 'none', `${L}: the focused mode button has a visible ring`, JSON.stringify(ring));
  // arrows move and choose
  await page.keyboard.press('ArrowRight'); s = await st();
  ok(s.mode === 'single' && s.focus === 'single' && s.checked === 'single', `${L}: ArrowRight chooses the next mode`, JSON.stringify(s));
  // Enter and Space on a focused mode button choose it (focus moved by script: the roving tab index lets it be focused)
  await page.focus('#modes .mode[data-m="full"]'); await page.keyboard.press('Enter'); s = await st();
  ok(s.mode === 'full' && s.checked === 'full', `${L}: Enter on a focused mode button chooses it`, JSON.stringify(s));
  await page.focus('#modes .mode[data-m="edit"]'); await page.keyboard.press('Space'); s = await st();
  ok(s.mode === 'edit' && s.checked === 'edit', `${L}: Space on a focused mode button chooses it`, JSON.stringify(s));
  await page.focus('#modes .mode[data-m="test"]'); await page.keyboard.press('Enter'); s = await st();
  ok(s.mode === 'test' && s.checked === 'test' && s.tab === '-1,0,-1,-1', `${L}: back to TEST, only the chosen mode is in the Tab order`, JSON.stringify(s));
  await ctx.close();
}

/* ---------- 2  a phone: text, target ---------- */
const textProbe = () => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement; if (!e || seen.has(e)) continue; seen.add(e);
    if (e.closest('script,style,noscript,[hidden],[inert]')) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect();
    if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0 || r.width < 2 || r.height < 2) continue;
    if (r.width <= 1 || (c.position === 'absolute' && /rect\(0/.test(c.clip))) continue;   // the visually hidden kind
    const px = parseFloat(c.fontSize);
    if (px < 12) out.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : ''} "${n.nodeValue.trim().slice(0, 20)}" ${px}px`);
  }
  return out;
};
async function phone(touch) {
  const L = touch ? '390 px touch' : '390 px no coarse pointer';
  for (const pane of ['gfx', 'pgm', 'side']) {
    const { page, ctx } = await open(SIM, { width: 390, height: 844, touch, setup: pane !== 'gfx' });   // gfx with the first-run card open as well
    await page.click(`#mt-${pane === 'gfx' ? 'gfx' : pane}`);
    await page.waitForTimeout(400);
    const tiny = await page.evaluate(textProbe);
    ok(tiny.length === 0, `${L}, ${pane}${pane === 'gfx' ? ' + first-run card' : ''}: no text under 12 px`, tiny.slice(0, 6).join(' | ') + (tiny.length > 6 ? ` (+${tiny.length - 6})` : ''));
    if (pane === 'gfx') {
      const sc = await page.evaluate(() => { const r = document.getElementById('scrub').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
      ok(sc.h >= 44, `${L}: the run-position slider is at least 44 px tall`, JSON.stringify(sc));
    }
    await ctx.close();
  }
}

/* ---------- 3  nothing interactive under the header ---------- */
const coverProbe = () => {
  const hd = document.querySelector('header.bar'), bad = [];
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[role=tab],[role=radio],canvas';
  for (const el of document.querySelectorAll(sel)) {
    if (hd.contains(el) || el.closest('[hidden],[inert],dialog:not([open]),.modal,.hmore,.setup') || el.closest('details:not([open])') && !el.matches('summary')) continue;
    const c = getComputedStyle(el); if (c.display === 'none' || c.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    // the visible part of the element: clip to the viewport and to every scrolling ancestor
    let t = Math.max(r.top, 0), b = Math.min(r.bottom, innerHeight), l = Math.max(r.left, 0), rt = Math.min(r.right, innerWidth);
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const ac = getComputedStyle(a); if (ac.overflowY === 'visible' && ac.overflowX === 'visible') continue;
      const ar = a.getBoundingClientRect(); t = Math.max(t, ar.top); b = Math.min(b, ar.bottom); l = Math.max(l, ar.left); rt = Math.min(rt, ar.right);
    }
    if (b - t < 2 || rt - l < 2) continue;                       // fully clipped: not on screen
    const top = document.elementFromPoint((l + rt) / 2, (t + b) / 2);
    if (top && hd.contains(top)) bad.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 18)}" y=${Math.round((t + b) / 2)}`);
  }
  return bad;
};
async function underHeader(width, height, touch) {
  const L = `${width}px`;
  const { page, ctx } = await open(SIM, { width, height, touch, setup: true });
  if (width > 900) { await page.keyboard.press('f'); await page.waitForTimeout(300); }     // the inspector open: its buttons are the ones that were covered
  const panes = width <= 900 ? ['gfx', 'pgm', 'side'] : ['wide'];
  const found = new Set(); let positions = 0;
  for (const pane of panes) {
    if (pane !== 'wide') { await page.click(`#mt-${pane}`); await page.waitForTimeout(300); }
    // every scroller on the page (the document and each pane that scrolls on its own), at the top, a quarter, the middle, the end
    const scrollers = await page.evaluate(() => [window, ...[...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY))]
      .map((e, i) => { if (e !== window) e.setAttribute('data-hb1-sc', i); return e === window ? 'window' : `[data-hb1-sc="${i}"]`; }));
    for (const sc of scrollers) for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate(([sc, f]) => {
        if (sc === 'window') scrollTo(0, f * (document.documentElement.scrollHeight - innerHeight));
        else { const e = document.querySelector(sc); e.scrollTop = f * (e.scrollHeight - e.clientHeight); }
      }, [sc, f]);
      await page.waitForTimeout(60);
      positions++;
      for (const x of await page.evaluate(coverProbe)) found.add(`${pane}/${sc}@${f}: ${x}`);
    }
    await page.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('[data-hb1-sc]').forEach((e) => { e.scrollTop = 0; }); });
  }
  // the keyboard way: Tab to every control in every workspace; the browser scrolls it into view, and the bars pinned to the screen
  // (header, workspace tabs, status tabs, soft-key dock) must not sit on top of it
  const pinnedBars = 'header.bar,.mtabs,.stabs,.dock';
  for (const pane of panes) {
    if (pane !== 'wide') { await page.click(`#mt-${pane}`); await page.waitForTimeout(300); }
    await page.evaluate(() => { scrollTo(0, 0); document.activeElement?.blur(); });
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const hit = await page.evaluate((bars) => {
        const a = document.activeElement; if (!a || a === document.body) return null;
        if (a.closest(bars)) return null;
        const r = a.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null;
        // five points down the visible part of it; a tall scroll area is hidden only when all five are under a bar
        const t0 = Math.max(r.top, 0), t1 = Math.min(r.bottom, innerHeight - 1); let bar = null, covered = 0;
        for (let k = 0; k < 5; k++) {
          const top = document.elementFromPoint(r.left + r.width / 2, t0 + (t1 - t0) * (k / 4));
          const b = top && !a.contains(top) ? top.closest(bars) : null; if (b) { covered++; bar = b; }
        }
        return covered === 5 ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''} "${(a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 16)}" under ${bar.className || bar.tagName}` : null;
      }, pinnedBars);
      if (hit) found.add(`${pane}/tab: ${hit}`);
    }
  }
  ok(found.size === 0, `${L}: nothing interactive under the header, the tab bars or the dock (${positions} scroll positions, 80 Tab stops per workspace)`, [...found].slice(0, 5).join(' | ') + (found.size > 5 ? ` (+${found.size - 5})` : ''));
  await ctx.close();
}

/* ---------- 4  the shop's START ring ---------- */
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
async function shopStart(width, height, touch) {
  const L = `${width}px`;
  const { page, ctx } = await open(SHOP, { width, height, touch, setup: false });
  await page.waitForSelector('.land-start');
  const f = await page.evaluate(() => {
    const e = document.querySelector('.land-start'), c = getComputedStyle(e), r = e.getBoundingClientRect();
    const off = parseFloat(c.outlineOffset), w = parseFloat(c.outlineWidth);
    // the ring's outer edge, to see that the screen edge does not cut it
    const outer = { l: r.left - off - w, t: r.top - off - w, r: r.right + off + w, b: r.bottom + off + w };
    return { focused: document.activeElement === e, style: c.outlineStyle, w, off, color: c.outlineColor, bg: c.backgroundColor,
      inside: outer.l >= 0 && outer.t >= 0 && outer.r <= innerWidth && outer.b <= innerHeight };
  });
  ok(f.focused && f.style !== 'none' && f.w >= 2, `${L}: START has focus on arrival and draws a focus ring`, JSON.stringify(f));
  ok(f.style !== 'none' && contrast(rgb(f.color), rgb(f.bg)) >= 3, `${L}: the ring has at least 3:1 contrast with the button (${contrast(rgb(f.color), rgb(f.bg)).toFixed(1)}:1)`, `${f.color} on ${f.bg}`);
  ok(f.style !== 'none' && f.inside, `${L}: the ring is not cut by the screen edge`, JSON.stringify(f));
  await ctx.close();
}

/* ---------- 7  the view choices under the 3-D view, and the Black environment ---------- */
/* the first opaque background behind an element (the page canvas when none is set) */
const bgOf = (e) => { for (let n = e; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; const a = (b.match(/[\d.]+/g) || []).map(Number); if (a.length >= 3 && (a.length < 4 || a[3] >= 0.99)) return b; }
  return getComputedStyle(document.body).backgroundColor; };
async function viewChoices(width, height, touch) {
  const L = `${width}px${touch ? ' touch' : ''}`;
  const { page, ctx } = await open(SIM, { width, height, touch, extra: { env: 'black', holder: 'show' } });
  if (width <= 900) { await page.click('#mt-gfx'); await page.waitForTimeout(300); }
  await page.evaluate(`window.__bgOf = ${bgOf}`);   // the helper above, in the page
  const groups = await page.evaluate(() => [...document.querySelectorAll('#vlook [role=radiogroup]')].map((g) => {
    const l = document.getElementById(g.getAttribute('aria-labelledby') || ''), rs = [...g.querySelectorAll('[role=radio]')], r = g.getBoundingClientRect();
    return { key: g.dataset.set, name: l ? l.textContent.trim() : '', labelShown: !!l?.offsetWidth, shown: r.width > 0 && r.height > 0,
      radios: rs.length, buttons: rs.every((b) => b.tagName === 'BUTTON' && b.textContent.trim()), checked: rs.filter((b) => b.getAttribute('aria-checked') === 'true').length,
      tabStops: rs.filter((b) => b.tabIndex >= 0).length,
      sizes: rs.map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }) };
  }));
  const by = Object.fromEntries(groups.map((g) => [g.key, g]));
  ok(by.holder && by.env && groups.every((g) => g.shown && g.labelShown && g.name && g.buttons), `${L}: Tool holder and Background are radio groups in sight under the 3-D view, each with a visible label as its name`, JSON.stringify(groups));
  ok(by.holder?.name === 'Tool holder' && by.env?.name === 'Background' && by.holder.radios === 3 && by.env.radios === 3, `${L}: three choices each (shown, hidden, outline; Cold Steel, Workshop Night, Black)`, JSON.stringify(groups));
  ok(groups.every((g) => g.checked === 1 && g.tabStops === 1), `${L}: exactly one choice checked and one Tab stop per group`, JSON.stringify(groups.map((g) => [g.key, g.checked, g.tabStops])));
  if (width <= 900) ok(groups.every((g) => g.sizes.every(([w, h]) => w >= 44 && h >= 44)), `${L}: every choice is at least 44 x 44 px`, JSON.stringify(groups.map((g) => g.sizes)));
  // keyboard alone: focus the checked holder choice, an arrow moves and chooses, Space chooses, the choice is announced and kept
  await page.focus('#vlook [data-set="holder"] [aria-checked="true"]');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
  let st = await page.evaluate(() => ({ focus: document.activeElement?.dataset?.v, checked: document.querySelector('#vlook [data-set="holder"] [aria-checked="true"]')?.dataset.v,
    stored: JSON.parse(localStorage.getItem('tnc.settings.v1')).holder, toast: document.getElementById('toast').textContent, live: document.getElementById('toast').getAttribute('aria-live') }));
  ok(st.focus === 'hide' && st.checked === 'hide' && st.stored === 'hide', `${L}: Arrow Right moves to Hidden, checks it and stores it`, JSON.stringify(st));
  ok(/Tool holder: Hidden/.test(st.toast) && (st.live === 'polite' || st.live === 'assertive'), `${L}: the choice is announced in the live line`, JSON.stringify(st));
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press(' '); await page.waitForTimeout(150);
  st = await page.evaluate(() => ({ checked: document.querySelector('#vlook [data-set="holder"] [aria-checked="true"]')?.dataset.v, stored: JSON.parse(localStorage.getItem('tnc.settings.v1')).holder }));
  ok(st.checked === 'show' && st.stored === 'show', `${L}: arrows wrap round and Space keeps the focused choice`, JSON.stringify(st));
  // the focus ring on the black environment, keyboard-visible, 3:1 against the button
  const ring = await page.evaluate(() => { const e = document.activeElement, c = getComputedStyle(e);
    return { style: c.outlineStyle, w: parseFloat(c.outlineWidth), color: c.outlineColor, bg: window.__bgOf(e), env: document.documentElement.dataset.env }; });
  ok(ring.env === 'black' && ring.style !== 'none' && ring.w >= 2 && contrast(rgb(ring.color), rgb(ring.bg)) >= 3,
    `${L}: Black: the focus ring is drawn and has at least 3:1 (${contrast(rgb(ring.color), rgb(ring.bg)).toFixed(1)}:1)`, JSON.stringify(ring));
  // not colour alone: the checked choice also carries a check mark and bold type
  const mark = await page.evaluate(() => { const b = document.querySelector('#vlook [data-set="env"] [aria-checked="true"]'), c = getComputedStyle(b), m = getComputedStyle(b, '::before');
    return { content: m.content, weight: +c.fontWeight }; });
  ok(/\u2713|✓/.test(mark.content) && mark.weight >= 600, `${L}: the checked choice has a check mark and bold type, not colour alone`, JSON.stringify(mark));
  // text and control contrast in Black: the labels, the choices, the frame text and the program screen
  const pairs = await page.evaluate(() => { const bgOf = window.__bgOf;
    return ['#vlook .vl', '#vlook [role=radio]', '.ch', '#tp-state', '.blk .bt', '.blk .bn', '.t-num', '.t-f', '.t-q', '.t-cm', '.lgd', '#dlg-hint', '.sb-hint, #sb-hint']
      .flatMap((q) => [...document.querySelectorAll(q)].slice(0, 3)).filter((e) => e.offsetWidth && e.textContent.trim())
      .map((e) => ({ q: (e.id ? '#' + e.id : e.className || e.tagName).toString().slice(0, 24), fg: getComputedStyle(e).color, bg: bgOf(e) })); });
  const low = pairs.filter((p) => contrast(rgb(p.fg), rgb(p.bg)) < 4.5).map((p) => `${p.q} ${contrast(rgb(p.fg), rgb(p.bg)).toFixed(2)}:1 (${p.fg} on ${p.bg})`);
  ok(pairs.length >= 5 && low.length === 0, `${L}: Black: text is at least 4.5:1 (${pairs.length} samples)`, low.join(' | '));
  const edge = await page.evaluate(() => { const g = document.querySelector('#vlook [data-set="env"]'); return { border: getComputedStyle(g).borderTopColor, bg: window.__bgOf(g.parentElement) }; });
  ok(contrast(rgb(edge.border), rgb(edge.bg)) >= 3, `${L}: Black: the choice group's edge has at least 3:1 (${contrast(rgb(edge.border), rgb(edge.bg)).toFixed(2)}:1)`, JSON.stringify(edge));
  // the scene is the film's near-black, and choosing another background by keyboard works and is announced
  const bg0 = await page.evaluate(() => window.TNC_UI.scene.background.getHexString());
  ok(bg0 === '04070d', `${L}: Black: the 3-D scene is 04070d`, bg0);
  await page.focus('#vlook [data-set="env"] [aria-checked="true"]'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(200);
  st = await page.evaluate(() => ({ env: document.documentElement.dataset.env, toast: document.getElementById('toast').textContent, focus: document.activeElement?.dataset?.v }));
  ok(st.env === 'workshop-night' && st.focus === 'workshop-night' && /Background: Workshop Night/.test(st.toast), `${L}: Arrow Left from Black picks Workshop Night, keeps the focus there and announces it`, JSON.stringify(st));
  // reduced motion: the choices do not animate
  const tr = await page.evaluate(() => ({ motion: document.documentElement.dataset.motion, t: [...document.querySelectorAll('#vlook [role=radio]')].map((b) => getComputedStyle(b).transitionDuration).filter((d) => d !== '0s') }));
  ok(tr.motion === 'reduced' && tr.t.length === 0, `${L}: reduced motion: the choices have no transition`, JSON.stringify(tr));
  await ctx.close();
}

/* ---------- axe ---------- */
async function axe(name, url, width, height, touch, extra) {
  const { page, ctx } = await open(url, { width, height, touch, extra });
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  const rules = res.violations.map((v) => `${v.id}x${v.nodes.length}`).sort();
  console.log(`  axe   ${name} ${width}: ${res.violations.length} violations${rules.length ? '  ' + rules.join(', ') : ''}`);
  await ctx.close();
  return res.violations.length;
}

const only = (process.env.ONLY || '1,2,3,4,5,6,7,axe').split(',');
const want = (g) => only.includes(g);
try {
  if (want('1')) { console.log('1  the modes from the keyboard'); await modesKeyboard(1440, 900); await modesKeyboard(390, 844); }
  if (want('2')) { console.log('2  a phone: text and target'); await phone(true); await phone(false); }
  if (want('3')) { console.log('3  nothing under the header'); await underHeader(390, 844, true); await underHeader(1280, 900, false); }
  if (want('4')) { console.log('4  shop START focus ring'); await shopStart(390, 844, true); await shopStart(1440, 900, false); }
  if (want('5')) {
    console.log('5  the simulator copy in the shop');
    const lf = (f) => readFileSync(join(DOCS, ...f), 'utf8').replace(/\r\n/g, '\n');   // the checkout may hold CRLF
    const a = lf(['sim', 'index.html']), b = lf(['shop', 'sim', 'index.html']);
    ok(a === b, 'docs/shop/sim/index.html is the same file as docs/sim/index.html');
    ok(/id="modes" role="radiogroup"/.test(b) && !/class="mode"[^>]*aria-pressed/.test(b), 'the shop copy has the radiogroup mode buttons');
  }
  if (want('6')) {
    console.log('6  docs/BUILD_SPEC.md');
    const spec = readFileSync(join(ROOT, 'docs', 'BUILD_SPEC.md'), 'utf8');
    ok(/father-and-son/.test(spec) && !/personal(ised)? scenes? (stay|stays|remain|remains) (out|outside)/i.test(spec), 'BUILD_SPEC names the one owner-approved pack in the repository and does not say personal scenes stay out');
  }
  if (want('7')) { console.log('7  the view choices under the 3-D view, Black'); await viewChoices(1440, 900, false); await viewChoices(390, 844, true); }
  if (want('axe')) {
    console.log('axe (count only; the rules are listed so a run before and after can be compared)');
    for (const [w, h, t] of [[390, 844, true], [1440, 900, false]]) { await axe('/sim/', SIM, w, h, t); await axe('/shop/', SHOP, w, h, t); await axe('/sim/ Black', SIM, w, h, t, { env: 'black' }); }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
