#!/usr/bin/env node
/* The personal code (sim/unlock.js): the paid simulator on one browser, on the one offline file (file://, no account = free):
 *   node tests/ui/unlimited.mjs            after python3 build.py
 * Uses a test-only code through the page's seam (window.TNC_UNLOCK_HASHES before the file loads); the real codes are
 * never in a test. Checks: the line under the speed buttons, keyboard only (open, Esc, a wrong code, the right code with
 * other case and dashes), the plan flips to paid through tier.js's "code" source and stays paid when the host says free,
 * a reload keeps it, Turn off, ?code= and ?code=off taken out of the address, the plain-script SHA-256 when the page has
 * no crypto.subtle, a paid account hides the line, 390 px with 44 px targets and no sideways scroll, Swedish.
 * TNC_SHOTS=<folder> saves the pictures. */
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python3 build.py'); process.exit(1); }
const SHOTS = process.env.TNC_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, detail = '') => { if (c) { pass++; console.log('  ok    ' + name); } else { fail++; console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); } };

const TEST_CODE = 'Test-Only-Unlock-7', NORM = 'TESTONLYUNLOCK7';
const HASH = createHash('sha256').update('tnc-sim-unlock:' + NORM).digest('hex');
const LINE_EN = 'Free: real time, as at the machine. Paid: fast forward to 50× and jump to a block.';
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: ARGS }).catch((e) => {
  if (process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM)) return chromium.launch({ args: ARGS, executablePath: process.env.PW_CHROMIUM });
  throw e; });

async function context({ width = 1440, height = 900, lang = 'en', noSubtle = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width <= 900, hasTouch: width <= 900, deviceScaleFactor: 1, reducedMotion: 'reduce', offline: true });
  await ctx.addInitScript(([lang, hash, noSubtle]) => {
    try { if (!sessionStorage.getItem('t.set')) { localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: 1 })); sessionStorage.setItem('t.set', '1'); } } catch {}
    window.TNC_UNLOCK_HASHES = [hash];
    if (noSubtle) try { Object.defineProperty(Crypto.prototype, 'subtle', { get: () => undefined, configurable: true }); } catch {}
  }, [lang, HASH, noSubtle]);
  return ctx;
}
async function open(ctx, query = '') {
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(pathToFileURL(SIM).href + query);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5 && document.getElementById('unlock-line'), null, { timeout: 30000 });
  await page.waitForTimeout(150);                                  // the stored code's check is a promise
  return { page, errors };
}
const view = (page) => page.evaluate(() => {
  const vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && e.offsetParent !== null; };
  return { tier: TNC_TIER.get(), source: TNC_TIER.source(), speed: TNC_UI.state.speed,
    locked: [...document.querySelectorAll('#spd button')].filter((b) => b.getAttribute('aria-disabled') === 'true').map((b) => b.dataset.s).join(),
    note: document.getElementById('spd-note').hidden ? '' : document.getElementById('spd-note').textContent.trim(),
    line: vis('unlock-line'), have: vis('unlock-have'), form: vis('unlock-form'), on: vis('unlock-on'), off: vis('unlock-off'),
    haveText: document.getElementById('unlock-have').textContent, onText: document.getElementById('unlock-on').textContent,
    msg: document.getElementById('unlock-msg').textContent, live: document.getElementById('sr-live').textContent,
    focus: document.activeElement && document.activeElement.id, stored: localStorage.getItem('tnc.unlock.v1'),
    href: location.href, subtle: !!(window.crypto && crypto.subtle), secure: window.isSecureContext };
});
const until = (page, fn, arg, ms = 5000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const shot = async (page, name) => { if (SHOTS) { await page.evaluate(() => document.getElementById('unlock-line').scrollIntoView({ block: 'center' })); await page.screenshot({ path: join(SHOTS, name) }); } };

// ---------- desktop, English, keyboard only ----------
console.log('Keyboard, 1440 px, English');
{
  const ctx = await context();
  let { page, errors } = await open(ctx);
  let v = await view(page);
  console.log('  info  file:// page: crypto.subtle ' + (v.subtle ? 'present' : 'absent') + ', isSecureContext ' + v.secure);
  ok(v.tier === 'free' && v.source === '', 'no account, no code: free', v.tier + ' ' + v.source);
  ok(v.note === LINE_EN, '#spd-note keeps its line', v.note);
  ok(v.line && v.have && !v.form && !v.on && !v.off, 'free: one button "I have a code", the field closed');
  ok(v.haveText === 'I have a code', 'the button says so in English', v.haveText);
  await shot(page, 'unlock-free-1440.png');

  await page.focus('#unlock-have'); await page.keyboard.press('Enter');
  v = await view(page);
  ok(v.form && v.focus === 'unlock-code', 'Enter on the button opens the field and puts the cursor in it', v.focus);
  ok(await page.evaluate(() => { const i = document.getElementById('unlock-code'); return !!(i.labels && i.labels.length && i.labels[0].textContent); }), 'the field has a label');
  await page.keyboard.press('Escape');
  v = await view(page);
  ok(!v.form && v.focus === 'unlock-have' && v.tier === 'free', 'Esc closes it, back on the button, still free', v.focus);

  await page.keyboard.press('Enter');
  await page.keyboard.type('NOT-THE-CODE-1'); await page.keyboard.press('Enter');
  ok(await until(page, () => document.getElementById('unlock-msg').textContent !== ''), 'a wrong code gets an answer');
  v = await view(page);
  ok(v.tier === 'free' && v.stored === null, 'a wrong code: still free, nothing stored', v.tier + ' ' + v.stored);
  ok(/not right/.test(v.msg) && await until(page, () => /not right/.test(document.getElementById('sr-live').textContent)), 'and it is said on the line and through the live line', v.msg);
  ok(v.focus === 'unlock-code', 'the cursor stays in the field');

  await page.fill('#unlock-code', ''); await page.keyboard.type(TEST_CODE.toLowerCase().replace(/-/g, ' - ')); await page.keyboard.press('Enter');
  ok(await until(page, () => TNC_TIER.paid()), 'the right code, in other case with dashes and spaces: paid');
  v = await view(page);
  ok(v.source === 'code' && v.locked === '' && v.note === '', 'source "code": every speed open, the free line gone', v.source + ' ' + v.locked);
  ok(v.on && v.off && !v.have && !v.form, 'the line now says "Personal code on this browser · Turn off"');
  ok(v.onText === 'Personal code on this browser' && v.focus === 'unlock-off', 'its words, and the focus on Turn off', v.onText + ' ' + v.focus);
  ok(await until(page, () => /accepted/.test(document.getElementById('sr-live').textContent)), 'the live line says it was accepted');
  ok(v.stored === NORM, 'the code is kept on this browser (tnc.unlock.v1)');
  await page.keyboard.press('8');
  ok((await view(page)).speed === 50, 'the 8 key now runs at 50x');
  await page.evaluate(() => TNC_TIER.set('free', { from: 'host' }));
  ok((await view(page)).tier === 'paid', 'the host saying free (tnc:plan, no account) leaves the code in force');
  await shot(page, 'unlock-on-1440.png');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await page.close();

  ({ page, errors } = await open(ctx));
  v = await view(page);
  ok(v.tier === 'paid' && v.source === 'code' && v.on, 'a reload checks the stored code again: still paid');
  await page.focus('#unlock-off'); await page.keyboard.press('Enter');
  v = await view(page);
  ok(v.tier === 'free' && v.stored === null && v.have && v.focus === 'unlock-have', 'Turn off: free, forgotten, focus back on "I have a code"', v.tier + ' ' + v.stored + ' ' + v.focus);
  ok(await until(page, () => /turned off/.test(document.getElementById('sr-live').textContent)), 'and the live line says so');
  await page.close();

  ({ page, errors } = await open(ctx, '?code=' + TEST_CODE));
  v = await view(page);
  ok(v.tier === 'paid' && v.stored === NORM, '?code= in the address: paid and kept');
  ok(!/code=/.test(v.href), 'the code is taken out of the address bar', v.href);
  await page.close();
  ({ page, errors } = await open(ctx, '?code=off'));
  v = await view(page);
  ok(v.tier === 'free' && v.stored === null && !/code=/.test(v.href), '?code=off forgets it and leaves the address clean', v.href);
  await page.close();

  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('t.bad')) { localStorage.setItem('tnc.unlock.v1', 'WRONG1'); sessionStorage.setItem('t.bad', '1'); } } catch {} });
  ({ page, errors } = await open(ctx));
  v = await view(page);
  ok(v.tier === 'free' && v.stored === null, 'a stored code that does not match is forgotten on load', v.stored);
  await page.evaluate(() => TNC_TIER.set('paid', { from: 'host' }));
  v = await view(page);
  ok(!v.line && v.source === 'host', 'a paid account (tnc:plan paid) needs no code: the line is hidden');
  await page.evaluate(() => TNC_TIER.set('free', { from: 'host' }));
  ok((await view(page)).line, 'and it comes back when the plan is free again');
  await page.close();
  await ctx.close();
}

// ---------- no crypto.subtle: the plain-script SHA-256 ----------
console.log('No crypto.subtle (the plain-script SHA-256)');
{
  const ctx = await context({ noSubtle: true });
  const { page, errors } = await open(ctx);
  ok(!(await view(page)).subtle, 'the page has no crypto.subtle');
  await page.click('#unlock-have'); await page.fill('#unlock-code', TEST_CODE); await page.press('#unlock-code', 'Enter');
  ok(await until(page, () => TNC_TIER.paid()), 'the code is still accepted');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

// ---------- phone, Swedish ----------
console.log('390 px, Swedish');
{
  const ctx = await context({ width: 390, height: 844, lang: 'sv' });
  const { page, errors } = await open(ctx);
  let v = await view(page);
  ok(v.haveText === 'Jag har en kod', 'Swedish: "Jag har en kod"', v.haveText);
  await page.click('#unlock-have');
  const h = await page.evaluate(() => ['unlock-have', 'unlock-code'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().height)));
  ok(h.every((x) => x >= 44), 'targets at least 44 px tall on a phone', h.join());
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '390 px: no sideways scroll with the field open');
  await shot(page, 'unlock-field-390.png');
  await page.fill('#unlock-code', TEST_CODE); await page.press('#unlock-code', 'Enter');
  ok(await until(page, () => TNC_TIER.paid()), 'paid');
  v = await view(page);
  ok(v.onText === 'Personlig kod i den här webbläsaren', 'Swedish on-line', v.onText);
  ok(await page.evaluate(() => Math.round(document.getElementById('unlock-off').getBoundingClientRect().height) >= 44), 'Stäng av is 44 px tall');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '390 px: no sideways scroll with the code on');
  await shot(page, 'unlock-on-390.png');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
