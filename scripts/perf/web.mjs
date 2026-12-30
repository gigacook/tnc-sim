// The web app: the two edition builds (time, chunk sizes, what is in the biggest ones) and every route they have, served by
// the built tnc-server (tests/server.mjs), plus the kit's static pages. No cargo: without a server binary the routes are skipped.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../../tests/e2e/lib.mjs';
import { serverBin, startServer } from '../../tests/server.mjs';
import { newPage, OUT, ROOT, SIM, twice } from './browser.mjs';
import { sizes } from './load.mjs';

const EDITIONS = ['business', 'play'], dist = (e) => join(ROOT, 'dist', e);
const ROUTES = [['business', 'work', '/work', true], ['business', 'sign-in', '/library'], ['business', 'konto', '/konto'], ['business', 'library', '/library', false, true], ['business', 'tools', '/tools', false, true], ['business', 'account', '/account', false, true],
  ['play', 'play', '/play', false], ['play', 'work', '/work', true], ['play', 'konto', '/konto']];
const KIT = [['help', '/help/'], ['calc', '/calc/'], ['account', '/account/'], ['klartext', '/klartext/'], ['sales', '/sales/'], ['verify', '/verify/']];
const routeName = (e, p, u) => `${e === 'kit' ? 'Kit page' : e === 'play' ? 'Play' : 'Business'} ${p}${u ? ', signed in' : ''}`;
export const list = () => [...EDITIONS.flatMap((e) => [{ id: `web.build.${e}`, name: `Build the ${e} edition (tsc + vite)` }, { id: `web.size.${e}`, name: `First load of the ${e} edition: scripts and styles, gzip` }]),
  ...ROUTES.flatMap(([e, id, p, sim, u]) => [{ id: `web.route.${e}.${id}`, name: `${routeName(e, p, u)}: page complete` }, ...(sim ? [{ id: `web.route.${e}.${id}.sim`, name: `${routeName(e, p)}: the simulator inside is usable` }] : [])]),
  ...KIT.map(([id, p]) => ({ id: `web.route.kit.${id}`, name: `Kit page ${p}: page complete` }))];
const NAME = Object.fromEntries(list().map((x) => [x.id, x.name]));

const npm = (script) => { const t = performance.now(), r = spawnSync(`npm --prefix web run ${script}`, { cwd: ROOT, shell: true, encoding: 'utf8', env: { ...process.env, TNC_BASE: '' } }); if (r.status !== 0) throw new Error(`${script}: ` + (r.stdout + r.stderr).slice(-600)); return { ms: performance.now() - t, log: r.stdout }; };
const newest = (p) => (statSync(p).isDirectory() ? Math.max(0, ...readdirSync(p).map((n) => newest(join(p, n)))) : statSync(p).mtimeMs);

/** every script and style of a build; first = named in index.html (the first load), the rest is loaded on demand */
function chunks(e) {
  const dir = join(dist(e), 'assets'), html = readFileSync(join(dist(e), 'index.html'), 'utf8');
  return readdirSync(dir).filter((f) => /\.(js|css)$/.test(f)).map((f) => { const b = readFileSync(join(dir, f)), s = b.toString('latin1');
    const has = [['React', /react-dom|react\.element|useSyncExternalStore/i], ['three.js', /WebGLRenderer/], ['CodeMirror', /cm-content|cm-editor/], ['TanStack Query', /tanstack|QueryClient/i], ['React Router', /createBrowserRouter|useNavigate/], ['the Swedish, English and Serbian texts', /Verkstad[\s\S]*Radionic/]].filter(([, r]) => r.test(s)).map(([n]) => n);
    return { name: f, first: html.includes(f), holds: has.join(', '), ...sizes(b) }; }).sort((a, b) => b.raw - a.raw);
}

const quiet = (page) => page.waitForFunction(() => document.readyState === 'complete' && window.__perfDom && performance.now() - __perfDom > 350 && performance.getEntriesByName('first-contentful-paint').length, null, { timeout: 60000, polling: 60 });
async function visit(browser, t, url, { sim, cookies } = {}) {
  const p = await newPage(browser, { cpu: t.cpu });
  if (cookies) await p.ctx.addCookies(cookies);
  await p.ctx.addInitScript(() => { if (top === window) new MutationObserver(() => { window.__perfDom = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); });
  await p.page.goto(url, { waitUntil: 'load' }); await quiet(p.page);
  const m = await p.page.evaluate(() => { const paint = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime])), res = performance.getEntriesByType('resource');
    return { fcp: paint['first-contentful-paint'], done: Math.max(__perfDom, paint['first-contentful-paint']), requests: res.length, kb: res.reduce((a, r) => a + (r.encodedBodySize || 0), 0) / 1024 }; });
  let ready = null;
  if (sim) {
    const el = await p.page.waitForSelector('main.work > iframe', { timeout: 30000 }), f = await el.contentFrame();
    await f.waitForFunction(() => window.__perf && __perf.marks.frame, null, { timeout: 120000 });
    ready = await f.evaluate(() => __perf.marks.frame + performance.timeOrigin - parent.performance.timeOrigin);
  }
  await p.close();
  return { ...m, ready };
}

export async function run(t, browser) {
  for (const e of EDITIONS) {
    const need = t.wantAny([`web.size.${e}`, `web.route.${e}`]), built = existsSync(join(dist(e), 'index.html')) && statSync(join(dist(e), 'index.html')).mtimeMs;
    const old = !built || built < Math.max(newest(join(ROOT, 'web', 'src')), statSync(SIM).mtimeMs);
    if (t.want(`web.build.${e}`) || (need && old)) {
      const n = t.want(`web.build.${e}`) ? t.runs : 1, samples = []; for (let i = 0; i < n; i++) samples.push(npm('build:' + e).ms);
      if (t.want(`web.build.${e}`)) t.add({ id: `web.build.${e}`, name: NAME[`web.build.${e}`], unit: 'ms', group: 'dev', samples });
    }
    if (t.want(`web.size.${e}`)) { const c = chunks(e); t.add({ id: `web.size.${e}`, name: NAME[`web.size.${e}`], unit: 'KB', group: 'size', samples: [c.filter((x) => x.first).reduce((a, x) => a + x.gzip, 0) / 1024], info: { modules: c.map((x) => ({ name: x.name, needed: x.first ? 'first load' : 'on demand', label: x.holds, raw: x.raw, gzip: x.gzip, brotli: x.brotli })) } }); }
  }
  const measure = async (id, url, o) => {
    if (!t.want(id)) return;
    const got = []; for (let i = 0; i < t.runs + 1; i++) got.push(await twice(t, NAME[id], () => visit(browser, t, url, o)));
    const s = got.slice(1), last = s[s.length - 1];
    t.add({ id, name: NAME[id], unit: 'ms', group: 'web', samples: s.map((x) => x.done), sub: { 'first picture': s.map((x) => x.fcp) }, info: { requests: last.requests, 'KB over the wire': Math.round(last.kb) } });
    if (o?.sim) t.add({ id: id + '.sim', name: NAME[id + '.sim'], unit: 'ms', group: 'web', samples: s.map((x) => x.ready) });
    t.tick();
  };
  for (const e of EDITIONS) {
    if (!t.want(`web.route.${e}`)) continue;
    if (!serverBin()) { t.note('web.route: not measured, tnc-server is not built (see tests/server.mjs)'); break; }
    const s = await startServer({ data: mkdtempSync(join(tmpdir(), 'tnc-perf-')), env: { TNC_WEB_DIR: dist(e), TNC_SIM_FILE: SIM, RUST_LOG: 'warn' } });
    try {
      for (const [ed, id, path, sim, user] of ROUTES) if (ed === e && !user) await measure(`web.route.${e}.${id}`, s.base + path, { sim });
      const inside = ROUTES.filter((r) => r[0] === e && r[4] && t.want(`web.route.${e}.${r[1]}`));
      if (inside.length) {
        const p = await newPage(browser); await p.page.goto(s.base + '/library');
        await p.page.fill('input[type=email]', 'op@shop.test'); const n = p.page.locator('input[autocomplete=name], input[name=name]'); if (await n.count()) await n.first().fill('Operator');
        await p.page.fill('input[type=password]', 'correct horse'); await p.page.click('button[type=submit]'); await p.page.waitForSelector('.topbar', { timeout: 15000 });
        const cookies = await p.ctx.cookies(); await p.close();
        for (const [, id, path] of inside) await measure(`web.route.${e}.${id}`, s.base + path, { cookies });
      }
    } finally { await s.stop(); }
  }
  if (t.want('web.route.kit')) {
    const dir = join(OUT, 'kit-pages'); mkdirSync(dir, { recursive: true });
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-kit-pages.mjs'), dir], { cwd: ROOT, encoding: 'utf8' });
    if (r.status !== 0) t.note('web.route.kit: not measured, build-kit-pages failed: ' + r.stderr.slice(-200));
    else { const s = await serve(dir); try { for (const [id, path] of KIT) await measure(`web.route.kit.${id}`, s.url + path); } finally { await s.close(); } }
    rmSync(dir, { recursive: true, force: true });
  }
}
