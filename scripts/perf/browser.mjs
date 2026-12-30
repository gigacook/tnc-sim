// Headless Chrome for scripts/perf: the rendering modes, a simulator page with the probe (probe.js) in it, one timed
// operation, CPU profiles whose functions carry the name of their module in sim\, and the calibration loop.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const OUT = join(ROOT, 'local', 'perf');
/** the page under test: this checkout's, or the one turns.mjs names */
export const SIM = process.env.TNC_PERF_PAGE ? resolve(process.env.TNC_PERF_PAGE) : join(ROOT, 'index.html');
export const SIM_URL = pathToFileURL(SIM).href;
const BLANK = new URL('./blank.html', import.meta.url).href;
const PROBE = readFileSync(new URL('./probe.js', import.meta.url), 'utf8');

/* soft = the flags of tests/ui/run.mjs (software WebGL, what CI has); gpu = this PC's own graphics card, headless */
const ANGLE = { win32: 'd3d11', darwin: 'metal' }[process.platform];
const FLAGS = {
  soft: ['--enable-precise-memory-info', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  gpu: ['--enable-precise-memory-info', ...(ANGLE ? [`--use-angle=${ANGLE}`] : []), '--enable-gpu', '--ignore-gpu-blocklist'],
};
const CHROMES = [process.env.PW_CHROMIUM, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'];

const SCREEN = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true };
const open = new Set();
export const chrome = () => CHROMES.find((p) => p && existsSync(p));
export async function launch(gl) {
  const b = await chromium.launch({ executablePath: chrome(), args: FLAGS[gl] });
  open.add(b);
  b.on('disconnected', () => open.delete(b));
  return b;
}
/** a browser with a profile on disk (its caches outlive it); newPage uses the one context it has */
export async function launchProfile(gl, dir) {
  const c = await chromium.launchPersistentContext(dir, { executablePath: chrome(), args: FLAGS[gl], ...SCREEN });
  open.add(c);
  c.on('close', () => open.delete(c));
  return c;
}
/** this browser's processes one step above normal, so other work on the PC does not decide the numbers */
async function ahead(browser) {
  if (!browser) return;
  const s = await browser.newBrowserCDPSession();
  for (const p of (await s.send('SystemInfo.getProcessInfo')).processInfo) try { setPriority(p.id, constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* not allowed here: the numbers are noisier, nothing else */ }
  await s.detach();
}
/** every browser this run started, closed (also after an error) */
export const closeAll = () => Promise.all([...open].map((b) => b.close().catch(() => {})));

/**
 * A page with the probe. The simulator page is an operator's who has been here before (setup done, English) on the paid
 * plan, as tests/ui/run.mjs has it: the free plan has no scrubbing and no fast speeds to measure.
 */
export async function newPage(browser, { width = 1440, height = 900, phone = false, cpu = 1 } = {}) {
  const ctx = browser.newContext ? await browser.newContext({ ...SCREEN, viewport: { width, height }, isMobile: phone || undefined, hasTouch: phone }) : browser;
  await ctx.addInitScript({ content: `(() => { try { if (localStorage.getItem('tnc.settings.v1') == null) localStorage.setItem('tnc.settings.v1', '{"v":1,"lang":"en","setup":1}'); } catch {}
    Object.defineProperty(window, 'TNC_TIER', { configurable: true, set(v) { Object.defineProperty(window, 'TNC_TIER', { value: v, writable: true, configurable: true }); v.set('paid'); } }); })();` });
  await ctx.addInitScript({ content: PROBE });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.on('filechooser', () => {});                    // as long as someone listens, Playwright catches the file dialog; without it the next one is lost
  const cdp = await ctx.newCDPSession(page);
  /* a file:// page first: the page to measure then loads in this same process, already ahead in priority, and a CPU profile survives the navigation */
  await page.goto(BLANK); await ahead(ctx.browser());
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  return { ctx, page, cdp, errors, close: () => ctx.close() };
}

const LIMIT = 90000, late = () => new Promise((_, bad) => setTimeout(() => bad(new Error(`not finished in ${LIMIT / 1000} s`)), LIMIT).unref());
/** a page load that hangs or breaks off (it happens on a busy PC, once in some dozens) is done once more, and the report says so */
export const twice = (t, what, fn) => Promise.race([fn(), late()]).catch((e) => { t.note(`${what} (${t.mode}) was repeated: ${String(e.message).split('\n')[0]}`); return Promise.race([fn(), late()]); });

/** waits until `test` holds in a page or a frame. Playwright's waitForFunction missed it for good now and then (a frame that
 *  was navigated while it waited); this asks again every 50 ms */
export async function holds(frame, test, limit = 60000) {
  for (const end = Date.now() + limit; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (await frame.evaluate(test).catch(() => false)) return;
  throw new Error(`the page was not ready in ${limit / 1000} s`);
}

/** the simulator, booted, its first 3-D frame drawn; `url`: another build than the page under test */
export async function simPage(browser, o = {}) {
  const p = await newPage(browser, o);
  await p.page.goto(o.url || SIM_URL);
  await holds(p.page, () => !!(window.__perf && __perf.marks.frame), 120000);
  await p.page.evaluate(() => __perf.idle(600));
  return p;
}

const timeout = (ms, what) => new Promise((_, bad) => setTimeout(() => bad(new Error(what)), ms).unref());

/** one operation, once: its start state, the input as Chrome receives it from a keyboard or a mouse, the time */
export async function timeOp(env, op, i = 0, wrap = null) {
  const { page } = env;
  if (op.home !== null) await page.evaluate((h) => __perf.home(h), op.home || {});
  if (op.before) await op.before(env, i);
  await page.evaluate(() => __perf.idle());
  await page.evaluate(([t, o]) => __perf.arm(t, o), [op.on || 'keydown', { first: op.first, until: op.until, quiet: op.quiet, key: op.key }]);
  const go = async () => {
    await op.act(env, i);
    return Promise.race([page.evaluate(() => __perf.result), timeout(60000, 'no result in 60 s: the input did not reach the page, or the page never settled')]);
  };
  try {
    const r = wrap ? await wrap(go) : await go();
    if (op.after) await op.after(env, i);
    return r;
  } catch (e) {
    await page.evaluate(() => __perf.cancel && __perf.cancel()).catch(() => {});
    throw e;
  }
}

/* ---------- CPU profiles ---------- */
/* build.py's own lists give the file behind each <script>'s label */
const FILE_OF = Object.fromEntries([...readFileSync(join(ROOT, 'build.py'), 'utf8').matchAll(/\('((?:[\w-]+\/)?[\w-]+\.js)',\s*'((?:[^'\\]|\\.)*)'\)/g)].map((m) => [m[2].replace(/\\'/g, "'"), 'sim/' + m[1]]));
const short = (label) => FILE_OF[label] || (/^three\.js/.test(label) ? 'three.js' : /^JSZip/.test(label) ? 'jszip.js' : /^idb/.test(label) ? 'idb-keyval.js' : /^Play's tool walk/.test(label) ? 'play walk' : /^TNC engine:/.test(label) ? 'sim/engine.js' : label.slice(0, 40));
export { FILE_OF };

/**
 * Record what `run` does. The profile comes back (and is saved as `file`) with callFrame.module and callFrame.line set, and
 * profile.part = the stretch that counts, in the profile's own clock: `run` returns {from, to} in ms of the page's clock.
 */
export async function cpuProfile(cdp, run, { file, interval = 100 } = {}) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval });
  await cdp.send('Profiler.start');
  let result, profile;
  try { result = await run(); } finally { ({ profile } = await cdp.send('Profiler.stop')); }
  await cdp.send('Performance.enable');
  const nav = (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'NavigationStart').value * 1e6;   // the page's clock starts here
  if (result && result.to) profile.part = [nav + result.from * 1000, nav + result.to * 1000];
  /* which script is which: only now, so the debugger does not slow what was measured */
  const scripts = new Map(), seen = (s) => scripts.set(s.scriptId, s);
  cdp.on('Debugger.scriptParsed', seen);
  await cdp.send('Debugger.enable');
  const wanted = new Set(profile.nodes.map((n) => n.callFrame.scriptId)), names = new Map();
  for (const id of wanted) {
    const s = scripts.get(id); if (!s) continue;
    if (/^wasm:/.test(s.url) || s.scriptLanguage === 'WebAssembly') { names.set(id, { module: 'tnc_core.wasm', from: 0 }); continue; }
    const src = await cdp.send('Debugger.getScriptSource', { scriptId: id }).then((r) => r.scriptSource, () => '');
    const m = /^\s*\/\* ===== (.*?) ===== \*\//.exec(src.slice(0, 400));
    names.set(id, m ? { module: short(m[1]), from: s.startLine } : /__perf/.test(src.slice(0, 1500)) ? { module: 'probe', from: 0 } : { module: (s.url || 'page').split(/[\\/]/).pop().split('?')[0] || 'page', from: 0 });
  }
  await cdp.send('Debugger.disable');
  cdp.off('Debugger.scriptParsed', seen);
  await cdp.send('Profiler.disable');
  for (const n of profile.nodes) {
    const c = n.callFrame, s = names.get(c.scriptId);
    c.module = s ? s.module : c.url ? c.url.split(/[\\/]/).pop() : 'browser';
    c.line = s && c.lineNumber >= 0 ? c.lineNumber - s.from + (s.module.startsWith('sim/') ? 0 : 1) : null;
  }
  if (file) { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, JSON.stringify(profile)); }
  return { profile, result };
}

/** how fast one core of the PC is right now: the best of many short pieces of the same arithmetic, in ms per million steps */
export function calibrate() {
  let best = Infinity, x = 1;
  for (let k = 0; k < 1500; k++) { const s = performance.now(); for (let i = 0; i < 2e5; i++) x = Math.imul(x ^ i, 16777619); const d = performance.now() - s; if (x !== 0.5 && d < best) best = d; }
  return best * 5;
}
