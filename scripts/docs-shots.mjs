#!/usr/bin/env node
// new-because: the pictures the README and the manuals show were taken by a scratch script that was never tracked, so
// nobody could retake them when the simulator's look changed. This is that script: every picture under docs/shots/.
//
//   python build.py && npm run build:business && npm run build:play
//   cargo build --manifest-path server/Cargo.toml -p tnc-server          (only for the two AI pictures)
//   node scripts/docs-shots.mjs [--only=workspace,polar,...] [--out=<folder>]          (the names: ALL below)
//
// 1440 x 900 and Swedish, except the phone pictures (390 x 844 at 2x, touch) and business-serbian.png. From the builds as a
// user sees them: every state is reached by clicking, tapping and typing. The one seam used: where a picture shows a finished
// run, the run is on the paid plan (TNC_TIER.set('paid'), the call the web app makes for a paying account), because the free
// plan mills NAMEPLATE.H in real time (17 minutes). The AI pictures come from the real tnc-server with the mock provider of
// tests/ai/server-mock-provider.mjs: no network, no real key. play-character.jpg waits the five minutes the boss takes.
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MOCK_KEY } from '../tests/ai/server-mock-provider.mjs';
import { startServer } from '../tests/server.mjs';
import { launch, requireBuild, ROOT, serve } from '../tests/e2e/lib.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const RUN = ['workspace', 'inspector', 'effects', 'settings', 'general', 'shortcuts', 'newprogram', 'serbian', 'programs', 'night']; // after one finished run
const EDIT = ['tools', 'polar', 'polarblock'];
const FLOOR = ['landing', 'introduction', 'workshop', 'overview', 'stations', 'atmachine', 'computer', 'control', 'measure'];
const AI = ['ai', 'aidone'];
const ALL = [...RUN, ...EDIT, 'firstrun', 'phone', ...AI, ...FLOOR, 'toolchange', 'phonepad', 'character'];
const only = arg('only') ? arg('only').split(',') : ALL;
for (const o of only) if (!ALL.includes(o)) { console.error(`unknown picture "${o}" (${ALL.join(', ')})`); process.exit(2); }
const want = (k) => only.includes(k);
const any = (l) => l.some(want);
const out = arg('out') ? resolve(arg('out')) : join(ROOT, 'docs', 'shots');
mkdirSync(out, { recursive: true });
const VIEW = { width: 1440, height: 900 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const WAIT = 30000;

async function context(browser, allow = null, device = { viewport: VIEW, deviceScaleFactor: 1 }) {
  const ctx = await browser.newContext(device);
  // nothing from the network: the pictures must not change with the day they are taken
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    return (allow && u.startsWith(allow)) || /^(data|blob|file):/.test(u) ? route.continue() : route.abort();
  });
  return ctx;
}
async function shot(page, name, opts = {}) {
  await page.waitForTimeout(900);
  const file = join(out, name);
  await page.screenshot({ path: file, ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 88 } : {}), ...opts });
  console.log('  wrote ' + file);
}
async function simFrame(page, selector, skip = true) {
  const sim = await (await page.waitForSelector(selector, { state: 'attached', timeout: WAIT })).contentFrame();
  await sim.waitForFunction(() => window.TNC_UI?.state?.res, null, { timeout: 60000 });
  await sim.waitForTimeout(400);
  if (skip && (await sim.locator('#setup:not([hidden])').count())) await sim.evaluate(() => document.getElementById('setup-skip').click());
  return sim;
}
/** the message at the bottom has gone, and the pointer is not over anything that answers it */
async function quiet(page, sim) {
  await page.mouse.move(720, 2);
  await sim.waitForFunction(() => !document.getElementById('toast').classList.contains('on'), null, { timeout: 12000 });
}
const wheel = async (page, sim, over, dy) => {
  await sim.hover(over, { position: { x: 40, y: 60 } });
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(300);
};
const settings = async (sim, tab) => {
  await sim.click('#b-gear');
  await sim.click(`#set-t-${tab}`);
};
const shut = (sim, dialog) => sim.click(`${dialog} [data-close]`);
/** the open program from start to end at MAX, paid plan (see the head of this file) */
async function finishRun(sim) {
  await sim.evaluate(() => window.TNC_TIER.set('paid'));
  await sim.click('#modes [data-m="full"]');
  await sim.click('#spd [data-s="0"]');
  await sim.click('#b-start');
  await sim.waitForFunction(() => window.TNC_UI.runState().done === true && !window.TNC_UI.runState().running, null, { timeout: 240000 });
}

async function business(browser) {
  const server = await serve(requireBuild('business'));
  try {
    if (want('firstrun')) {
      const ctx = await context(browser, server.url);
      const page = await ctx.newPage();
      await page.goto(server.url + '/work');
      await simFrame(page, 'main.work > iframe', false);
      await shot(page, 'business-first-run.png');
      await ctx.close();
    }
    if (want('phone')) {
      const ctx = await context(browser, server.url, PHONE);
      const page = await ctx.newPage();
      await page.goto(server.url + '/work');
      const sim = await simFrame(page, 'main.work > iframe');
      await sim.tap('#mt-gfx');
      await shot(page, 'business-phone.png');
      await ctx.close();
    }
    if (any(RUN)) await finished(browser, server.url);
    if (any(EDIT)) {
      const ctx = await context(browser, server.url);
      const page = await ctx.newPage();
      await page.goto(server.url + '/work');
      const sim = await simFrame(page, 'main.work > iframe');
      if (want('tools')) {
        await sim.click('#b-tools');
        await sim.waitForTimeout(600);
        await wheel(page, sim, '#mgt', -2000); // up to the first line
        await quiet(page, sim);
        await shot(page, 'business-tool-table.png');
        await page.keyboard.press('Escape');
        await sim.locator('body').press('Escape');
        await sim.waitForTimeout(300);
      }
      if (want('polar') || want('polarblock')) {
        await sim.click('#b-new');
        await sim.fill('#ns-name', 'POLAR');
        await sim.click('#ns-go');
        await sim.waitForFunction(() => window.TNC_UI.state.pgm === 'POLAR.H', null, { timeout: 5000 });
        const typed = ['BLK FORM 0.1 Z X-100 Y-100 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL CALL 4 Z S2000', 'L Z+50 R0 FMAX M3', 'CC X+0 Y+0'];
        for (const b of typed) {
          if (!(await sim.evaluate(() => !!window.TNC_UI.state.editing))) {
            await sim.locator('body').press('i');
            await sim.waitForFunction(() => !document.getElementById('dlg-in').disabled, null, { timeout: 3000 }).catch(() => {});
          }
          await sim.fill('#dlg-in', b);
          await sim.press('#dlg-in', 'Enter');
          await sim.waitForTimeout(150);
        }
        // guided input: L, then P = the polar form; answered up to the last question
        await sim.click('#sks .sk[data-a="w:L"]');
        await sim.waitForTimeout(150);
        await sim.locator('#dlg-in').pressSequentially('P');
        await sim.locator('#dlg-in').pressSequentially('57');
        await sim.press('#dlg-in', 'Enter');
        await sim.locator('#dlg-in').pressSequentially('157,5');
        await sim.press('#dlg-in', 'Enter');
        await sim.click('#sks .sk[data-a="wv:R0"]');
        await sim.locator('#dlg-in').pressSequentially('MAX');
        await sim.press('#dlg-in', 'Enter');
        await sim.waitForFunction(() => /MISCELLANEOUS/.test(document.getElementById('dlg-pr').textContent), null, { timeout: 5000 });
        await quiet(page, sim); // the note that names the dialog has gone
        if (want('polar')) await shot(page, 'business-polar-dialog.png');
        if (want('polarblock')) {
          await sim.press('#dlg-in', 'Enter'); // no M function: the block is stored
          await sim.waitForFunction(() => /LP PR\+57/.test(window.TNC_UI.program.text), null, { timeout: 5000 });
          await quiet(page, sim);
          await shot(page, 'business-polar-block.png');
        }
      }
      await ctx.close();
    }
  } finally {
    await server.close();
  }
}

/** the pictures that show NAMEPLATE.H after a full run, one after the other in one session */
async function finished(browser, url) {
  const ctx = await context(browser, url);
  const page = await ctx.newPage();
  await page.goto(url + '/work');
  const sim = await simFrame(page, 'main.work > iframe');
  if ((await sim.evaluate(() => window.TNC_UI.state.pgm)) !== 'NAMEPLATE.H') throw new Error('expected NAMEPLATE.H on screen');
  await finishRun(sim);
  await quiet(page, sim); // the end-of-run note has gone
  if (want('workspace')) await shot(page, 'business-workspace.png');
  if (want('inspector')) {
    await sim.click('#b-insp');
    await wheel(page, sim, '#runkv', 28); // the checks are whole at the bottom
    await quiet(page, sim);
    await shot(page, 'business-inspector.png');
    await sim.click('#insp-x');
  }
  for (const [k, tab, name] of [['effects', 'view', 'business-effects.png'], ['settings', 'look', 'business-settings.png'], ['general', 'general', 'business-settings-general.png']]) {
    if (!want(k)) continue;
    await settings(sim, tab);
    await quiet(page, sim);
    await shot(page, name);
    await shut(sim, '#m-set');
  }
  if (want('shortcuts')) {
    await sim.click('#b-help');
    await sim.click('#help-tabs [data-tab=keys]');
    await quiet(page, sim);
    await shot(page, 'business-help-shortcuts.png');
    await shut(sim, '#m-help');
  }
  if (want('newprogram')) {
    await sim.click('#b-new');
    await sim.fill('#ns-name', 'MY_PART');
    await quiet(page, sim);
    await shot(page, 'business-new-program.png');
    await shut(sim, '#m-new');
  }
  if (want('serbian')) {
    await settings(sim, 'general');
    await sim.click('#set-body [data-set="lang"] [data-v="sr"]');
    await shut(sim, '#m-set');
    await sim.click('#b-insp');
    await wheel(page, sim, '#runkv', 28); // the checks are whole at the bottom
    await quiet(page, sim);
    await shot(page, 'business-serbian.png');
    await sim.click('#insp-x');
    await settings(sim, 'general');
    await sim.click('#set-body [data-set="lang"] [data-v="sv"]');
    await shut(sim, '#m-set');
  }
  if (want('programs')) {
    await sim.click('#b-mgt');
    await wheel(page, sim, '#mgt', -2000); // up to the column heads
    await quiet(page, sim);
    await shot(page, 'business-programs.png');
    await sim.click('#b-mgt');
  }
  if (want('night')) {
    await settings(sim, 'mach');
    await sim.click('#mach-seg [data-m="430"]');
    await sim.click('#set-t-look');
    await sim.click('#set-body [data-set="env"] [data-v="workshop-night"]');
    await shut(sim, '#m-set');
    await finishRun(sim);
    await quiet(page, sim);
    await shot(page, 'business-430-workshop-night.png');
  }
  await ctx.close();
}

async function play(browser) {
  const server = await serve(requireBuild('play'));
  /** START, the introduction (closed, unless its picture is wanted first), the floor */
  const enter = async (page, intro = null) => {
    await page.locator('.land-start').click();
    await page.waitForSelector('.shop-canvas', { timeout: 60000 });
    const sim = await simFrame(page, '.shop-sim iframe'); // the hidden simulator has booted: nothing is still loading in the picture
    await page.waitForSelector('.ob', { timeout: WAIT });
    await intro?.();
    await page.locator('.ob .pp-x').click();
    await page.waitForTimeout(2500);
    return sim;
  };
  const open = async (device) => {
    const ctx = await context(browser, server.url, device);
    const page = await ctx.newPage();
    await page.goto(server.url + '/play');
    await page.waitForSelector('.land-start', { timeout: WAIT });
    return page;
  };
  const rail = (page, name) => page.locator('.hud-rail .hud-btn', { hasText: name }).click();
  /** a button of the Stations list */
  const list = async (page, target, action) => {
    if (!(await page.locator('.st-list').count())) await rail(page, 'Stationer');
    const item = page.locator('.st-list li', { has: page.locator('h3', { hasText: target }) });
    await item.locator('.hud-btn', { hasText: action }).first().click();
    await page.waitForTimeout(400);
  };
  try {
    if (any(FLOOR)) {
      const page = await open();
      if (want('landing')) await shot(page, 'play-landing.jpg');
      if (FLOOR.some((k) => k !== 'landing' && want(k))) {
        const sim = await enter(page, want('introduction') ? () => shot(page, 'play-introduction.jpg') : null);
        if (want('workshop')) await shot(page, 'play-workshop.jpg');
        if (want('stations')) {
          await rail(page, 'Stationer');
          await shot(page, 'play-stations.jpg');
          await page.keyboard.press('Escape');
        }
        if (want('computer')) {
          await rail(page, 'Dator');
          await page.waitForTimeout(900);
          await page.locator('[role=dialog]').screenshot({ path: join(out, 'play-computer.png') });
          console.log('  wrote ' + join(out, 'play-computer.png'));
          await page.keyboard.press('Escape');
        }
        if (want('overview')) {
          await rail(page, 'Vy');
          await page.locator('[role=dialog] button', { hasText: 'Hela verkstaden' }).click();
          await page.waitForTimeout(4000); // the camera sweep, and the hint has gone
          await shot(page, 'play-overview.jpg');
          await rail(page, 'Vy');
          await page.locator('[role=dialog] button', { hasText: 'Gå' }).first().click();
        }
        if (want('atmachine')) {
          await list(page, 'fil15', 'Gå dit');
          await page.waitForTimeout(3000);
          await shot(page, 'play-at-machine.jpg');
        }
        if (want('control') || want('measure')) {
          await list(page, 'fil15', 'Öppna styrningen');
          await sim.locator('#b-exit').waitFor({ state: 'visible', timeout: WAIT });
          await page.waitForTimeout(2500);
          await quiet(page, sim);
          if (want('control')) await shot(page, 'play-control-426.png');
          if (want('measure')) {
            await finishRun(sim);
            await sim.click('#b-exit');
            await page.waitForTimeout(3000);
            if (await page.locator('.npc').count()) await page.keyboard.press('Escape'); // the scene a finished part brings
            await list(page, 'Skjutmåttet', 'Ta upp');
            await list(page, 'fil15', 'Mät detaljen');
            await sim.locator('#cmp-box').waitFor({ state: 'visible', timeout: WAIT });
            await page.waitForTimeout(2500);
            await quiet(page, sim);
            await shot(page, 'play-measure.png');
          }
        }
      }
      await page.context().close();
    }
    if (want('toolchange')) {
      const page = await open();
      await enter(page);
      await list(page, 'fil15', 'Öppna luckan');
      await list(page, 'fil15', 'Stoppa och lås');
      await list(page, 'Nyckeln', 'Ta upp');
      await list(page, 'fil15', 'Lossa verktyget');
      await page.waitForTimeout(2500); // the walk to the machine is a camera move
      if (!(await page.locator('.st-list').count())) await rail(page, 'Stationer');
      await shot(page, 'play-tool-change.jpg');
      await page.context().close();
    }
    if (want('phonepad')) {
      const page = await open(PHONE);
      await enter(page);
      await page.waitForSelector('.pad', { timeout: WAIT });
      await shot(page, 'play-phone-pad.jpg');
      await page.context().close();
    }
    if (want('character')) {
      const page = await open();
      await enter(page);
      await page.waitForSelector('.npc', { timeout: 7 * 60 * 1000 }); // the boss comes first, after five active minutes
      await page.waitForTimeout(2500);
      await shot(page, 'play-character.jpg');
      await page.context().close();
    }
  } finally {
    await server.close();
  }
}

/** what the mock provider answers for business-ai-done.png: a slot along X, clean on the first try */
const SLOT = ['BEGIN PGM SLOT MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+100 Z+0', '; slot with the 12 mm cutter', 'TOOL CALL 5 Z S3000', 'L Z+50 R0 FMAX M3',
  'L X+10 Y+10 R0 FMAX', 'L Z-2 R0 F200', 'L X+90 F500', 'L Z+50 R0 FMAX M2', 'END PGM SLOT MM'].join('\n');

/** New program, the AI tab: without a key, then a finished job; the real server with the mock provider */
async function ai(browser) {
  const sim = join(ROOT, 'index.html');
  if (!existsSync(sim)) throw new Error('index.html is not built: run python build.py');
  const { base, mock, stop } = await startServer({ mock: true, env: { TNC_SIM_FILE: sim } });
  try {
    const ctx = await context(browser, base);
    const up = await ctx.request.post(`${base}/api/v1/auth/signup`, { data: { email: 'admin@shop.test', name: 'Admin', password: 'correct horse' } });
    if (up.status() !== 201) throw new Error(`sign-up on the test server answered ${up.status()}`);
    const page = await ctx.newPage();
    await page.goto(`${base}/sim/`);
    await page.waitForFunction(() => window.TNC_UI?.state?.res && window.TNC_AIGEN?.controller(), null, { timeout: 60000 });
    if (await page.locator('#setup:not([hidden])').count()) await page.locator('#setup-skip').click();
    await page.click('#b-new');
    await page.waitForSelector('#m-new:not([hidden])', { timeout: 5000 });
    await page.click('#new-t-ai');
    await page.waitForSelector('#aigen-key', { state: 'visible', timeout: 10000 });
    if (want('ai')) await shot(page, 'business-ai-nokey.png');
    if (want('aidone')) {
      await page.fill('#aigen-key', MOCK_KEY); // the mock's made-up word, in a password field that then goes away
      await page.press('#aigen-key', 'Enter');
      await page.waitForSelector('#aigen-list .ag-m', { timeout: 10000 });
      mock.script.push({ text: '```klartext\n' + SLOT + '\n```' }, { text: '```klartext\n' + SLOT + '\n```' });
      await page.fill('#aigen-prompt', 'Platta 100x100x20 med ett 12 mm brett spår, 2 mm djupt, från X10 till X90 vid Y10.');
      await page.click('#aigen-go');
      await page.waitForFunction(() => document.querySelector('#aigen-go')?.getAttribute('data-mode') === 'load' && !document.querySelector('#aigen-go').hidden, null, { timeout: 60000 });
      await page.locator('#aigen-text').scrollIntoViewIfNeeded();
      await quiet(page, page);
      await shot(page, 'business-ai-done.png');
    }
    await ctx.close();
  } finally {
    await stop();
  }
}

const { browser } = await launch();
let failed = false;
try {
  if (any([...RUN, ...EDIT, 'firstrun', 'phone'])) await business(browser);
  if (any(AI)) await ai(browser);
  if (any([...FLOOR, 'toolchange', 'phonepad', 'character'])) await play(browser);
} catch (e) {
  failed = true;
  console.error('docs-shots failed: ' + (e.stack || e.message));
} finally {
  await browser.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
