#!/usr/bin/env node
/* Retakes the screenshots in docs/shots/ (used by README.md and docs/MANUAL*.md) from the current edition builds.
 *
 *   npm run build:business && npm run build:play            once, when dist/ is missing or old
 *   cargo build --manifest-path server/Cargo.toml -p tnc-server   for the two AI shots (real server, mock provider)
 *   node scripts/docs-shots.mjs                              every shot
 *   node scripts/docs-shots.mjs business-phone play-stations only these (names without extension)
 *
 * One function per shot. Each opens a fresh browser context, so no shot carries state from another. Sizes are the
 * ones the docs were laid out for: 1440x900 at scale 1, phones 390x844 at scale 2, the workshop computer as its panel.
 * Swedish interface everywhere except business-serbian. Every request off 127.0.0.1 is refused. Servers bind to
 * 127.0.0.1 and are closed at the end, as is the browser.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, requireBuild, ROOT, serve } from '../tests/e2e/lib.mjs';
import { MOCK_KEY, startMock } from '../tests/ai/server-mock-provider.mjs';

const OUT = join(ROOT, 'docs', 'shots');
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const WAIT = 45000;
const JPG = { type: 'jpeg', quality: 82 };

const businessDir = requireBuild('business');
const playDir = requireBuild('play');
const servers = {};
let browser;

/* ---------- shared ---------- */

/** a context that reaches 127.0.0.1 only */
async function context(opts) {
  const ctx = await browser.newContext(opts);
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    return u.hostname === '127.0.0.1' || u.protocol === 'data:' || u.protocol === 'blob:' ? route.continue() : route.abort();
  });
  return ctx;
}
const save = (target, file, extra = {}) => target.screenshot({ path: join(OUT, file), ...(file.endsWith('.jpg') ? JPG : {}), ...extra });

/* ---------- Business ---------- */

/** the simulator's passing message (#toast, "BLOCK SAVED ...", "INSPECTOR OPEN") has faded, then the picture */
async function shoot(page, file) {
  const frame = page.frames().find((f) => f !== page.mainFrame()) ?? page.mainFrame();
  await frame.waitForFunction(() => !document.getElementById('toast')?.classList.contains('on'), null, { timeout: 15000 }).catch(() => {});
  if (page.viewportSize().width > 500) await page.mouse.move(900, 160); // no button left hovered by the last click
  await page.waitForTimeout(400);
  await save(page, file);
}

/**
 * /work of the Business build. `setup: false` leaves the first-run introduction for the page to show.
 * Returns the page and the simulator frame, booted, with the boot screen and the introduction out of the way.
 */
async function business({ opts = DESK, lang = 'sv', setup = true } = {}) {
  const ctx = await context(opts);
  await ctx.addInitScript(([lang, setup]) => {
    try {
      sessionStorage.setItem('tnc426.boot', '1');
      if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: setup ? 1 : 0 }));
    } catch {}
  }, [lang, setup]);
  const page = await ctx.newPage();
  await page.goto(servers.business.url + '/work');
  const sim = await (await page.waitForSelector('main.work > iframe', { timeout: WAIT })).contentFrame();
  await sim.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: WAIT });
  await page.waitForTimeout(600);
  if (setup && (await sim.locator('#setup:not([hidden])').count())) await sim.click('#setup-skip');
  await page.waitForTimeout(400);
  return { ctx, page, sim };
}

/** NAMEPLATE.H (the program a new profile opens) run to its end at speed MAX in FULL RUN */
async function runToEnd(sim) {
  await sim.click('#modes [data-m="full"]');
  await sim.click('#spd [data-s="0"]');
  await sim.evaluate(() => window.TNC_UI.exec('reset'));
  await sim.click('#b-start');
  await sim.waitForFunction(() => { const r = window.TNC_UI.runState(); return r.done && !r.running; }, null, { timeout: 180000 });
  await sim.waitForTimeout(2800); // the end-of-run message has left the soft keys
}

async function shotFirstRun() {
  const { ctx, page, sim } = await business({ setup: false });
  await sim.waitForSelector('#setup:not([hidden])', { timeout: WAIT });
  await page.waitForTimeout(800);
  await shoot(page, 'business-first-run.png');
  await ctx.close();
}

async function shotWorkspace() {
  const { ctx, page, sim } = await business();
  await runToEnd(sim);
  await shoot(page, 'business-workspace.png');
  await ctx.close();
}

async function shotInspector() {
  const { ctx, page, sim } = await business();
  await runToEnd(sim);
  await sim.click('#b-insp');
  await page.waitForTimeout(900);
  await shoot(page, 'business-inspector.png');
  await ctx.close();
}

async function shotEffects() {
  const { ctx, page, sim } = await business();
  await runToEnd(sim);
  await sim.click('#fxmenu > summary');
  await page.waitForTimeout(900);
  await shoot(page, 'business-effects.png');
  await ctx.close();
}

/** the program of the polar example, typed block by block as the manual says, up to the pole */
async function polarProgram(sim) {
  await sim.click('#b-new');
  await sim.click('#new-t-scratch');
  await sim.fill('#ns-name', 'POLAR');
  await sim.click('#ns-go');
  await sim.waitForFunction(() => window.TNC_UI.state.pgm === 'POLAR.H', null, { timeout: WAIT });
  const typed = ['BLK FORM 0.1 Z X-100 Y-100 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S2000', 'L Z+50 R0 FMAX M3', 'CC X+0 Y+0'];
  for (let i = 0; i < typed.length; i++) {
    if (i) await sim.locator('body').press('i');
    await sim.waitForFunction(() => !document.getElementById('dlg-in').disabled, null, { timeout: 3000 }).catch(() => {});
    await sim.fill('#dlg-in', typed[i]);
    await sim.press('#dlg-in', 'Enter');
    await sim.waitForTimeout(150);
  }
  // L, then P: the polar line; radius, angle, R0, feed MAX: the dialog then asks for the M function
  await sim.click('#sks .sk[data-a="w:L"]');
  await sim.waitForTimeout(120);
  const type = async (s) => { await sim.locator('#dlg-in').pressSequentially(s); await sim.waitForTimeout(80); };
  await type('P');
  await type('57');
  await sim.press('#dlg-in', 'Enter');
  await type('157,5');
  await sim.press('#dlg-in', 'Enter');
  await sim.click('#sks .sk[data-a="wv:R0"]');
  await type('MAX');
  await sim.press('#dlg-in', 'Enter');
  await sim.waitForFunction(() => /MISCELLANEOUS/.test(document.getElementById('dlg-pr').textContent), null, { timeout: 5000 });
}

async function shotPolarDialog() {
  const { ctx, page, sim } = await business();
  await polarProgram(sim);
  await page.waitForTimeout(500);
  await shoot(page, 'business-polar-dialog.png');
  await ctx.close();
}

async function shotPolarBlock() {
  const { ctx, page, sim } = await business();
  await polarProgram(sim);
  await sim.press('#dlg-in', 'Enter');
  await sim.waitForFunction(() => !window.TNC_UI.state.wiz && /^LP /m.test(window.TNC_UI.state.text), null, { timeout: 5000 });
  await page.waitForTimeout(600);
  await shoot(page, 'business-polar-block.png');
  await ctx.close();
}

async function shotHelpShortcuts() {
  const { ctx, page, sim } = await business();
  await sim.click('#b-help');
  await sim.click('#help-tabs [data-tab="keys"]');
  await page.waitForTimeout(600);
  await shoot(page, 'business-help-shortcuts.png');
  await ctx.close();
}

async function shotPhone() {
  const { ctx, page, sim } = await business({ opts: PHONE });
  await sim.click('#mt-gfx').catch(() => {});
  await page.waitForTimeout(900);
  await shoot(page, 'business-phone.png');
  await ctx.close();
}

async function shotNewProgram() {
  const { ctx, page, sim } = await business();
  await sim.click('#b-new');
  await sim.click('#new-t-scratch');
  await sim.fill('#ns-name', 'MY_PART');
  await page.waitForTimeout(500);
  await shoot(page, 'business-new-program.png');
  await ctx.close();
}

async function shotPrograms() {
  const { ctx, page, sim } = await business();
  await sim.click('#b-mgt');
  await page.waitForTimeout(600);
  await shoot(page, 'business-programs.png');
  await ctx.close();
}

async function shotToolTable() {
  const { ctx, page, sim } = await business();
  await sim.click('#b-tools');
  await page.waitForTimeout(600);
  await shoot(page, 'business-tool-table.png');
  await ctx.close();
}

async function settings(sim, tab) {
  await sim.click('#b-gear'); // the gear at the bottom left (the key is ",")
  await sim.waitForSelector('#m-set:not([hidden])', { timeout: 5000 });
  await sim.click(`#set-t-${tab}`);
}

async function shotSettings() {
  const { ctx, page, sim } = await business();
  await settings(sim, 'look');
  await page.waitForTimeout(600);
  await shoot(page, 'business-settings.png');
  await ctx.close();
}

async function shotSettingsGeneral() {
  const { ctx, page, sim } = await business();
  await settings(sim, 'general');
  await page.waitForTimeout(600);
  await shoot(page, 'business-settings-general.png');
  await ctx.close();
}

async function shot430WorkshopNight() {
  const { ctx, page, sim } = await business();
  await sim.evaluate(() => window.TNC_SETTINGS.set('env', 'workshop-night'));
  await sim.click('#mach-seg [data-m="430"]');
  await sim.waitForFunction(() => window.TNC_UI.state.machine === '430', null, { timeout: 5000 });
  await page.waitForTimeout(1200);
  await shoot(page, 'business-430-workshop-night.png');
  await ctx.close();
}

async function shotSerbian() {
  const { ctx, page, sim } = await business({ lang: 'sr' });
  await sim.waitForFunction(() => window.TNC_UI.lang === 'sr', null, { timeout: 5000 });
  await runToEnd(sim);
  await sim.click('#b-insp');
  await page.waitForTimeout(900);
  await shoot(page, 'business-serbian.png');
  await ctx.close();
}

/* ---------- Business, AI: the real server with the tests' mock provider (tests/ai/server-mock-provider.mjs) ---------- */

const fence = (s) => '```klartext\n' + s + '\n```';
const GOOD = ['BEGIN PGM SLOT MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', '; slot with the Ø12 cutter', 'TOOL CALL 5 Z S3000', 'L Z+50 R0 FMAX M3',
  'L X+10 Y+10 R0 FMAX', 'L Z-2 R0 F200', 'L X+90 F500', 'L Z+50 R0 FMAX M2', 'END PGM SLOT MM'].join('\n');

/** a server with an empty data folder (so no key stored), the Business simulator build and the mock provider */
async function aiServer() {
  await servers.ai?.close();
  const exe = process.platform === 'win32' ? 'tnc-server.exe' : 'tnc-server';
  const bin = [process.env.TNC_SERVER_BIN, process.env.CARGO_TARGET_DIR && join(process.env.CARGO_TARGET_DIR, 'debug', exe), join(ROOT, 'server', 'target', 'debug', exe)].filter(Boolean).find((p) => existsSync(p));
  if (!bin) throw new Error('tnc-server is not built: cargo build --manifest-path server/Cargo.toml -p tnc-server');
  const mock = await startMock(0);
  const free = await serve(tmpdir()); // borrow a free loopback port the way the static servers get theirs
  const port = free.port;
  await free.close();
  const data = mkdtempSync(join(tmpdir(), 'tnc-docs-shots-'));
  const env = { ...process.env };
  delete env.OPENROUTER_API_KEY;
  Object.assign(env, { TNC_BIND: `127.0.0.1:${port}`, TNC_DATA_DIR: data, TNC_WEB_DIR: join(data, 'no-web'), TNC_SIM_FILE: join(businessDir, 'sim', 'index.html'),
    TNC_OPENROUTER_BASE: mock.url, TNC_AI_DEFAULT_MODEL: 'mock/fast-one-v2', TNC_AI_MODELS: '', TNC_AI_MAX_TOKENS: '0', TNC_AI_MONTHLY_BUDGET_USD: '5',
    TNC_AI_RETRY_DELAY_MS: '50', TNC_AI_IDLE_TIMEOUT_MS: '20000', TNC_AI_MEASURE_TIMEOUT_MS: '10000', TNC_AI_JOB_TIMEOUT_MS: '60000' });
  const proc = spawn(bin, ['serve'], { env, cwd: data, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  const end = Date.now() + 20000;
  for (;;) {
    try { if ((await fetch(url + '/api/health')).ok) break; } catch {}
    if (Date.now() > end) throw new Error('tnc-server did not answer on ' + url);
    await new Promise((r) => setTimeout(r, 100));
  }
  servers.ai = {
    url, mock,
    close: async () => {
      servers.ai = null;
      proc.kill();
      await mock.close().catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
      try { rmSync(data, { recursive: true, force: true }); } catch {}
    },
  };
  return servers.ai;
}

/** the simulator from a fresh server, signed in as its first user, the AI tab of New program open */
async function aiTab() {
  const ai = await aiServer();
  const ctx = await context(DESK);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('tnc426.boot', '1'); if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'sv', setup: 1 })); } catch {} });
  const signup = await ctx.request.post(ai.url + '/api/v1/auth/signup', { data: { email: 'admin@shop.test', name: 'Admin', password: 'correct horse' } });
  if (signup.status() !== 201) throw new Error('could not sign up on the test server: ' + signup.status());
  const page = await ctx.newPage();
  await page.goto(ai.url + '/sim/?edition=business');
  await page.waitForSelector('#b-new', { timeout: WAIT });
  await page.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: WAIT });
  await page.waitForTimeout(400);
  if (await page.locator('#setup:not([hidden])').count()) await page.click('#setup-skip');
  await page.click('#b-new');
  await page.click('#new-t-ai');
  return { ctx, page, ai };
}

async function shotAiNoKey() {
  const { ctx, page } = await aiTab();
  await page.waitForSelector('#aigen-key', { state: 'visible', timeout: WAIT });
  await page.waitForSelector('#aigen-list .ag-m', { timeout: WAIT }).catch(() => {});
  await page.waitForTimeout(600);
  await shoot(page, 'business-ai-nokey.png');
  await ctx.close();
}

async function shotAiDone() {
  const { ctx, page, ai } = await aiTab();
  if (await page.locator('#aigen-key').isVisible().catch(() => false)) {
    await page.focus('#aigen-key');
    await page.keyboard.type(MOCK_KEY);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#aigen-key', { state: 'detached', timeout: WAIT });
  }
  await page.waitForSelector('#aigen-list .ag-m', { timeout: WAIT });
  ai.mock.reset();
  ai.mock.script.push({ text: fence(GOOD) }, { text: fence(GOOD) }, { text: fence(GOOD) });
  await page.fill('#aigen-prompt', 'Platta 100x100, spår 80 långt med fräs Ø12, 2 djupt');
  await page.click('#aigen-go');
  await page.waitForFunction(() => document.querySelector('#aigen-go')?.getAttribute('data-mode') === 'load' && !document.querySelector('#aigen-go').hidden, null, { timeout: 60000 });
  // the dialog body scrolled to its end: the stages, the result line and Ladda in view
  await page.evaluate(() => {
    for (let n = document.getElementById('aigen-steps'); n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY)) n.scrollTop = n.scrollHeight;
  });
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  await shoot(page, 'business-ai-done.png');
  await ctx.close();
}

/* ---------- Play ---------- */

/** the Play landing; `enter` goes through START into the workshop and past the introduction */
async function play({ opts = DESK, enter = true } = {}) {
  const ctx = await context(opts);
  const page = await ctx.newPage();
  await page.goto(servers.play.url + '/play');
  await page.waitForSelector('.land-start', { timeout: WAIT });
  if (!enter) return { ctx, page };
  await page.locator('.land-start').click();
  await page.waitForSelector('.shop-canvas', { timeout: WAIT });
  await page.waitForSelector('.ob', { timeout: WAIT });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.ob', { state: 'detached', timeout: WAIT });
  const sim = await (await page.waitForSelector('.shop-sim iframe', { state: 'attached', timeout: WAIT })).contentFrame();
  await sim.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: WAIT });
  if (await sim.locator('#setup:not([hidden])').count()) await sim.evaluate(() => document.getElementById('setup-skip').click());
  await page.waitForTimeout(1500); // the floor has drawn at full detail
  return { ctx, page, sim };
}
/** a button of a station in the Stations list */
async function station(page, target, action) {
  if (!(await page.locator('.st-list').count())) await page.locator('.hud-rail .hud-btn').first().click();
  const item = page.locator('.st-list li', { has: page.locator('h3', { hasText: target }) });
  await item.locator('.st-acts .hud-btn', { hasText: action }).first().click();
  await page.waitForTimeout(200);
}
const closeList = async (page) => { if (await page.locator('.st-list').count()) await page.keyboard.press('Escape'); };
/** "Gå dit": the camera walks to the station; done when the prompt names it */
async function goTo(page, target) {
  if (!(await page.locator('.st-list').count())) await page.locator('.hud-rail .hud-btn').first().click();
  await page.locator('.st-list li', { has: page.locator('h3', { hasText: target }) }).locator('.hud-quiet').click();
  await page.waitForFunction((n) => (document.querySelector('.hud-prompt')?.textContent ?? '').includes(n), target, { timeout: WAIT });
}

async function shotPlayLanding() {
  const { ctx, page } = await play({ enter: false });
  // the film's first frame or its poster is on screen
  await page.waitForFunction(() => { const v = document.querySelector('video'); return !v || v.readyState >= 2; }, null, { timeout: WAIT }).catch(() => {});
  await page.waitForTimeout(1500);
  await save(page, 'play-landing.jpg');
  await ctx.close();
}

async function shotPlayIntroduction() {
  const { ctx, page } = await play({ enter: false });
  await page.locator('.land-start').click();
  await page.waitForSelector('.shop-canvas', { timeout: WAIT });
  await page.waitForSelector('.ob', { timeout: WAIT });
  await page.waitForTimeout(2500);
  await save(page, 'play-introduction.jpg');
  await ctx.close();
}

async function shotPlayWorkshop() {
  const { ctx, page } = await play();
  await save(page, 'play-workshop.jpg');
  await ctx.close();
}

async function shotPlayAtMachine() {
  const { ctx, page } = await play();
  await goTo(page, 'fil15');
  await closeList(page);
  await page.mouse.move(5, 450);
  await page.waitForTimeout(1500);
  await save(page, 'play-at-machine.jpg');
  await ctx.close();
}

async function shotPlayControl426() {
  const { ctx, page, sim } = await play();
  await station(page, 'fil15', 'Öppna styrningen');
  await page.waitForSelector('.shop[data-mode="machine"]', { timeout: WAIT });
  await sim.waitForFunction(() => window.TNC_UI.state.machine === '426', null, { timeout: WAIT });
  await page.waitForTimeout(1500);
  await save(page, 'play-control-426.png');
  await ctx.close();
}

async function shotPlayPhonePad() {
  const ctx = await context(PHONE);
  const page = await ctx.newPage();
  await page.goto(servers.play.url + '/play');
  await page.waitForSelector('.land-start', { timeout: WAIT });
  await page.tap('.land-start');
  await page.waitForSelector('.shop-canvas', { timeout: WAIT });
  await page.tap('.ob .hud-quiet');
  await page.waitForSelector('.pad', { timeout: WAIT });
  await page.waitForTimeout(2000);
  await save(page, 'play-phone-pad.jpg');
  await ctx.close();
}

async function shotPlayOverview() {
  const { ctx, page } = await play();
  await page.locator('.hud-rail .hud-btn', { hasText: 'Vy' }).click();
  await page.locator('.view-list .hud-btn').nth(1).click();
  await page.waitForTimeout(400);
  if (await page.locator('.view-list').count()) await page.keyboard.press('Escape');
  await page.mouse.move(5, 450);
  await page.waitForTimeout(2500);
  await save(page, 'play-overview.jpg');
  await ctx.close();
}

async function shotPlayStations() {
  const { ctx, page } = await play();
  await page.locator('.hud-rail .hud-btn').first().click();
  await page.waitForSelector('.st-list', { timeout: WAIT });
  await page.waitForTimeout(700);
  await save(page, 'play-stations.jpg');
  await ctx.close();
}

async function shotPlayToolChange() {
  const { ctx, page } = await play();
  await station(page, 'Nyckeln', 'Ta upp');
  await goTo(page, 'fil15');
  await station(page, 'fil15', 'Öppna luckan');
  await station(page, 'fil15', 'Stoppa och lås');
  await station(page, 'fil15', 'Lossa verktyget');
  await page.waitForFunction(() => window.__tncPlay.game().stations.fil15.phase === 'loose', null, { timeout: 5000 }).catch(() => {});
  await page.locator('.st-list').evaluate((n) => { n.scrollTop = 0; });
  await page.waitForTimeout(1200);
  await save(page, 'play-tool-change.jpg');
  await ctx.close();
}

async function shotPlayMeasure() {
  const { ctx, page, sim } = await play();
  await station(page, 'Skjutmåttet', 'Ta upp');
  await station(page, 'fil15', 'Mät detaljen');
  await page.waitForSelector('.shop[data-mode="machine"]', { timeout: WAIT });
  await sim.waitForFunction(() => !document.body.classList.contains('focus'), null, { timeout: WAIT });
  await page.waitForTimeout(1800);
  await save(page, 'play-measure.png');
  await ctx.close();
}

async function shotPlayComputer() {
  const { ctx, page } = await play();
  await page.locator('.hud-rail .hud-btn', { hasText: 'Dator' }).click();
  await page.waitForSelector('.pc', { timeout: WAIT });
  await page.waitForTimeout(700);
  // the top of the panel, Save and load and the settings, at the 680 x 628 the manual was laid out for
  const box = await page.locator('.pc').boundingBox();
  await save(page, 'play-computer.png', { clip: { x: box.x, y: box.y, width: Math.min(box.width, 680), height: Math.min(box.height, 628) } });
  await ctx.close();
}

async function shotPlayCharacter() {
  const { ctx, page } = await play();
  await page.evaluate(() => window.__tncPlay.visit('boss'));
  await page.waitForSelector('.npc', { timeout: WAIT });
  await page.mouse.move(5, 450);
  await page.waitForTimeout(2000);
  await save(page, 'play-character.jpg');
  await ctx.close();
}

/* ---------- run ---------- */

const SHOTS = {
  'business-first-run': shotFirstRun,
  'business-workspace': shotWorkspace,
  'business-inspector': shotInspector,
  'business-effects': shotEffects,
  'business-polar-dialog': shotPolarDialog,
  'business-polar-block': shotPolarBlock,
  'business-help-shortcuts': shotHelpShortcuts,
  'business-phone': shotPhone,
  'business-new-program': shotNewProgram,
  'business-programs': shotPrograms,
  'business-tool-table': shotToolTable,
  'business-settings': shotSettings,
  'business-settings-general': shotSettingsGeneral,
  'business-430-workshop-night': shot430WorkshopNight,
  'business-serbian': shotSerbian,
  'business-ai-nokey': shotAiNoKey,
  'business-ai-done': shotAiDone,
  'play-landing': shotPlayLanding,
  'play-introduction': shotPlayIntroduction,
  'play-workshop': shotPlayWorkshop,
  'play-at-machine': shotPlayAtMachine,
  'play-control-426': shotPlayControl426,
  'play-phone-pad': shotPlayPhonePad,
  'play-overview': shotPlayOverview,
  'play-stations': shotPlayStations,
  'play-tool-change': shotPlayToolChange,
  'play-measure': shotPlayMeasure,
  'play-computer': shotPlayComputer,
  'play-character': shotPlayCharacter,
};

const asked = process.argv.slice(2).map((a) => a.replace(/\.(png|jpg)$/, ''));
const unknown = asked.filter((a) => !SHOTS[a]);
if (unknown.length) {
  console.error('unknown shot: ' + unknown.join(', ') + '\nknown: ' + Object.keys(SHOTS).join(', '));
  process.exit(2);
}
const todo = asked.length ? asked : Object.keys(SHOTS);
let failed = 0;
try {
  servers.business = await serve(businessDir);
  servers.play = await serve(playDir);
  // the workshop is 3-D: the machine's graphics card when there is one, else software rendering (lib.mjs)
  ({ browser } = await launch(['--use-angle=d3d11', '--enable-gpu']).catch(() => launch()));
  for (const name of todo) {
    const t0 = Date.now();
    try {
      await SHOTS[name]();
      console.log(`  ok    ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
      failed++;
      console.log(`  FAIL  ${name}: ${e.message.split('\n')[0]}`);
    }
  }
} finally {
  await browser?.close().catch(() => {});
  for (const s of Object.values(servers)) await s?.close?.().catch(() => {});
}
console.log(`\n${todo.length - failed} of ${todo.length} shots written to docs/shots/`);
process.exit(failed ? 1 : 0);
