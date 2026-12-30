/* What there is to visit, read out of the code: a dialog, tab, panel, route or page that no entry in surfaces.mjs covers fails here. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, open } from './env.mjs';
import { APP, PLAY, SIM } from './surfaces.mjs';

const text = (f) => readFileSync(join(ROOT, f), 'utf8');

/** everything in the simulator that a person can open or that speaks: asked of the page itself, with every dialog opened once */
async function simulator(browser, servers) {
  const page = await open(browser, { lang: 'en' });
  await page.goto(servers.sim);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5);
  const covers = SIM.flatMap((s) => s.covers ?? []);
  const found = await page.evaluate((covers) => {
    const what = { dialog: '[role=dialog],[role=alertdialog],.modal', tablist: '[role=tablist]', tab: '[role=tab]', tabpanel: '[role=tabpanel]', workspace: '.col', mode: '#modes [data-m]', fold: 'details', 'live region': '[aria-live]:not([aria-live=off]),[role=status],[role=alert]', layer: '#raw,#flow,#mgt,#tip,#unlock-form,#coach,#jobbar,#sb-lock' };
    const seen = new Map();
    const collect = () => { for (const [kind, sel] of Object.entries(what)) for (const e of document.querySelectorAll(sel)) seen.set(e, kind); };
    collect();
    for (const m of [...document.querySelectorAll('.modal[id]')]) { try { window.TNC_UI.modal(m.id); collect(); window.TNC_UI.modal(null); } catch { /* opened by its own module */ } }
    // a part of something covered by name is covered with it only when it has no id of its own
    return [...seen].filter(([e]) => e.id || e.matches('[role=tab],[data-m]')).map(([e, kind]) => ({ kind, id: window.__a11y.sel(e), covered: covers.some((c) => e.matches(c)) }));
  }, covers);
  await page.context().close();
  return found.map((x) => ({ where: 'sim', ...x }));
}

/** the routes of the router and the panels of the Play workshop, from the source */
function web() {
  const app = new Set(APP.flatMap((s) => s.covers ?? [])), play = new Set(PLAY.flatMap((s) => s.covers ?? []));
  const routes = [...text('web/src/app.tsx').matchAll(/path: '([^']+)'/g)].map((m) => ({ where: 'app', kind: 'route', id: m[1], covered: app.has(m[1]) }));
  const panels = [...new Set([...text('web/src/play/Shop.tsx').matchAll(/panel === '(\w+)' &&/g)].map((m) => m[1]))].map((p) => ({ where: 'play', kind: 'panel', id: p, covered: play.has('panel:' + p) }));
  return [...routes, ...panels];
}

export const inventory = async (browser, servers) => [...(await simulator(browser, servers)), ...web()];
