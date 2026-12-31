#!/usr/bin/env node
/* Browser regression suite for the simulator shell (phones + desktop) and the web app.
 *
 *   npm ci && python3 build.py && node tests/ui/run.mjs
 *
 * What it covers: page-level horizontal overflow at 320–1440 px and a short landscape; touch-target sizes;
 * the phone header drawer (modal dialog: focus, inert background, Esc, focus return); workspace tabs (keyboard,
 * ARIA state, roving tabindex); swipes (navigate, but never from the 3-D view or on a vertical drag); state kept
 * across workspaces (block cursor, WebGL canvas); soft-key paging; run controls; editing a block from the dock;
 * dialogs (focus trap, Esc, focus return); global shortcuts vs. typing and keyboard-focused buttons; Swedish;
 * AI generation against a MOCKED OpenRouter (never a real key); axe-core scans; the workspace (default layout without the
 * inspector and without a DEV control, the settings behind the gear and that they persist, both languages, both controller
 * skins, the three environments, reduced motion, the one New dialog, the first-run setup, the help drawer, tooltips, and the
 * polar block LP through the real dialog: create, save, reload, reopen, run); the cutting-force zones (unknown without data,
 * fine, stall and snapped tool with the plain reason, a ball mill unknown, Swedish, 390 px); chips from the force model (shape,
 * reduced motion, ribbons, sparks); coolant (the five kinds, wet film, pools, sheet, steam, reduced motion, the rule in the zones,
 * coolant switched on and off); and — when the Rust server is
 * built — the simulator and web app served with the desktop shell's CSP. Ported from the old untracked .tools/qa/qa.mjs:
 * profile name in IndexedDB, undo / redo and I / E edit keys, Ctrl+S listing, project and profile zips, uploads
 * (Windows-1252, CRLF, lower case, drag-drop, zip, _2 rename, TOOL.T), the tool table, single block in execution order,
 * profile import Merge / Replace, new profile; the current AI flow (plan → repair round → modify → Ctrl+Z) and the model
 * picker. Regressions (3-D framing, callouts, coordinate overlay, "undefined", Swedish leftovers, header name, Status
 * swipe, SL cycles) are spec-driven: they fail until the app meets them. Fixtures: tests/ui/fx/ (synthetic programs).
 *
 * Browsers: Chromium always (Playwright's, /opt/pw-browsers, or PW_CHROMIUM=<chrome executable>); WebKit when Playwright
 * has it installed (CI: `npx playwright install --with-deps chromium webkit`). No Chromium = FAIL, exit 1
 * (TNC_UI_ALLOW_NO_BROWSER=1 makes it a skip); a missing WebKit is SKIPPED, never passed. TNC_UI_ONLY=io,ai,… runs
 * only those sections; TNC_WEB_DIST points the server at a web build elsewhere. Emulation is not a device test: WebKit here is not iOS Safari + VoiceOver, and
 * Chromium mobile emulation is not Android Chrome + TalkBack.
 *
 * Screenshots go to local/ui-shots/ (gitignored). Exit code 1 on any failure.
 */
import { chromium, webkit } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serverBin, startServer } from '../server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
const SHOTS = join(ROOT, 'local', 'ui-shots');
mkdirSync(SHOTS, { recursive: true });
if (!existsSync(SIM)) { console.error('index.html missing: run python3 build.py'); process.exit(1); }
const SIM_URL = pathToFileURL(SIM).href;

let pass = 0, fail = 0, skip = 0;
const failures = [];
function ok(cond, name, detail = '') {
  if (cond) { pass++; console.log('  ok    ' + name); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); }
}
function skipped(name, why) { skip++; console.log('  SKIP  ' + name + '  (' + why + ')'); }

/* ---------- browsers ---------- */
/* This suite checks the whole simulator: every page runs on the paid plan (fast forward, jump to a block, the tool changer),
   set the moment tier.js makes TNC_TIER, as a web app holding a paid account would. The free tier, "the old machine"
   (P3 part 2), has its own file: tests/ui/free-tier.mjs. */
function paidPlan(b) {
  const make = b.newContext.bind(b);
  b.newContext = async (o) => {
    const ctx = await make(o);
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'TNC_TIER', { configurable: true, set(v) {
        Object.defineProperty(window, 'TNC_TIER', { value: v, writable: true, configurable: true }); v.set('paid'); } });
    });
    return ctx;
  };
}
async function launch(type) {
  const tries = type === chromium
    ? [{}, { executablePath: process.env.PW_CHROMIUM || '' }, { executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }]   // PW_CHROMIUM: an already-installed chrome when the pinned one is missing
    : [{}];
  for (const t of tries) {
    if ('executablePath' in t && !(t.executablePath && existsSync(t.executablePath))) continue;
    try { const b = await type.launch({ ...t, args: type === chromium ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [] }); paidPlan(b); return { b, exe: t.executablePath || type.executablePath() }; }
    catch (e) { if (!/Executable doesn't exist|browserType.launch/.test(String(e))) throw e; }
  }
  return null;
}

/* ---------- a simulator page as an operator who has been here before: the first-run setup done (setup: false = a first visit),
   the language chosen, fonts offline. insp (wide screens): the inspector opened with its own control, as the checks of the
   right pane need it; insp: false leaves the default layout. Settings are seeded once, so a reload keeps what a check set. ---------- */
async function simPage(browser, { width, height, mobile = width <= 900, lang = 'en', url = SIM_URL, storage = {}, setup = true, insp = true, motion = 'reduce' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile && browser.browserType() === chromium ? true : undefined,
    hasTouch: mobile, deviceScaleFactor: 1, reducedMotion: motion });
  await ctx.addInitScript(([lang, storage, setup]) => {
    try {
      if (setup && localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 2, lang, setup: 1 }));
      for (const [k, v] of Object.entries(storage)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v);
    } catch {}
  }, [lang, storage, setup]);
  const page = await ctx.newPage();
  page.on('filechooser', () => {});   // keeps file-chooser interception on from the start: the first Ctrl+O must not race it
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_FAILED|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => { if (!/fonts\.(googleapis|gstatic)\.com/.test(r.url())) errors.push('requestfailed: ' + r.url()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(url);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
  if (insp) await openInspector(page);
  await page.waitForTimeout(150);
  return { ctx, page, errors };
}
/* the right pane is closed by default: open it with the Inspector control (wide screens; phones have the Status workspace) */
async function openInspector(page) {
  if (await page.evaluate(() => innerWidth > 900 && document.getElementById('b-insp').getAttribute('aria-pressed') === 'false')) { await page.click('#b-insp'); await page.waitForTimeout(120); }
}

const overflow = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
const box = (page, sel) => page.locator(sel).first().boundingBox();
/* after a gesture: wait until the workspace settles on the expected value (slow CI boxes), then report what it is */
async function paneAfter(page, want) {
  await page.waitForFunction((w) => document.querySelector('.main').dataset.pane === w, want, { timeout: 3000 }).catch(() => {});
  return page.evaluate(() => document.querySelector('.main').dataset.pane);
}
const active = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) : null; });

/* swipe: real TouchEvents dispatched on the element under the finger, ~150 ms apart in total. Deterministic: the CDP
   pipeline below waits for a rendered frame per event, and with software WebGL on a loaded CI box a swipe can take
   seconds — longer than a real one. */
async function swipe(page, x0, y0, x1, y1, steps = 3) {
  await page.evaluate(async ([x0, y0, x1, y1, steps]) => {
    const target = document.elementFromPoint(x0, y0);
    // desktop WebKit has no Touch constructor ("Illegal constructor"): there the same touch lists ride on a plain Event
    let real = true; try { new Touch({ identifier: 0, target }); } catch { real = false; }
    const mk = (x, y) => { const o = { identifier: 1, target, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, radiusX: 4, radiusY: 4, force: 1 }; return real ? new Touch(o) : o; };
    const fire = (type, t, list) => {
      let e; if (real) e = new TouchEvent(type, { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: [t] });
      else { e = new Event(type, { bubbles: true, cancelable: true }); for (const [k, v] of [['touches', list], ['targetTouches', list], ['changedTouches', [t]]]) Object.defineProperty(e, k, { value: v }); }
      target.dispatchEvent(e);
    };
    let t = mk(x0, y0); fire('touchstart', t, [t]);
    for (let i = 1; i <= steps; i++) { await new Promise((r) => setTimeout(r, 40)); t = mk(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); fire('touchmove', t, [t]); }
    fire('touchend', t, []);
  }, [x0, y0, x1, y1, steps]);
  await page.waitForTimeout(60);
}
/* the browser's own touch pipeline (CDP), Chromium only: used where the browser's default action matters */
async function cdpSwipe(page, x0, y0, x1, y1, steps = 3) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let i = 1; i <= steps; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(120);
}

const VIEWPORTS = [
  { name: '320 portrait', width: 320, height: 640 },
  { name: '360 portrait', width: 360, height: 740 },
  { name: '390 portrait', width: 390, height: 844 },
  { name: '430 portrait', width: 430, height: 932 },
  { name: '768 tablet', width: 768, height: 1024 },
  { name: '844x390 landscape', width: 844, height: 390 },
  { name: '1440 desktop', width: 1440, height: 900, mobile: false },
];

async function layoutChecks(browser, tag) {
  for (const vp of VIEWPORTS) {
    for (const lang of ['en', 'sv', 'sr']) {
      if (lang !== 'en' && ![320, 390, 1440].includes(vp.width)) continue;
      const { ctx, page, errors } = await simPage(browser, { ...vp, lang });
      const label = `[${tag}] ${vp.name} ${lang}`;
      const o = await overflow(page);
      ok(o.sw <= o.cw, `${label}: no page-level horizontal overflow`, `${o.sw} > ${o.cw}`);
      const phone = vp.width <= 900;
      const seen = [];                       // visible text of every screenshotted screen
      const text = () => page.evaluate(() => document.body.innerText);
      if (phone) {
        for (const p of ['pgm', 'gfx', 'side']) {
          await page.click(`#mt-${p}`);
          const o2 = await overflow(page);
          ok(o2.sw <= o2.cw, `${label}: no overflow in workspace ${p}`, `${o2.sw} > ${o2.cw}`);
          await page.screenshot({ path: join(SHOTS, `${tag}-${vp.width}x${vp.height}-${lang}-${p}.png`) });
          seen.push([p, await text()]);
        }
        await page.click('#mt-gfx');
        // primary touch targets
        const small = await page.evaluate(() => {
          const sel = '.mode, .mtabs [role=tab], #b-menu, #hdr-err, #b-start, #b-stop, #b-reset, .dock .sk:not([hidden]), .skpager:not([hidden]) button';
          return [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null)
            .map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.trim().slice(0, 14), w: Math.round(r.width), h: Math.round(r.height) }; })
            .filter((r) => r.w < 44 || r.h < 40);
        });
        ok(small.length === 0, `${label}: primary touch targets ≥ 44 px wide / ≥ 40 px tall`, JSON.stringify(small.slice(0, 4)));
        // essential controls on screen without scrolling: modes, tabs, START, menu, checks
        const vis = await page.evaluate(() => ['#modes', '#mtabs', '#b-menu', '#hdr-err', '#b-start', '#b-stop', '#b-reset', '.dock .sk.go'].map((s) => {
          const e = document.querySelector(s); if (!e) return s + ' missing'; const r = e.getBoundingClientRect();
          return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 ? null : s + ' off screen'; }).filter(Boolean));
        ok(vis.length === 0, `${label}: modes, workspace tabs, MENU, checks, run / pause / stop and NC START visible`, vis.join(', '));
        const canvas = await box(page, '#gl');
        ok(canvas && canvas.height >= 150 && canvas.width >= vp.width - 20, `${label}: graphics canvas has a usable size`, JSON.stringify(canvas));
      } else {
        await page.screenshot({ path: join(SHOTS, `${tag}-${vp.width}x${vp.height}-${lang}.png`) });
        seen.push(['desktop', await text()]);
        const inl = await page.evaluate(() => ['modes', 'b-start', 'b-stop', 'b-reset', 'b-mgt', 'b-new', 'b-mach', 'b-insp', 'b-help', 'b-prof', 'b-gear'].filter((id) => { const e = document.getElementById(id); return !e || e.offsetParent === null; }));
        ok(inl.length === 0, `${label}: modes, run / pause / stop, New, machine, inspector, help, profile stay inline on wide screens; the gear sits at the bottom`, inl.join(','));
        const gearLow = await page.evaluate(() => { const g = document.getElementById('b-gear').getBoundingClientRect(), m = document.querySelector('.main').getBoundingClientRect(); return g.top >= m.bottom - 1 && g.bottom <= innerHeight + 1; });
        ok(gearLow, `${label}: the settings gear is below the workspace, on screen`);
        ok(await page.evaluate(() => !document.getElementById('hmore').hasAttribute('role')), `${label}: no drawer dialog role on wide screens`);
        ok(await page.evaluate(() => document.getElementById('sks').closest('.col-pgm') !== null), `${label}: soft keys under the program column`);
      }
      const undef = seen.filter(([, t]) => /\bundefined\b/.test(t)).map(([p, t]) => p + ': …' + t.slice(Math.max(0, t.search(/\bundefined\b/) - 30), t.search(/\bundefined\b/) + 9).replace(/\s+/g, ' '));
      ok(undef.length === 0, `${label}: no visible "undefined" on any screen`, undef.join(' | '));
      if (lang !== 'en') {
        const en = ['Elapsed / total', 'MY PROGRAMS', 'START SINGLE', 'all clear'].filter((w) => seen.some(([, t]) => t.includes(w)));
        ok(en.length === 0, `${label}: no English left in ${lang} (Elapsed / total, MY PROGRAMS, START SINGLE, all clear)`, en.join(', '));
      }
      ok(errors.length === 0, `${label}: no page errors, console errors or failed requests`, errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
  }
}

async function phoneFlows(browser, tag) {
  const { ctx, page, errors } = await simPage(browser, { width: 390, height: 844 });
  const L = `[${tag}] phone`;
  // ---- drawer
  await page.click('#b-menu');
  ok(await page.evaluate(() => { const h = document.getElementById('hmore'); return h.getAttribute('role') === 'dialog' && h.getAttribute('aria-modal') === 'true' && h.classList.contains('open'); }), `${L}: MENU opens a modal drawer`);
  ok((await active(page)) === 'hmore-x', `${L}: focus moves into the drawer`, await active(page));
  ok(await page.evaluate(() => document.querySelector('.main').inert && document.getElementById('dock').inert), `${L}: workspace and dock are inert behind the drawer`);
  ok(await page.getAttribute('#b-menu', 'aria-expanded') === 'true', `${L}: MENU aria-expanded=true`);
  const inDrawer = await page.evaluate(() => ['b-new', 'b-mach', 'b-help', 'b-prof', 'b-gear'].filter((id) => { const e = document.getElementById(id); const r = e.getBoundingClientRect(); return !(e.closest('#hmore') && r.width > 0 && r.right <= innerWidth + 1); }));
  ok(inDrawer.length === 0, `${L}: new program (manual and AI), machine, help and lessons, profile and the settings gear are in the drawer`, inDrawer.join(','));
  ok(await page.evaluate(() => !document.getElementById('b-dev') && !/\bDEV\b/.test(document.getElementById('hmore').innerText)), `${L}: no DEV entry in the drawer`);
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.getElementById('hmore').contains(document.activeElement)), `${L}: Tab stays inside the drawer`, await active(page));
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => !document.getElementById('hmore').classList.contains('open')), `${L}: Esc closes the drawer`);
  ok((await active(page)) === 'b-menu', `${L}: focus returns to MENU`, await active(page));
  ok(await page.evaluate(() => !document.querySelector('.main').inert), `${L}: workspace usable again`);
  await page.click('#b-menu');
  const hm = await box(page, '#hmore');
  await swipe(page, hm.x + 40, hm.y + 300, hm.x + 260, hm.y + 310);
  await page.waitForFunction(() => !document.getElementById('hmore').classList.contains('open'), null, { timeout: 3000 }).catch(() => {});
  ok(await page.evaluate(() => !document.getElementById('hmore').classList.contains('open')), `${L}: swipe right closes the drawer`);

  // a real sideways swipe through the browser pipeline must never be the browser's "back" gesture
  const url0 = page.url();
  await page.click('#mt-side');
  await cdpSwipe(page, 80, 500, 330, 505);
  await page.waitForTimeout(400);
  ok(page.url() === url0 && await page.evaluate(() => !!document.getElementById('hmore')), `${L}: a real swipe never navigates the page away (history back)`, page.url());
  await page.click('#mt-gfx');

  // ---- dialog from the drawer: focus trap, Esc, focus return
  await page.click('#b-menu'); await page.click('#b-help');
  ok(await page.evaluate(() => !document.getElementById('m-help').hidden && !document.getElementById('hmore').classList.contains('open')), `${L}: HELP opens the dialog and closes the drawer`);
  for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.querySelector('#m-help .mcard').contains(document.activeElement)), `${L}: Tab is trapped in the dialog`, await active(page));
  ok(await page.evaluate(() => document.querySelector('.app').inert), `${L}: page behind the dialog is inert`);
  const mc = await box(page, '#m-help .mcard');
  ok(mc && mc.height >= 800 && mc.width >= 380, `${L}: dialog is a full-height sheet`, JSON.stringify(mc));
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => document.getElementById('m-help').hidden), `${L}: Esc closes the dialog`);
  ok((await active(page)) === 'b-menu', `${L}: focus returns to MENU after the dialog`, await active(page));

  // ---- workspace tabs: keyboard + ARIA
  await page.focus('#mt-gfx');
  await page.keyboard.press('ArrowLeft');
  ok(await page.evaluate(() => document.querySelector('.main').dataset.pane === 'pgm' && document.activeElement.id === 'mt-pgm'), `${L}: ArrowLeft on the tabs selects Program`);
  ok(await page.evaluate(() => [...document.querySelectorAll('#mtabs [role=tab]')].map((t) => t.tabIndex + ':' + t.getAttribute('aria-selected')).join() === '0:true,-1:false,-1:false'), `${L}: roving tabindex + aria-selected`);
  ok(await page.evaluate(() => document.getElementById('ws-pgm').getAttribute('role') === 'tabpanel' && document.getElementById('ws-pgm').getAttribute('aria-labelledby') === 'mt-pgm'), `${L}: workspace is a labelled tabpanel`);
  await page.keyboard.press('End');
  ok(await page.evaluate(() => document.querySelector('.main').dataset.pane === 'side'), `${L}: End selects Status`);

  // ---- state kept across workspaces
  await page.click('#mt-pgm');
  await page.evaluate(() => { window.__gl = document.getElementById('gl'); window.__ctx = window.__gl.getContext('webgl2') || window.__gl.getContext('webgl'); });
  await page.click('#plist .blk[data-i="12"]');
  const curBefore = await page.evaluate(() => document.querySelector('#plist .blk.cur').dataset.i);
  await page.evaluate(() => scrollTo(0, 400)); await page.waitForTimeout(50);
  const y0 = await page.evaluate(() => scrollY);
  await page.click('#mt-gfx'); await page.waitForTimeout(80); await page.click('#mt-pgm'); await page.waitForTimeout(80);
  ok(await page.evaluate(() => document.querySelector('#plist .blk.cur').dataset.i) === curBefore, `${L}: block cursor kept across workspaces`);
  const y1 = await page.evaluate(() => scrollY);
  ok(Math.abs(y1 - y0) < 4, `${L}: Program scroll position restored`, `${y0} → ${y1}`);
  ok(await page.evaluate(() => document.getElementById('gl') === window.__gl && !window.__ctx.isContextLost()), `${L}: same canvas, WebGL context not recreated`);
  await page.click('#mt-gfx'); await page.waitForTimeout(150);
  const cb = await box(page, '#gl');
  const rs = await page.evaluate(() => { const c = document.getElementById('gl'); return { w: c.width, h: c.height }; });
  ok(rs.w > 0 && Math.abs(rs.w / rs.h - cb.width / cb.height) < 0.05, `${L}: canvas resized to its box after the switch`, JSON.stringify({ rs, cb }));

  // ---- swipes
  await page.click('#mt-side');
  // a point inside the workspace, below the sticky tab bar and above the dock
  // a swipe that starts on something scrolling sideways is ignored on purpose, so pick a row that is not one
  const swipeY = () => page.evaluate(() => {
    const t = document.getElementById('mtabs').getBoundingClientRect().bottom + 10, d = document.getElementById('dock').getBoundingClientRect().top - 10;
    const sideways = (n) => { for (; n && !n.matches('.main'); n = n.parentElement) { const ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true; } return false; };
    for (let y = Math.round((t + d) / 2), k = 0; k < 40; k++, y += (k % 2 ? 1 : -1) * k * 6) {
      if (y <= t || y >= d) continue;
      const ok = [60, 330].every((x) => { const e = document.elementFromPoint(x, y); return e && e.closest('.main') && !sideways(e) && !e.closest('canvas,input,textarea,select'); });
      if (ok) return y; }
    return -1; });
  let mid = await swipeY();
  ok(mid > 0, `${L}: a swipe point on the workspace (not a sideways scroller)`, mid);
  await swipe(page, 330, mid, 60, mid + 10);   // leftward = next; Status is last: stays
  ok(await page.evaluate(() => document.querySelector('.main').dataset.pane) === 'side', `${L}: swipe past the last workspace does nothing`);
  await page.evaluate(() => { window.__t = []; const m = document.querySelector('.main');
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((ty) => { m.addEventListener(ty, (e) => { const t = e.changedTouches[0] || {};
      window.__t.push(ty[5] + ':' + Math.round(t.clientX) + ',' + Math.round(t.clientY) + '@' + Math.round(e.timeStamp) + (ty === 'touchstart' ? ':' + (e.target.id || e.target.className || e.target.tagName) : '')); }, { passive: true }); }); });
  mid = await swipeY();
  await swipe(page, 60, mid, 330, mid + 5);   // rightward = previous
  const prevOk = (await paneAfter(page, 'gfx')) === 'gfx';
  ok(prevOk, `${L}: swipe right goes to the previous workspace`, prevOk ? '' : JSON.stringify({ mid, pane: await page.evaluate(() => document.querySelector('.main').dataset.pane), touches: await page.evaluate(() => window.__t), scrollY: await page.evaluate(() => scrollY) }));
  const g = await box(page, '#gl');
  if (g) await swipe(page, g.x + 300, g.y + g.height / 2, g.x + 40, g.y + g.height / 2);
  ok(g && await page.evaluate(() => document.querySelector('.main').dataset.pane) === 'gfx', `${L}: a swipe on the 3-D view orbits, never switches`, g ? '' : '3-D view not on screen');
  await page.click('#mt-pgm');
  mid = await swipeY();
  await swipe(page, 200, mid - 150, 210, mid + 150);
  ok(await page.evaluate(() => document.querySelector('.main').dataset.pane) === 'pgm', `${L}: a vertical drag does not switch`);
  mid = await swipeY();
  await swipe(page, 360, mid, 80, mid + 10);
  ok((await paneAfter(page, 'gfx')) === 'gfx', `${L}: swipe left goes to the next workspace`);

  // ---- run controls from the dock (TEST mode)
  await page.click('.mode[data-m="test"]');
  await page.click('.dock .sk[data-a="start"]');
  await page.waitForTimeout(400);
  const rt = await page.evaluate(() => document.getElementById('run-state').textContent);
  ok(!/^READY$/.test(rt), `${L}: NC START from the dock runs the program`, rt);
  ok(await page.evaluate(() => document.getElementById('hdr-stat').textContent.includes('NAMEPLATE')), `${L}: header shows the program`);
  await page.click('.dock .sk[data-a="stop"]');
  await page.click('.dock .sk[data-a="reset"]');
  // the wait is the check: announce() empties the region and refills it a frame later, so a second read can land in the gap
  ok(await page.waitForFunction(() => (document.getElementById('sr-live').textContent || '').length > 0, null, { timeout: 5000 }).then(() => true, () => false), `${L}: run state announced in the polite live region (debounced)`);

  // ---- PRG EDIT: soft-key rows page, a block is edited from the dock
  await page.click('.mode[data-m="edit"]');
  ok(await page.evaluate(() => !document.getElementById('skpager').hidden && document.querySelectorAll('#sks .sk:not([hidden])').length === 8), `${L}: PRG EDIT shows 8 soft keys and a row switch`);
  ok(/1 \/ 3/.test(await page.textContent('#sk-page')), `${L}: soft-key row 1 / 3`, await page.textContent('#sk-page'));
  await page.click('#sk-next'); await page.click('#sk-next');
  ok(await page.evaluate(() => !!document.querySelector('#sks .sk[data-a="ed"]:not([hidden])')), `${L}: row 3 holds EDIT / INSERT / DELETE`);
  await page.click('#mt-pgm');
  await page.click('#plist .blk[data-i="10"]');
  await page.click('.dock .sk[data-a="ed"]');
  const dlg = page.locator('#dlg-in');
  ok(await dlg.isEnabled(), `${L}: EDIT opens the block line in the dock`);
  const before = await page.evaluate(() => document.querySelector('#plist .blk[data-i="10"] .bt').textContent);
  await dlg.fill('L Z+60 R0 FMAX M3');
  await dlg.press('Enter');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => document.querySelector('#plist .blk[data-i="10"] .bt').textContent);
  ok(after.includes('Z+60') && after !== before, `${L}: block edited from the phone`, `${before} → ${after}`);
  const dlgBox = await box(page, '#dlg-in');
  ok(dlgBox && dlgBox.y + dlgBox.height <= 844, `${L}: block line visible in the dock`, JSON.stringify(dlgBox));

  // ---- header check count → Status
  await page.click('#hdr-err');
  ok(await page.evaluate(() => document.querySelector('.main').dataset.pane === 'side' && !document.getElementById('sp-diag').hidden), `${L}: the check count opens the checks`);
  ok(await page.evaluate(() => !!document.getElementById('hdr-err').getAttribute('aria-label')), `${L}: check count has a text name (not colour only)`);
  ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

async function desktopFlows(browser, tag) {
  const { ctx, page, errors } = await simPage(browser, { width: 1440, height: 900, mobile: false });
  const L = `[${tag}] desktop`;
  await page.locator('body').click({ position: { x: 700, y: 400 } }).catch(() => {});
  await page.keyboard.press('2');
  ok(await page.getAttribute('.mode[data-m="test"]', 'aria-checked') === 'true', `${L}: key 2 = TEST`);
  // the four modes are one radio group (WAI-ARIA APG): role, label, aria-checked, roving tabindex, arrows move and choose, Space chooses
  {
    const mg = () => page.evaluate(() => {
      const g = document.getElementById('modes'), rs = [...g.querySelectorAll('[role=radio]')];
      return { role: g.getAttribute('role'), label: g.getAttribute('aria-label') || '', n: rs.length, pressed: g.querySelectorAll('[aria-pressed]').length,
        checked: rs.filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.dataset.m).join(), tab: rs.map((r) => r.tabIndex).join(),
        focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.m || '' : '', mode: window.TNC_UI.state.mode };
    });
    let g = await mg();
    ok(g.role === 'radiogroup' && g.label.length > 0 && g.n === 4 && g.pressed === 0, `${L}: the modes are a labelled radiogroup of 4 radios (no aria-pressed)`, JSON.stringify(g));
    ok(g.checked === 'test' && g.tab === '-1,0,-1,-1', `${L}: one radio checked, roving tabindex (only the checked one is in the Tab order)`, JSON.stringify(g));
    await page.focus('.mode[data-m="test"]');
    await page.keyboard.press('ArrowRight'); g = await mg();
    ok(g.checked === 'single' && g.focus === 'single' && g.mode === 'single' && g.tab === '-1,-1,0,-1', `${L}: ArrowRight moves focus and selects the next mode`, JSON.stringify(g));
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); g = await mg();
    ok(g.checked === 'edit' && g.focus === 'edit' && g.mode === 'edit', `${L}: arrows wrap from the last mode to the first`, JSON.stringify(g));
    await page.keyboard.press('ArrowLeft'); g = await mg();
    ok(g.checked === 'full' && g.focus === 'full' && g.mode === 'full', `${L}: ArrowLeft wraps from the first mode to the last`, JSON.stringify(g));
    await page.keyboard.press('ArrowUp'); g = await mg();
    ok(g.checked === 'single' && g.focus === 'single', `${L}: ArrowUp moves back`, JSON.stringify(g));
    await page.focus('.mode[data-m="test"]');   // focus only, no selection yet
    g = await mg();
    ok(g.checked === 'single' && g.focus === 'test', `${L}: moving focus alone does not select`, JSON.stringify(g));
    await page.keyboard.press(' '); g = await mg();
    ok(g.checked === 'test' && g.mode === 'test' && g.tab === '-1,0,-1,-1' && !(await page.evaluate(() => window.TNC_UI.runState().running)), `${L}: Space selects the focused mode (and does not start the run)`, JSON.stringify(g));
    await page.evaluate(() => document.activeElement.blur());
  }
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => document.querySelector('#plist .blk.cur').dataset.i) === '2', `${L}: ↑↓ move the block cursor`);
  await page.keyboard.press(' ');
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById('run-state').textContent !== 'READY'), `${L}: SPACE = NC START`);
  await page.keyboard.press('Escape');
  // Tab to a header button, Enter activates it (not NC START)
  await page.focus('#b-help');
  await page.keyboard.press('Enter');
  ok(await page.evaluate(() => !document.getElementById('m-help').hidden), `${L}: Enter on a keyboard-focused button activates it`);
  await page.keyboard.press('Escape');
  ok((await active(page)) === 'b-help', `${L}: focus returns to the opener`, await active(page));
  // typing does not trigger shortcuts
  // TAB opens the raw editor and focuses it. A second browser TAB lands on a different control per engine; on Windows
  // WebKit that is a button, where Backspace goes back in history and the page is gone (#24)
  // TAB is the raw-editor key only while no control has the focus; from a focused control it moves the focus (no keyboard trap)
  await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.getElementById('raw').hidden && document.activeElement.id !== 'b-help' && document.activeElement !== document.body), `${L}: TAB from a focused button moves the focus, it does not open the raw editor`, await active(page));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Tab');
  const rawOpen = await page.evaluate(() => !document.getElementById('raw').hidden && document.activeElement.id === 'raw');
  if (rawOpen) {
    await page.keyboard.type('1');
    ok(await page.getAttribute('.mode[data-m="test"]', 'aria-checked') === 'true', `${L}: typing "1" in the raw editor does not switch to PRG EDIT`);
    await page.keyboard.press('Backspace'); await page.keyboard.press('Tab');
  } else skipped(`${L}: raw editor typing`, 'TAB did not open the raw editor from this focus');
  // status tabs: arrow keys
  await page.focus('#stabs [aria-selected="true"]');
  await page.keyboard.press('ArrowRight');
  ok(await page.evaluate(() => document.querySelector('#stabs [aria-selected="true"]').dataset.tab === 'ref' && !document.getElementById('sp-ref').hidden), `${L}: ArrowRight in the status tabs selects Reference`);
  await page.keyboard.press('ArrowLeft');
  ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/* AI without a server (this suite opens the plain file): the AI choice is one line of text. No key field, no request to
   OpenRouter, a key an older build left in the browser is deleted, the manual path is whole. The AI flow itself (key on the
   server, models, stages, cancel, a repair round, the measurement, Load) runs against the real server and a mock provider in
   tests/ai/dialog-e2e.mjs, and so does "Change current" (the request carries the open program and the wish, the change
   lands in that program, Ctrl+Z undoes it); that the two-option control is there is checked in serverChecks below.
   The browser-key loop that ui.js had (plan step, Continue / Stop, the model table) was removed with its code. */
async function aiOffline(browser, tag) {
  const { ctx, page, errors } = await simPage(browser, { width: 390, height: 844, storage: { 'tnc426.orkey': 'test-key-not-real' } });
  const L = `[${tag}] AI (no server)`;
  const out = [];
  page.on('request', (r) => { if (!/^(file:|data:|blob:)/.test(r.url()) && !/fonts\.(googleapis|gstatic)\.com/.test(r.url())) out.push(r.url()); });
  ok(await page.evaluate(() => localStorage.getItem('tnc426.orkey') === null && sessionStorage.getItem('tnc426.orkey') === null), `${L}: a key an older build stored in the browser is deleted on load`);
  await page.click('#b-menu'); await page.click('#b-new');
  await page.click('#new-t-ai');
  ok(await page.evaluate(() => !document.getElementById('m-new').hidden && !document.getElementById('new-ai').hidden), `${L}: AI choice opens from the drawer`);
  ok((await page.textContent('#aigen-offline')) === 'AI needs the local or hosted server. Manual creation works as usual.' && await shown(page, '#aigen-offline'), `${L}: one line says AI needs the local or hosted server`, await page.textContent('#aigen-offline'));
  ok(await page.evaluate(() => [...document.querySelectorAll('#new-ai input, #new-ai textarea, #new-ai button, #new-ai select')].every((n) => !n.checkVisibility()) && !document.querySelector('input[type=password]')), `${L}: no key field, no prompt and no button without a server`);
  ok(await page.evaluate(() => !document.querySelector('#ai-prompt, #ai-go, #ai-mp, #ai-mode, #ai-key, #ai-keypill, #ai-setup, #ailive')), `${L}: the old AI popup is gone`);
  await page.click('#new-t-scratch'); await page.fill('#ns-name', 'BY_HAND'); await page.click('#ns-go'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => TNC_UI.program.name === 'BY_HAND.H' && /BEGIN PGM BY_HAND MM/.test(TNC_UI.program.text)), `${L}: manual creation works as before`);
  ok(await page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).every((k) => !/orkey|api.?key|secret/i.test(k))), `${L}: nothing key-like in browser storage`, await page.evaluate(() => Object.keys(localStorage).join()));
  ok(out.length === 0, `${L}: no request left the page (none to OpenRouter)`, [...new Set(out)].slice(0, 4).join(', '));
  ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/* axe-core: reported per state; serious/critical in the shell's new parts fail the run */
async function axeScan(browser, tag) {
  let AxeBuilder;
  try { ({ default: AxeBuilder } = await import('@axe-core/playwright')); } catch { skipped(`[${tag}] axe`, '@axe-core/playwright not installed'); return; }
  const states = [
    { name: 'phone', vp: { width: 390, height: 844 }, run: async () => {} },
    { name: 'phone drawer', vp: { width: 390, height: 844 }, run: async (p) => p.click('#b-menu') },
    { name: 'phone help dialog', vp: { width: 390, height: 844 }, run: async (p) => { await p.click('#b-menu'); await p.click('#b-help'); } },
    { name: 'desktop', vp: { width: 1440, height: 900, mobile: false }, run: async () => {} },
    { name: 'desktop default layout (Swedish)', vp: { width: 1920, height: 1080, mobile: false, insp: false, lang: 'sv' }, run: async () => {} },
    { name: 'desktop first run', vp: { width: 1440, height: 900, mobile: false, insp: false, setup: false }, run: async () => {} },
    { name: 'desktop settings', vp: { width: 1440, height: 900, mobile: false }, run: async (p) => { await p.click('#b-gear'); await p.click('#set-t-look'); } },
    { name: 'desktop new dialog', vp: { width: 1440, height: 900, mobile: false }, run: async (p) => p.click('#b-new') },
    { name: 'desktop help drawer', vp: { width: 1440, height: 900, mobile: false }, run: async (p) => p.click('#b-help') },
    { name: 'desktop 430 Steel, PRG EDIT', vp: { width: 1440, height: 900, mobile: false }, run: async (p) => { await chooseMachine(p, '430'); await p.keyboard.press('1'); } },
    { name: 'phone settings', vp: { width: 390, height: 844 }, run: async (p) => { await p.click('#b-menu'); await p.click('#b-gear'); } },
  ];
  for (const s of states) {
    const { ctx, page } = await simPage(browser, s.vp);
    await s.run(page);
    await page.waitForTimeout(250);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    const mine = bad.filter((v) => v.nodes.some((n) => n.target.join(' ').match(/#(b-menu|hmore|hmore-x|mtabs|mt-|hdr-|dock|sk-|skpager|sr-live|scrim|ws-|b-gear|sbar|sb-|m-set|set-|setup|mach-seg|b-insp|insp-x|runbox|b-start|b-stop|b-reset|b-new|m-new|new-|m-help|help-|dlg-prev)/)));
    console.log(`  axe   [${tag}] ${s.name}: ${r.violations.length} violation types (${bad.length} serious/critical): ` +
      r.violations.map((v) => `${v.id}×${v.nodes.length}`).join(', '));
    ok(mine.length === 0, `[${tag}] axe ${s.name}: no serious/critical violation in the new shell controls`, mine.map((v) => v.id + ' ' + v.nodes[0].target).join('; '));
    ok(bad.length === 0, `[${tag}] axe ${s.name}: no serious/critical violation anywhere`, bad.map((v) => v.id + ' ' + v.nodes[0].target).join('; '));
    await ctx.close();
  }
}

/* the Rust server, when built: the simulator and the web app under the desktop shell's CSP */
async function serverChecks(browser, tag) {
  if (!serverBin()) { skipped(`[${tag}] server + CSP`, 'server/target/debug/tnc-server not built (cd server && cargo build)'); return; }
  const webDir = process.env.TNC_WEB_DIST || join(ROOT, 'web', 'dist');     // TNC_WEB_DIST: a web build elsewhere (e.g. a worktree without one)
  const web = join(webDir, 'index.html');
  const lib = readFileSync(join(ROOT, 'desktop', 'src-tauri', 'src', 'lib.rs'), 'utf8');
  const m = lib.match(/const CSP: &str = "([\s\S]*?)";/);
  const csp = m[1].replace(/\\\r?\n\s*/g, '');   // \r: a Windows checkout has CRLF
  const { base, port, stop } = await startServer({ env: (port) => ({ TNC_SIM_FILE: SIM, TNC_WEB_DIR: webDir, TNC_CSP: csp, TNC_ALLOWED_HOSTS: `127.0.0.1:${port}`, RUST_LOG: 'warn' }) });
  try {
    const L = `[${tag}] server`;
    // simulator, served with the CSP
    const csps = [];
    const { ctx, page, errors } = await (async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
      await ctx.addInitScript(() => { try { sessionStorage.setItem('tnc426.boot', '1'); } catch (e) {} });
      const page = await ctx.newPage(); const errors = [];
      page.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text())) csps.push(m.text()); });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      return { ctx, page, errors };
    })();
    const res = await page.goto(base + '/sim/');
    ok(res.headers()['content-security-policy'] === csp, `${L}: /sim/ carries the desktop CSP`);
    await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
    ok(await page.evaluate(() => !!window.TNC_BACKEND), `${L}: simulator sees the server (bridge)`);
    const nonFont = csps.filter((c) => !/fonts\.(googleapis|gstatic)/.test(c));
    ok(nonFont.length === 0, `${L}: simulator runs under the CSP (fonts aside)`, nonFont.slice(0, 2).join(' | '));
    // the AI view with a server: one two-option control, new program or change the one that is open
    if (await page.locator('#setup:not([hidden])').count()) await page.evaluate(() => document.getElementById('setup-skip').click());
    await page.evaluate(() => { document.getElementById('b-new').click(); document.getElementById('new-t-ai').click(); });
    await page.waitForSelector('#aigen-mode', { state: 'visible', timeout: 10000 }).catch(() => {});
    const modes = () => page.evaluate(() => [...document.querySelectorAll('#aigen-mode button')].map((b) => b.textContent + ':' + b.getAttribute('aria-pressed')).join('|'));
    ok(await modes() === 'Nytt:true|Ändra aktuellt:false', `${L}: AI: new program or change the current one`, await modes());
    const open = await page.evaluate(() => TNC_UI.program.name);
    await page.evaluate(() => document.getElementById('aigen-mode-change').click());
    ok(await modes() === 'Nytt:false|Ändra aktuellt:true' && (await page.textContent('#aigen-promptl')) === `Vad ska ändras i ${open}?` && (await page.textContent('#aigen-go')) === 'GENERERA' && (await page.textContent('#aigen-disclosure')).includes(`hela programmet ${open}`),
      `${L}: "Change current" keeps the modify flow reachable (it names the open program and says the whole program is sent)`, await page.textContent('#aigen-promptl'));
    await page.evaluate(() => document.getElementById('aigen-mode-new').click());
    ok(await modes() === 'Nytt:true|Ändra aktuellt:false' && (await page.textContent('#aigen-promptl')) === 'Beskriv detaljen', `${L}: back to a new program`);
    await page.keyboard.press('Escape');
    ok(errors.length === 0, `${L}: simulator page errors`, errors.slice(0, 2).join(' | '));
    // fetch() will not send a custom Host header; a raw request does (this is what a DNS-rebinding page looks like)
    const status = await new Promise((res) => { const r = http.request({ host: '127.0.0.1', port, path: '/api/health', headers: { Host: `evil.example:${port}` } }, (x) => { x.resume(); res(x.statusCode); }); r.on('error', () => res(0)); r.end(); });
    ok(status === 421, `${L}: foreign Host header refused (421)`, status);
    await ctx.close();
    if (!existsSync(web)) { skipped(`${L}: web app`, 'web/dist not built (cd web && npm run build)'); return; }
    /* a web build older than the web app's sources tests an old product: on 12-21 a web/dist from 10-18 (before /work
       existed) made "/ opens the machine" fail. Say so plainly instead of testing it. CI always builds it fresh. */
    const stale = await (async () => {
      const { readdirSync, statSync } = await import('node:fs');
      const newest = (p) => { const s = statSync(p); return s.isDirectory() ? Math.max(0, ...readdirSync(p).map((n) => newest(join(p, n)))) : s.mtimeMs; };
      const srcRoot = join(webDir, '..');   // web/dist → web/ (TNC_WEB_DIST elsewhere: compared with this checkout's web/)
      const src = existsSync(join(srcRoot, 'src')) ? srcRoot : join(ROOT, 'web');
      const srcAt = Math.max(newest(join(src, 'src')), ...['index.html', 'vite.config.ts', 'package.json'].map((f) => existsSync(join(src, f)) ? statSync(join(src, f)).mtimeMs : 0));
      const builtAt = statSync(web).mtimeMs;
      return srcAt > builtAt ? `built ${new Date(builtAt).toISOString().slice(0, 16)}, sources changed ${new Date(srcAt).toISOString().slice(0, 16)}` : '';
    })();
    if (stale) { ok(false, `${L}: web app build is current (cd web && npm run build)`, `${webDir}: ${stale}`); return; }
    // web app on a phone: sign up the first account, every page fits, the simulator page shows the iframe
    const c2 = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: browser.browserType() === chromium || undefined });
    const p2 = await c2.newPage(); const e2 = [];
    p2.on('pageerror', (e) => e2.push(e.message));
    p2.on('console', (m) => { if (/Refused to/.test(m.text()) && !/fonts/.test(m.text())) e2.push(m.text()); });
    await p2.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    /* each part records its own crash as a FAIL and lets the next part run (one missing element must not end the
       browser's run, as a 30 s locator timeout did on 12-21) */
    const part = async (what, fn) => { try { await fn(); } catch (e) { ok(false, `${L}: ${what} crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
    await part('web / → /work → sign-up', async () => {
    await p2.goto(base + '/');
    // Business opens straight into the machine; the first-account form is one menu away (☰ → Sign in → /library)
    await p2.waitForSelector('.work-menu-toggle', { timeout: 15000 }).catch(() => {});
    ok(new URL(p2.url()).pathname === '/work' && await p2.locator('.work iframe').count() === 1, `${L}: web / opens the machine at /work`, p2.url());
    if (!await p2.locator('.work-menu-toggle').count()) { ok(false, `${L}: the machine page has its menu button`, p2.url()); return; }
    const wm = await box(p2, '.work-menu-toggle');
    ok(wm && wm.height >= 44 && wm.width >= 44, `${L}: the machine page's menu button ≥ 44 px`, JSON.stringify(wm));
    await p2.click('.work-menu-toggle', { timeout: 10000 });
    await p2.click('#work-menu a[href="/library"]', { timeout: 10000 });
    await p2.waitForSelector('input[type=email]', { timeout: 10000 }).catch(() => {});
    ok(new URL(p2.url()).pathname === '/library' && await p2.locator('input[type=email]').count() === 1 && await p2.locator('input[type=password]').count() === 1, `${L}: sign-up is reachable from the machine: menu → Sign in → the form at /library`, p2.url());
    await p2.fill('input[type=email]', 'op@shop.test', { timeout: 10000 });
    const name = p2.locator('input[autocomplete=name], input[name=name]');
    if (await name.count()) await name.first().fill('Operator');
    await p2.fill('input[type=password]', 'correct horse', { timeout: 10000 });
    await p2.click('button[type=submit]', { timeout: 10000 });
    await p2.waitForSelector('.topbar', { timeout: 10000 });
    ok(new URL(p2.url()).pathname === '/library', `${L}: after sign-up the library opens (/library)`, p2.url());
    });
    await part('web pages at 360 px', async () => {
    let nav = 0;
    for (const path of ['/library', '/tools', '/account', '/work']) {
      await p2.goto(base + path); await p2.waitForTimeout(400);
      const o = await overflow(p2);
      ok(o.sw <= o.cw, `${L}: web ${path} has no horizontal overflow at 360 px`, `${o.sw} > ${o.cw}`);
      await p2.screenshot({ path: join(SHOTS, `${tag}-web-360${path.replace(/\//g, '_') || '_'}.png`) });
      if (path === '/account') { await p2.waitForSelector('.nav-toggle', { timeout: 10000 }).catch(() => {}); } if (path === '/account') nav = await p2.evaluate(() => { const b = document.querySelector('.nav-toggle'); return b ? b.getBoundingClientRect().height : 0; });
    }
    ok(nav >= 44, `${L}: web menu button ≥ 44 px`, nav);
    await p2.goto(base + '/simulator'); await p2.waitForSelector('.work iframe', { timeout: 10000 }).catch(() => {});
    ok(new URL(p2.url()).pathname === '/work', `${L}: the old /simulator address leads to the machine (/work)`, p2.url());
    const fr = await box(p2, '.work iframe');
    ok(fr && fr.height >= 400, `${L}: simulator iframe fills the phone`, JSON.stringify(fr));
    // every soft-key row of the simulator inside /work is fully on screen (page viewport and iframe)
    let sf = null;   // the iframe starts at about:blank: wait until it is on the simulator page
    for (let i = 0; i < 150 && !sf; i++) { sf = p2.frames().find((f) => /\/sim\//.test(f.url())) || null; if (!sf) await p2.waitForTimeout(100); }
    // the first visit shows the setup in place of the soft keys: skipped, as an operator does
    if (sf) { await sf.waitForSelector('#setup:not([hidden])', { timeout: 5000 }).catch(() => {}); await sf.evaluate(() => { if (!document.getElementById('setup').hidden) document.getElementById('setup-skip').click(); }); }
    if (sf) await sf.waitForFunction(() => [...document.querySelectorAll('.sk:not([hidden])')].some((e) => e.offsetParent !== null), null, { timeout: 15000 }).catch(() => {});
    // retake the shot now that the simulator has loaded (the loop above shoots 400 ms after navigation)
    await p2.screenshot({ path: join(SHOTS, `${tag}-web-360_work.png`) });
    const keys = sf ? await sf.evaluate(() => [...document.querySelectorAll('.sk:not([hidden])')].filter((e) => e.offsetParent !== null).map((e) => {
      const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 12), top: r.top, bottom: r.bottom, ih: innerHeight }; })) : [];
    ok(keys.length > 0, `${L}: web /work shows the simulator's soft keys`, sf ? 'no visible soft key' : 'simulator frame not found');
    const cutKeys = keys.filter((k) => k.top < 0 || k.bottom > k.ih + 0.5 || (fr ? fr.y : 0) + k.bottom > 740 + 0.5).map((k) => k.t + '@' + Math.round(k.bottom));
    ok(keys.length > 0 && cutKeys.length === 0, `${L}: web /work at 360×740 shows every soft-key row in full`, cutKeys.slice(0, 6).join(', '));
    });
    ok(e2.length === 0, `${L}: web app errors`, e2.slice(0, 2).join(' | '));
    await c2.close();
  } catch (e) { ok(false, `[${tag}] server crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  finally { await stop(); }
}

/* ---------- shared by the profile / file / AI sections (ported from the old .tools/qa/qa.mjs) ---------- */
const FX = join(dirname(fileURLToPath(import.meta.url)), 'fx');
const DL = 'TNC-SIMULATOR_';             // no folder handle in a test browser → downloads are named TNC-SIMULATOR_<KIND>_<name>
const NAME = 'QA Tester';
const S = (p) => p.evaluate(() => { const s = TNC_UI.state; return { pgm: s.pgm, text: s.text, names: Object.keys(s.pgms[s.machine]), tools: s.tools[s.machine] || [],
  errors: s.res.errors.map((e) => e.msg), editing: s.editing, mode: s.mode, tt: !!s.tt, mgt: !!s.mgt }; });
const ready = (p) => p.waitForFunction(() => window.TNC_UI && TNC_UI.state.res, null, { timeout: 30000 });
/* The profile is written 300 ms after an edit, and the write is asynchronous: on a slow machine (CI, software GL) a fixed
   pause can end before it. So the reload waits until the stored profile holds the program text on screen. */
const saved = (p) => p.waitForFunction(() => { try {
  const s = TNC_UI.state, j = JSON.parse(localStorage.getItem('tnc.profile.v2') || 'null');
  if (!j) return true;                                             // no profile yet: nothing is being saved
  const m = (j.machines || {})[s.machine], t = m && m.pgms ? m.pgms[s.pgm] : undefined;
  return t === undefined || t === s.text;
} catch { return true; } }, null, { timeout: 15000 }).catch(() => {});
async function reload(p) { await p.waitForTimeout(700); await saved(p); await p.reload(); await ready(p); await p.waitForTimeout(500); }
/* The wait covers fn() too, and fn() is a Playwright click that first waits for the button to hold still for two frames.
   On the CI runner (software GL, 1440×900) a frame takes long: the logs of run 50747820356 show one click taking 6–7 s,
   and the profile export (click Profile, wait, click Export, build the zip) taking 8.8 s in all on a green run; on the red
   attempt the old 8 s wait for the export ran out. 30 s = Playwright's own action timeout, so a download is not given less time than a click. */
async function dl(p, dir, fn, timeout = 30000) { const [d] = await Promise.all([p.waitForEvent('download', { timeout }), fn()]); const f = join(dir, d.suggestedFilename()); await d.saveAs(f); return f; }
async function upload(p, files) {
  const fcP = p.waitForEvent('filechooser', { timeout: 8000 });
  await p.keyboard.press('Control+o');
  const fc = await fcP.catch(async (e) => { throw new Error('no file chooser on Ctrl+O; open: ' + await p.evaluate(() => [...document.querySelectorAll('.modal:not([hidden]),[role=dialog]:not([hidden])')].map((m) => m.id || m.className).join(',') + ' focus=' + (document.activeElement && (document.activeElement.id || document.activeElement.tagName)))); });
  await fc.setFiles(files); await p.waitForTimeout(700);
}
/* wait until the page state matches (slow CI boxes load files later than a fixed sleep), then let the check report */
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 10000 }).catch(() => {});
const hasPgms = (p, names) => until(p, (n) => { const s = TNC_UI.state; return n.every((x) => x in s.pgms[s.machine]); }, names);
/* the one New dialog: which = 'scratch' (Manual) | 'ai' */
async function newDialog(p, which) { await p.click('#b-new'); await p.click(which === 'scratch' ? '#new-t-scratch' : '#new-t-ai'); }
/* zip entry names, read with the page's own JSZip (inlined by build.py): no unzip binary, no extra package */
const zipNames = (p, file) => p.evaluate(async (b64) => Object.keys((await JSZip.loadAsync(b64, { base64: true })).files), readFileSync(file).toString('base64'));
const fileName = (f) => f.split(/[\\/]/).pop();
/* TNC_UI_CPU=<n> (Chromium): the page runs n× slower, as on a small CI runner, so its timing faults show up on a fast PC */
async function slowCpu(p, tag) {
  const n = Number(process.env.TNC_UI_CPU || 0);
  if (!(n > 1) || tag !== 'chromium') return;
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: n });
}
/* what is in front after a reload, and why: names the open card or dialog and the stored first-run flag, so a red check
   on CI says which of them it was (CI run 50747820356 failed here twice without saying) */
const shownAfterReload = (p) => p.evaluate(() => {
  const st = (() => { try { return JSON.parse(localStorage.getItem('tnc.settings.v1') || 'null'); } catch { return 'unreadable'; } })();
  return JSON.stringify({ setupCard: !document.getElementById('setup').hidden, profDialog: !document.getElementById('m-prof').hidden,
    modal: [...document.querySelectorAll('.modal:not([hidden])')].map((m) => m.id).join(','), storedSetup: st && st.setup,
    storedKeys: Object.keys(localStorage).join(','), lang: document.documentElement.lang, focus: document.activeElement && (document.activeElement.id || document.activeElement.tagName) });
}).catch((e) => 'state unreadable: ' + e.message);
/* a section that throws records one failure and lets the rest run */
async function step(p, name, fn) { try { await fn(); } catch (e) { ok(false, `${name} threw`, String(e.message || e).split('\n')[0]); await p.keyboard.press('Escape').catch(() => {}); } }

/* profile, programs, save / export, uploads, tool table, single block, import, new profile: one page at desktop size, sections
   build on each other like an operator's session (qa.mjs 1–5, 7–10) */
async function ioFlows(browser, tag) {
  const L = `[${tag}] io`;
  const out = mkdtempSync(join(tmpdir(), 'tnc-ui-dl-'));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('tnc.lang', 'en'); } catch {} });   // the older language key: migrated on the first visit
  const p = await ctx.newPage();
  await slowCpu(p, tag);
  p.on('filechooser', () => {});      // interception on before the first Ctrl+O
  const errs = [], external = [], dialogs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  p.on('request', (r) => { const u = r.url(); if (!/^(file:|data:|blob:)/.test(u)) external.push(u); });
  p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  try {
    await p.goto(SIM_URL); await ready(p); await p.waitForTimeout(800);
    const prof = () => p.locator('#m-prof');

    /* 1 profile: the first visit opens the workspace with the optional setup card (no splash, no forced name prompt);
       the Profile control asks for the name; it is stored in IndexedDB and survives a reload */
    await step(p, `${L} 1 profile`, async () => {
      ok(await p.locator('#setup').isVisible() && !(await prof().isVisible()), `${L} 1: first visit shows the setup card over the open workspace, no name prompt`);
      ok(await p.evaluate(() => TNC_I18N.lang === 'en' && localStorage.getItem('tnc.lang') === 'en' && JSON.parse(localStorage.getItem('tnc.settings.v1')).lang === 'en'), `${L} 1: the older language key is migrated and kept`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      ok(!(await p.locator('#setup').isVisible()), `${L} 1: Esc skips the setup`);
      await p.click('#b-prof'); await p.waitForTimeout(300);
      ok(await prof().isVisible() && (await prof().textContent()).includes("What's your name"), `${L} 1: the Profile control opens the profile dialog, which asks for a name`);
      await p.focus('#prof-name');
      ok(await p.evaluate(() => document.activeElement && document.activeElement.id) === 'prof-name', `${L} 1: name field focused`);
      await p.keyboard.type(NAME); await p.keyboard.press('Enter');
      ok((await p.textContent('#b-prof')) === NAME, `${L} 1: header button shows the name`, await p.textContent('#b-prof'));
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
      ok(!(await prof().isVisible()), `${L} 1: Esc closes the profile dialog`);
      ok(/autosaved/.test(await p.getAttribute('#b-prof', 'data-tip') || ''), `${L} 1: header chip says autosaved (its tooltip)`, await p.getAttribute('#b-prof', 'data-tip'));
      await reload(p);
      ok((await p.textContent('#b-prof')) === NAME, `${L} 1: name persists after reload`);
      ok(!(await prof().isVisible()) && !(await p.locator('#setup').isVisible()), `${L} 1: no setup card or name prompt after reload`, await shownAfterReload(p));
      await openInspector(p);
      ok(await p.evaluate((n) => new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => { const t = q.result.transaction('keyval').objectStore('keyval').get('tnc.profile.v2');
        t.onsuccess = () => r(!!(t.result && t.result.name === n)); t.onerror = () => r(false); }; q.onerror = () => r(false); }), NAME), `${L} 1: profile stored in IndexedDB (keyval-store / tnc.profile.v2)`);
      const modes = await p.$$eval('#modes .mode', (bs) => bs.map((b) => b.querySelector('b').textContent + ' ' + b.querySelector('.lg').textContent));
      ok(modes.join('|') === '1 PRG EDIT|2 TEST|3 SINGLE-BLOCK|4 FULL-RUN', `${L} 1: header modes`, modes.join(' | '));
      const bad = [];
      for (const [k, m] of [['1', 'edit'], ['3', 'single'], ['4', 'full'], ['2', 'test']]) { await p.keyboard.press(k); await p.waitForTimeout(80); if ((await S(p)).mode !== m) bad.push(k + '→' + m); }
      ok(!bad.length && await p.getAttribute('#modes [data-m=test]', 'aria-checked') === 'true', `${L} 1: keys 1–4 switch modes, aria-checked follows`, bad.join());
      const tabs = await p.$$eval('#stabs [data-tab]', (bs) => bs.map((b) => b.textContent));
      ok(tabs[2] === NAME + "'s programs", `${L} 1: programs tab carries the profile name`, tabs.join(' | '));
    });

    /* 2 create + edit: undo / redo, I inserts, E edits, autosave */
    await step(p, `${L} 2 edit`, async () => {
      await newDialog(p, 'scratch');
      await p.fill('#ns-name', 'qa part'); await p.click('#ns-go'); await p.waitForTimeout(300);
      let s = await S(p);
      ok(s.pgm === 'QA_PART.H' && s.editing && s.mode === 'edit', `${L} 2: New program › Manual creates QA_PART.H in PRG EDIT with the block line open`, JSON.stringify({ pgm: s.pgm, ed: s.editing, mode: s.mode }));
      ok(s.text.split('\n').filter((l) => l.trim()).join('|') === 'BEGIN PGM QA_PART MM|END PGM QA_PART MM', `${L} 2: new program = BEGIN / END only`, JSON.stringify(s.text));
      const before = s.text;
      await p.fill('#dlg-in', 'L X+10 Y+20 R0 FMAX'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      s = await S(p); ok(s.text.split('\n')[1] === 'L X+10 Y+20 R0 FMAX' && s.text.split('\n').length === 3 && !s.editing, `${L} 2: typed block stored with Enter`, JSON.stringify(s.text));
      await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
      ok((await S(p)).text === before, `${L} 2: Ctrl+Z undoes the edit`);
      await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(200);
      ok((await S(p)).text.includes('L X+10 Y+20 R0 FMAX'), `${L} 2: Ctrl+Shift+Z redoes`);
      await p.keyboard.press('i'); await p.waitForTimeout(150);
      ok((await S(p)).editing, `${L} 2: I inserts a line and opens the block line`);
      await p.keyboard.type('L X+30 Y+30 R0 FMAX'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
      ok((await S(p)).text.split('\n')[2] === 'L X+30 Y+30 R0 FMAX', `${L} 2: I / type / Enter adds the next block`);
      await p.keyboard.press('ArrowUp'); await p.keyboard.press('e'); await p.waitForTimeout(100);
      await p.fill('#dlg-in', 'L X+15 Y+20 R0 FMAX'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      ok((await S(p)).text.split('\n')[1] === 'L X+15 Y+20 R0 FMAX', `${L} 2: E edits an existing block (X+10 → X+15)`);
      await reload(p);
      s = await S(p); ok(s.pgm === 'QA_PART.H' && s.text.includes('L X+30 Y+30 R0 FMAX') && s.text.includes('L X+15 Y+20'), `${L} 2: program and edits survive a reload (autosave)`);
    });

    /* 3 save / download / export */
    let profileZip = null;
    await step(p, `${L} 3 save`, async () => {
      const f = await dl(p, out, () => p.keyboard.press('Control+s'));
      const t = readFileSync(f, 'utf8');
      ok(fileName(f) === DL + 'USER-GEN_QA_PART.H', `${L} 3: Ctrl+S downloads ${DL}USER-GEN_QA_PART.H`, fileName(f));
      ok(/^0 BEGIN PGM QA_PART MM\r\n1 L X\+15/.test(t) && /\r\n\d+ END PGM QA_PART MM\r\n$/.test(t) && !/[^\r]\n/.test(t), `${L} 3: numbered TNC listing with CRLF`, JSON.stringify(t.slice(0, 60)));
      const f2 = await dl(p, out, () => p.click('#b-save'));
      ok(fileName(f2) === DL + 'USER-GEN_QA_PART.H', `${L} 3: the Save .H button downloads too`, fileName(f2));
      await p.click('#b-prof'); await p.waitForTimeout(200);
      profileZip = await dl(p, out, () => p.click('#prof-export'));
      const ls = await zipNames(p, profileZip);
      ok(fileName(profileZip).startsWith(DL + 'SETTINGS_TNC_PROFILE_') && ls.includes('profile.json') && ls.some((n) => /^programs\/TNC426\/QA_PART\.H$/.test(n)),
        `${L} 3: profile export holds profile.json + programs/TNC426/QA_PART.H`, fileName(profileZip) + ': ' + ls.join(','));
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.click('#stabs [data-tab=progs]'); await p.evaluate(() => { document.getElementById('pj-box').open = true; }); await p.waitForTimeout(100);
      await p.fill('#proj-name', 'QA PROJ'); await p.press('#proj-name', 'Enter');
      await p.click('#b-proj-add');
      const pz = await dl(p, out, () => p.click('#proj [data-zip]'));
      const pls = await zipNames(p, pz);
      ok(pls.some((n) => /QA_PART\.H$/.test(n)) && pls.some((n) => /README\.txt$/.test(n)), `${L} 3: project zip holds QA_PART.H + README.txt`, fileName(pz) + ': ' + pls.join(','));
    });

    /* 4 uploads */
    await step(p, `${L} 4 upload`, async () => {
      await upload(p, [join(FX, 'PLAIN1.H'), join(FX, 'UMLAUT.H')]);
      await hasPgms(p, ['PLAIN1.H', 'UMLAUT.H']); await until(p, () => TNC_UI.state.pgm === 'UMLAUT.H' && TNC_UI.state.res);
      let s = await S(p); ok(s.names.includes('PLAIN1.H') && s.names.includes('UMLAUT.H'), `${L} 4: Ctrl+O loads two .H files`);
      const um = await p.evaluate(() => TNC_UI.state.pgms[TNC_UI.state.machine]['UMLAUT.H'] || '');
      ok(um.includes('Fräsen für Größe') && !um.includes('�'), `${L} 4: Windows-1252 comment decoded`, um.split('\n').find((l) => l.includes(';')));
      ok(!um.includes('\r'), `${L} 4: CRLF line ends normalised`);
      ok(s.pgm === 'UMLAUT.H' && !s.errors.length, `${L} 4: numbered CRLF listing loads without errors`, s.errors.join('|'));
      await upload(p, join(FX, 'lower.h'));
      s = await S(p); ok(s.names.includes('LOWER.H') && s.pgm === 'LOWER.H' && !s.errors.length, `${L} 4: lower.h loads as LOWER.H`, s.pgm);
      const b64 = readFileSync(join(FX, 'DROPME.H')).toString('base64');
      await p.evaluate(async (b64) => { const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'DROPME.H'));
        const el = document.querySelector('.col-pgm'); el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
        el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, b64);
      await p.waitForTimeout(500);
      ok((await S(p)).names.includes('DROPME.H'), `${L} 4: drag-drop on the program column loads DROPME.H`);
      // three .H in one zip, built with the page's JSZip (no binary fixture in git)
      const zb64 = await p.evaluate(async () => { const z = new JSZip();
        for (const n of ['ZIPA', 'ZIPB', 'ZIPC']) z.file(n + '.H', `BEGIN PGM ${n} MM
BLK FORM 0.1 Z X+0 Y+0 Z-20
BLK FORM 0.2 X+100 Y+80 Z+0
TOOL CALL 4 Z S3000
L Z+50 R0 FMAX M3
L X+10 Y+10 R0 FMAX
L Z+100 R0 FMAX M5
END PGM ${n} MM
`);
        return z.generateAsync({ type: 'base64' }); });
      writeFileSync(join(out, 'multi.zip'), Buffer.from(zb64, 'base64'));
      await upload(p, join(out, 'multi.zip'));
      await hasPgms(p, ['ZIPA.H', 'ZIPB.H', 'ZIPC.H']);
      s = await S(p); ok(['ZIPA.H', 'ZIPB.H', 'ZIPC.H'].every((n) => s.names.includes(n)), `${L} 4: a zip of three .H loads all three`);
      await upload(p, join(FX, 'PLAIN1.H'));
      s = await S(p); ok(s.names.includes('PLAIN1_2.H') && s.names.includes('PLAIN1.H'), `${L} 4: the same name again → PLAIN1_2.H (no overwrite)`);
      await upload(p, join(FX, 'TOOL.T'));
      s = await S(p); const t42 = s.tools.find((t) => t.t === 42);
      ok(t42 && t42.r === 6.25 && t42.l === 75.5 && t42.name === 'QA_MILL_42' && s.tools.some((t) => t.t === 43), `${L} 4: TOOL.T merged into the tool table (T42 L75.5 R6.25, T43)`, JSON.stringify(t42));
    });

    /* 5 tool table */
    await step(p, `${L} 5 tools`, async () => {
      await upload(p, join(FX, 'T27.H'));
      let s = await S(p); const a27 = s.tools.find((t) => t.t === 27);
      ok(s.pgm === 'T27.H' && !s.errors.length && a27 && a27.r === 7 && a27.l === 0, `${L} 5: T27.H auto-adds T27 R7 (from ;T27 D=+14) with L=0, no error`, JSON.stringify(a27));
      await p.keyboard.press('t'); await p.waitForTimeout(300);
      s = await S(p); ok(s.tt && (await p.textContent('#mgt')).includes('TOOL LIST') && (await p.textContent('#pgm-path')).includes('TOOL.T'), `${L} 5: T opens the TOOL LIST`);
      ok(await p.inputValue('#tt-ht') === 'ISO50' && (await p.textContent('#tt-ht option[value=ISO50]')).includes('A = 100'), `${L} 5: holder defaults to ISO 50, A = 100 mm`);
      ok(await p.inputValue('#mgt tr[data-t="42"] input[data-k=r]') === '6.250' && await p.inputValue('#mgt tr[data-t="27"] input[data-k=l]') === '0.000', `${L} 5: list shows T42 R6.250 and T27 L0.000`);
      const segR = () => p.evaluate(() => { const g = TNC_UI.state.segs.find((x) => x.toolR != null); return g && g.toolR; });
      const r0 = await segR();
      const inp = p.locator('#mgt tr[data-t="27"] input[data-k=r]');
      await inp.fill('9.5'); await inp.press('Enter'); await p.waitForTimeout(300);
      s = await S(p); const r1 = await segR();
      ok((s.tools.find((t) => t.t === 27) || {}).r === 9.5 && r1 === 9.5 && r0 !== r1, `${L} 5: editing the radius recompiles the program`, `toolR ${r0} → ${r1}`);
      await p.fill('#mgt [data-tt=new]', '88'); await p.click('#mgt [data-tt=add]'); await p.waitForTimeout(200);
      ok((await S(p)).tools.some((t) => t.t === 88) && await p.locator('#mgt tr[data-t="88"]').count() === 1, `${L} 5: add tool T88`);
      await p.click('#mgt [data-del="88"]'); await p.waitForTimeout(200);
      ok(!(await S(p)).tools.some((t) => t.t === 88), `${L} 5: remove T88`);
      const tf = await dl(p, out, () => p.click('#mgt [data-tt=export]'));
      const tt = readFileSync(tf, 'utf8');
      ok(fileName(tf) === DL + 'TOOL-TABLES_TOOL_TNC426.T' && /^27\s+\S+\s+\+?0(\.0+)?\s+\+9\.5/m.test(tt), `${L} 5: export TOOL.T: name and T27 R+9.5`, fileName(tf));
      await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      ok(!(await S(p)).tt, `${L} 5: Esc closes the TOOL LIST`, await shownAfterReload(p));   // an open setup card takes Esc first (ui.js keydown)
      await p.keyboard.press('1'); await p.keyboard.press('Home'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowDown');
      await p.keyboard.press('i'); await p.keyboard.type('TOOL CALL 77 Z S1000'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      s = await S(p); ok(s.errors.some((e) => /TOOL 77 NOT DEFINED/.test(e)), `${L} 5: hand-typed TOOL CALL 77 → TOOL 77 NOT DEFINED`, s.errors.join('|'));
      await p.keyboard.press('t'); await p.waitForTimeout(200); await p.click('#mgt [data-tt=missing]'); await p.waitForTimeout(300);
      s = await S(p); ok(s.tools.some((t) => t.t === 77) && !s.errors.length, `${L} 5: "Add tools this program calls" adds T77, the error goes`, s.errors.join('|'));
      await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await p.keyboard.press('2'); await p.waitForTimeout(200);
      await reload(p);
      s = await S(p); ok((s.tools.find((t) => t.t === 27) || {}).r === 9.5 && (s.tools.find((t) => t.t === 42) || {}).r === 6.25, `${L} 5: tool table survives a reload`);
    });

    /* 7 single block on HOLES.H (synthetic: rigid tapping below the blank, LP … M99 in a label repeated 10×):
       one NC START = one NC block in execution order, one hole per LP … M99 */
    await step(p, `${L} 7 single`, async () => {
      await upload(p, join(FX, 'HOLES.H'));
      let s = await S(p); const t50 = s.tools.find((t) => t.t === 50);
      ok(s.pgm === 'HOLES.H' && !s.errors.length && t50 && t50.l === 0, `${L} 7: HOLES.H loads without errors, T50 auto-added with L=0`, JSON.stringify(t50) + ' ' + s.errors.join('|'));
      const info = await p.evaluate(() => { const s = TNC_UI.state, E = s.res.exec, bl = s.res.blocks;
        const lp = bl.findIndex((b) => /^LP\b.*M99/.test(b.raw)), cc = bl.findIndex((b) => /^CYCL CALL/.test(b.raw));
        return { E, lp, cc, nb: bl.length, ev: s.events.map((e) => e.sev + ':' + (e.code || '')) }; });
      ok(info.ev.includes('info:THROUGH_CUT') && !info.ev.some((e) => e.startsWith('crash')), `${L} 7: depth below the blank = THROUGH_CUT note, no crash`, info.ev.join(','));
      const nLP = info.E.filter((i) => i === info.lp).length;
      ok(nLP === 11, `${L} 7: execution order runs the LP … M99 block 11× (label once + REP 10)`, nLP);
      await p.keyboard.press('3'); await p.keyboard.press('r'); await p.waitForTimeout(150);
      ok((await S(p)).mode === 'single', `${L} 7: key 3 → SINGLE-BLOCK`);
      const snap = () => p.evaluate(() => { const s = TNC_UI.state, rows = document.getElementById('plist').children;
        const holes = s.segs.filter((g) => g.t1 <= s.t + 1e-9 && g.kind === 'feed' && g.b.z <= -29.9).length;
        return { k: s.k, cur: s.cursor, holes, state: document.getElementById('run-state').textContent, rowCur: !!(rows[s.cursor] && rows[s.cursor].classList.contains('cur')) }; });
      let prev = await snap(); const bad = [];
      ok(prev.k === 0 && prev.cur === info.E[0] && prev.holes === 0, `${L} 7: reset: step 0, cursor on the first executed block`, JSON.stringify(prev));
      let lpPresses = 0, lpOneHole = 0;
      for (let i = 0; i < info.E.length; i++) {
        if (i === 0) await p.click('#sks [data-a=step]'); else await p.keyboard.press('Space');
        const now = await snap(), ran = info.E[prev.k];
        const expCur = now.k < info.E.length ? info.E[now.k] : info.nb - 1;
        const expHoles = (ran === info.lp || ran === info.cc) ? 1 : 0;
        if (now.k !== prev.k + 1) bad.push(`press ${i + 1}: k ${prev.k}→${now.k}`);
        if (now.cur !== expCur) bad.push(`press ${i + 1}: cursor ${now.cur}, expected ${expCur}`);
        if (!now.rowCur) bad.push(`press ${i + 1}: row ${now.cur} not highlighted`);
        if (now.holes - prev.holes !== expHoles) bad.push(`press ${i + 1} (block ${ran}): ${now.holes - prev.holes} holes, expected ${expHoles}`);
        if (/CRASH/.test(now.state)) bad.push(`press ${i + 1}: ${now.state}`);
        if (ran === info.lp) { lpPresses++; if (now.holes - prev.holes === 1) lpOneHole++; }
        prev = now; if (bad.length > 8) break;
      }
      ok(!bad.length, `${L} 7: ${info.E.length} NC START presses: each advances one execution step, cursor and highlight follow`, bad.slice(0, 6).join('; '));
      ok(lpPresses === 11 && lpOneHole === 11, `${L} 7: every LP … M99 press taps exactly one hole`, `${lpOneHole}/${lpPresses}`);
      ok(prev.holes === 12 && /PROGRAM END/.test(prev.state), `${L} 7: end: 12 holes (CYCL CALL + 11), PROGRAM END`, `${prev.holes} "${prev.state}"`);
      await p.keyboard.press('Space'); const after = await snap();
      ok(after.k === prev.k && /PROGRAM END/.test(after.state), `${L} 7: NC START after the end does nothing`);
      await p.keyboard.press('4'); await p.keyboard.press('r'); await p.keyboard.press('9'); await p.keyboard.press('Space');
      await p.waitForFunction(() => /PROGRAM END/.test(document.getElementById('run-state').textContent), null, { timeout: 10000 }).catch(() => {});
      ok(/PROGRAM END/.test(await p.textContent('#run-state')), `${L} 7: FULL-RUN at MAX runs to the end`, await p.textContent('#run-state'));
      await p.keyboard.press('5'); await p.keyboard.press('2');
    });

    /* 8 import the profile exported in 3: Merge keeps what came later, Replace restores the export */
    await step(p, `${L} 8 import`, async () => {
      if (!profileZip) throw new Error('no profile export from section 3');
      let nav = p.waitForEvent('load', { timeout: 8000 }).catch(() => null);
      await upload(p, profileZip);
      await p.locator('#imp-merge').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
      ok(await prof().isVisible() && await p.locator('#imp-merge').count() === 1 && await p.locator('#imp-replace').count() === 1, `${L} 8: a profile zip offers Merge / Replace`);
      await p.click('#imp-merge'); await nav; await ready(p); await p.waitForTimeout(600);
      let s = await S(p);
      ok(s.names.includes('HOLES.H') && s.names.includes('T27.H') && s.names.includes('QA_PART.H') && (await p.textContent('#b-prof')) === NAME, `${L} 8: Merge reloads, keeps mine (HOLES, T27) + the imported`, s.names.join(','));
      nav = p.waitForEvent('load', { timeout: 8000 }).catch(() => null);
      await upload(p, profileZip);
      await p.click('#imp-replace'); await nav; await ready(p); await p.waitForTimeout(600);
      s = await S(p);
      ok(!s.names.includes('HOLES.H') && s.names.includes('QA_PART.H') && !s.names.includes('ZIPA.H') && !s.tools.some((t) => t.t === 42) && dialogs.some((d) => /Replace your whole profile/.test(d)),
        `${L} 8: Replace asks, reloads, profile = the export (no HOLES / ZIPA / T42)`, s.names.join(','));
    });

    /* 9 new profile */
    await step(p, `${L} 9 new profile`, async () => {
      await p.click('#b-prof'); await p.waitForTimeout(200);
      const nav = p.waitForEvent('load', { timeout: 8000 }).catch(() => null);
      await p.click('#prof-new'); await nav; await ready(p); await p.waitForTimeout(600);
      const s = await S(p);
      ok(dialogs.some((d) => /Start a new, empty profile/.test(d)), `${L} 9: asks before wiping`);
      ok(!s.names.includes('QA_PART.H') && !s.tools.length && (await p.textContent('#b-prof')) !== NAME, `${L} 9: programs, tools and name are gone`);
      ok(await prof().isVisible(), `${L} 9: the profile dialog asks for a name again`);
    });

    /* 10 */
    ok(!errs.length, `${L} 10: no page or console errors`, errs.slice(0, 4).join(' | '));
    const ext = external.filter((u) => !/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//.test(u));
    ok(!ext.length, `${L} 10: no network requests besides Google Fonts (none to OpenRouter)`, [...new Set(ext)].slice(0, 4).join(', '));
  } finally { await ctx.close(); rmSync(out, { recursive: true, force: true }); }
}


/* ---------- regressions (spec-driven): checks that wait for app fixes are named after the defect ---------- */
/* a test-side probe, no app hook: a TNC_UI plugin (the documented plugin bus) remembers the tool group */
const PROBE = () => { window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || []; window.TNC_UI_PLUGINS.push((ui) => { ui.on('tool', (e) => { window.__qaTool = e.group; }); }); };
/* NDC extent of the blank (BLK FORM box) and the drawn tool (the cutter, and the holder when it is shown) in the current camera; inside = within ±1 */
const framing = (p) => p.evaluate(() => {
  const ui = TNC_UI, T = ui.THREE, st = ui.state.res.stock, cam = ui.camera;
  ui.scene.updateMatrixWorld(true); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const ext = (b) => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9, behind = false;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const v = new T.Vector3(x, y, z).project(cam); if (v.z > 1 || v.z < -1) behind = true;
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const r = (n) => Math.round(n * 100) / 100;
    return { inside: !behind && x0 >= -1 && x1 <= 1 && y0 >= -1 && y1 <= 1, ndc: [r(x0), r(x1), r(y0), r(y1)] }; };
  const blank = ext(new T.Box3(new T.Vector3(st.x0, st.y0, st.z0), new T.Vector3(st.x1, st.y1, st.z1)));
  const drawn = (o, b) => { if (!o.visible) return b; if (o.isMesh || o.isLine) b.union(new T.Box3().setFromObject(o)); else for (const c of o.children) drawn(c, b); return b; };   // a hidden holder is not in the picture
  const tool = window.__qaTool ? ext(drawn(window.__qaTool, new T.Box3())) : { inside: false, ndc: 'tool not seen' };
  return { blank, tool };
});
async function regressionChecks(browser, tag) {
  const vps = VIEWPORTS.some((v) => v.width === 1440 && v.height === 900) ? VIEWPORTS : [...VIEWPORTS, { name: '1440x900', width: 1440, height: 900, mobile: false }];
  for (const vp of vps) {
    const { ctx, page, errors } = await simPage(browser, vp);
    await page.addInitScript(PROBE); await page.reload(); await ready(page);
    await openInspector(page);
    const label = `[${tag}] ${vp.name}`, phone = vp.width <= 900;
    if (phone) await page.click('#mt-gfx');
    await page.waitForTimeout(400);
    let f = await framing(page);
    ok(f.blank.inside && f.tool.inside, `${label}: 3-D default view frames tool and blank fully inside the canvas`, JSON.stringify(f));
    // orbit away, then the 3-D VIEW soft key resets the framing
    await page.evaluate(() => { const c = TNC_UI.camera; c.position.multiplyScalar(0.3); });
    await page.evaluate(() => { const b = [...document.querySelectorAll('.sk[data-a="v3"]')].find((e) => e.offsetParent !== null); if (b) b.click(); else TNC_UI.state.view = '3D'; });
    await page.waitForTimeout(400);
    f = await framing(page);
    ok(f.blank.inside && f.tool.inside, `${label}: 3-D VIEW (reset) frames tool and blank fully inside the canvas`, JSON.stringify(f));
    // the holder shown: the view makes room for it too
    await page.evaluate(() => { TNC_SETTINGS.set('holder', 'show'); TNC_UI.camera.position.multiplyScalar(0.3); const b = [...document.querySelectorAll('.sk[data-a="v3"]')].find((e) => e.offsetParent !== null); if (b) b.click(); });
    await page.waitForTimeout(400); f = await framing(page);
    ok(f.blank.inside && f.tool.inside, `${label}: with the holder shown, 3-D VIEW frames the tool, its holder and the blank`, JSON.stringify(f));
    await page.evaluate(() => { TNC_SETTINGS.set('holder', 'hide'); }); await page.waitForTimeout(300);
    const geo = await page.evaluate(() => {
      const R = (e) => e.getBoundingClientRect(), gl = R(document.getElementById('gl'));
      const shown = (e) => { const r = R(e), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0; };
      const keys = [...document.querySelectorAll('.sk:not([hidden])')].filter(shown).map(R);
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const labels = [...document.querySelectorAll('.tnc-callouts > div')].filter((e) => shown(e) && !/-99999/.test(e.style.transform)).map((e) => ({ t: e.textContent.slice(0, 20), r: R(e) }));
      const outside = labels.filter((l) => l.r.left < gl.left - 0.5 || l.r.right > gl.right + 0.5 || l.r.top < gl.top - 0.5 || l.r.bottom > gl.bottom + 0.5).map((l) => l.t);
      const onKeys = labels.filter((l) => keys.some((k) => hit(l.r, k))).map((l) => l.t);
      const d = R(document.getElementById('dro')), ix = Math.max(0, Math.min(d.right, gl.right) - Math.max(d.left, gl.left)), iy = Math.max(0, Math.min(d.bottom, gl.bottom) - Math.max(d.top, gl.top));
      const hs = document.getElementById('hdr-stat'), hb = hs && hs.querySelector('b');
      return { n: labels.length, outside, onKeys, dro: (ix * iy) / Math.max(1, gl.width * gl.height),
        hdr: hb ? { name: hb.textContent, cut: R(hb).right > R(hs).right + 0.5 || R(hb).left < R(hs).left - 0.5 || !shown(hs) } : null };
    });
    ok(geo.outside.length === 0, `${label}: callout labels fully inside the 3-D view`, geo.outside.join(' | '));
    ok(geo.onKeys.length === 0, `${label}: callout labels clear of the soft keys`, geo.onKeys.join(' | '));
    if (phone) ok(geo.dro <= 0.2, `${label}: coordinate overlay covers ≤ 20 % of the 3-D view`, Math.round(geo.dro * 100) + ' %');
    if (vp.width === 320) ok(geo.hdr && !geo.hdr.cut, `${label}: header shows the full program file name`, JSON.stringify(geo.hdr));
    ok(errors.length === 0, `${label}: no page errors (regression pass)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  /* phone swipe (CONTINUE.md #17): a swipe that starts on the Status run list (#runkv) switches workspace */
  {
    const { ctx, page } = await simPage(browser, { width: 390, height: 844 });
    const L = `[${tag}] phone`;
    await page.click('#mt-side'); await page.waitForTimeout(150);
    const pt = await page.evaluate(() => { const kv = document.getElementById('runkv'); kv.scrollIntoView({ block: 'center' });
      const r = kv.getBoundingClientRect(), y = Math.round(r.top + Math.min(r.height / 2, 60));
      const e = document.elementFromPoint(330, y); return { y, on: !!(e && e.closest('#runkv')) }; });
    await page.waitForTimeout(100);
    await swipe(page, 60, pt.y, 330, pt.y + 5, 8);   // ~320 ms, like a real thumb: longer than the 250 ms Status refresh
    const pane = await paneAfter(page, 'gfx');
    ok(pt.on && pane === 'gfx', `${L}: a swipe right starting on the Status run list goes to Graphics`, JSON.stringify({ ...pt, pane }));
    await ctx.close();
  }

  /* SL cycles smoke: 14 / 20 / 22, a pocket with an island, TEST to the end */
  {
    const { ctx, page, errors } = await simPage(browser, { width: 1440, height: 900, mobile: false });
    const L = `[${tag}] SL cycles`;
    await upload(page, join(FX, 'SLPOCKET.H'));
    let s = await S(page);
    ok(s.pgm === 'SLPOCKET.H' && !s.errors.length, `${L}: SLPOCKET.H (CYCL DEF 14 / 20 / 22, pocket + island) loads without errors`, s.pgm + ' ' + s.errors.join('|'));
    await page.locator('body').click({ position: { x: 700, y: 400 } }).catch(() => {});
    await page.keyboard.press('2'); await page.keyboard.press('r'); await page.keyboard.press('9'); await page.keyboard.press('Space');
    await page.waitForFunction(() => /PROGRAM END/.test(document.getElementById('run-state').textContent), null, { timeout: 30000 }).catch(() => {});
    const st = await page.textContent('#run-state');
    const ev = await page.evaluate(() => TNC_UI.state.events.filter((e) => e.sev === 'crash' || e.sev === 'error').map((e) => e.code || e.msg));
    ok(/PROGRAM END/.test(st) && !ev.length, `${L}: TEST runs to the end without an error or crash`, st + ' ' + ev.join(','));
    await until(page, () => { const dt = [...document.querySelectorAll('#runkv dt')].find((d) => /Removed/i.test(d.textContent)); return dt && parseFloat(dt.nextElementSibling.textContent) > 0; }); // the pane refreshes every 250 ms
    const removed = await page.evaluate(() => { const dt = [...document.querySelectorAll('#runkv dt')].find((d) => /Removed/i.test(d.textContent)); return dt ? parseFloat(dt.nextElementSibling.textContent) : NaN; });
    // the 3-D view's height field: the pocket floor reaches Q1 = -6 somewhere, the island (Ø20 at X50 Y40) and the blank outside stay at Z 0
    const hf = await page.evaluate(() => { let lo = 0; for (let x = 22; x <= 78; x += 2) for (let y = 22; y <= 58; y += 2) lo = Math.min(lo, TNC_UI.surfaceAt(x, y));
      return { lo, island: TNC_UI.surfaceAt(50, 40), outside: TNC_UI.surfaceAt(10, 10) }; });
    ok(removed > 0 && hf.lo <= -5.9 && hf.island >= -0.01 && hf.outside >= -0.01, `${L}: the 3-D view shows the pocket cut to Z-6 around an uncut island`, `removed ${removed} cm³, ${JSON.stringify(hf)}`);
    await page.locator('#gfx').screenshot({ path: join(SHOTS, `${tag}-sl-pocket.png`) });
    ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

/* ---------- run ---------- */
/* ---------- the workspace: default layout, settings, languages, skins, environments, motion, New, help, setup ---------- */
const SETTINGS = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('tnc.settings.v1') || 'null'));
const HTML = (p) => p.evaluate(() => { const h = document.documentElement; return { lang: h.lang, skin: h.dataset.skin, env: h.dataset.env, motion: h.dataset.motion, quality: h.dataset.quality, edition: h.dataset.edition, tips: h.dataset.tips }; });
/* what the engine made of the program on screen: must not move when only the presentation changes */
const ENGINE = (p) => p.evaluate(() => { const s = TNC_UI.state; return JSON.stringify([s.machine, s.pgm, s.text.length, s.res.blocks.length, s.res.moves.length, s.res.errors.length, s.segs.length, +s.total.toFixed(6)]); });
const shown = (p, sel) => p.evaluate((q) => { const e = document.querySelector(q); if (!e || getComputedStyle(e).visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);   // fixed boxes have no offsetParent
/* Settings, Machine and tools: the 426 / 430 choice, then back to the page */
const chooseMachine = async (p, m) => { await p.click('#b-mach'); await p.click(`#mach-seg [data-m="${m}"]`); await p.click('#m-set [data-close]'); await p.evaluate(() => document.activeElement?.blur()); };
const pick = async (p, key, v) => { await p.click(`#set-body [data-set="${key}"] [data-v="${v}"]`); await p.waitForTimeout(120); };

async function businessChecks(browser, tag) {
  const L = `[${tag}] workspace`;
  /* ---- 1. a first visit, nothing stored: Swedish, machine view, no right pane, no developer control, the setup card ---- */
  {
    const { ctx, page, errors } = await simPage(browser, { width: 1920, height: 1080, mobile: false, setup: false, insp: false });
    await page.screenshot({ path: join(SHOTS, `${tag}-business-first-visit-1920.png`) });
    const h = await HTML(page);
    ok(h.lang === 'sv' && (await page.textContent('#b-new')).trim() === 'Nytt program', `${L}: Swedish is the default language`, JSON.stringify(h) + ' ' + await page.textContent('#b-new'));
    ok(await shown(page, '#gl') && await shown(page, '#plist') && await page.evaluate(() => !document.querySelector('.modal:not([hidden])')), `${L}: opens in the machine view (program and 3-D view, no dialog)`);
    ok(await page.evaluate(() => document.body.classList.contains('focus') && getComputedStyle(document.getElementById('ws-side')).display === 'none'), `${L}: the right pane is closed by default (Focus layout)`);
    ok(await page.getAttribute('#b-insp', 'aria-pressed') === 'false', `${L}: the Inspector control says closed`);
    const dev = await page.evaluate(() => ({ btn: !!document.getElementById('b-dev'), bar: /\bDEV\b|\bUTV\b/.test(document.querySelector('.bar').innerText), log: !document.getElementById('m-dev').hidden,
      any: [...document.querySelectorAll('.app button')].filter((b) => b.offsetParent !== null && /^(DEV|UTV)$/i.test(b.textContent.trim())).length }));
    ok(!dev.btn && !dev.bar && !dev.log && dev.any === 0, `${L}: no DEV control on screen by default`, JSON.stringify(dev));
    const bar = await page.evaluate(() => { const b = document.querySelector('.bar').getBoundingClientRect();
      return ['modes', 'b-start', 'b-stop', 'b-reset', 'b-mgt', 'b-new', 'b-mach', 'b-insp', 'b-help'].filter((id) => { const r = document.getElementById(id).getBoundingClientRect(); return !(r.width > 0 && r.top >= b.top && r.bottom <= b.bottom + 1); }); });
    ok(bar.length === 0, `${L}: run / pause / stop, the modes, program access, New and the machine button are in the top bar`, bar.join(','));
    ok(await shown(page, '#b-tools') && await shown(page, '#b-save'), `${L}: tool table and Save .H are on screen`);
    await page.click('#b-mgt'); await page.waitForTimeout(150);
    ok(await page.evaluate(() => TNC_UI.state.mgt === true && !document.getElementById('mgt').hidden), `${L}: the Program control of the bar opens the programs on the control`);
    await page.click('#b-mgt');
    await page.click('#b-mach');
    ok(await shown(page, '#m-set') && await page.evaluate(() => [...document.querySelectorAll('#mach-seg button')].map((b) => b.textContent + ':' + b.getAttribute('aria-checked')).join(' ')) === 'TNC 426:true TNC 430:false', `${L}: the machine button opens Settings on the TNC 426 / TNC 430 choice, 426 selected`, await page.textContent('#mach-seg'));
    await page.click('#m-set [data-close]');
    ok(await page.evaluate(() => { const g = document.getElementById('b-gear').getBoundingClientRect(); return g.width > 0 && g.top > innerHeight - 60; }), `${L}: one gear at the bottom`);
    // the setup card: over the workspace, skippable, no key asked
    ok(await shown(page, '#setup') && await page.evaluate(() => !document.querySelector('.app').inert), `${L}: the first-run setup is a card over the usable workspace`);
    const steps = [];
    for (let i = 0; i < 4; i++) { steps.push(await page.evaluate(() => ({ t: document.getElementById('setup-t').textContent, n: document.getElementById('setup-n').textContent,
      inputs: document.querySelectorAll('#setup input, #setup textarea').length, key: /openrouter|api.?(key|nyckel)|lösenord|password/i.test(document.getElementById('setup').innerText) })));
      if (i < 3) await page.click('#setup-next'); }
    ok(steps.map((x) => x.t).join('|') === 'Språk|Styrsystem|Rörelse och grafik|Första programmet', `${L}: setup = language → controller → motion and graphics → a first program`, steps.map((x) => x.t).join('|'));
    ok(steps.every((x) => x.inputs === 0 && !x.key), `${L}: the setup never asks for a key`, JSON.stringify(steps));
    const offered = await page.$$eval('#setup-bd [data-pgm]', (bs) => bs.map((b) => b.dataset.pgm));
    ok(offered.length >= 1 && offered.length <= 4, `${L}: the last step offers programs to open`, offered.join(','));
    await page.click(`#setup-bd [data-pgm="${offered[offered.length - 1]}"]`); await page.click('#setup-next'); await page.waitForTimeout(400);
    ok(!(await shown(page, '#setup')) && await page.evaluate((n) => TNC_UI.state.pgm === n, offered[offered.length - 1]), `${L}: Start opens the chosen program and closes the setup`, await page.evaluate(() => TNC_UI.state.pgm));
    ok((await SETTINGS(page)).setup === 1, `${L}: the setup is remembered as done`);
    await page.reload(); await ready(page); await page.waitForTimeout(300);
    ok(!(await shown(page, '#setup')), `${L}: no setup card on the next visit`);
    ok(await page.evaluate(() => document.body.classList.contains('focus')), `${L}: still the default layout after a reload`);
    // replay from Help
    await page.click('#b-help'); await page.click('#help-setup'); await page.waitForTimeout(200);
    ok(await shown(page, '#setup') && await page.evaluate(() => document.getElementById('m-help').hidden), `${L}: Help replays the setup`);
    await page.click('#setup-skip');
    ok(!(await shown(page, '#setup')), `${L}: Skip closes the setup`);
    ok(errors.length === 0, `${L}: no page errors (first visit)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  /* ---- 2. inspector, DEV behind the gear, settings and their persistence, languages, skins, environments ---- */
  {
    const { ctx, page, errors } = await simPage(browser, { width: 1440, height: 900, mobile: false, lang: 'sv', insp: false });
    // inspector: explicit control, closing keeps its state, F toggles, the choice survives a reload
    await page.click('#b-insp');
    ok(await shown(page, '#ws-side') && await page.getAttribute('#b-insp', 'aria-pressed') === 'true', `${L}: the Inspector control opens the right pane`);
    await page.click('#st-ref'); await page.click('#ref-pick [data-ref="tools"]'); await page.waitForTimeout(100);
    await page.click('#insp-x');
    ok(!(await shown(page, '#ws-side')), `${L}: the inspector's own close button closes it`);
    await page.locator('body').click({ position: { x: 900, y: 450 } }).catch(() => {});
    await page.keyboard.press('f'); await page.waitForTimeout(150);
    ok(await shown(page, '#ws-side') && await page.evaluate(() => document.querySelector('#stabs [aria-selected="true"]').dataset.tab === 'ref' && document.querySelector('#ref-pick [aria-checked="true"]').dataset.ref === 'tools'),
      `${L}: F opens it again with the same tab and page (state kept while closed)`);
    await page.reload(); await ready(page); await page.waitForTimeout(300);
    ok(await shown(page, '#ws-side'), `${L}: an opened inspector stays open after a reload`);
    await page.keyboard.press('f'); await page.waitForTimeout(150);
    // DEV: only gear → Settings → Advanced
    await page.click('#b-gear');
    ok(await shown(page, '#m-set') && (await page.textContent('#m-set-t')) === 'Inställningar', `${L}: the gear opens Settings`);
    const tabs = await page.$$eval('#set-tabs [role=tab]', (b) => b.map((x) => x.textContent));
    ok(tabs.join('|') === 'Allmänt|Utseende|Vy och effekter|Maskin och verktyg|Avancerat|Om', `${L}: Settings sections`, tabs.join('|'));
    await page.click('#set-t-adv');
    ok(await shown(page, '#set-dev') && /edition\s+core/.test(await page.textContent('#set-diag')) && /engine\s+tnc-core WebAssembly · loaded/.test(await page.textContent('#set-diag')), `${L}: Advanced holds the developer log and the diagnostics`, await page.textContent('#set-diag'));
    await page.click('#set-dev'); await page.waitForTimeout(150);
    ok(await shown(page, '#m-dev') && (await page.textContent('#dev-doc')).length > 200, `${L}: Settings › Advanced opens the developer log (the DEV content)`);
    await page.keyboard.press('Escape');
    // About
    await page.click('#b-gear'); await page.click('#set-t-about');
    const about = await page.evaluate(() => { const a = document.getElementById('about-gh'); return { text: a.textContent, href: a.getAttribute('href'), rel: a.rel, notice: document.getElementById('about-notice').textContent }; });
    ok(/^gigacook (on|på|na) GitHub(-u)?$/.test(about.text) && about.href === 'https://github.com/gigacook' && /noopener/.test(about.rel), `${L}: About links "gigacook on GitHub"`, JSON.stringify(about));
    ok(/HEIDENHAIN/.test(about.notice) && /Inte knuten/.test(about.notice), `${L}: About carries the non-affiliation notice`, about.notice);
    // the shortcut list has one home: Help
    await page.keyboard.press('Escape'); await page.click('#b-help'); await page.click('#help-tabs [data-tab="keys"]'); await page.waitForTimeout(150);
    ok(await shown(page, '#m-help') && await page.evaluate(() => document.querySelector('#help-tabs [aria-selected="true"]').dataset.tab === 'keys' && document.querySelectorAll('#help-body .klist div').length > 15), `${L}: Help › Shortcuts shows the shortcut list`);
    await page.keyboard.press('Escape');

    // ---- languages
    const svText = await page.evaluate(() => document.body.innerText);
    const svKeys = await page.$$eval('#sks .sk', (b) => b.map((x) => x.textContent));
    ok(/Nytt program/.test(svText) && /Testgrafik/.test(svText) && !/New program|Test graphics|Inspector/.test(svText), `${L}: Swedish screen has no English labels beside the Swedish ones`);
    const before = await ENGINE(page);
    await page.click('#b-gear'); await page.click('#set-t-general'); await pick(page, 'lang', 'en');
    ok((await page.textContent('#m-set-t')) === 'Settings' && await page.evaluate(() => document.activeElement && document.activeElement.dataset.v === 'en'), `${L}: the language switch redraws Settings in English and keeps the focus on the choice`, await page.textContent('#m-set-t'));
    await page.keyboard.press('Escape');
    const enText = await page.evaluate(() => document.body.innerText);
    ok(/New program/.test(enText) && /Test graphics/.test(enText) && !/Nytt program|Testgrafik|Inställningar|Inspektör/.test(enText), `${L}: English screen has no Swedish labels left`);
    ok((await HTML(page)).lang === 'en' && (await SETTINGS(page)).lang === 'en', `${L}: language stored in tnc.settings.v1 and on <html lang>`);
    await page.keyboard.press('1'); await page.waitForTimeout(100);
    const cnc = async () => (await page.$$eval('#sks .sk', (b) => b.map((x) => x.childNodes[0].textContent + (x.innerHTML.includes('<br>') ? ' ' + x.innerText.split('\n')[1] : '')))).join('|');
    const enCnc = await cnc();
    await page.evaluate(() => TNC_SETTINGS.set('lang', 'sv')); await page.waitForTimeout(150);
    const svCnc = await cnc();
    ok(['TOOL', 'CYCL', 'LBL', 'APPR', 'RND', 'CHF'].every((w) => enCnc.includes(w) && svCnc.includes(w)), `${L}: CNC words on the soft keys are the same in both languages`, svCnc);
    ok(await page.evaluate(() => [...document.querySelectorAll('#plist .bt')].some((e) => /^TOOL CALL \d/.test(e.textContent)) && document.querySelector('#plist .bt').textContent.startsWith('BEGIN PGM')), `${L}: program text is not translated`);
    await page.evaluate(() => TNC_SETTINGS.set('lang', 'en')); await page.keyboard.press('2'); await page.waitForTimeout(150);
    ok(svKeys.length > 0, `${L}: soft keys drawn`);

    // ---- skins: layout, not only colour; engine untouched
    const geo = () => page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), k = getComputedStyle(document.querySelector('#sks .sk'));
      return { skin: document.documentElement.dataset.skin, pgmX: Math.round(r('.col-pgm').left), gfxX: Math.round(r('.col-gfx').left), dlgAbove: r('.col-pgm .dlg').top < r('#crt').top,
        keyFont: k.fontFamily.split(',')[0], keyRadius: k.borderTopLeftRadius, keyBg: k.backgroundColor, bezel: Math.round(r('#crt').left - r('.col-pgm').left), gap5: Math.round(parseFloat(getComputedStyle(document.querySelectorAll('#sks .sk')[4]).marginLeft)) }; });
    await page.click('#b-gear'); await page.click('#set-t-look');
    const names = await page.$$eval('#set-body [data-set="skin"] .nm', (n) => n.map((x) => x.textContent));
    ok(names.includes('426 Classic') && names.includes('430 Steel'), `${L}: two controller skins, 426 Classic and 430 Steel`, names.join('|'));
    await pick(page, 'skin', '426'); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const g426 = await geo(); await page.screenshot({ path: join(SHOTS, `${tag}-business-skin-426.png`) });
    await page.click('#b-gear'); await pick(page, 'skin', '430'); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const g430 = await geo(); await page.screenshot({ path: join(SHOTS, `${tag}-business-skin-430.png`) });
    ok(g426.skin === '426' && g430.skin === '430', `${L}: the skin is on <html data-skin>`, g426.skin + ' ' + g430.skin);
    ok(g426.pgmX < g426.gfxX && g430.gfxX < g430.pgmX, `${L}: skins differ in layout: 426 has the program left, 430 the 3-D view left`, JSON.stringify([g426, g430]));
    ok(!g426.dlgAbove && g430.dlgAbove, `${L}: skins differ in layout: the dialog line is under the screen (426) / above it (430)`);
    ok(g426.keyFont !== g430.keyFont && g426.keyBg !== g430.keyBg && g426.bezel !== g430.bezel && g426.gap5 !== g430.gap5, `${L}: skins differ in key typography, key face, bezel and key grouping`, JSON.stringify([g426, g430]));
    ok(await ENGINE(page) === before.replace(/"edit"|"test"/, (m) => m), `${L}: language and skin never change the engine result`, before + ' / ' + await ENGINE(page));
    ok((await SETTINGS(page)).skin === '430' && await page.evaluate(() => TNC_UI.state.machine) === '426', `${L}: skin 430 with machine 426: the skin is independent of the machine`);
    // skin 'auto' follows the machine
    await page.evaluate(() => TNC_SETTINGS.set('skin', 'auto')); await chooseMachine(page, '430'); await page.waitForTimeout(300);
    ok((await HTML(page)).skin === '430' && await page.evaluate(() => TNC_UI.state.machine) === '430' && (await page.textContent('.ttl')) === 'TNC 430', `${L}: "follow machine": selecting 430 shows the 430 skin`);
    await chooseMachine(page, '426'); await page.waitForTimeout(300);
    ok((await HTML(page)).skin === '426', `${L}: …and 426 shows the 426 skin`);

    // ---- environments: scene and frame, independent of the skin
    const scene = () => page.evaluate(() => ({ env: document.documentElement.dataset.env, bg: TNC_UI.scene.background.getHexString(), frame: getComputedStyle(document.querySelector('.bar')).backgroundColor, skin: document.documentElement.dataset.skin }));
    await page.click('#b-gear'); await page.click('#set-t-look');
    const envs = await page.$$eval('#set-body [data-set="env"] .nm', (n) => n.map((x) => x.textContent));
    ok(envs.join('|') === 'Cold Steel|Workshop Night|Black', `${L}: three environments, Cold Steel, Workshop Night and Black`, envs.join('|'));
    await pick(page, 'env', 'cold-steel'); const cold = await scene();
    await pick(page, 'env', 'black'); const black = await scene();
    await pick(page, 'env', 'workshop-night'); const night = await scene();
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.screenshot({ path: join(SHOTS, `${tag}-business-env-night.png`) });
    ok(cold.env === 'cold-steel' && night.env === 'workshop-night' && cold.bg !== night.bg && cold.frame !== night.frame, `${L}: the environment changes the 3-D scene and the frame`, JSON.stringify([cold, night]));
    ok(black.env === 'black' && black.bg === '04070d' && black.bg !== cold.bg && black.frame !== cold.frame && black.skin === cold.skin, `${L}: Black is the film's near-black scene (04070d) with its own frame`, JSON.stringify(black));
    ok(cold.skin === night.skin && await ENGINE(page) === before, `${L}: the environment changes neither the skin nor the engine result`, JSON.stringify([cold.skin, night.skin]));

    // ---- quality, motion, sound; everything persists
    await page.click('#b-gear'); await page.click('#set-t-look'); await pick(page, 'quality', 'low'); await pick(page, 'skin', '430');
    await page.click('#set-t-general'); await pick(page, 'motion', 'full'); await page.click('#set-body [data-switch="sound"]'); await page.click('#set-body [data-switch="tips"]');
    await page.keyboard.press('Escape');
    const want = { v: 2, lang: 'en', skin: '430', env: 'workshop-night', quality: 'low', motion: 'full', sound: false, setup: 1, tips: false };
    const got = await SETTINGS(page);
    ok(Object.keys(want).every((k) => got[k] === want[k]), `${L}: every setting is stored in localStorage tnc.settings.v1`, JSON.stringify(got));
    ok(await page.evaluate(() => TNC_UI.state.sound === false && TNC_UI.renderer.getPixelRatio() === 1), `${L}: sound off and low graphics are applied`);
    await page.reload(); await ready(page); await page.waitForTimeout(400);
    const h2 = await HTML(page), s2 = await SETTINGS(page);
    ok(h2.lang === 'en' && h2.skin === '430' && h2.env === 'workshop-night' && h2.quality === 'low' && h2.motion === 'full' && h2.tips === 'off' && Object.keys(want).every((k) => s2[k] === want[k]),
      `${L}: language, skin, environment, quality, motion, sound and hints survive a reload`, JSON.stringify(h2));
    ok((await page.textContent('#b-new')).trim() === 'New program' && (await scene()).bg === night.bg && await page.evaluate(() => TNC_UI.state.sound === false), `${L}: …and are applied again (English, night scene, sound off)`);
    // malformed stored settings fall back to the defaults instead of breaking the page
    await page.evaluate(() => localStorage.setItem('tnc.settings.v1', '{"lang":"xx","skin":7,"env":"<script>","quality":null,"sound":"yes","setup":1}'));
    await page.reload(); await ready(page); await page.waitForTimeout(300);
    const h3 = await HTML(page);
    ok(h3.lang === 'sv' && h3.skin === '426' && h3.env === 'cold-steel' && h3.quality === 'high', `${L}: malformed stored settings fall back to the defaults`, JSON.stringify(h3));
    // help reset
    await page.evaluate(() => localStorage.setItem('tnc.lessons.v1', '{"learn:0":1}'));
    await page.click('#b-gear'); await page.click('#set-t-adv'); await page.click('#set-reset'); await page.waitForTimeout(150);
    ok((await SETTINGS(page)).setup === 0 && await page.evaluate(() => localStorage.getItem('tnc.lessons.v1')) === null, `${L}: help reset brings the introduction back and clears finished lessons`);
    await page.keyboard.press('Escape');
    ok(errors.length === 0, `${L}: no page errors (settings)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  /* ---- 3. reduced motion: the system setting is honoured, and the setting overrides it both ways ---- */
  {
    const dur = (p) => p.evaluate(() => getComputedStyle(document.getElementById('toast')).transitionDuration);
    const a = await simPage(browser, { width: 1440, height: 900, mobile: false, motion: 'reduce' });
    ok((await HTML(a.page)).motion === 'reduced' && await dur(a.page) === '0s', `${L}: prefers-reduced-motion is honoured (no transitions)`, await dur(a.page));
    await a.page.keyboard.press('2'); await a.page.evaluate(() => { TNC_UI.state.shake = 0; });
    ok(await a.page.evaluate(() => TNC_UI.state.fx === false), `${L}: reduced motion starts with the chip effects off`);
    await a.page.evaluate(() => TNC_SETTINGS.set('motion', 'full'));
    ok((await HTML(a.page)).motion === 'full' && await dur(a.page) !== '0s', `${L}: Motion = Full overrides the system setting`, await dur(a.page));
    await a.ctx.close();
    const b = await simPage(browser, { width: 1440, height: 900, mobile: false, motion: 'no-preference' });
    ok((await HTML(b.page)).motion === 'full' && await dur(b.page) !== '0s', `${L}: without the system setting motion is full`, await dur(b.page));
    await b.page.click('#b-gear'); await pick(b.page, 'motion', 'reduced'); await b.page.keyboard.press('Escape');
    ok((await HTML(b.page)).motion === 'reduced' && await dur(b.page) === '0s' && await b.page.evaluate(() => getComputedStyle(document.querySelector('.rb')).animationName === 'none'), `${L}: Motion = Reduced stops transitions and animations`);
    // a crash does not shake the camera in reduced motion
    await b.page.evaluate(() => TNC_UI.open('CRASHQA', 'BEGIN PGM CRASHQA MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+100 Z+0\nTOOL CALL 4 Z S2000\nL X+50 Y+50 Z-5 R0 FMAX M3\nEND PGM CRASHQA MM', {}));
    await b.page.locator('#gl').click({ position: { x: 200, y: 200 } }); await b.page.keyboard.press('9'); await b.page.keyboard.press(' '); await b.page.waitForTimeout(500);
    ok(await b.page.evaluate(() => !document.getElementById('alarm').hidden && TNC_UI.state.shake === 0), `${L}: a crash shows its alarm without camera shake in reduced motion`, await b.page.evaluate(() => document.getElementById('alarm').textContent + ' shake=' + TNC_UI.state.shake));
    ok(await b.page.evaluate(() => { const t = document.querySelector('#alarm b'); return !!t && getComputedStyle(t, '::before').content !== 'none'; }), `${L}: the alarm has a symbol, not only a colour`);
    await b.ctx.close();
  }

  /* ---- 4. the one New dialog, the help and lessons drawer, tooltips ---- */
  {
    const { ctx, page, errors } = await simPage(browser, { width: 1440, height: 900, mobile: false });
    ok(await page.evaluate(() => !document.getElementById('b-ai') && !document.getElementById('b-lessons') && !document.getElementById('new-opts') && !document.querySelector('.opt')), `${L}: the AI and Lessons menus and the three-card popup are gone`);
    await page.click('#b-new'); await page.waitForTimeout(150);
    ok(await shown(page, '#m-new') && await page.evaluate(() => !document.querySelector('.hmenu')), `${L}: New opens one dialog, not a menu`);
    const nt = await page.$$eval('#new-tabs [role=tab]', (b) => b.map((x) => x.textContent + ':' + x.getAttribute('aria-selected')));
    ok(nt.join('|') === 'Manual:true|AI:false', `${L}: the dialog offers Manual and AI`, nt.join('|'));
    ok(await shown(page, '#ns-name') && !(await shown(page, '#aigen')), `${L}: Manual shows the name field`);
    await page.focus('#new-t-scratch'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
    ok(await shown(page, '#aigen') && await shown(page, '#aigen-offline') && !(await shown(page, '#ns-name')), `${L}: → on the tabs shows the AI view in the same dialog (here, without a server: its one-line notice)`);
    ok(await page.evaluate(() => !document.querySelector('#aigen select, #aigen input[type=number], #aigen input[type=checkbox], #ai-mode, #ai-think, #ai-maxtok, #ai-rounds, #ai-auto')), `${L}: the AI view has no thinking, token, round or mode controls`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('h'); await page.waitForTimeout(150); await page.click('#help-tabs [data-tab="ai"]'); await page.waitForTimeout(100);
    ok(await shown(page, '#m-help') && /New program › AI/.test(await page.textContent('#help-body')) && /kept on the server, never in this browser/.test(await page.textContent('#help-body')) && await page.evaluate(() => !document.querySelector('#help-body input') && [...document.querySelectorAll('#help-body button')].map((b) => b.id).join() === 'help-ai-go'), `${L}: Help › AI says where AI lives and that the key is on the server; one button there, no key field`, await page.textContent('#help-body'));
    await page.keyboard.press('Escape');
    await page.locator('body').click({ position: { x: 900, y: 450 } }).catch(() => {});
    await page.keyboard.press('n'); await page.waitForTimeout(150);
    ok(await shown(page, '#m-new') && await shown(page, '#ns-name'), `${L}: N opens the New dialog on Manual`);
    await page.fill('#ns-name', 'one dlg'); await page.click('#ns-go'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => TNC_UI.state.pgm === 'ONE_DLG.H' && TNC_UI.state.mode === 'edit' && TNC_UI.state.editing), `${L}: Manual › Create makes the program and opens the block line`);
    await page.keyboard.press('Escape');
    // help and lessons: one drawer
    await page.locator('body').click({ position: { x: 900, y: 450 } }).catch(() => {});
    await page.keyboard.press('h'); await page.waitForTimeout(150); await page.click('#help-tabs [data-tab="learn"]');
    const ht = await page.$$eval('#help-tabs [role=tab]', (b) => b.map((x) => x.textContent));
    ok(ht.join('|') === 'Lessons|Crash it|Jobs|Manual|Shortcuts|AI setup', `${L}: Help and lessons are one drawer`, ht.join('|'));
    const hb = await box(page, '#m-help .mcard');
    ok(hb && hb.x + hb.width >= 1438 && hb.height >= 890 && hb.width <= 560, `${L}: the drawer sits at the right edge, full height`, JSON.stringify(hb));
    const nLearn = await page.locator('#help-body .lcard').count();
    await page.click('#help-tabs [data-tab="break"]'); const nBreak = await page.locator('#help-body .lcard').count();
    await page.click('#help-tabs [data-tab="manual"]'); const nMan = await page.locator('#help-body details').count();
    const have = await page.evaluate(() => ({ learn: TNC_LESSONS.learn.length, br: TNC_LESSONS.breakit.length, man: TNC_LESSONS.manual.length }));
    ok(nLearn === have.learn && nBreak === have.br && nMan === have.man && nLearn > 0 && nBreak > 0 && nMan > 0, `${L}: every lesson, crash exercise and manual section is listed`, JSON.stringify({ nLearn, nBreak, nMan, have }));
    await page.click('#help-tabs [data-tab="learn"]'); await page.click('#help-body .lcard[data-i="0"]'); await page.waitForTimeout(400);
    ok(await shown(page, '#coach') && await page.evaluate(() => document.getElementById('m-help').hidden && TNC_UI.state.pgm === 'LESSON.H'), `${L}: a lesson starts from the drawer`);
    // run it to the end: finished lessons are remembered
    const stepsN = await page.evaluate(() => TNC_UI.state.lesson.steps.length);
    for (let i = 0; i < stepsN; i++) { await page.click('#coach-next'); await page.waitForTimeout(60); }
    ok(!(await shown(page, '#coach')) && await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tnc.lessons.v1') || '{}')).length === 1), `${L}: finishing a lesson is remembered`);
    await page.click('#b-help');
    ok(await page.evaluate(() => /Done/.test(document.querySelector('#help-body .lcard[data-i="0"]').textContent) && !/Done/.test(document.querySelector('#help-body .lcard[data-i="1"]').textContent)), `${L}: the finished lesson is marked in words`);
    await page.keyboard.press('Escape');
    // tooltips: keyboard focus
    await page.focus('#b-new'); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100);
    ok(await page.evaluate(() => document.activeElement.id === 'b-new' && !document.getElementById('tip').hidden && /New program/.test(document.getElementById('tip').textContent) && /N/.test(document.getElementById('tip').textContent)), `${L}: a tooltip shows on keyboard focus, with the shortcut`, await page.textContent('#tip'));
    await page.keyboard.press('Escape');
    ok(await page.evaluate(() => document.getElementById('tip').hidden), `${L}: Esc hides the tooltip`);
    const noName = await page.evaluate(() => [...document.querySelectorAll('.bar button, .sbar button, .col .ch button, .insp-hd button')].filter((b) => b.offsetParent !== null && !(b.getAttribute('aria-label') || b.textContent.trim())).map((b) => b.id || b.className));
    ok(noName.length === 0, `${L}: every control of the bars has an accessible name`, noName.join(','));
    ok(errors.length === 0, `${L}: no page errors (dialogs)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  /* ---- 5. 390 x 844: reflow, the gear in the drawer, tooltips on a tap, touch targets of the new controls ---- */
  {
    const { ctx, page, errors } = await simPage(browser, { width: 390, height: 844, lang: 'sv' });
    await page.screenshot({ path: join(SHOTS, `${tag}-business-phone-390.png`) });
    const o = await overflow(page);
    ok(o.sw <= o.cw, `${L}: 390 × 844: no sideways scroll`, `${o.sw} > ${o.cw}`);
    ok(await shown(page, '#b-start') && await shown(page, '#b-stop') && await shown(page, '#b-reset') && await shown(page, '#modes'), `${L}: 390 × 844: run / pause / stop and the modes stay in the header`);
    if (browser.browserType() === chromium) {
      await page.tap('#b-stop'); await page.waitForTimeout(100);
      ok(await page.evaluate(() => !document.getElementById('tip').hidden && document.getElementById('tip').textContent.length > 2), `${L}: a tap shows the tooltip of an icon button`, await page.textContent('#tip'));
    } else skipped(`${L}: tooltip on a tap`, 'page.tap needs the touch pipeline (Chromium)');
    await page.click('#b-menu'); await page.waitForTimeout(250);
    const small = await page.evaluate(() => [...document.querySelectorAll('#hmore button')].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((r) => r.w < 44 || r.h < 44));
    ok(small.length === 0, `${L}: every control in the drawer is at least 44 × 44 px`, JSON.stringify(small));
    await page.click('#b-gear'); await page.waitForTimeout(250);
    ok(await shown(page, '#m-set') && await page.evaluate(() => !document.getElementById('hmore').classList.contains('open')), `${L}: the gear in the drawer opens Settings`);
    const o2 = await overflow(page);
    const small2 = await page.evaluate(() => [...document.querySelectorAll('#m-set button')].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((r) => r.w < 44 || r.h < 44));
    ok(o2.sw <= o2.cw && small2.length === 0, `${L}: Settings reflows at 390 px with 44 px targets`, JSON.stringify(small2));
    await page.screenshot({ path: join(SHOTS, `${tag}-business-phone-settings.png`) });
    await page.keyboard.press('Escape');
    ok(errors.length === 0, `${L}: no page errors (phone)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

/* ---------- controls that plugins add to Settings: stock material (Machine and tools), click to pick, axis vectors (View and effects) ---------- */
async function reachChecks(browser, tag) {
  const L = `[${tag}] reach`;
  const { ctx, page, errors } = await simPage(browser, { width: 1440, height: 900, mobile: false });
  const open = (tab) => page.evaluate((t) => { document.getElementById('b-gear').click(); document.getElementById('set-t-' + t).click(); }, tab), shut = () => page.evaluate(() => { document.querySelector('#m-set [data-close]').click(); document.activeElement?.blur(); });
  const there = [];
  for (const [tab, ids] of [['mach', ['mat-sel']], ['view', ['b-pick', 'b-vec']]]) { await open(tab); there.push(...await page.evaluate((ids) => ids.filter((id) => { const e = document.getElementById(id); return !(e && e.closest('#m-set') && e.getBoundingClientRect().width > 0); }), ids)); await shut(); }
  ok(there.length === 0, `${L}: the material picker and the pick / axis-vector switches are in Settings`, there.join(','));
  // material: changes the stock's material and is kept
  const mat = () => page.evaluate(() => { const s = TNC_UI.scene; let m = null; const chips = s.getObjectByName('TNC_CHIPS'); s.traverse((o) => { if (!m && o.isMesh && o.material && o.material.vertexColors && o.geometry.index && !(chips && o.parent === chips)) m = o.material; });   // the stock, not chips.js's spark streaks
    return { id: TNC_MATERIALS.current.id, sel: document.getElementById('mat-sel').value, color: m ? m.color.getHexString() : null, metal: m ? m.metalness : null, rough: m ? m.roughness : null, n: document.getElementById('mat-sel').options.length }; });
  const m0 = await mat();
  await open('mach'); await page.selectOption('#mat-sel', 'brass'); await shut(); await page.waitForTimeout(200);
  const m1 = await mat();
  ok(m0.n === 10 && m1.id === 'brass' && m1.sel === 'brass' && m1.color === 'cfa257' && m1.color !== m0.color && m1.metal === 0.85 && m1.rough === 0.3, `${L}: choosing Brass changes the stock material (colour, metalness, roughness)`, JSON.stringify([m0, m1]));
  // toggles: state changes, is stored, and does what it says
  const viz = () => page.evaluate(() => ({ ap: document.getElementById('b-pick').getAttribute('aria-checked'), av: document.getElementById('b-vec').getAttribute('aria-checked'),
    ls: JSON.parse(localStorage.getItem('tnc.viz') || 'null'), labels: [...document.querySelectorAll('#gfx .vlab')].filter((e) => !e.hidden && !e.classList.contains('pick')).length }));
  await page.keyboard.press('2'); await page.evaluate(() => { document.getElementById('scrub').value = 300; document.getElementById('scrub').dispatchEvent(new Event('input')); }); await page.waitForTimeout(400);
  const v0 = await viz();
  ok(v0.ap === 'true' && v0.av === 'true' && v0.labels > 0, `${L}: both toggles start on; the axis vectors are drawn`, JSON.stringify(v0));
  await open('view'); await page.click('#b-vec'); await shut(); await page.waitForTimeout(300);
  const v1 = await viz();
  ok(v1.av === 'false' && v1.ls && v1.ls.vectors === false && v1.ls.pick === true && v1.labels === 0, `${L}: Axis vectors off: state, stored key tnc.viz and the vectors themselves`, JSON.stringify(v1));
  const g = await box(page, '#gl');
  await page.mouse.click(g.x + g.width * 0.55, g.y + g.height * 0.6); await page.waitForTimeout(250);
  ok(await page.evaluate(() => [...document.querySelectorAll('#gfx .vlab.pick')].some((e) => !e.hidden && /X .*Y .*Z /.test(e.textContent))), `${L}: with Click to pick on, a click in the 3-D view shows the point's coordinates`);
  await open('view'); await page.click('#b-pick'); await shut(); await page.waitForTimeout(200);
  const v2 = await viz();
  ok(v2.ap === 'false' && v2.ls.pick === false && await page.evaluate(() => [...document.querySelectorAll('#gfx .vlab.pick')].every((e) => e.hidden)), `${L}: Click to pick off: state, stored key, and the marker is gone`, JSON.stringify(v2));
  await page.mouse.click(g.x + g.width * 0.5, g.y + g.height * 0.55); await page.waitForTimeout(200);
  ok(await page.evaluate(() => [...document.querySelectorAll('#gfx .vlab.pick')].every((e) => e.hidden)), `${L}: with it off a click picks nothing`);
  await page.reload(); await ready(page); await page.waitForTimeout(400);
  const v3 = await viz(), m3 = await mat();
  ok(v3.ap === 'false' && v3.av === 'false', `${L}: both toggles keep their state after a reload`, JSON.stringify(v3));
  ok(m3.id === 'brass' && m3.sel === 'brass' && m3.color === 'cfa257', `${L}: the material is kept after a reload`, JSON.stringify(m3));
  await open('view'); await page.click('#b-vec'); await page.click('#b-pick'); await page.click('#set-t-mach'); await page.selectOption('#mat-sel', 'aluminium'); await shut();
  // every element a script looks up by id exists (no control anchored on a missing element)
  const orphans = await page.evaluate(() => { const src = [...document.querySelectorAll('script')].map((s) => s.textContent).filter((t) => /TNC_UI_PLUGINS|TNC_UI\b/.test(t) && t.length < 400000).join('\n');
    const ids = new Set([...src.matchAll(/getElementById\('([\w-]+)'\)/g)].map((m) => m[1]));
    const made = /^(mat-sel|b-pick|b-vec|ailive|ai-|mp-|prof-|imp-|set-|about-|tt-ht|dlg-sys|dlg-blk|tnc-|gc-)/;
    return [...ids].filter((id) => !document.getElementById(id) && !made.test(id)); });
  ok(orphans.length === 0, `${L}: no script looks up an element id the page does not have`, orphans.join(','));
  // the decimal character (MP 7280): its own setting, persists, changes the listing
  const row = () => page.evaluate(() => { const e = [...document.querySelectorAll('#plist .bt')].find((x) => /^L X\+84/.test(x.textContent)); return e ? e.textContent : null; });
  ok(await row() === 'L X+84.5 Y+91.5 R0 F MAX', `${L}: English follows with a decimal point`, await row());
  await page.click('#b-gear'); await page.click('#set-t-general');
  ok((await page.textContent('#set-body')).includes('Decimal character (MP 7280)'), `${L}: Settings has "Decimal character (MP 7280)"`);
  await pick(page, 'decimal', 'comma'); await page.keyboard.press('Escape');
  ok(await row() === 'L X+84,5 Y+91,5 R0 F MAX' && (await SETTINGS(page)).decimal === 'comma' && await page.evaluate(() => /\nL X\+84\.5 Y\+91\.5 R0 FMAX\n/.test(TNC_UI.state.text)), `${L}: Comma changes the listing, not the stored program`, await row());
  await page.reload(); await ready(page); await page.waitForTimeout(300);
  ok(await row() === 'L X+84,5 Y+91,5 R0 F MAX' && await page.evaluate(() => TNC_I18N.lang === 'en'), `${L}: the decimal character survives a reload, the language is still English`, await row());
  await page.evaluate(() => TNC_SETTINGS.set({ lang: 'sv', decimal: 'point' })); await page.waitForTimeout(200);
  ok(await row() === 'L X+84.5 Y+91.5 R0 F MAX', `${L}: Swedish with Point shows a point`, await row());
  await page.evaluate(() => TNC_SETTINGS.set('decimal', 'auto')); await page.waitForTimeout(200);
  ok(await row() === 'L X+84,5 Y+91,5 R0 F MAX', `${L}: "follow language" in Swedish shows a comma`, await row());
  ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/* ---------- Serbian (Latin): the third language ---------- */
async function serbianChecks(browser, tag) {
  const L = `[${tag}] srpski`;
  {
    const { ctx, page, errors } = await simPage(browser, { width: 1920, height: 1080, mobile: false, lang: 'sv', insp: false });
    await page.click('#b-gear'); await page.click('#set-t-general');
    const langs = await page.$$eval('#set-body [data-set="lang"] [role=radio]', (b) => b.map((x) => x.textContent + ':' + x.getAttribute('aria-checked')));
    ok(langs.join('|') === 'Svenska:true|English:false|Srpski:false', `${L}: the switch offers Svenska / English / Srpski, Swedish chosen`, langs.join('|'));
    const sv = await page.evaluate(() => ['b-new', 'b-help', 'b-tools', 'b-save'].map((id) => document.getElementById(id).textContent.trim()).concat(document.querySelector('.rb.go .lb').textContent));
    await pick(page, 'lang', 'sr');
    ok((await page.textContent('#m-set-t')) === 'Podešavanja' && await page.evaluate(() => document.activeElement.dataset.v === 'sr'), `${L}: choosing Srpski redraws Settings ("Podešavanja") with the focus kept`, await page.textContent('#m-set-t'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    const sr = await page.evaluate(() => ['b-new', 'b-help', 'b-tools', 'b-save'].map((id) => document.getElementById(id).textContent.trim()).concat(document.querySelector('.rb.go .lb').textContent));
    ok(sr.join('|') === 'Novi program|Pomoć|Alat|Sačuvaj .H|Pokreni' && sr.every((t, i) => t !== sv[i]), `${L}: the visible labels change (Novi program, Pomoć, Alat, Sačuvaj .H, Pokreni)`, sr.join('|'));
    const h = await HTML(page);
    ok(h.lang === 'sr-Latn' && (await SETTINGS(page)).lang === 'sr', `${L}: <html lang="sr-Latn">, stored as "sr" in tnc.settings.v1`, JSON.stringify(h));
    const text = await page.evaluate(() => document.body.innerText);
    ok(!/Nytt program|Inställningar|Verktyg|New program|Settings|Inspector/.test(text) && !/[Ѐ-ӿ]/.test(text), `${L}: no Swedish or English labels left, Latin script only`);
    ok(await page.evaluate(() => [...document.querySelectorAll('#plist .bt')].some((e) => /^L X\+84,5 Y\+91,5 R0 F MAX$/.test(e.textContent)) && document.querySelector('#plist .bt').textContent.startsWith('BEGIN PGM')), `${L}: program text is untouched; Serbian follows with a decimal comma`);
    await page.keyboard.press('1'); await page.waitForTimeout(100);
    const keys = (await page.$$eval('#sks .sk', (b) => b.map((x) => x.innerText.replace(/\s+/g, ' ')))).join('|');
    ok(['TOOL CALL', 'CYCL DEF', 'LBL SET', 'APPR DEP'].every((w) => keys.includes(w)) && /IZMENI/.test(keys) && /OBRIŠI/.test(keys), `${L}: soft keys: CNC words as they are, editing keys in Serbian`, keys);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('d'); await page.waitForTimeout(150);
    ok(/BLOK .* OBRISAN/.test(await page.textContent('#toast')), `${L}: toasts are in Serbian`, await page.textContent('#toast'));
    await page.keyboard.press('Control+z'); await page.keyboard.press('2');
    await page.locator('#gl').click({ position: { x: 300, y: 300 } }); await page.keyboard.press('h'); await page.waitForTimeout(150); await page.click('#help-tabs [data-tab="keys"]');
    ok(/Kursor bloka/.test(await page.textContent('#help-body')) && /Prečice/.test(await page.textContent('#help-tabs')), `${L}: the shortcut list is in Serbian`);
    await page.keyboard.press('Escape');
    await page.click('#b-prof'); await page.waitForTimeout(200);
    ok(/Kako se zovete/.test(await page.textContent('#prof-body')) && /Izvezi profil/.test(await page.textContent('#prof-body')), `${L}: the profile dialog is in Serbian`);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: join(SHOTS, `${tag}-business-sr-1920.png`) });
    const o = await overflow(page);
    ok(o.sw <= o.cw && await page.evaluate(() => { const b = document.querySelector('.bar').getBoundingClientRect(); return b.height < 60 && [...document.querySelectorAll('.bar button')].filter((e) => e.offsetParent).every((e) => e.scrollWidth <= e.clientWidth + 1); }), `${L}: the bar stays one row at 1920, no clipped label`);
    await page.reload(); await ready(page); await page.waitForTimeout(300);
    ok((await HTML(page)).lang === 'sr-Latn' && (await page.textContent('#b-new')).trim() === 'Novi program' && await page.evaluate(() => TNC_I18N.lang === 'sr'), `${L}: Serbian survives a reload`);
    ok(errors.length === 0, `${L}: no page errors`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await simPage(browser, { width: 390, height: 844, lang: 'sr' });
    const clipped = () => page.evaluate(() => [...document.querySelectorAll('.bar button, .mtabs button, .dock .sk, .hmore button, .col .ch button, .stabs button, #m-set button, .mode')].filter((e) => e.offsetParent !== null && !e.hidden && getComputedStyle(e).visibility !== 'hidden')   // not the closed drawer's controls
      .filter((e) => { const r = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 2 || !e.matches('.modal [role=tablist] button[aria-selected="false"]') && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => (e.id || e.textContent.trim().slice(0, 16))));   // a dialog's tabs are one row that scrolls; the chosen one is in sight
    for (const p of ['pgm', 'gfx', 'side']) { await page.click(`#mt-${p}`); const o = await overflow(page), c = await clipped();
      ok(o.sw <= o.cw && c.length === 0, `${L}: 390 × 844 workspace ${p}: no sideways scroll, no clipped or cut-off control`, `${o.sw}/${o.cw} ${c.join(',')}`); }
    await page.click('#mt-gfx'); await page.screenshot({ path: join(SHOTS, `${tag}-business-sr-390.png`) });
    for (const m of ['edit', 'single', 'full']) { await page.click(`.mode[data-m="${m}"]`); await page.waitForTimeout(80); const c = await clipped(); ok(c.length === 0, `${L}: 390 × 844 soft keys in mode ${m} fit their keys`, c.join(',')); }
    await page.click('.mode[data-m="test"]');
    await page.click('#b-menu'); await page.waitForTimeout(250);
    let c = await clipped(); ok(c.length === 0 && (await overflow(page)).sw <= 390, `${L}: 390 × 844 the drawer fits`, c.join(','));
    await page.click('#b-gear'); await page.waitForTimeout(250);
    for (const t of ['general', 'look', 'view', 'mach', 'adv', 'about']) { await page.click('#set-t-' + t); await page.waitForTimeout(80); c = await clipped(); const o = await overflow(page);
      const wide = await page.evaluate(() => { const b = document.getElementById('set-body'); return b.scrollWidth > b.clientWidth + 1; });
      ok(c.length === 0 && o.sw <= o.cw && !wide, `${L}: 390 × 844 Settings › ${t} fits`, `${c.join(',')} wide=${wide}`); }
    await page.keyboard.press('Escape');
    ok(errors.length === 0, `${L}: no page errors (phone)`, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
}

/* ---------- the polar block through the real dialog: create, save, reload, reopen, run (Swedish screen) ----------
   Fixture: LP, PR 57, PA 157.5, R0, F MAX -> screen "LP PR+57 PA+157,5 R0 F MAX"; with the pole at X+0 Y+0 it ends at X-52.661133 Y+21.812956. */
async function polarFlow(browser, tag) {
  const L = `[${tag}] polar`;
  const out = mkdtempSync(join(tmpdir(), 'tnc-ui-polar-'));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 2, lang: 'sv', setup: 1 })); } catch {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('console: ' + m.text()); });
  const line = (i) => p.evaluate((i) => TNC_UI.state.text.split('\n')[i], i);
  const row = (re) => p.evaluate((src) => { const r = new RegExp(src); const e = [...document.querySelectorAll('#plist .bt')].find((x) => r.test(x.textContent)); return e ? e.textContent : null; }, re.source);
  const wiz = () => p.evaluate(() => ({ ask: document.getElementById('dlg-pr').textContent, ph: document.getElementById('dlg-in').placeholder, on: !!TNC_UI.state.wiz, at: TNC_UI.state.wiz ? TNC_UI.state.wiz.at : null,
    sys: (document.getElementById('dlg-sys') || {}).textContent || '', prev: (document.getElementById('dlg-blk') || {}).textContent || '', path: document.getElementById('skpath').innerText }));
  const endPoint = () => p.evaluate(() => { const s = TNC_UI.state, bi = s.res.blocks.findIndex((b) => b.kind === 'LP'), mv = s.res.moves.filter((m) => m.block === bi).pop();
    return { errors: s.res.errors.map((e) => e.msg), x: mv && mv.to.x, y: mv && mv.to.y, kind: mv && mv.kind, raw: s.res.blocks[bi] && s.res.blocks[bi].raw }; });
  const atFixture = (e) => !!e && !e.errors.length && Math.abs(e.x + 52.661133) <= 1e-6 && Math.abs(e.y - 21.812956) <= 1e-6;
  try {
    await p.goto(SIM_URL); await ready(p); await p.waitForTimeout(600);
    for (const machine of ['426', '430']) {
      const M = `${L} ${machine}`, name = 'POLAR' + machine;
      await chooseMachine(p, machine); await p.waitForTimeout(300);
      /* create: New › Manual, then block by block */
      await newDialog(p, 'scratch'); await p.fill('#ns-name', name); await p.click('#ns-go'); await p.waitForTimeout(300);
      const typed = ['BLK FORM 0.1 Z X-100 Y-100 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S2000', 'L Z+50 R0 FMAX M3', 'CC X+0 Y+0'];
      for (let i = 0; i < typed.length; i++) { if (i) await p.keyboard.press('i'); await p.fill('#dlg-in', typed[i]); await p.keyboard.press('Enter'); await p.waitForTimeout(120); }
      ok(await line(5) === 'CC X+0 Y+0', `${M}: program typed up to the pole CC X+0 Y+0`, await line(5));
      /* guided input: L, then P = the polar form */
      await p.click('#sks .sk[data-a="w:L"]'); await p.waitForTimeout(100);
      let w = await wiz();
      ok(w.on && /COORDINATES/.test(w.ask) && w.sys === '', `${M}: L asks for (Cartesian) coordinates, not labelled polar`, JSON.stringify(w));
      await p.keyboard.type('P'); await p.waitForTimeout(100);
      w = await wiz();
      ok(/POLAR COORDINATES RADIUS PR/.test(w.ask) && w.sys === 'Polära koordinater' && /POLAR LINE LP/.test(w.path), `${M}: P turns it into the polar dialog, labelled "Polära koordinater"`, JSON.stringify(w));
      await p.keyboard.type('57'); await p.keyboard.press('Enter');
      w = await wiz(); ok(/ANGLE PA/.test(w.ask) && w.prev === 'LP PR+57', `${M}: preview after PR: "LP PR+57"`, JSON.stringify(w));
      await p.keyboard.type('1,2,3'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
      w = await wiz(); ok(/ANGLE PA/.test(w.ask) && w.prev === 'LP PR+57', `${M}: a malformed angle (1,2,3) is refused, the question stays`, JSON.stringify(w));
      await p.fill('#dlg-in', ''); await p.keyboard.type('157,5'); await p.keyboard.press('Enter');
      w = await wiz(); ok(/RADIUS COMP/.test(w.ask) && w.prev === 'LP PR+57 PA+157,5', `${M}: decimal comma accepted; preview "LP PR+57 PA+157,5"`, JSON.stringify(w));
      await p.click('#sks .sk[data-a="wv:R0"]');
      w = await wiz(); ok(/FEED RATE/.test(w.ask) && w.prev === 'LP PR+57 PA+157,5 R0', `${M}: R0 from its soft key`, JSON.stringify(w));
      await p.keyboard.type('MAX'); await p.keyboard.press('Enter');
      w = await wiz(); ok(/MISCELLANEOUS/.test(w.ask) && w.prev === 'LP PR+57 PA+157,5 R0 F MAX', `${M}: feed MAX; preview "LP PR+57 PA+157,5 R0 F MAX"`, JSON.stringify(w));
      await p.keyboard.press('Enter'); await p.waitForTimeout(250);
      /* serialization and screen */
      ok(await line(6) === 'LP PR+57 PA+157.5 R0 FMAX', `${M}: stored as the engine's own text "LP PR+57 PA+157.5 R0 FMAX"`, await line(6));
      ok(await row(/^LP /) === 'LP PR+57 PA+157,5 R0 F MAX', `${M}: displayed block "LP PR+57 PA+157,5 R0 F MAX"`, await row(/^LP /));
      ok(await row(/^BLK FORM 0\.1/) === 'BLK FORM 0.1 Z X-100 Y-100 Z-20' && await row(/^L Z/) === 'L Z+50 R0 F MAX M3', `${M}: other blocks keep their text (BLK FORM 0.1 is not 0,1)`, await row(/^BLK FORM 0/));
      ok(!(await wiz()).on && await p.evaluate(() => document.getElementById('dlg-prev').hidden), `${M}: the dialog is closed after the last question`);
      /* execution */
      let e = await endPoint();
      ok(atFixture(e) && e.kind === 'rapid', `${M}: the block runs to X-52.661133 Y+21.812956 in rapid (real engine)`, JSON.stringify(e));
      /* save = export */
      const f = await dl(p, out, () => p.keyboard.press('Control+s'));
      const saved = readFileSync(f, 'latin1');
      ok(/\r\n6 LP PR\+57 PA\+157\.5 R0 FMAX\r\n/.test(saved), `${M}: the saved .H holds "6 LP PR+57 PA+157.5 R0 FMAX"`, JSON.stringify(saved.slice(-80)));
      /* reload: autosaved */
      await reload(p);
      ok(await p.evaluate((n) => TNC_UI.state.machine === n.m && TNC_UI.state.pgm === n.p, { m: machine, p: name + '.H' }) && await line(6) === 'LP PR+57 PA+157.5 R0 FMAX', `${M}: after a reload the program and the block are back`, await line(6));
      ok(await row(/^LP /) === 'LP PR+57 PA+157,5 R0 F MAX' && atFixture(await endPoint()), `${M}: …shown and run the same`, await row(/^LP /));
      /* reopen: the block back in its dialog with the same values */
      await p.keyboard.press('1'); await p.click('#plist .blk[data-i="6"]'); await p.keyboard.press('e'); await p.waitForTimeout(150);
      const seen = [];
      for (let i = 0; i < 5; i++) { w = await wiz(); seen.push(w.ph); if (i === 0) ok(w.on && w.at === 6 && w.sys === 'Polära koordinater' && w.prev === 'LP PR+57 PA+157,5 R0 F MAX', `${M}: E reopens the block in the polar dialog`, JSON.stringify(w));
        await p.keyboard.press('Enter'); await p.waitForTimeout(60); }
      ok(seen.join('|') === '57|157,5|R0|F MAX|', `${M}: reopened values: PR 57, PA 157,5, R0, F MAX, no M`, seen.join('|'));
      ok(await line(6) === 'LP PR+57 PA+157.5 R0 FMAX' && (await p.evaluate(() => TNC_UI.state.text.split('\n').length)) === 8, `${M}: ENT on every question keeps the block (replaced in place, none added)`, await line(6));
      /* edit: change the angle, then put it back through the text line (comma typed as text is stored as typed) */
      await p.click('#plist .blk[data-i="6"]'); await p.keyboard.press('e'); await p.keyboard.press('Enter'); await p.keyboard.type('22.5'); await p.keyboard.press('Enter');
      await p.keyboard.press('End'); await p.waitForTimeout(200);
      ok(await line(6) === 'LP PR+57 PA+22.5 R0 FMAX' && await row(/^LP /) === 'LP PR+57 PA+22,5 R0 F MAX', `${M}: editing PA in the dialog rewrites the block`, await line(6));
      e = await endPoint();
      ok(e && !e.errors.length && Math.abs(e.x - 57 * Math.cos(22.5 * Math.PI / 180)) < 1e-6 && Math.abs(e.y - 57 * Math.sin(22.5 * Math.PI / 180)) < 1e-6, `${M}: the edited block runs to PR 57, PA 22.5`, JSON.stringify(e));
      await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
      ok(await line(6) === 'LP PR+57 PA+157.5 R0 FMAX', `${M}: Ctrl+Z brings the block back`, await line(6));
      // the text line still works for a polar block (TEXT soft key), and what is typed there is not rewritten
      await p.click('#plist .blk[data-i="6"]'); await p.keyboard.press('e'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
      await p.click('#sks .sk[data-a="wtext"]'); await p.waitForTimeout(120);
      ok(await p.evaluate(() => TNC_UI.state.editing && !TNC_UI.state.wiz && document.getElementById('dlg-in').value === 'LP PR+57 PA+157.5 R0 FMAX'), `${M}: TEXT leaves the dialog for the block line with the stored text`);
      await p.fill('#dlg-in', 'LP PR+57 PA+157,5 R0 F MAX ; KOMMA, 1.5'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
      ok(await line(6) === 'LP PR+57 PA+157,5 R0 F MAX ; KOMMA, 1.5', `${M}: text typed with a comma and "F MAX" is stored exactly as typed, comment included`, await line(6));
      ok(atFixture(await endPoint()) && await row(/^LP /) === 'LP PR+57 PA+157,5 R0 F MAX ; KOMMA, 1.5', `${M}: …and runs to the same end point`, await row(/^LP /));
      // a Cartesian block still opens as text; DIALOG turns it into its questions
      await p.click('#plist .blk[data-i="4"]'); await p.keyboard.press('e'); await p.waitForTimeout(120);
      ok(await p.evaluate(() => TNC_UI.state.editing && !TNC_UI.state.wiz && document.getElementById('dlg-in').value === 'L Z+50 R0 FMAX M3'), `${M}: a Cartesian L block opens on the text line as before`);
      await p.click('#sks .sk[data-a="redlg"]'); await p.waitForTimeout(120);
      w = await wiz(); ok(w.on && w.at === 4 && /COORDINATES/.test(w.ask) && w.ph === 'Z+50' && w.sys === '', `${M}: DIALOG reopens it in the Cartesian dialog (no polar label)`, JSON.stringify(w));
      await p.keyboard.press('Escape'); await p.keyboard.press('2');
    }
    /* English screen: decimal point, F MAX */
    await p.evaluate(() => TNC_SETTINGS.set('lang', 'en')); await p.waitForTimeout(200);
    ok(await row(/^LP /) === 'LP PR+57 PA+157,5 R0 F MAX ; KOMMA, 1.5', `${L}: a block typed with a comma is shown as typed in English too`, await row(/^LP /));
    await p.evaluate(() => TNC_UI.open('POLAREN', 'BEGIN PGM POLAREN MM\nCC X+0 Y+0\nLP PR+57 PA+157.5 R0 FMAX\nEND PGM POLAREN MM', {})); await p.waitForTimeout(200);
    ok(await row(/^LP /) === 'LP PR+57 PA+157.5 R0 F MAX', `${L}: English screen: "LP PR+57 PA+157.5 R0 F MAX"`, await row(/^LP /));
    await p.keyboard.press('1'); await p.click('#plist .blk[data-i="2"]'); await p.keyboard.press('e'); await p.waitForTimeout(120);
    const en = await wiz(); ok(en.sys === 'Polar coordinates' && en.ph === '57', `${L}: English label "Polar coordinates"`, JSON.stringify(en));
    await p.keyboard.press('Escape');
    ok(errs.length === 0, `${L}: no page errors`, errs.slice(0, 3).join(' | '));
  } catch (e) { ok(false, `${L} crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  finally { await ctx.close(); try { rmSync(out, { recursive: true, force: true }); } catch {} }
}

/* ---- cutting-force zones (sim/zones.js, tnc-core force.rs zone): map, load bars, stall, snapped tool, unknown ---- */
async function zoneChecks(browser, tag) {
  const L = `[${tag}] zones`;
  const slot = (t) => `BEGIN PGM ZONE MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL ${t} Z S2000\nL Z+50 R0 FMAX M3\nL X-10 Y+40 R0 FMAX\nL Z-5 R0 FMAX\nL X+110 Y+40 R0 F600\nL Z+50 R0 FMAX M2\nEND PGM ZONE MM`;
  const win = { vc: [50, 150], fz: [0.05, 0.15] };
  async function cut(o) {
    const storage = { 'tnc426.material': o.mat || 'steel' }; if (o.data) storage['tnc.zones.v1'] = JSON.stringify(o.data);
    const sp = await simPage(browser, { width: o.w || 1440, height: o.w ? 844 : 900, lang: o.lang || 'en', storage });
    const { page } = sp;
    await page.evaluate((p) => TNC_UI.open('ZONE', p, {}), slot(o.tool || 5)); await page.waitForTimeout(200);
    await page.evaluate(() => { TNC_UI.state.speed = 2; TNC_UI.exec('start'); });
    await page.waitForFunction(() => !TNC_UI.state.running || (TNC_UI.state.pos.z < -4 && TNC_UI.state.pos.x > 30), null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => TNC_UI.exec('stop')); await page.waitForTimeout(250);
    const st = await page.evaluate(() => ({ zone: TNC_ZONES.last && TNC_ZONES.last.zone, forces: !!(TNC_ZONES.last && TNC_ZONES.last.forces), tag: document.getElementById('z-tag').textContent,
      why: document.getElementById('z-why').textContent, bars: [...document.querySelectorAll('#z-bars .zbar')].map((b) => b.dataset.s + ':' + b.querySelector('.zv').textContent),
      map: document.getElementById('z-map').getAttribute('aria-label'), state: document.getElementById('run-state').textContent,
      alarm: document.getElementById('alarm').hidden ? '' : document.getElementById('alarm').textContent, shake: TNC_UI.state.shake, x: TNC_UI.state.pos.x }));
    return { ...sp, st };
  }
  try {
    /* no data: every limit unknown, the reason names what would settle it */
    let r = await cut({});
    ok(r.st.zone === 'unknown' && r.st.forces && /^UNKNOWN$/.test(r.st.tag) && /No data here — would settle it: .*spindle power/.test(r.st.why), `${L}: a steel slot with no machine or tool data is UNKNOWN and says what would settle it`, JSON.stringify(r.st));
    ok(r.st.bars.length === 3 && r.st.bars.every((b) => /^unknown:.*limit unknown$/.test(b)) && /UNKNOWN/.test(r.st.map), `${L}: the load bars carry the force numbers and "limit unknown"; the map's name carries the zone`, r.st.bars.join(' | '));
    ok(await r.page.evaluate(() => { const m = document.getElementById('z-map'); m.focus(); return document.activeElement === m && m.getAttribute('role') === 'img'; }), `${L}: the map is reachable by keyboard and has a text name`);
    ok(r.errors.length === 0, `${L}: no page errors`, r.errors.slice(0, 3).join(' | '));
    await r.ctx.close();
    /* a ball mill: the force answer is unknown, so map and bars say unknown, never a number */
    r = await cut({ tool: 22, data: { spindle: { 426: { power: 0.01, torque: 0.01 } }, tool: { '426|22': { force: 1 } } } });
    ok(r.st.zone === 'unknown' && !r.st.forces && r.st.bars.every((b) => b === 'unknown:unknown') && /ball mills/.test(r.st.why) && !/STALL|BROKEN/.test(r.st.state), `${L}: a ball mill cut answers unknown on the map and the bars, and stops nothing`, JSON.stringify(r.st));
    await r.ctx.close();
    /* FINE: stainless (one number from both sources), every limit and the tool maker's window typed in */
    r = await cut({ mat: 'stainless', data: { spindle: { 426: { power: 5, torque: 20 } }, tool: { '426|5': { force: 2000, ...win } } } });
    ok(r.st.zone === 'fine' && /^FINE$/.test(r.st.tag) && r.st.bars.every((b) => /^under:/.test(b)) && /PROGRAM END|FEED HOLD/.test(r.st.state) && !/STALL|BROKEN/.test(r.st.state), `${L}: stainless inside the window and under every limit is FINE`, JSON.stringify(r.st));
    await r.ctx.close();
    /* stall: power over the spindle's */
    r = await cut({ data: { spindle: { 426: { power: 1.2, torque: 20 } }, tool: { '426|5': { force: 2000, ...win } } } });
    ok(r.st.zone === 'never' && r.st.state === 'SPINDLE STALLED · FEED HOLD' && /Spindle stalls: power [\d.–]+ kW, this spindle has 1\.20\./.test(r.st.alarm) && r.st.x < 30, `${L}: power over the spindle's stalls it: feed hold, the plain line with the number`, JSON.stringify(r.st));
    ok(r.st.bars.some((b) => /^over:.*\/ 1\.20 kW$/.test(b)), `${L}: the power bar is over its limit`, r.st.bars.join(' | '));
    await r.ctx.close();
    /* snap: force over the tool's breaking load, no camera shake in reduced motion */
    r = await cut({ data: { spindle: { 426: { power: 5, torque: 20 } }, tool: { '426|5': { force: 700, ...win } } } });
    ok(r.st.state === 'TOOL BROKEN · FEED HOLD' && /Tool snaps: force [\d–]+ N, this tool takes 700\./.test(r.st.alarm) && r.st.shake === 0, `${L}: force over the tool's breaking load snaps it: the plain line, no shake in reduced motion`, JSON.stringify(r.st));
    /* feed override 0 %: the feed is held, nothing is cut (it must not count as 100 %) */
    const held = await r.page.evaluate(() => { const S = TNC_UI.state, keep = S.ovr; S.ovr = 100; const a = TNC_ZONES.measure(); S.ovr = 0; const b = TNC_ZONES.measure(); S.ovr = keep; return { at100: !!(a && a.vf > 0), at0: b }; });
    ok(held.at100 && held.at0 === null, `${L}: feed override 0 % measures no cut`, JSON.stringify(held));
    /* the limits stay with T5 on this machine when its name and radius are edited in the tool table */
    const kept = await r.page.evaluate(() => { TNC_UI.tools.set(TNC_UI.tools.get().map((t) => t.t === 5 ? { ...t, name: 'RENAMED', r: t.r + 1 } : t));
      TNC_ZONES.limits(); return { n: document.getElementById('z-n').value, keys: Object.keys(JSON.parse(localStorage.getItem('tnc.zones.v1')).tool) }; });
    ok(kept.n === '700' && kept.keys.join() === '426|5', `${L}: a tool's limits are kept under machine and T number when its name and radius change`, JSON.stringify(kept));
    await r.ctx.close();
    /* limits saved before tools were keyed by machine (bare T number) are carried over on first load, once */
    r = await cut({ data: { spindle: { 426: { power: 5, torque: 20 } }, tool: { 5: { force: 700, ...win }, '430|5': { force: 9 } } } });
    ok(r.st.state === 'TOOL BROKEN · FEED HOLD' && /this tool takes 700\./.test(r.st.alarm), `${L}: old saved tool limits still apply after the update`, JSON.stringify(r.st));
    const mig = await r.page.evaluate(() => JSON.parse(localStorage.getItem('tnc.zones.v1')).tool);
    ok(Object.keys(mig).sort().join() === '426|5,430|5' && mig['426|5'].force === 700 && mig['426|5'].vc[1] === 150 && mig['430|5'].force === 9, `${L}: the old entry moves to machine|T, the bare key goes, an entry already stored the new way is not overwritten`, JSON.stringify(mig));
    await r.page.reload(); await r.page.waitForFunction(() => window.TNC_ZONES && TNC_ZONES.limits);
    const again = await r.page.evaluate(() => ({ same: localStorage.getItem('tnc.zones.v1'), second: TNC_ZONES.migrate(JSON.parse(localStorage.getItem('tnc.zones.v1')), TNC_UI.machines()) }));
    ok(again.same === JSON.stringify(mig === null ? null : { spindle: { 426: { power: 5, torque: 20 } }, tool: mig }) && again.second === false, `${L}: a second load migrates nothing and leaves the stored data as it was`, JSON.stringify(again));
    await r.ctx.close();
    /* Swedish */
    r = await cut({ lang: 'sv', data: { spindle: { 426: { power: 1.2 } } } });
    ok(/Spindeln stannar: effekt [\d,–]+ kW, spindeln har 1,20\./.test(r.st.alarm) && /SPINDELN STANNADE/.test(r.st.state), `${L}: Swedish: the reason and the state, with a decimal comma`, JSON.stringify(r.st));
    await r.ctx.close();
    /* phone: the card in the Status workspace, no sideways scroll; typing a limit is kept */
    r = await cut({ w: 390, data: { spindle: { 426: { power: 1.2 } } } });
    await r.page.click('#mt-side'); await r.page.waitForTimeout(200);
    await r.page.evaluate(() => document.getElementById('zcard').scrollIntoView());
    const o = await overflow(r.page);
    ok(o.sw <= o.cw && await r.page.evaluate(() => { const c = document.getElementById('zcard').getBoundingClientRect(); return c.width > 300 && c.right <= innerWidth; }), `${L}: 390 px: the card fits, no sideways scroll`, JSON.stringify(o));
    await r.page.click('#z-open'); await r.page.fill('#z-kw', '7,5'); await r.page.press('#z-kw', 'Tab');
    ok(await r.page.evaluate(() => JSON.parse(localStorage.getItem('tnc.zones.v1')).spindle['426'].power === 7.5), `${L}: a typed spindle power (decimal comma) is kept`);
    await r.ctx.close();
  } catch (e) { ok(false, `${L} crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
}

/* ---- chips and sparks from the force model (sim/chips.js, P3 part 5) ---- */
async function chipChecks(browser, tag) {
  const L = `[${tag}] chips`;
  const slot = (s, f) => `BEGIN PGM CHIPS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 5 Z S${s}\nL Z+50 R0 FMAX M3\nL X-10 Y+40 R0 FMAX\nL Z-4 R0 FMAX\nL X+110 Y+40 R0 F${f}\nL Z+50 R0 FMAX M2\nEND PGM CHIPS MM`;
  async function cut(o) {
    const storage = { 'tnc426.material': o.mat, 'tnc.zones.v1': JSON.stringify({ spindle: { 426: { power: 40, torque: 400 } }, tool: { '426|5': { force: 20000, vc: [80, 160], fz: [0.03, 0.1] } } }) };
    const sp = await simPage(browser, { width: 1440, height: 900, storage, motion: o.motion || 'reduce' });
    const { page } = sp;
    await page.evaluate((p) => TNC_UI.open('CHIPS', p, {}), slot(o.s, o.f)); await page.waitForTimeout(200);
    await page.evaluate(() => { TNC_UI.state.fx = true; TNC_UI.state.speed = 4; TNC_UI.exec('start'); });
    await page.waitForFunction(() => !TNC_UI.state.running || TNC_UI.state.pos.x > 50, null, { timeout: 30000 }).catch(() => {});
    const st = await page.evaluate(() => { const P = TNC_CHIPS.pools, flying = Object.keys(P).reduce((n, k) => { let c = 0; for (let i = 0; i < P[k].n; i++) if (P[k].st[i] === 0) c++; return n + c; }, 0);
      return { shape: TNC_CHIPS.last && TNC_CHIPS.last.shape, state: TNC_CHIPS.state, flying, fx: TNC_FX.instance.stats(), line: document.getElementById('z-chip').textContent }; });
    await page.evaluate(() => TNC_UI.exec('stop'));
    return { ...sp, st };
  }
  try {
    /* stainless (one number from both sources) at the right feed: coils; reduced motion: they lie by the cut, nothing flies */
    let r = await cut({ mat: 'stainless', s: 3183, f: 573 });
    const n = Object.values(r.st.state.counts).reduce((a, b) => a + b, 0);
    ok(r.st.shape === 'coil' && n > 10 && r.st.flying === 0 && r.st.state.sparks === 0 && r.st.fx.chips === 0, `${L}: reduced motion: stainless coils appear lying by the cut, none flies, no sparks, fx.js draws no cutting chips`, JSON.stringify({ shape: r.st.shape, n, flying: r.st.flying, fx: r.st.fx }));
    ok(/^Chips: small tight coils/.test(r.st.line), `${L}: the card names the chip`, r.st.line);
    ok(r.errors.length === 0, `${L}: no page errors`, r.errors.slice(0, 3).join(' | '));
    await r.ctx.close();
    /* a feed under the tool maker's window: ribbons that drag across the part and wrap the tool */
    r = await cut({ mat: 'stainless', s: 3183, f: 115, motion: 'no-preference' });
    ok(r.st.shape === 'ribbon' && r.st.state.strings > 0 && r.st.state.wrap > 0 && /the edge rubs/.test(r.st.line), `${L}: rubbing feed: long ribbons, strings on the part, a nest on the tool`, JSON.stringify(r.st.state));
    await r.ctx.close();
    /* titanium: sawtooth chips and white sparks counted from the power */
    r = await cut({ mat: 'titanium', s: 1592, f: 287, motion: 'no-preference' });
    ok(r.st.shape === 'saw' && r.st.state.sparks > 0 && /Sparks from [\d.]+ kW/.test(r.st.line), `${L}: titanium: sawtooth chips and sparks from the cutting power`, JSON.stringify({ shape: r.st.shape, sparks: r.st.state.sparks, line: r.st.line }));
    await r.ctx.close();
  } catch (e) { ok(false, `${L} crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
}

/* ---- coolant: 5 kinds, the wet look, the rule fed into the zones (sim/coolant.js, coolant-rules.js, P3 part 6) ---- */
async function coolantChecks(browser, tag) {
  const L = `[${tag}] coolant`;
  const slot = (m, tail = '') => `BEGIN PGM COOL MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 5 Z S8000\nL Z+50 R0 FMAX ${m}\nL X-10 Y+40 R0 FMAX\nL Z-4 R0 FMAX\nL X+110 Y+40 R0 F1500\n${tail}L Z+50 R0 FMAX M2\nEND PGM COOL MM`;
  async function cut(o) {
    const storage = { 'tnc426.material': 'steel', 'tnc.coolant.v1': JSON.stringify({ kind: o.kind, op: 'auto', thin: false }),
      'tnc.zones.v1': JSON.stringify({ spindle: { 426: { power: 40, torque: 400 } }, tool: { '426|5': { force: 20000, vc: [80, 400], fz: [0.03, 0.1] } } }) };
    const sp = await simPage(browser, { width: 1440, height: 900, storage, motion: o.motion || 'reduce' });
    const { page } = sp;
    await page.evaluate((p) => TNC_UI.open('COOL', p, {}), o.pgm || slot(o.m || 'M13')); await page.waitForTimeout(200);
    await page.evaluate(() => { TNC_UI.state.fx = true; TNC_UI.state.speed = 4; TNC_UI.exec('start'); });
    await page.waitForFunction(o.until || (() => !TNC_UI.state.running || TNC_UI.state.pos.x > 60), null, { timeout: 30000 }).catch(() => {});
    const st = await page.evaluate(() => ({ c: TNC_COOLANT.state, zone: TNC_ZONES.last && TNC_ZONES.last.zone, why: document.getElementById('z-why').textContent,
      cwhy: document.getElementById('c-why').textContent, fx: TNC_FX.instance.stats(), kinds: [...document.querySelectorAll('#c-kind option')].map((x) => x.value) }));
    await page.evaluate(() => TNC_UI.exec('stop'));
    return { ...sp, st };
  }
  try {
    /* flood in a rough cut: wet, pooled, a sheet off the edges, steam on the hot cut; NEVER FINE with Sandvik's reason */
    let r = await cut({ kind: 'flood', motion: 'no-preference' });
    ok(r.st.kinds.join() === 'flood,through,mist,air,dry', `${L}: the card offers the five kinds`, r.st.kinds.join());
    ok(r.st.c.liquid && r.st.c.wet > 0.2 && r.st.c.pool > 0 && r.st.c.sheet > 0 && r.st.c.steam > 0 && r.st.fx.coolant > 0, `${L}: flood: wet film, pools, a sheet off the edges, steam, fx.js's jet`, JSON.stringify(r.st.c));
    ok(r.st.zone === 'never' && /Rough milling with cutting fluid/.test(r.st.why) && /Sandvik/.test(r.st.why) && /Rough milling operations should always be run dry/.test(r.st.cwhy), `${L}: flood in rough milling is NEVER FINE, the card names the reason, the source and its words`, r.st.zone + ' | ' + r.st.why + ' | ' + r.st.cwhy);
    ok(r.errors.length === 0, `${L}: no page errors`, r.errors.slice(0, 3).join(' | '));
    await r.ctx.close();
    /* reduced motion: the film and pools stay, nothing flies */
    r = await cut({ kind: 'through' });
    ok(r.st.c.reduced && r.st.c.wet > 0.2 && r.st.c.drops === 0 && r.st.fx.coolant === 0, `${L}: reduced motion, through the tool: wet film, no flying spray, no fx.js jet`, JSON.stringify({ c: r.st.c, fx: r.st.fx }));
    await r.ctx.close();
    r = await cut({ kind: 'through', motion: 'no-preference' });
    ok(r.st.c.drops > 0 && r.st.fx.coolant === 0, `${L}: through the tool: a spray from the cutter, no nozzle jet`, JSON.stringify({ drops: r.st.c.drops, fx: r.st.fx }));
    await r.ctx.close();
    /* dry: nothing wet, the rule says fine for rough milling dry */
    r = await cut({ kind: 'flood', m: 'M3' });
    ok(r.st.c.live === 'dry' && r.st.c.wet === 0 && r.st.c.steam === 0 && /Rough milling dry/.test(r.st.cwhy) && r.st.zone !== 'never', `${L}: coolant off is dry: nothing wet, the rough-milling rule is met`, JSON.stringify({ c: r.st.c, zone: r.st.zone, why: r.st.cwhy }));
    await r.ctx.close();
    /* mist in a finishing cut of stainless... here steel rough with mist: fine by the rule; the zone keeps the engine's word */
    r = await cut({ kind: 'mist', motion: 'no-preference' });
    ok(r.st.c.live === 'mist' && r.st.c.mist > 0 && r.st.c.pool === 0 && r.st.c.sheet === 0 && /air or oil mist/.test(r.st.cwhy), `${L}: mist: a fine cloud, a sheen, no pools, no sheet`, JSON.stringify({ c: r.st.c, why: r.st.cwhy }));
    await r.ctx.close();
    /* coolant on and off in one tool's rough cuts: the edge cracks, NEVER FINE */
    r = await cut({ kind: 'flood', pgm: slot('M13', 'L Z+2 R0 FMAX M9\nL X-10 Y+15 R0 FMAX\nL Z-4 R0 FMAX\nL X+110 Y+15 R0 F1500\n'), until: () => !TNC_UI.state.running || (TNC_UI.state.pos.y < 16 && TNC_UI.state.pos.x > 50) });
    ok(r.st.c.switching && r.st.zone === 'never' && /switched on and off/.test(r.st.why), `${L}: coolant switched on and off in rough milling: NEVER FINE, the edge cracks`, JSON.stringify({ sw: r.st.c.switching, zone: r.st.zone, why: r.st.why }));
    await r.ctx.close();
  } catch (e) { ok(false, `${L} crashed`, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); }
}

/* TNC_UI_ONLY=io,regress,… runs only those sections (development); unset = everything */
const want = (n) => !process.env.TNC_UI_ONLY || process.env.TNC_UI_ONLY.split(',').includes(n);
/* no browser is a failure, not "0 failed": TNC_UI_ALLOW_NO_BROWSER=1 turns a missing Chromium into a skip (WebKit is optional) */
for (const [type, tag] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
  const got = await launch(type);
  if (!got) {
    if (type === chromium && process.env.TNC_UI_ALLOW_NO_BROWSER !== '1') { fail++; failures.push('[chromium] not found: install Playwright\'s Chromium or set PW_CHROMIUM to a chrome executable (TNC_UI_ALLOW_NO_BROWSER=1 to skip)'); console.log('  FAIL  [chromium] browser not found'); }
    else skipped(`[${tag}] all checks`, `${tag} not installed for Playwright`);
    continue;
  }
  const { b, exe } = got;
  console.log(`\n== ${tag} ${b.version()} — ${exe} ==`);
  try {
    if (want('layout')) await layoutChecks(b, tag);
    if (want('phone')) { if (type === chromium) await phoneFlows(b, tag); else skipped(`[${tag}] phone flows`, 'swipe tests drive the CDP touch pipeline (Chromium only)'); }
    if (want('desktop')) await desktopFlows(b, tag);
    if (want('ai')) await aiOffline(b, tag);
    if (want('io')) await ioFlows(b, tag);
    if (want('regress')) await regressionChecks(b, tag);
    if (want('business')) { await businessChecks(b, tag); await reachChecks(b, tag); await serbianChecks(b, tag); }
    if (want('polar')) await polarFlow(b, tag);
    if (want('zones')) await zoneChecks(b, tag);
    if (want('chips')) await chipChecks(b, tag);
    if (want('coolant')) await coolantChecks(b, tag);
    if (want('axe')) await axeScan(b, tag);
    if (want('server')) await serverChecks(b, tag);
  } catch (e) { fail++; failures.push(`[${tag}] crashed: ${e.stack || e}`); console.log(e); }
  await b.close();
}
if (pass === 0 && fail === 0 && process.env.TNC_UI_ALLOW_NO_BROWSER !== '1') { fail++; failures.push('no check ran'); }
console.log(`\n${pass} passed · ${fail} failed · ${skip} skipped   (screenshots: local/ui-shots/)`);
if (fail) { console.log('\nFAILURES\n' + failures.map((f) => '  - ' + f).join('\n')); process.exit(1); }
