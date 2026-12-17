#!/usr/bin/env node
/* Accessibility faults from the wide test of 2026-12-14, one check group each (red before the fix, green after):
 *   1  the mode buttons work from the keyboard (one radiogroup: one Tab stop, arrows, Space and Enter choose, visible focus)
 *   2  on a phone (390 px): no text under 12 px, the run-position slider is a 44 px tall target
 *   3  nothing interactive sits under the header at any scroll position (phone and desktop, every workspace)
 *   4  /shop/ START shows a focus ring on arrival, and the ring contrasts with its background
 *   5  the simulator copy inside the shop is the same file as docs/sim/ (the generator was run)
 *   6  docs/BUILD_SPEC.md no longer says that personal scenes stay out of the repository
 * Then axe on /sim/ and /shop/ at 390 and 1440, listed by rule, so a run before and after can be compared.
 *
 *   python build.py && node scripts/build-site.mjs && node tests/ui/a11y.mjs
 *
 * The simulator is read from docs/sim/ and docs/shop/sim/ over a small server on 127.0.0.1 (TNC_A11Y_PORT, default 5444; take a
 * free one from the catalog: node %USERPROFILE%\gigacook\core\infra\scripts\catalog.mjs --free dev). PW_CHROMIUM=<chrome exe> when
 * Playwright's pinned Chromium is missing. ONLY=3,axe runs only those groups (1 to 6, axe). Exit 1 on any failure.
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
async function open(url, { width, height, touch = width <= 900, setup = true, lang = 'en' }) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch || undefined, hasTouch: touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(([setup, lang]) => { try {
    if (setup && localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: 1 }));
  } catch {} }, [setup, lang]);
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

/* ---------- axe ---------- */
async function axe(name, url, width, height, touch) {
  const { page, ctx } = await open(url, { width, height, touch });
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  const rules = res.violations.map((v) => `${v.id}x${v.nodes.length}`).sort();
  console.log(`  axe   ${name} ${width}: ${res.violations.length} violations${rules.length ? '  ' + rules.join(', ') : ''}`);
  await ctx.close();
  return res.violations.length;
}

const only = (process.env.ONLY || '1,2,3,4,5,6,axe').split(',');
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
  if (want('axe')) {
    console.log('axe (count only; the rules are listed so a run before and after can be compared)');
    for (const [w, h, t] of [[390, 844, true], [1440, 900, false]]) { await axe('/sim/', SIM, w, h, t); await axe('/shop/', SHOP, w, h, t); }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log('FAILED:\n  ' + failures.join('\n  ')); process.exit(1); }
