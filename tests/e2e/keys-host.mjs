#!/usr/bin/env node
/* The simulator's shortcuts in the web app, where it sits in a frame: the operator does not see that border.
 *
 *   python build.py && npm run build:play && npm --prefix web run build && node tests/e2e/keys-host.mjs
 *
 * /work and a program page from the real tnc-server (tests/server.mjs finds the built binary) under the desktop shell's
 * CSP, /play from its edition build. Load, no click, press SPACE / S / R; click a control of the page around the
 * simulator, press again; type in a field of that page: the simulator does not move. TAB and the menu's own keys stay the page's.
 * Without a server binary /work comes from the vite dev server (then without the menu, which needs a server).
 * Chromium always, WebKit too when Playwright has it.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { webkit } from 'playwright';
import { catalogPort, serverBin, startServer } from '../server.mjs';
import { checks, launch, requireBuild, ROOT, serve } from './lib.mjs';

// KEYS_HOST_ROOT: another checkout's builds, e.g. an older one, to see what this test finds there
const FROM = process.env.KEYS_HOST_ROOT || ROOT, SIM = join(FROM, 'index.html'), WEB = join(FROM, 'web', 'dist');
if (!existsSync(SIM)) { console.error('index.html missing: run python build.py'); process.exit(1); }
const PROGRAM = ['BEGIN PGM KEYS MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 4 Z S3000', 'L Z+50 R0 FMAX M3', 'L X+10 Y+10 R0 FMAX',
  'L Z-1 R0 F100', 'L X+90 R0 F200', 'L Y+70 R0', 'L X+10 R0', 'L Y+10 R0', 'L Z+50 R0 FMAX M5', 'M30', 'END PGM KEYS MM'].join('\n');
const c = checks('keyboard shortcuts through the web app');

const context = async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('tnc.settings.v1')) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1 }));
  });
  return ctx;
};
let browserIs = '';   // WebKit draws the 3-D view in software here: a frame can take seconds
/** the simulator inside `sel`, when its program is on screen */
async function simIn(page, sel) {
  const frame = await (await page.waitForSelector(sel, { state: 'attached', timeout: 30000 })).contentFrame();
  for (const end = Date.now() + 30000; !/\/sim\//.test(frame.url()) && Date.now() < end;) await page.waitForTimeout(50);   // not the empty page it starts as
  await frame.waitForFunction(() => window.TNC_UI?.state?.res && document.querySelectorAll('#plist .blk').length > 3, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  return frame;
}
const state = (sim) => sim.evaluate(() => { const S = TNC_UI.state; return { cursor: S.cursor, running: S.running, mode: S.mode, t: S.t, raw: S.raw, editing: S.editing, line: document.getElementById('dlg-in').value, modal: document.querySelector('.modal:not([hidden])')?.id || '' }; });
const until = (sim, fn) => sim.waitForFunction(fn, null, { timeout: browserIs === 'webkit' ? 60000 : 4000 }).then(() => true, () => false);
/* the paid plan: on the free one the machine stops at the first tool change for the tool to be put in by hand */
const rest = (sim) => sim.evaluate(() => { TNC_TIER.set('paid'); document.querySelector('#modes [data-m=test]').click(); TNC_UI.exec('reset'); TNC_UI.state.cursor = 2; TNC_UI.state.k = null; });

/** SPACE starts and stops, S steps, 3 and 2 change the mode, R resets */
async function runs(page, sim, what) {
  const bad = [];
  await rest(sim);
  const press = async (key, name, fn) => { await page.keyboard.press(key); if (!(await until(sim, fn))) bad.push(name); };
  await press(' ', 'SPACE (start)', () => TNC_UI.state.running);
  await press(' ', 'SPACE (stop)', () => !TNC_UI.state.running);
  await press('r', 'R', () => TNC_UI.state.t === 0 && TNC_UI.state.k === 0);
  await rest(sim);
  await press('s', 'S', () => TNC_UI.state.cursor === 3);
  await press('Escape', 'ESC', () => !TNC_UI.state.running);
  await press('3', '3', () => TNC_UI.state.mode === 'single');
  await press('2', '2', () => TNC_UI.state.mode === 'test');
  await press('ArrowDown', '↓', () => TNC_UI.state.cursor > 0);
  return c.ok(!bad.length, what, bad.join(' · '));
}

async function work(browser, tag, base, hasMenu) {
  const ctx = await context(browser), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/work');
  let sim = await simIn(page, 'main.work iframe');
  await runs(page, sim, `${tag} /work, just loaded, no click: SPACE, R, S, ESC, 3, 2, ↓ act`);
  // the focus is in the frame, the frame has a name, and TAB gets out of it again
  c.ok(await page.evaluate(() => document.activeElement.tagName === 'IFRAME' && !!document.activeElement.title), `${tag} /work: the focus is in the simulator, and its frame has a title`);

  if (hasMenu) {
    const toggle = page.locator('.work-menu-toggle');
    await toggle.click();
    await page.waitForSelector('#work-menu', { timeout: 20000 });
    const outside = await page.evaluate(() => document.activeElement.tagName !== 'IFRAME');
    if (browserIs === 'webkit') console.log(`  info  ${tag} /work: after a click on the app's menu button the focus is ${outside ? 'outside' : 'still in'} the simulator`);   // WebKit gives a clicked button no focus
    else c.ok(outside, `${tag} /work: a click on the app's menu button puts the focus outside the simulator`);
    await runs(page, sim, `${tag} /work: after that click the same keys act, with the menu open`);
    c.ok(await page.evaluate(() => !document.getElementById('work-menu')), `${tag} /work: the first ESC closed the app's menu`);
    // ESC is used up by the menu: a running program goes on
    await toggle.click(); await rest(sim); await page.keyboard.press(' '); await until(sim, () => TNC_UI.state.running);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    c.ok((await state(sim)).running && (await page.evaluate(() => !document.getElementById('work-menu'))), `${tag} /work: ESC that closes the menu is not also NC STOP`);
    await page.keyboard.press('Escape');
    c.ok(await until(sim, () => !TNC_UI.state.running), `${tag} /work: the next ESC is NC STOP`);

    // the menu button reached with the keyboard keeps SPACE and ENTER, the rest are shortcuts
    await page.evaluate(() => document.activeElement.blur()); await toggle.focus(); await rest(sim);
    await page.keyboard.press(' '); await page.waitForTimeout(100);
    c.ok((await page.locator('#work-menu').count()) === 1 && !(await state(sim)).running, `${tag} /work: SPACE on the menu button reached with the keyboard opens the menu, not NC START`);
    await page.keyboard.press('3');
    c.ok(await until(sim, () => TNC_UI.state.mode === 'single'), `${tag} /work: 3 acts while that button has the focus`);
    await page.keyboard.press('Escape'); await page.keyboard.press('2');

    // CTRL+S and CTRL+O from out here: the simulator's, with what the browser needs for a download and a file dialog
    await toggle.click();
    let ev = page.waitForEvent('download', { timeout: 5000 }).then((d) => d.suggestedFilename(), () => ''); await page.keyboard.press('Control+s');
    c.ok(/\.H$/i.test(await ev), `${tag} /work: CTRL+S with the focus in the menu saves the program`, await ev);
    ev = page.waitForEvent('filechooser', { timeout: 5000 }).then(() => true, () => false); await page.keyboard.press('Control+o');
    c.ok(await ev, `${tag} /work: CTRL+O with the focus in the menu opens the file dialog`);

    // a block open on the block line: what is typed out here lands on that line, not nowhere
    await sim.evaluate(() => { document.querySelector('#modes [data-m=edit]').click(); TNC_UI.state.cursor = 2; });
    await sim.locator('#crt').focus(); await page.keyboard.press('e'); await until(sim, () => TNC_UI.state.editing);
    await sim.evaluate(() => { const i = document.getElementById('dlg-in'); i.value = 'L X+1'; i.setSelectionRange(5, 5); });
    await toggle.click(); await page.keyboard.type('23');
    c.ok(await until(sim, () => document.getElementById('dlg-in').value === 'L X+123'), `${tag} /work: typing goes on in the open block after a click on the menu button`, (await state(sim)).line);
    await page.keyboard.press('Escape'); await sim.evaluate(() => { if (TNC_UI.state.editing) document.querySelector('#sks [data-a=edesc]').click(); });

    // the window comes back to the front: the control that was clicked is still only clicked
    await page.reload(); sim = await simIn(page, 'main.work iframe'); await rest(sim);
    await sim.locator('#b-reset').click(); await toggle.focus(); await page.evaluate(() => document.querySelector('main.work iframe').focus());
    await page.keyboard.press(' ');
    c.ok(await until(sim, () => TNC_UI.state.running), `${tag} /work: RESET clicked, focus out and back: SPACE is NC START`);
    await page.keyboard.press('Escape');

    // TAB leaves the frame: from the last control of the simulator it reaches the app's menu button
    await sim.evaluate(() => { const all = [...document.querySelectorAll('button,input,select,summary,a[href],[tabindex="0"]')].filter((x) => x.checkVisibility() && x.tabIndex >= 0 && !x.disabled && !x.closest('[hidden],[inert]')); all[all.length - 1].focus(); });
    await page.keyboard.press('Tab');
    c.ok(await page.evaluate(() => document.activeElement.className === 'work-menu-toggle'), `${tag} /work: TAB goes from the simulator to the app's menu button`, await page.evaluate(() => document.activeElement.className || document.activeElement.tagName));
    await page.keyboard.press('Shift+Tab');
    c.ok(await page.evaluate(() => document.activeElement.tagName === 'IFRAME'), `${tag} /work: Shift+TAB goes back into it`);
  } else console.log(`  SKIP  ${tag} /work: the app's menu (no tnc-server binary)`);
  c.ok(!errors.length, `${tag} /work: no page error`, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** a page that shows the simulator among its own fields: the library's program page */
async function program(browser, tag, base) {
  const ctx = await context(browser);
  const up = await ctx.request.post(`${base}/api/v1/auth/signup`, { data: { email: `keys-${Date.now()}@shop.test`, name: 'Keys', password: 'correct horse' } });
  const made = await ctx.request.post(`${base}/api/v1/programs`, { data: { name: 'KEYS.H', machine: '430', content: PROGRAM } });
  if (!c.ok(up.ok() && made.ok(), `${tag} a signed-in user with a program`, `${up.status()} ${made.status()}`)) return ctx.close();
  const { id } = await made.json(), page = await ctx.newPage();
  await page.goto(`${base}/programs/${id}`);
  await page.locator('.ws-head .choice-b:nth-child(2)').click();
  const sim = await simIn(page, '.simframe iframe');
  c.ok(await until(sim, () => /^KEYS/.test(TNC_UI.program.name)), `${tag} program page: the program opens in the simulator`);
  c.ok(await page.evaluate(() => document.activeElement.tagName !== 'IFRAME'), `${tag} program page: the simulator does not take the focus from the page`);
  await runs(page, sim, `${tag} program page: after a click on a button of the page the keys act in the simulator`);
  const keep = async (name, sel, read) => {
    await rest(sim); await page.locator(sel).click(); const b = await state(sim); await page.keyboard.type('s 3r'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150); const a = await state(sim);
    c.ok(JSON.stringify(a) === JSON.stringify(b) && (await read()).includes('s 3r'), `${tag} program page: typing in ${name} stays there, the simulator does not move`, JSON.stringify([b, a]));
  };
  c.ok((await page.locator('.workspace input').count()) === 0, `${tag} program page: beside the simulator the editor is the only place to type (the note for a version is with the versions)`);
  await keep('the text editor', '.cm-content', () => page.locator('.cm-content').innerText());
  await ctx.close();
}

async function play(browser, tag, base) {
  const ctx = await context(browser), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/play');
  await page.locator('.land-start').click();
  await page.waitForSelector('.shop-canvas', { timeout: 30000 });
  if (await page.locator('.ob').count()) await page.keyboard.press('Escape');
  const sim = await simIn(page, '.shop-sim iframe');
  // on the workshop floor the keys are the workshop's
  await rest(sim); const b = await state(sim);
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('s'); await page.keyboard.press('3'); await page.waitForTimeout(200);
  c.ok(JSON.stringify(await state(sim)) === JSON.stringify(b), `${tag} /play: on the workshop floor S and 3 do nothing in the simulator`);
  await page.locator('.hud-rail button').first().click();
  await page.locator('.st-list li').first().getByRole('button', { name: 'Open the control' }).click();
  if (!c.ok(await page.waitForSelector('.shop[data-mode="machine"]', { timeout: browserIs === 'webkit' ? 60000 : 15000 }).then(() => true, () => false), `${tag} /play: the control opens`)) return ctx.close();
  await page.waitForTimeout(400);
  await runs(page, sim, `${tag} /play: the control opened, no click in it: the keys act`);
  await page.evaluate(() => document.activeElement.blur());
  await runs(page, sim, `${tag} /play: the focus fell back to the page: the keys act`);
  c.ok(!errors.length, `${tag} /play: no page error`, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/* ---------- where the pages come from ---------- */
async function workHost() {
  if (serverBin() && existsSync(join(WEB, 'index.html'))) {
    const csp = readFileSync(join(ROOT, 'desktop', 'src-tauri', 'src', 'lib.rs'), 'utf8').match(/const CSP: &str = "([\s\S]*?)";/)[1].replace(/\\\r?\n\s*/g, '');   // as in the desktop window
    const s = await startServer({ env: (port) => ({ TNC_SIM_FILE: SIM, TNC_WEB_DIR: WEB, TNC_CSP: csp, TNC_ALLOW_SIGNUP: 'true', TNC_ALLOWED_HOSTS: `127.0.0.1:${port}`, RUST_LOG: 'warn' }) });
    return { base: s.base, server: true, stop: s.stop };
  }
  console.log('  no tnc-server binary or no web/dist: /work comes from the vite dev server, without the menu');
  const port = catalogPort() || 5426, web = join(ROOT, 'web');
  const dev = spawn(process.execPath, [join(web, 'node_modules', 'vite', 'bin', 'vite.js'), '--mode', 'business', '--strictPort'], { cwd: web, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100 && !(await fetch(base + '/work').then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100));
  return { base, server: false, stop: async () => { dev.kill(); } };
}

const browsers = [['chromium', (await launch()).browser]];
if (existsSync(webkit.executablePath())) browsers.push(['webkit', await webkit.launch()]);
else console.log('  SKIP  webkit is not installed for Playwright');
const host = await workHost(), shop = await serve(FROM === ROOT ? requireBuild('play') : join(FROM, 'dist', 'play'));
try {
  for (const [name, browser] of browsers) {
    if (process.env.KEYS_BROWSER && process.env.KEYS_BROWSER !== name) continue;
    browserIs = name;
    for (const [part, run] of [['/work', () => work(browser, `[${name}]`, host.base, host.server)], ['program page', () => host.server && program(browser, `[${name}]`, host.base)], ['/play', () => play(browser, `[${name}]`, shop.url)]]) {
      try { await run(); } catch (e) { c.ok(false, `[${name}] ${part} ran to its end`, String(e.message).split('\n')[0]); }
    }
  }
} finally {
  for (const [, b] of browsers) await b.close();
  await shop.close();
  await host.stop();
}
process.exit(c.done());
