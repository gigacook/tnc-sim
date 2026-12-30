#!/usr/bin/env node
/* The free tier, "the old machine" (P3 part 2), on the one offline file (file://, no account = free):
 *   node tests/ui/free-tier.mjs            after python3 build.py
 * Free: speed fixed at 1x (the other buttons stay in view, locked, with one plain line), no jump to a block (scrub, arrow
 * keys, picking a block); jobs 1 units 1 and 2 complete at real time. The tool changes by itself in both plans; with the setting
 * "Tool change by hand" on, the run stops for Play's walk in both.
 * Paid (the plan the web app sends, tnc:plan): fast forward to 50x and MAX, jump to a block, the tool changer.
 * Switching the plan flips it live. English and Swedish; 390 and 1440 px with no sideways scroll.
 * TNC_SHOTS=<folder> saves the pictures (free and paid at 390 and 1440). FREE_JOB=0 skips the job run (it takes minutes). */
import { join } from 'node:path';
import { offlineSim, ROOT } from '../e2e/lib.mjs';

const { browser, ok, context, open, shot: picture, finish } = await offlineSim('free tier');

const LINE = { en: 'Free: real time, as at the machine. Paid: fast forward to 50× and jump to a block.', sv: 'Gratis: realtid, som vid maskinen. Betald: snabbspola till 50× och hoppa till ett block.' };

async function sim({ width, height, lang, warp = 0 }) {
  const ctx = await context({ width, height });
  await ctx.addInitScript(([lang, low]) => { try { localStorage.setItem('tnc.settings.v1', JSON.stringify(Object.assign({ v: 2, lang, setup: 1 }, low ? { quality: 'low', hand: true } : {}))); } catch {} }, [lang, !!warp]);
  /* the job run: the page's own clock runs `warp` times faster (each frame still at most 0.1 s of machine time); the
     simulator's speed stays 1x, so this is what a person at real time would see, only sooner */
  if (warp) await ctx.addInitScript((k) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => cb(t * k)); }, warp);
  return open(ctx);
}
/* phones scroll the page: the transport row with the speeds scrolled to the middle of the picture (full = true) */
const shot = async (page, name, full = true) => { if (!process.env.TNC_SHOTS) return; if (full && (page.viewportSize() || {}).width <= 900) await page.evaluate(() => document.getElementById("spd").scrollIntoView({ block: "center" })); await picture(page, name); };
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const view = (page) => page.evaluate(() => ({
  tier: TNC_TIER.get(), speed: TNC_UI.state.speed, t: TNC_UI.state.t, running: TNC_UI.state.running,
  locked: [...document.querySelectorAll('#spd button')].filter((b) => b.getAttribute('aria-disabled') === 'true').map((b) => b.dataset.s),
  note: document.querySelector('.tp .qt [data-free]').textContent.trim(),                      // behind the "?" next to the speeds
  scrub: document.getElementById('scrub').getAttribute('aria-disabled'), state: document.getElementById('run-state').textContent,
  hand: TNC_HAND.isOpen() }));
/* the hand change: the next step a person would take, one click each, until the door is shut on the new tool */
async function handWalk(page, max = 16) {
  let n = 0; const want = await page.evaluate(() => TNC_HAND.state && TNC_HAND.state.want);
  while (n < max && await page.evaluate((w) => TNC_HAND.isOpen() && TNC_HAND.state.want === w, want)) { await page.click('#m-hand .cbtn.next'); n++; }
  return n;
}
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

async function controls(width, height, lang) {
  console.log(`Free and paid, ${width} px, ${lang}`);
  const { ctx, page, errors } = await sim({ width, height, lang });
  // ---------- free ----------
  let v = await view(page);
  ok(v.tier === 'free', 'the offline file has no account: free');
  ok(v.speed === 1 && v.locked.join() === '4,16,50,0', 'free: 1x only; 4x 16x 50x MAX stay in view, locked', v.speed + ' ' + v.locked.join());
  ok(v.note === LINE[lang], 'one plain line says what paid gives', v.note);
  ok(await page.evaluate(() => [...document.querySelectorAll('#spd button')].every((b) => b.offsetParent !== null)), 'every speed button is visible');
  await page.evaluate(() => document.querySelector('#spd [data-s="50"]').click());
  await page.keyboard.press('9');
  v = await view(page);
  ok(v.speed === 1, 'a click on 50x and the MAX key leave the speed at 1x');
  ok(await page.evaluate(() => !document.getElementById('alarm').hidden && document.getElementById('alarm').textContent.includes(TNC_I18N.t('tier.speed'))), 'and say the line, not an error');
  await page.keyboard.press('4');                                    // FULL RUN: a real machine
  await page.evaluate(() => { const a = document.getElementById('alarm'); if (!a.hidden) a.querySelector('button').click(); });
  await shot(page, `free-${width}.png`);
  ok(await noSideways(page), `free at ${width} px: no sideways scroll`);
  // jump to a block: picking a block, the arrow keys, the scrub bar
  const t0 = (await view(page)).t;
  await page.evaluate(() => { const b = document.querySelectorAll('#plist .blk'); b[Math.min(b.length - 1, 20)].click(); });
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => { const s = document.getElementById('scrub'); s.value = '800'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  v = await view(page);
  ok(v.t === t0 && v.scrub === 'true', 'free: picking a block, the arrow keys and the scrub bar do not move the machine', v.t + ' ' + t0);
  // the tool changer: nothing to do by hand unless the setting says so
  ok(await page.evaluate(() => TNC_SETTINGS.get('hand') === false), 'the tool change by hand is a setting, off by default');
  await page.evaluate(() => TNC_UI.exec('play'));
  ok(await until(page, () => TNC_UI.state.t > TNC_UI.state.segs.find((g) => g.tool).t0 + 0.3, null, 30000) && !(await page.evaluate(() => TNC_HAND.isOpen())), 'free: NC START runs past the first tool change with no dialog');
  await page.evaluate(() => { TNC_UI.exec('stop'); TNC_UI.exec('reset'); TNC_UI.state.inSpindle = undefined; });                      // the spindle empty again
  await page.evaluate(() => { document.getElementById('b-gear').click(); document.getElementById('set-t-mach').click(); document.querySelector('[data-switch=hand]').click(); document.querySelector('#m-set [data-close]').click(); document.activeElement?.blur(); });
  ok(await page.evaluate(() => TNC_SETTINGS.get('hand') === true), 'switched on in Settings, Machine and tools');
  // real time and the tool change by hand
  await page.evaluate(() => TNC_UI.exec('play'));
  ok(await until(page, () => TNC_HAND.isOpen()), 'NC START: the machine stops at the tool change');
  v = await view(page);
  ok(!v.running && /HAND|HAND/.test(v.state), 'feed hold, the state says tool change by hand', v.state);
  ok(await page.evaluate(() => document.getElementById('hd-off').offsetWidth > 0), 'the dialog itself offers the way back to the tool changer');
  ok(await page.evaluate(() => { const ids = [...document.querySelectorAll('#m-hand [data-act]')].map((b) => b.dataset.act); return ids.includes('openDoor') && ids.includes('rackTake') && ids.includes('pick'); }), "the machine, the rack and the wrench: Play's actions");
  await page.click('#m-hand [data-act="openDoor"]');
  await page.click('#m-hand [data-act="isolate"]');
  await page.click('#m-hand [data-act="rackTake"]');
  await page.click('#m-hand [data-act="fit"]');
  await page.click('#m-hand [data-act="clamp"]');
  const say = await page.textContent('#hd-say');
  ok(/wrench|nyckeln/i.test(say), "clamping without the wrench is refused in Play's words", say);
  await shot(page, `free-hand-${width}.png`, false);
  ok(await noSideways(page), `the tool change at ${width} px: no sideways scroll`);
  const clicks = await handWalk(page);
  ok(!(await page.evaluate(() => TNC_HAND.isOpen())) && clicks <= 6, 'the rest of the walk, then the run goes on (' + clicks + ' more steps)');
  ok(await until(page, () => TNC_UI.state.running), 'running again with the new tool');
  const a = await page.evaluate(() => ({ t: TNC_UI.state.t, w: performance.now(), ovr: TNC_UI.state.ovr }));
  await page.waitForTimeout(2000);
  const b = await page.evaluate(() => ({ t: TNC_UI.state.t, w: performance.now(), running: TNC_UI.state.running }));
  const rate = (b.t - a.t) / ((b.w - a.w) / 1000) / (a.ovr / 100);
  /* never faster than the clock; slower only where a software-rendered frame takes over 0.1 s (ui.js caps a frame's step) */
  ok(b.running && rate > 0.1 && rate <= 1.05, 'free runs at real time, never faster: ' + rate.toFixed(2) + ' s of machine time per second', JSON.stringify({ a, b }));
  // ---------- paid, live ----------
  await page.evaluate(() => { TNC_SETTINGS.set('hand', false); TNC_TIER.set('paid'); });
  v = await view(page);
  ok(v.tier === 'paid' && v.locked.length === 0 && v.note === '' && v.scrub === null, 'paid, live: no lock, no line');
  await page.evaluate(() => document.querySelector('#spd [data-s="50"]').click());
  ok((await view(page)).speed === 50, 'paid: fast forward to 50x');
  await page.evaluate(() => TNC_UI.exec('reset'));
  await page.evaluate(() => { const s = document.getElementById('scrub'); s.value = '600'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  ok((await view(page)).t > 0, 'paid: the scrub bar jumps');
  /* the tool changer: every tool change of the program is passed with no hand change (a jump to just before each one) */
  const changes = await page.evaluate(() => { TNC_UI.state.inSpindle = -1; TNC_UI.exec('play'); const out = []; let prev = 0; for (const g of TNC_UI.state.segs) if (g.tool && g.tool !== prev) { out.push({ t: g.t0, tool: g.tool }); prev = g.tool; } return out; });
  let passed = 0;
  for (const c of changes) {
    await page.evaluate((t) => { const S = TNC_UI.state, s = document.getElementById('scrub'); s.value = String(Math.max(0, Math.floor((t - 0.5) / S.total * 1000))); s.dispatchEvent(new Event('input', { bubbles: true })); TNC_UI.exec('start'); }, c.t);
    if (await until(page, (t) => TNC_UI.state.t > t + 0.3 && TNC_UI.state.inSpindle !== -1, c.t, 30000) && !(await page.evaluate(() => TNC_HAND.isOpen()))) passed++;
  }
  ok(changes.length >= 2 && passed === changes.length, 'paid: the tool changer, ' + passed + ' of ' + changes.length + ' tool changes with no hand change');
  /* the setting works in the paid plan too, at MAX as well: the run stops at the change and goes on to the end after it */
  await page.evaluate(() => { TNC_UI.exec('stop'); TNC_UI.exec('reset'); TNC_SETTINGS.set('hand', true); TNC_UI.state.inSpindle = undefined; document.querySelector('#spd [data-s="0"]').click(); TNC_UI.exec('play'); });
  let stops = 0; while (stops < 20 && await page.evaluate(() => TNC_HAND.isOpen())) { stops++; await handWalk(page); }
  ok(stops === changes.length && await page.evaluate(() => TNC_UI.state.t >= TNC_UI.state.total - 1e-6), 'paid, the setting on, MAX: ' + stops + ' stops for ' + changes.length + ' tool changes, then the end');
  await page.evaluate(() => { TNC_SETTINGS.set('hand', false); document.querySelector('#spd [data-s="50"]').click(); });
  await page.evaluate(() => TNC_UI.exec('stop'));
  await page.evaluate(() => TNC_UI.exec('reset'));
  await shot(page, `paid-${width}.png`);
  ok(await noSideways(page), `paid at ${width} px: no sideways scroll`);
  await page.evaluate(() => TNC_TIER.set('free'));
  v = await view(page);
  ok(v.speed === 1 && v.locked.length === 4 && v.note === LINE[lang], 'back to free, live: 1x and the line again');
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

/* The plan through the bridge, the way the web app sends it: a page on the same origin holds the simulator in a frame. */
async function bridgePlan() {
  console.log('The plan over the bridge (tnc:plan), the way the web app sends it');
  const http = await import('node:http'), { readFileSync } = await import('node:fs');
  const html = readFileSync(join(ROOT, 'index.html'));
  /* same pattern as tests/bridge.js: a throwaway server on 127.0.0.1, port 0, closed at the end */
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith('/sim/')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); return; }
    res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><iframe id="f" src="/sim/" style="width:1100px;height:700px"></iframe>');
  });
  const origin = await new Promise((r) => srv.listen(0, '127.0.0.1', () => r('http://127.0.0.1:' + srv.address().port)));
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 2, lang: 'en', setup: 1 })); } catch {} });
  const page = await ctx.newPage();
  await page.goto(origin + '/');
  await page.frameLocator('#f').locator('#plist .blk').nth(5).waitFor({ timeout: 30000 });
  const frame = page.frames().find((x) => x !== page.mainFrame());
  ok(await frame.evaluate(() => TNC_BRIDGE.embedded && TNC_TIER.get() === 'free'), 'in a host page, before any message: free');
  const send = (paid) => page.evaluate((paid) => document.getElementById('f').contentWindow.postMessage({ type: 'tnc:plan', paid }, location.origin), paid);
  await send(true);
  ok(await frame.waitForFunction(() => TNC_TIER.get() === 'paid' && !document.querySelector('.tp .qt [data-free]').textContent, null, { timeout: 5000 }).then(() => true, () => false), 'tnc:plan {paid:true}: paid, the line goes');
  await send(false);
  ok(await frame.waitForFunction(() => TNC_TIER.get() === 'free' && TNC_UI.state.speed === 1 && !!document.querySelector('.tp .qt [data-free]').textContent, null, { timeout: 5000 }).then(() => true, () => false), 'tnc:plan {paid:false}: free again, live');
  await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'tnc:plan', paid: 'yes' }, location.origin));
  await page.waitForTimeout(300);
  ok(await frame.evaluate(() => TNC_TIER.get() === 'free'), 'a malformed plan message is dropped');
  await ctx.close(); srv.close();
}

/* Job 1, units 1 and 2, completed on free: speed 1x the whole way, FULL RUN, the tool changes by hand (the setting on), no skip. */
async function job(lang) {
  console.log(`Job 1 units 1 and 2 on free, ${lang}`);
  const { ctx, page, errors } = await sim({ width: 800, height: 500, lang, warp: 12 });   // small and low quality: a software-rendered frame is the slow part
  await page.keyboard.press('4');
  await page.evaluate(() => { TNC_JOBS_UI.open('job1'); });
  await page.waitForSelector('#m-job:not([hidden])');
  let hands = 0, maxSpeed = 1;
  async function runUnit(unit) {
    const before = await page.evaluate(() => TNC_JOBS_UI.state.runs.length);
    await page.evaluate(() => { if (document.getElementById('m-job').hidden) document.getElementById('jbb-sheet').click(); });
    await page.click('#jb-run');
    ok(await until(page, () => TNC_JOBS_UI.current().waiting, null, 5000), `U${unit}: the run starts`);
    await page.evaluate(() => document.getElementById('jbb-run').click());     // try to skip: free says no
    ok(await page.evaluate(() => TNC_JOBS_UI.current().waiting && document.getElementById('jbb-run').getAttribute('aria-disabled') === 'true'), `U${unit}: "skip to the result" stays in view, locked`);
    const end = Date.now() + 40 * 60_000;
    while (Date.now() < end) {
      const s = await page.evaluate((n) => ({ done: TNC_JOBS_UI.state.runs.length > n, hand: TNC_HAND.isOpen(), speed: TNC_UI.state.speed }), before);
      maxSpeed = Math.max(maxSpeed, s.speed);
      if (s.done) break;
      if (s.hand) { await handWalk(page); hands++; }
      await page.waitForTimeout(250);
    }
    return page.evaluate(() => TNC_JOBS_UI.state.last);
  }
  let last = await runUnit(1);
  ok(last && last.pass && last.unit === 'u1', 'U1 passes on free', JSON.stringify(last && last.faults));
  await page.evaluate(() => document.getElementById('jb-next').click());
  await page.evaluate(() => { const j = TNC_JOBS.byId('job1'); TNC_UI.changeProgram('JOB1.H', TNC_JOBS.program(j, 'deep')); TNC_UI.exec('reset'); });
  await page.keyboard.press('4');
  last = await runUnit(2);
  ok(last && last.pass && last.unit === 'u2', 'U2 passes on free', JSON.stringify(last && last.faults));
  ok(maxSpeed === 1 && hands >= 2, `at 1x the whole way, ${hands} tool changes by hand`);
  ok(errors.length === 0, 'no page errors', errors.join(' | '));
  await ctx.close();
}

try {
  await controls(1440, 900, 'en');
  await controls(390, 844, 'sv');
  await bridgePlan();
  if (process.env.FREE_JOB !== '0') await job('en');
} catch (e) { ok(false, String(e && e.stack || e)); }
await finish();
