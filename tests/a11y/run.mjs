/* The full accessibility suite (WCAG 2.2 A and AA, best practice), in a real browser:
 *
 *   node tests/a11y/run.mjs                      everything, Chromium and WebKit
 *   node tests/a11y/run.mjs --only sim.set       surfaces and flows whose name holds this text (comma between several)
 *   node tests/a11y/run.mjs --quick              one look per surface, Chromium only
 *   options: --browser chromium|webkit   --apps sim,app,play,site   --workers 10   --no-flows   --out <folder>
 *
 * Needs index.html (python build.py), web/dist (npm --prefix web run build), dist/play (npm run build:play), docs/ and a built
 * tnc-server. What is not there is SKIPPED with the reason, never counted as passed. Exit 1 on any fault, missing cell or uncovered surface.
 * Writes artifacts/a11y/ (or --out): result.json, map.txt, summary.txt, shots/, tree/ (the accessibility trees).
 *
 * surfaces.mjs lists the surfaces (a new one is one entry), checks.mjs the columns, flows.mjs what needs more than one screen
 * (keys, speech, motion, forms), inventory.mjs compares the list with the code. An emulated phone and a printed accessibility
 * tree are not a phone and not a screen reader. */
import * as C from './checks.mjs';
import { browsers, open, servers as startServers, settle } from './env.mjs';
import { FLOWS } from './flows.mjs';
import { inventory } from './inventory.mjs';
import { OUT, Report, look } from './report.mjs';
import { selfTest } from './selftest.mjs';
import { SURFACES, visit } from './surfaces.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes('--' + n);
const quick = has('quick'), only = arg('only', '').split(',').filter(Boolean), apps = arg('apps', 'sim,app,play,site').split(',');
const names = arg('browser', quick ? 'chromium' : 'chromium,webkit').split(','), wanted = (id) => !only.length || only.some((o) => id.includes(o));
const surfaces = SURFACES.filter((s) => apps.includes(s.app) && wanted(s.id)), flows = has('no-flows') ? [] : FLOWS.filter((f) => apps.includes(f.app) && wanted(f.id));

const STILL = ['axe', 'names', 'tree', 'structure', 'contrast', 'states', 'language', 'targets', 'spacing'], ENVS = ['cold-steel', 'workshop-night', 'black'], LANGS = ['en', 'sv', 'sr'];
const deep = (s) => s.app !== 'site' || s.deep;
/** which column belongs to which surface: the rest of the map is a dot */
const applies = (s, c) => (quick && ['reflow', 'forced'].includes(c)) || (c === 'reflow' && s.zoom === false) ? false : c === 'dialog' ? s.opener !== undefined : c === 'forced' ? s.app === 'sim' || s.app === 'app' : deep(s) || ['axe', 'names', 'tree', 'structure', 'language'].includes(c);

/** the looks a surface is opened in, and what is checked there. `themes` = looks switched on the open page (Settings does the same) */
function jobs(s) {
  const out = [], langs = s.langs ?? LANGS, own = s.views[0], add = (V, checks, more = {}) => { if (V.view === 'phone' && (own === 'phone' ? !V.lang && !V.browser : !s.views.includes('phone'))) return; const c = checks.filter((x) => applies(s, x)); if (c.length) out.push({ s, V: { browser: 'chromium', lang: langs[0], view: own, ...(s.app === 'sim' && { env: ENVS[0], skin: '426' }), ...s.look, ...V }, checks: c, ...more }); };
  const inLangs = langs.length > 1 ? langs : null;   // one page per surface compares the languages
  add({}, STILL, { order: 0 });
  add({}, ['keyboard']); if (s.opener !== undefined) { add({}, ['dialog']); if (own !== 'phone') add({ view: 'phone' }, ['dialog']); }
  if (quick) return out;
  add({ view: 'phone' }, STILL.filter((x) => x !== 'language')); add({ view: 'phone' }, ['keyboard']);
  if (s.zoom !== false) { add({ view: 'phone' }, ['reflow']); add({ view: 'zoom200' }, ['reflow']); add({ view: 'zoom400' }, ['reflow']); }
  add({ forced: true }, ['forced']);
  if (inLangs) for (const lang of inLangs.slice(1)) add({ lang }, ['axe', 'names', 'tree', 'language']);
  if (s.app === 'sim') for (const lang of LANGS) add({ lang }, ['axe', 'contrast', 'states'], { themes: ENVS.flatMap((env) => ['426', '430'].map((skin) => ({ env, skin }))) });
  if (s.app === 'sim') { add({ view: 'phone', lang: 'sv' }, ['axe', 'contrast', 'states'], { themes: ENVS.map((env) => ({ env, skin: '426' })) }); if (['sim.test', 'sim.edit', 'sim.set-look', 'sim.programs'].includes(s.id)) for (const env of ENVS.slice(1)) add({ env }, ['keyboard']); }
  else if (deep(s)) add({ scheme: 'light' }, ['axe', 'contrast', 'states']);
  if (deep(s)) { add({ browser: 'webkit' }, ['axe', 'names', 'tree', 'structure', 'contrast', 'targets', 'spacing']); add({ browser: 'webkit' }, ['keyboard']); add({ browser: 'webkit', view: 'phone' }, ['axe', 'tree', 'targets', 'contrast']); if (s.opener !== undefined) add({ browser: 'webkit' }, ['dialog']); }
  return out;
}

const t0 = Date.now(), R = new Report(), servers = await startServers(apps), broken = [];
const queue = [...surfaces.flatMap(jobs), ...flows.flatMap((f) => (f.browsers ?? ['chromium']).map((browser) => ({ flow: f, V: { browser, lang: 'en', view: 'desktop', ...f.look } })))].filter((j) => names.includes(j.V.browser));
// the English texts of a surface are read before the other languages are compared with them
const texts = new Map(), english = new Map(); const store = (s) => { if (!texts.has(s.id)) texts.set(s.id, {}); return texts.get(s.id); };
for (const j of queue) if (j.checks?.includes('language') && j.V.lang === 'en') english.set(j.s.id, Promise.withResolvers());
queue.sort((a, b) => (a.order ?? 1) - (b.order ?? 1));
const total = queue.length, rings = new Set();

async function run(j, B) {
  j.did ??= new Set(); const { did } = j;   // a second try goes on where the first one stopped
  const { V } = j, S = j.s ?? { ...j.flow, title: j.flow.title }, server = S.app === 'sim' ? true : servers[S.app], browser = B[V.browser], checks = j.checks ?? ['flow'];
  const none = typeof server === 'string' ? server : typeof browser === 'string' ? browser : !server ? 'no server' : '';
  if (none) { for (const c of checks) R.skip(S, V, c, none); return; }
  const make = () => open(browser, V, { base: server.base ?? server.url, cookie: S.app === 'app' && !S.signedOut ? server.cookie : '' });
  let page = await make();
  try {
    if (j.flow) { const rows = await j.flow.run(page, { servers, B, V, lab: B.lab, open: (o, x) => open(browser, { ...V, ...o }, x), server }); for (const r of rows.filter((r) => r.wcag === 'suite')) broken.push({ id: S.id, look: look(V), checks: ['flow'], error: r.msg }); await R.rows(page, S, V, 'flow', rows.filter((r) => r.wcag !== 'suite')); return; }
    await visit(page, S, servers);
    if (j.themes) {
      const open0 = await page.evaluate(() => window.__a11y.dialog()?.id);
      for (const l of j.themes) { if (did.has(l)) continue; const V2 = { ...V, ...l }; await page.evaluate(({ env, skin }) => TNC_SETTINGS.set({ env, skin }), l); await settle(page, 200);
        if (await page.evaluate(() => window.__a11y.dialog()?.id) !== open0) { await page.context().close(); page = await open(browser, V2); await visit(page, S, servers); }
        const unsure = await C.axe(page, S, V2, R); await C.contrast(page, S, V2, R, B.lab, unsure); await C.states(page, S, V2, R); did.add(l); }
      return;
    }
    let unsure = [];
    for (const c of checks) {
      if (did.has(c)) continue;
      if (c === 'axe') unsure = await C.axe(page, S, V, R) ?? [];
      else if (c === 'contrast') await C.contrast(page, S, V, R, B.lab, unsure);
      else if (c === 'language') { if (V.lang !== 'en') await english.get(S.id)?.promise; await C.language(page, S, V, R, store(S)); if (V.lang === 'en') english.get(S.id)?.resolve(); }
      else if (c === 'keyboard') await C.keyboard(page, S, V, R, B.lab, rings);
      else if (c === 'dialog') await C.modal(page, S, V, R);
      else await C[c](page, S, V, R);
      did.add(c);
    }
  } finally { await page.context().close().catch(() => {}); }
}

const labFor = async (B) => { const b = Object.values(B).find((x) => typeof x === 'object'); if (!b) return null; const ctx = await b.newContext(); await ctx.addInitScript({ path: new URL('./inpage.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1') }); const p = await ctx.newPage(); await p.goto('about:blank'); return p; };
{ // the suite first looks for the faults planted for it
  const B = await browsers(names); const lab = await labFor(B);
  try { for (const n of names) if (typeof B[n] === 'object') for (const e of await selfTest(B[n], n, lab)) broken.push({ id: 'self-test', look: n, checks: ['suite'], error: e }); } finally { await Promise.all(Object.values(B).map((b) => b.close?.().catch?.(() => {}))); }
}
const uncovered = apps.includes('sim') && !only.length ? await (async () => { const B = await browsers(['chromium']); try { return (await inventory(B.chromium, servers)); } finally { await B.chromium.close(); } })() : [];
let done = 0;
const worker = async () => {
  const B = await browsers(names); B.lab = await labFor(B);
  // a browser that died is started again, or every later page of this worker would fail with it
  const revive = async () => { for (const n of names) if (typeof B[n] === 'object' && !B[n].isConnected()) B[n] = (await browsers([n]))[n]; if (B.lab && !B.lab.context().browser()?.isConnected()) B.lab = await labFor(B); };
  try {
    for (let j = queue.shift(); j; j = queue.shift()) {
      const id = (j.s ?? j.flow).id, limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`took longer than ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };
      for (let go = 1; go <= 2; go++) try { await limit(run(j, B), 420000); break; } catch (e) { await revive().catch(() => {}); if (go === 2) { english.get(id)?.resolve(); const checks = j.checks ?? ['flow']; for (const c of checks) R.skip(j.s ?? j.flow, j.V, c, 'NOT WORKING'); broken.push({ id, look: look(j.V), checks, error: String(e.message).split('\n').slice(0, 3).join(' | ') }); } }
      if (++done % 50 === 0) console.log(`  ${done} of ${total} · ${Math.round((Date.now() - t0) / 1000)} s · ${R.findings.size} findings`);
    }
  } finally { await Promise.all(Object.values(B).map((b) => b?.close?.().catch?.(() => {}))); }
};
console.log(`accessibility: ${surfaces.length} surfaces, ${flows.length} flows, ${total} pages to open`);
try { await Promise.all(Array.from({ length: Math.min(+arg('workers', 10), total) }, worker)); } finally { await servers.stop(); }

const lost = uncovered.filter((x) => !x.covered), map = R.map(surfaces, applies);
const flowLines = flows.map((f) => { const c = R.cells.get(`${f.id}|flow`); return `${(!c?.runs ? 'SKIP' : c.failed ? 'FAIL' : 'ok  ').padEnd(5)} ${f.id.padEnd(26)} ${f.title}`; });
const result = R.result({ at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), browsers: names, excluded: C.EXCLUDED, columns: C.COLUMNS, broken, inventory: uncovered }, surfaces);
const c = result.counts, sum = [
  `surfaces ${c.surfaces} · checks ${c.checks} · passed ${c.passed} · failed ${c.failed} · skipped ${c.skipped} · different faults ${c.findings}`,
  `from the code: ${uncovered.length} dialogs, tabs, panels, live regions and routes, ${lost.length} not covered${lost.length ? ': ' + lost.map((x) => `${x.kind} ${x.id}`).join(', ') : ''}`,
  ...result.missing.map((m) => 'MISSING ' + m), ...broken.map((b) => `NOT WORKING ${b.id} (${b.look}) ${b.checks.join(',')}: ${b.error}`), '', 'flows', ...flowLines, '', 'faults (rule, places, where first)',
  ...result.findings.map((f) => `${String(f.surfaces.length).padStart(4)} ${f.app}.${f.check}/${f.rule} ${f.target} — ${f.msg.slice(0, 160)}`)].join('\n');
R.save('result.json', JSON.stringify(result, null, 1)); R.save('map.txt', map + '\n'); R.save('summary.txt', sum + '\n');
console.log('\n' + map + '\n\n' + sum + `\n\n${OUT}`);
process.exitCode = c.failed || lost.length || result.missing.length || broken.length ? 1 : 0;
