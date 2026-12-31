/* The surfaces: every screen, dialog, panel and state a person can bring up. A new one is one entry here.
 *
 *   id       the row in the map
 *   go       how a person gets there, from the freshly opened app
 *   covers   what in the code this entry stands for (selectors in the simulator, routes and panels in the web app). inventory.mjs
 *            reads the same things out of the code and fails when one of them is in nobody's covers
 *   views    where it exists: desktop, phone (default both)
 *   opener   a dialog: the control that opens it. Focus has to come back to it. null: it opens by itself
 *   zoom     false: it cannot be brought up at 200 % zoom (flow.app-program-narrow reports that as the fault it is)
 *   page     a whole page (headings and landmarks are checked), not a part of one
 *   look     extra choices for the page it opens in ({tier:'free'}, {setup:false}, …) */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, settle } from './env.mjs';

const NONE = async () => {};
const both = ['desktop', 'phone'], phone = ['phone'];
const key = (...ks) => async (p) => { for (const k of ks) { await p.keyboard.press(k); await settle(p, 60); } };
const click = (...ss) => async (p) => { for (const s of ss) { await p.locator(s).first().click(); await settle(p, 120); } };
/** pressed with the keyboard (with a finger where standard.mjs says so: page.byFinger): a browser gives a clicked button no focus on every system, and the focus has to come back to it */
const enter = (sel) => async (p) => { if (p.byFinger) { await p.locator(sel).first().tap(); await settle(p, 150); return; } await p.locator(sel).first().focus(); await p.keyboard.press('Enter'); await settle(p, 150); };
/** a control of the header: on a phone it is in the drawer behind MENU */
const header = (sel, ...then) => async (p) => { if (!(await p.locator(sel).isVisible())) await enter('#b-menu')(p); await enter(sel)(p); await click(...then)(p); };
const api = (fn, arg) => async (p) => { await p.evaluate(fn, arg); await settle(p, 200); };
const seq = (...fs) => async (p, S) => { for (const f of fs) await f(p, S); };
const pane = (x) => async (p) => { if (await p.locator(`#mt-${x}`).isVisible()) await p.click(`#mt-${x}`); await settle(p, 150); };

const NC = (name, ...blocks) => [`BEGIN PGM ${name} MM`, 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 5 Z S2000', 'L Z+50 R0 FMAX M3', ...blocks, `END PGM ${name} MM`].join('\n');
export const PROGRAMS = {
  good: NC('GOOD', 'L X-20 Y+40 R0 FMAX M8', 'L Z-5 R0 FMAX', 'L X+120 R0 F500', 'L Z+50 R0 FMAX M2'),
  crash: NC('CRASH', 'L X+50 Y+40 R0 FMAX', 'L Z-10 R0 FMAX', 'L Z+50 R0 FMAX M2'),
  error: NC('FAULTY', 'L X-20 Y+40 R0 FMAX', 'TOOL CALL 999 Z S2000', 'L X+ZZ R0 F500', 'L Z-5 R0 FMAX', 'L X+50 R0 FMAX', 'L Z+50 R0 FMAX M2'),
  changes: NC('CHANGES', 'L Z+50 R0 FMAX', 'TOOL CALL 4 Z S3000', 'L X-20 Y+20 R0 FMAX M3', 'L Z-2 R0 FMAX', 'L X+120 R0 F400', 'L Z+50 R0 FMAX M2'),
};
export const load = (which) => api(([name, text]) => { TNC_UI.open(name, text, {}); }, [which.toUpperCase(), PROGRAMS[which]]);
const crash = seq(load('crash'), key('4', '9', ' '), (p) => p.waitForSelector('#alarm.crash:not([hidden])', { timeout: 8000 }));

const sim = (id, title, go, o = {}) => ({ id: 'sim.' + id, app: 'sim', title, go, views: both, page: true, ...o });
const dialog = (id, title, opener, go, o = {}) => sim(id, title, seq(header(opener), ...[].concat(go ?? [])), { opener, page: false, ...o });
const ref = (v) => async (p) => { await p.click(`#ref-pick [data-ref=${v}]`); await settle(p, 100); };
const insp = (tab) => async (p) => { if (await p.locator('#mt-side').isVisible()) await p.click('#mt-side'); else if (!(await p.locator('#ws-side').isVisible())) await p.click('#b-insp'); await click(`#stabs [data-tab="${tab}"]`)(p); };

export const SIM = [
  sim('test', 'TEST, the page as it opens', NONE, { covers: ['#modes [data-m=test]', '#gl', '#toast', '#sr-live', '#modes', '#mtabs', '#stabs', '#ws-gfx'] }),
  sim('edit', 'PRG EDIT', seq(key('1'), pane('pgm')), { covers: ['#modes [data-m=edit]', '#ws-pgm', '#mt-pgm'] }),
  sim('single', 'SINGLE BLOCK, two blocks run', key('3', 's', 's'), { covers: ['#modes [data-m=single]'] }),
  sim('full', 'FULL RUN, at the end of the program', seq(load('good'), key('4', '9', ' ')), { covers: ['#modes [data-m=full]'] }),
  sim('running', 'A program running at 1x', seq(load('good'), key('4', '5', ' '))),
  sim('block', 'Editing a block on the block line', seq(key('1'), pane('pgm'), key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'e'))),
  sim('insert', 'A new empty block, with the grey suggestion', seq(key('1'), pane('pgm'), key('ArrowDown', 'i'))),
  sim('dialog-path', 'The dialog for L: the first question', seq(key('1'), pane('pgm'), click('.sk[data-a="w:L"]'))),
  sim('dialog-choice', 'The dialog for L: a question with choices', seq(key('1'), pane('pgm'), click('.sk[data-a="w:L"]'), async (p) => { await p.keyboard.type('X10'); await p.keyboard.press('Enter'); await settle(p); })),
  sim('cycle-pick', 'CYCL DEF: the groups', seq(key('1', 'y'), pane('pgm'))),
  sim('cycle-dialog', 'CYCL DEF 200: the questions', seq(key('1'), pane('pgm'), api(() => { document.querySelector('.crt').focus(); }), key('y'), click('.sk[data-a^="cg:"]', '.sk[data-a^="cy:"]'))),
  sim('apprdep', 'APPR / DEP', seq(key('1', 'a'), pane('pgm'))),
  sim('raw', 'The raw text editor', seq(pane('pgm'), api(() => { document.activeElement?.blur(); }), key('Tab')), { covers: ['#raw'] }),
  sim('flow', 'The flowchart view', seq(key('v'), pane('pgm')), { covers: ['#flow'] }),
  sim('programs', 'PGM MGT', key('m'), { covers: ['#mgt'] }),
  sim('tools', 'The tool table', key('t')),
  sim('errors', 'A program with errors: the listing and the checks', seq(load('error'), insp('diag')), { covers: ['#sp-diag', '#st-diag', '#elist', '#mt-side', '#ws-side'] }),
  sim('forces', 'The cutting-force card', insp('diag'), { covers: ['#z-map', '#z-why', '#c-why', '#zcard'] }),
  sim('ref-cycles', 'Reference: the cycles', seq(insp('ref'), ref('cycles')), { covers: ['#sp-ref', '#st-ref', '#ref-pick'] }),
  sim('compare', 'Diagnostics: Compare, open', seq(insp('diag'), click('#cmp-box > summary')), { covers: ['#cmp-box'] }),
  sim('help-q', 'A "?" open over the 3-D view', seq(pane('gfx'), click('.tp .q')), { covers: ['#qpop', '.tp .q'] }),
  sim('ref-tools', 'Reference: the tool list', seq(insp('ref'), ref('tools'))),
  sim('ref-machine', 'Reference: the machine', seq(insp('ref'), ref('machine'))),
  sim('mine', 'My programs and projects', seq(api(() => { TNC_UI.addProgram('MINE', TNC_UI.program.text); }), insp('progs'), click('#up-box > summary', '#pj-box > summary')), { covers: ['#sp-progs', '#tab-progs', '#up-box', '#pj-box'] }),
  sim('crash', 'A crash: the alarm', crash, { covers: ['#alarm'] }),
  sim('locked', 'NC START locked by the workshop', api(() => { TNC_UI.lock(true, 'Door open'); }), { covers: ['#sb-lock'] }),
  sim('toast', 'A message at the bottom', seq(key('+'), api(() => { setInterval(() => document.getElementById('toast').classList.add('on'), 30); })),   // held open: the scan takes longer than the message
    { covers: ['#toast'] }),
  sim('tip', 'A tooltip on keyboard focus', seq(pane('pgm'), async (p) => { await p.focus('#b-tools'); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await settle(p); }), { covers: ['#tip'] }),
  sim('lesson', 'A lesson beside the program', seq(header('#b-help', '#help-tabs [data-tab=learn]', '#help-body .lcard')), { covers: ['#coach'] }),
  sim('job-bar', 'A job in work: the job bar', seq(header('#b-help', '#help-tab-jobs', '#help-body .lcard'), click('#jb-run'), async (p) => { if (await p.locator('#m-job').isVisible()) await p.keyboard.press('Escape'); await settle(p); }), { covers: ['#jobbar', '#jbb-task'] }),
  sim('free', 'The free plan: locked speeds', pane('gfx'), { look: { tier: 'free' }, covers: ['#mt-gfx'] }),
  sim('set-plan', 'Settings: general on the free plan, the code form open', header('#b-gear', '#set-t-general', '#unlock-have'), { look: { tier: 'free' }, covers: ['#unlock-form'] }),
  sim('tnc430', 'The TNC 430, running', seq(load('good'), key('4', ' ')), { look: { skin: '430' }, covers: ['#b-mach'] }),

  dialog('hand', 'The tool change by hand', '#b-start', null, { go: seq(api(() => { TNC_SETTINGS.set('hand', true); }), load('changes'), key('4', ' '), (p) => p.waitForSelector('#m-hand:not([hidden])', { timeout: 15000 })), opener: null, look: { tier: 'free' }, covers: ['#m-hand', '#hd-say'] }),
  dialog('new', 'New program: manual', '#b-new', null, { covers: ['#m-new', '#new-tabs', '#new-t-scratch', '#new-scratch'] }),
  dialog('new-ai', 'New program: AI, without a server', '#b-new', click('#new-t-ai'), { covers: ['#new-t-ai', '#new-ai', '#aigen-notice', '#aigen-live', '#aigen-list'] }),
  dialog('help-lessons', 'Help: lessons', '#b-help', click('#help-tabs [data-tab=learn]'), { covers: ['#m-help', '#help-tabs', '#help-body', '#help-tabs [data-tab=learn]'] }),
  dialog('help-crash', 'Help: crash it', '#b-help', click('#help-tabs [data-tab=break]'), { covers: ['#help-tabs [data-tab=break]'] }),
  dialog('help-jobs', 'Help: jobs', '#b-help', click('#help-tab-jobs'), { covers: ['#help-tab-jobs'] }),
  dialog('help-manual', 'Help: the manual, one chapter open', '#b-help', click('#help-tabs [data-tab=manual]', '#help-body summary'), { covers: ['#help-tabs [data-tab=manual]', '#help-body details'] }),
  dialog('help-keys', 'Help: keys', '#b-help', click('#help-tabs [data-tab=keys]'), { covers: ['#help-tabs [data-tab=keys]'] }),
  dialog('help-ai', 'Help: AI setup', '#b-help', click('#help-tabs [data-tab=ai]'), { covers: ['#help-tabs [data-tab=ai]'] }),
  dialog('job', 'A job sheet', '#b-help', click('#help-tab-jobs', '#help-body .lcard'), { covers: ['#m-job'] }),
  dialog('set-general', 'Settings: general', '#b-gear', click('#set-t-general'), { covers: ['#m-set', '#set-tabs', '#set-body', '#set-t-general'] }),
  dialog('set-look', 'Settings: look', '#b-gear', click('#set-t-look'), { covers: ['#set-t-look'] }),
  dialog('set-view', 'Settings: view and effects', '#b-gear', click('#set-t-view'), { covers: ['#set-t-view', '#viz-slot'] }),
  dialog('set-machine', 'Settings: machine and tools', '#b-gear', click('#set-t-mach'), { covers: ['#set-t-mach', '#mach-seg', '#z-data'] }),
  dialog('set-advanced', 'Settings: advanced', '#b-gear', click('#set-t-adv'), { covers: ['#set-t-adv'] }),
  dialog('set-about', 'Settings: about', '#b-gear', click('#set-t-about'), { covers: ['#set-t-about'] }),
  dialog('profile', 'The profile', '#b-prof', null, { covers: ['#m-prof'] }),
  dialog('log', 'The developer log: features', '#b-gear', click('#set-t-adv', '#set-dev'), { covers: ['#m-dev', '#dev-tabs', '#dev-body', '#dev-tabs [data-tab=features]'] }),
  dialog('log-history', 'The developer log: history', '#b-gear', click('#set-t-adv', '#set-dev', '#dev-tabs [data-tab=history]'), { covers: ['#dev-tabs [data-tab=history]'] }),
  dialog('drawer', 'The drawer behind MENU', '#b-menu', null, { go: enter('#b-menu'), views: phone, covers: ['#hmore'] }),

  ...[1, 2, 3, 4].map((n) => sim(`setup-${n}`, `First visit: step ${n} of 4`, async (p) => { for (let i = 1; i < n; i++) await p.click('#setup-next'); await settle(p); }, { look: { setup: false }, opener: null, covers: ['#setup'] })),
];

/* ---------- the web app behind tnc-server ---------- */
const app = (id, title, path, go, o = {}) => ({ id: 'app.' + id, app: 'app', title, path, go: go ?? NONE, views: both, page: true, ...o });
const tab = (name) => click(`#program-panel-${name}`);
export const APP = [
  app('work', '/work: the machine', '/work', null, { ready: '.work-menu-toggle', signedOut: true, covers: ['/work', '/simulator', '/', '*'] }),
  app('work-menu', '/work: the menu', '/work', click('.work-menu-toggle'), { ready: '.work-menu-toggle' }),
  app('sign-in', 'Sign in', '/library', null, { ready: 'form.auth', signedOut: true }),
  app('sign-up', 'Create an account', '/library', click('form.auth button.link'), { ready: 'form.auth', signedOut: true }),
  app('library', 'The library', '/library', null, { ready: 'table.programs', covers: ['library'] }),
  app('library-trash', 'The trash', '/library?trash=1', null, { ready: 'table.programs' }),
  app('program', 'A program: editor and simulator', (s) => `/programs/${s.program}`, null, { ready: '.cm-content', covers: ['programs/:id'] }),
  app('program-versions', 'A program: versions', (s) => `/programs/${s.program}`, tab('versions'), { ready: '.cm-content' }),
  app('program-share', 'A program: share', (s) => `/programs/${s.program}`, tab('share'), { ready: '.cm-content' }),
  app('program-info', 'A program: details', (s) => `/programs/${s.program}`, tab('details'), { ready: '.cm-content' }),
  app('program-errors', 'A program with an error: the list of faults', (s) => `/programs/${s.broken}`, null, { ready: '.cm-lintRange' }),
  app('tables', 'The tool tables', '/tools', click('.page button.link[aria-expanded]'), { ready: 'table.tools', covers: ['tools'] }),
  app('account', 'The account', '/account', null, { ready: 'section.card', covers: ['account'] }),
  app('admin', 'Users', '/admin', null, { ready: 'table,section', covers: ['admin'] }),
  app('share', 'A shared program', (s) => `/s/${s.share}`, null, { ready: '.cm-content', signedOut: true, covers: ['/s/:token'] }),
  app('konto', '/konto: the account kit', '/konto', null, { ready: '.kit-account-main h1', signedOut: true, covers: ['/konto'] }),
  { ...app('sim-ai', 'New program: AI, with a server', '/sim/', header('#b-new', '#new-t-ai'), { ready: '#plist .blk', covers: [] }), page: false, opener: '#b-new' },
];

/* ---------- the Play edition (static, no server) ---------- */
const play = (id, title, go, o = {}) => ({ id: 'play.' + id, app: 'play', title, path: '/play', go, views: both, page: true, ready: '.land-start', ...o });
const inside = (...then) => seq(async (p) => { await p.locator('.land-start').click(); await p.waitForSelector('.ob', { timeout: 90000 }); if (p.byFinger) await p.tap('.ob .pp-x'); else await p.keyboard.press('Escape'); await p.waitForSelector('.ob', { state: 'detached' }); await settle(p, 400); }, ...then);
const rail = (n) => enter(`.hud-rail .hud-btn >> nth=${n}`);
export const PLAY = [
  play('landing', 'The landing', NONE, { covers: ['/play'] }),
  ...[1, 2, 3].map((n) => play(`intro-${n}`, `The introduction, ${n} of 3`, async (p) => { await p.locator('.land-start').click(); await p.waitForSelector('.ob', { timeout: 90000 }); for (let i = 1; i < n; i++) await p.click('.ob .hud-primary'); await settle(p, 300); }, { page: false, opener: null, covers: ['panel:onboarding'] })),
  play('floor', 'The workshop floor', inside()),
  play('stations', 'The station list', inside(rail(0)), { page: false, opener: '.hud-rail .hud-btn >> nth=0', covers: ['panel:stations'] }),
  play('views', 'The views', inside(rail(1)), { page: false, opener: '.hud-rail .hud-btn >> nth=1', covers: ['panel:views'] }),
  play('computer', 'The workshop computer', inside(rail(2)), { page: false, opener: '.hud-rail .hud-btn >> nth=2', covers: ['panel:computer'] }),
  play('character', 'A character speaks', inside(api(() => window.__tncPlay.visit('boss')))),
  play('compare', 'The 333 comparison', inside(async (p) => { await p.locator('.shop-canvas').focus(); await p.keyboard.type('333'); await p.waitForSelector('.cmp', { timeout: 8000 }); await settle(p, 400); }), { page: false, opener: null, covers: ['panel:compare'] }),
  play('machine', 'At the control', inside(rail(0), async (p) => { await p.locator('.st-list li .hud-btn').first().click(); await settle(p, 400); })),
];

/* ---------- the static site: every folder of docs/ that holds a page (a new page is covered by being there) ---------- */
const DEEP = new Set(['', '404.html', 'help/', 'news/', 'news/speed/', 'news/version-0-13-0/', 'terms/', 'privacy/', 'ai-policy/', 'sales/', 'cert/', 'verify/', 'account/', 'calc/', 'calc/power/', 'material/', 'material/aluminium/', 'klartext/', 'klartext/l/', 'klartext/cycle-200/']);
export function sitePages() {
  const docs = join(ROOT, 'docs'), out = [];
  (function walk(rel) {
    if (existsSync(join(docs, rel, 'index.html'))) out.push(rel);
    for (const d of readdirSync(join(docs, rel), { withFileTypes: true })) if (d.isDirectory() && !/^(shop|sim|kit|hero|shots)$/.test(d.name)) walk(`${rel}${d.name}/`);
  })('');
  return [...out, '404.html'];   // docs/shop is the Play edition and docs/sim the simulator: scanned above from the same build
}
/** every page gets axe, names and structure; one page of each kind (deep) gets every check */
export const SITE = sitePages().map((rel) => ({
  id: 'site.' + (rel || 'index').replace(/\/$/, ''), app: 'site', title: '/' + rel, path: rel, go: NONE, views: both, page: true, ready: 'body',
  langs: [rel.startsWith('en/') || rel === '404.html' ? 'en' : 'sv'], deep: DEEP.has(rel.replace(/^en\//, '')), covers: [],
}));

/** `fresh`: nobody has touched the page yet, so the first Tab has to go to its first control */
export const SURFACES = [...SIM, ...APP, ...PLAY, ...SITE].map((s) => ({ ...s, fresh: s.go === NONE }));

/** open the surface in a page made by env.open: load the app, wait until it is up, then do what a person does */
export async function visit(page, S, servers) {
  if (S.app === 'sim') {
    await page.goto(servers.sim);
    await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5 && window.TNC_UI?.state.res, null, { timeout: 90000 });
  } else {
    const s = servers[S.app], path = typeof S.path === 'function' ? S.path(s) : S.path;
    await page.goto((s.base ?? s.url) + path, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(S.ready, { timeout: 60000, state: 'attached' });
  }
  await settle(page, S.app === 'site' ? 50 : 300);
  await S.go(page, S);
  // a message that fades would be measured half way
  if (S.app === 'sim' && S.id !== 'sim.toast') { await page.waitForFunction(() => !document.getElementById('toast').classList.contains('on'), null, { timeout: 9000 }); await settle(page, 250); }
}
