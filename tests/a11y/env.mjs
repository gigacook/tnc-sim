// What the suite runs on: the browsers, the servers (all on 127.0.0.1) and a page in a chosen look.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webkit } from 'playwright';
import { launch, serve } from '../e2e/lib.mjs';
import { servePages } from '../goals/site.mjs';
import { serverBin, startServer } from '../server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..');
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const SITE = 'https://gigacook.github.io/tnc-sim/';

export const VIEWS = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844, touch: true },
  zoom200: { width: 720, height: 450 },   // 1440 x 900 at 200 %
  zoom400: { width: 320, height: 256 },   // 1280 x 1024 at 400 % (WCAG 1.4.10)
};

/** {chromium, webkit}: a browser, or a sentence why there is none (reported as SKIPPED, never as passed) */
export async function browsers(names) {
  const out = {};
  // the graphics card where there is one: the software renderer draws the 3-D view at 4 frames a second, and every key press waits for a frame
  if (names.includes('chromium')) out.chromium = (await launch([`--use-angle=${process.platform === 'win32' && process.env.A11Y_GPU !== '0' ? 'd3d11' : 'swiftshader'}`])).browser;
  if (names.includes('webkit')) {
    try { out.webkit = await webkit.launch(); } catch (e) { out.webkit = 'WebKit could not be started: ' + String(e.message).split('\n')[0]; }
  }
  return out;
}

const PROGRAM = `BEGIN PGM A11Y MM
BLK FORM 0.1 Z X+0 Y+0 Z-20
BLK FORM 0.2 X+100 Y+80 Z+0
TOOL CALL 5 Z S2000
L Z+50 R0 FMAX M3
L X-20 Y+40 R0 FMAX
L Z-5 R0 FMAX
L X+120 R0 F500
L Z+50 R0 FMAX M2
END PGM A11Y MM`;

/** a tnc-server with an account, a project, two programs (one with errors), one in the trash, a share link and a tool table */
async function appServer() {
  const web = join(ROOT, 'web', 'dist');
  if (!serverBin()) return 'tnc-server is not built (cargo build -p tnc-server, or TNC_SERVER_BIN)';
  if (!existsSync(join(web, 'index.html'))) return 'web/dist is not built (npm --prefix web run build)';
  const s = await startServer({ mock: true, env: { TNC_SIM_FILE: join(ROOT, 'index.html'), TNC_WEB_DIR: web, TNC_ALLOW_SIGNUP: 'true' } });
  const user = { email: 'op@shop.test', name: 'Operator', password: 'correct horse' };
  let cookie = '';
  const call = async (method, path, body) => {
    const r = await fetch(`${s.base}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', Origin: s.base, ...(cookie && { Cookie: cookie }) }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
    const c = r.headers.getSetCookie?.().map((x) => x.split(';')[0]).join('; '); if (c) cookie = c;
    return r.status === 204 ? null : r.json();
  };
  await call('POST', '/auth/signup', user);
  const project = await call('POST', '/projects', { name: 'Fixtures' });
  const good = await call('POST', '/programs', { name: 'A11Y', machine: '426', content: PROGRAM, project_id: project.id, message: 'first' });
  await call('PUT', `/programs/${good.id}`, { content: PROGRAM.replace('F500', 'F400'), message: 'slower' });
  const broken = await call('POST', '/programs', { name: 'BROKEN', machine: '426', content: PROGRAM.replace('L X+120 R0 F500', 'L X+ZZ R0 F500').replaceAll('A11Y', 'BROKEN') });
  const gone = await call('POST', '/programs', { name: 'GONE', machine: '430', content: PROGRAM.replaceAll('A11Y', 'GONE') });
  await call('DELETE', `/programs/${gone.id}`);
  await call('PUT', '/tools/426', { tools: [{ t: 40, name: 'MILL', l: 80, r: 5 }], holder: 'ISO50' });
  const share = await call('POST', `/programs/${good.id}/shares`, {});
  return { ...s, user, cookie, program: good.id, broken: broken.id, share: share.token ?? String(share.url).split('/').pop() };
}

/** the servers a run needs; what cannot run is a sentence instead of a server */
export async function servers(apps) {
  const need = (a) => apps.some((x) => a.includes(x)), play = join(ROOT, 'dist', 'play');
  return {
    sim: pathToFileURL(join(ROOT, 'index.html')).href,
    app: need(['app']) ? await appServer() : null,
    play: need(['play']) ? (existsSync(join(play, 'index.html')) ? await serve(play) : 'dist/play is not built (npm run build:play)') : null,
    site: need(['site']) ? await servePages() : null,
    async stop() { await Promise.all([this.app?.stop?.(), this.play?.close?.(), this.site?.close?.()]); },
  };
}

/** a page in one look: V = {view, lang, env, skin, motion, forced, tier, setup, scheme} */
export async function open(browser, V, { cookie, base, storage = {} } = {}) {
  const { width, height, touch } = VIEWS[V.view ?? 'desktop'], chromium = browser.browserType().name() === 'chromium';
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: touch && chromium ? true : undefined, deviceScaleFactor: 1, locale: { sv: 'sv-SE', en: 'en-GB', sr: 'sr-Latn-RS' }[V.lang ?? 'en'],
    reducedMotion: V.motion === 'full' ? 'no-preference' : 'reduce', forcedColors: V.forced ? 'active' : 'none', colorScheme: V.scheme ?? 'dark', acceptDownloads: true });
  await ctx.addInitScript({ path: join(HERE, 'inpage.js') });
  await ctx.addInitScript(([V, storage]) => {
    try {
      if (localStorage.getItem('tnc.settings.v1') == null) {
        localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: V.lang ?? 'en', env: V.env ?? 'cold-steel', skin: V.skin ?? 'auto', setup: V.setup === false ? 0 : 1, sound: false }));
        localStorage.setItem('tnc.edition.core.v1', JSON.stringify({ machine: V.skin === '430' ? '430' : '426' }));
        for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      }
    } catch { /* storage off */ }
    if (V.tier === 'free') return;
    // every control is there on the paid plan, as with a paid account around the page; the free plan has its own surfaces
    Object.defineProperty(window, 'TNC_TIER', { configurable: true, set(v) { Object.defineProperty(window, 'TNC_TIER', { value: v, writable: true, configurable: true }); v.set('paid'); } });
  }, [V, storage]);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => {
    const url = r.request().url(), file = url.startsWith(SITE) && join(ROOT, 'docs', new URL(url).pathname.replace('/tnc-sim/', ''));
    return file && existsSync(file) ? r.fulfill({ path: file }) : r.abort();   // the 404 page names its style sheet by the public address
  });
  // WebKit here cannot play the start page's clip and waits for it for ever: the page never finishes loading and cannot be photographed. The poster is shown instead.
  if (!chromium) await ctx.addInitScript(() => { Object.defineProperty(HTMLMediaElement.prototype, 'src', { set() {}, get: () => '' }); new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.nodeName === 'SOURCE' || n.nodeName === 'VIDEO') { n.removeAttribute('src'); for (const s of n.querySelectorAll?.('source') ?? []) s.remove(); } }).observe(document, { childList: true, subtree: true }); });
  if (cookie) await ctx.addCookies(cookie.split('; ').map((c) => ({ name: c.slice(0, c.indexOf('=')), value: c.slice(c.indexOf('=') + 1), url: base })));
  const page = await ctx.newPage();
  page.on('filechooser', () => {});
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.setDefaultTimeout(chromium ? 15000 : 45000); page.setDefaultNavigationTimeout(60000);
  return page;
}

export const axeSource = AXE;
export const settle = (page, ms = 150) => page.evaluate((ms) => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), ms)), ms);
