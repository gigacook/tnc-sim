#!/usr/bin/env node
/* The interface standard (docs/UI-STANDARD.md), rule by rule, on the offline page as it is used:
 *   a phone (390x844, touch, coarse pointer) and a desktop (1440x900, mouse), each in English and Swedish.
 *
 *   python build.py && node tests/ui/standard.mjs        STANDARD_ONLY=phone-en,desktop-sv runs some of the four
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checks, launch, ROOT } from '../e2e/lib.mjs';

const FILE = process.env.TNC_SIM_PAGE || join(ROOT, 'index.html');
if (!existsSync(FILE)) { console.error('index.html missing: run python build.py'); process.exit(1); }
const C = checks('interface standard'), t = { ok: (cond, what, d) => C.ok(cond, what, d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)) };
const { browser } = await launch(['--use-gl=swiftshader']);
const only = (process.env.STANDARD_ONLY || '').split(',').filter(Boolean);
const TWO_TOOLS = ['BEGIN PGM TWO MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 4 Z S6000', 'L Z+5 R0 FMAX M3', 'L X+10 Y+10 R0 FMAX', 'L Z-1 R0 F2000', 'L X+20 R0 F3000', 'L Z+50 R0 FMAX',
  'TOOL CALL 5 Z S6000', 'L Z+5 R0 FMAX M3', 'L X+30 Y+30 R0 FMAX', 'L Z-1 R0 F2000', 'L X+40 R0 F3000', 'L Z+50 R0 FMAX M30', 'END PGM TWO MM'].join('\n');

async function open(phone, lang, { first = false, set = {}, size, zoom } = {}) {
  const ctx = await browser.newContext({ viewport: size || (phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }), reducedMotion: 'reduce', ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: zoom || 2 } : {}) });
  await ctx.addInitScript(([s]) => { if (s && !localStorage.getItem('tnc.settings.v1')) localStorage.setItem('tnc.settings.v1', JSON.stringify(s)); }, [first ? null : { v: 2, lang, setup: 1, ...set }]);
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(pathToFileURL(FILE).href);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5 && document.querySelector('#dro .drow'), null, { timeout: 90000 });
  return page;
}
const click = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('missing ' + s); e.click(); }, sel);
const close = (page) => page.evaluate(() => document.querySelectorAll('.modal:not([hidden]) [data-close]').forEach((b) => { b.click(); }));
const tap = (page, sel, phone) => (phone ? page.tap(sel) : page.click(sel));

/* what sticks out of the screen, and tab rows that wrapped. An element inside a sideways scroller that is itself inside the screen is
   fine, except where the standard says it must fit (fit: no scroller counts) */
const layoutFaults = (page, fit) => page.evaluate((fitSel) => {
  const W = document.documentElement.clientWidth, out = [], shown = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  if (document.documentElement.scrollWidth > W + 1) out.push('page scrolls sideways: ' + document.documentElement.scrollWidth);
  const root = document.querySelector('.modal:not([hidden])') || (document.querySelector('#hmore.open') || document.body);
  for (const e of root.querySelectorAll('button,input,select,textarea,p,h1,h2,h3,h4,label,td,th,.tiles,.srow,.mhead,.card,[role=tablist]')) {
    if (!shown(e)) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height || (r.right <= W + 1 && r.left >= -1)) continue;
    let s = e.parentElement; while (s && s !== document.body && !(/auto|scroll|hidden/.test(getComputedStyle(s).overflowX) && s.scrollWidth > s.clientWidth + 1)) s = s.parentElement;
    const b = s && s !== document.body && s.getBoundingClientRect();
    if (b && b.right <= W + 1 && b.left >= -1 && !(fitSel && e.closest(fitSel))) continue;
    out.push((e.id ? '#' + e.id : e.className || e.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
  }
  for (const l of root.querySelectorAll('[role=tablist]:not([aria-orientation=vertical])')) if (shown(l)) {
    const ys = new Set([...l.querySelectorAll('[role=tab]')].filter(shown).map((x) => Math.round(x.getBoundingClientRect().top))); if (ys.size > 1) out.push('tabs in ' + ys.size + ' rows: ' + (l.id || l.className)); }
  return [...new Set(out)].slice(0, 6);
}, fit);

/* every place of the simulator, for the width, tab-row and key-hint sweeps */
const SCREENS = {
  main: async () => {}, setup: null,
  program: async (p, phone) => { if (phone) await click(p, '#mt-pgm'); },
  flow: async (p, phone) => { if (phone) await click(p, '#mt-pgm'); await click(p, '#b-view'); return () => click(p, '#b-view'); },
  programs: async (p) => { await click(p, '#b-mgt'); return () => click(p, '#b-mgt'); },
  tools: async (p) => { await click(p, '#b-tools'); return () => click(p, '#b-tools'); },
  diagnostics: async (p, phone) => { if (phone) await click(p, '#mt-side'); else await p.evaluate(() => TNC_UI.inspect('diag')); await click(p, '#st-diag'); await p.evaluate(() => { document.getElementById('cmp-box').open = true; }); },
  reference: async (p, phone) => { if (phone) await click(p, '#mt-side'); await click(p, '#st-ref'); },
  myprograms: async (p, phone) => { if (phone) await click(p, '#mt-side'); await click(p, '#tab-progs'); },
  menu: async (p, phone) => { if (!phone) return null; await click(p, '#mt-gfx'); await click(p, '#b-menu'); return () => click(p, '#hmore-x'); },
  profile: async (p) => { await click(p, '#b-prof'); return () => close(p); },
  newmanual: async (p) => { await click(p, '#b-new'); return () => close(p); },
  newai: async (p) => { await click(p, '#b-new'); await click(p, '#new-tabs [data-go=ai]'); return () => close(p); },
  log: async (p) => { await click(p, '#b-gear'); await click(p, '#set-t-adv'); await click(p, '#set-dev'); return () => close(p); },
};
for (const k of ['general', 'look', 'view', 'mach', 'adv', 'about']) SCREENS['settings-' + k] = async (p) => { await click(p, '#b-gear'); await click(p, '#set-t-' + k); return () => close(p); };
for (const k of ['learn', 'break', 'jobs', 'manual', 'keys', 'ai']) SCREENS['help-' + k] = async (p) => { await click(p, '#b-help'); await click(p, `#help-tabs [data-tab=${k}]`); return () => close(p); };
delete SCREENS.setup;
async function sweep(page, phone, look) {
  const bad = [];
  for (const [name, go] of Object.entries(SCREENS)) { const back = await go(page, phone); if (back === null) continue; await page.waitForTimeout(60); const f = await look(name); if (f.length) bad.push(name + ': ' + f.join(', ')); if (back) await back(); }
  return bad;
}

async function run(phone, lang) {
  const tag = (phone ? 'phone' : 'desktop') + ' ' + lang + ' ';
  const page = await open(phone, lang);

  /* rule 1: under the view the time slider and the speeds, nothing else */
  const under = await page.evaluate(() => [...document.querySelectorAll('.tp :is(button,input,select,textarea,a,summary,label,p)')].filter((e) => e.checkVisibility() && !e.matches('.q')).map((e) => e.id || (e.closest('#spd') ? 'spd' : e.className || e.tagName)));
  t.ok(new Set(under).size === 2 && under.includes('scrub') && under.filter((x) => x === 'spd').length === 5, tag + 'rule 1: under the view only the time slider and the five speeds', under);

  /* rule 2: each setting exactly once, and in Settings */
  const homes = await page.evaluate(() => {
    const S = document.getElementById('m-set'), want = ['lang', 'decimal', 'motion', 'skin', 'env', 'quality', 'holder', 'path', 'vice'].map((k) => `[data-set="${k}"]`)
      .concat(['sound', 'tips', 'keys', 'hand'].map((k) => `[data-switch="${k}"]`), ['#mach-seg', '#b-labels', '#b-vec', '#b-pick', '#b-fx', '#b-cool', '#b-fire', '#mat-sel', '#c-kind', '#c-op', '#c-thin', '#z-kw', '#z-n', '#unlock-have', '#set-prof', '#set-dev']);
    document.getElementById('b-gear').click();
    const bad = want.filter((q) => { const n = [...document.querySelectorAll(q)].filter((e) => !e.closest('#setup')); return q === '#set-dev' ? n.length > 1 : n.length !== 1 || !S.contains(n[0]); });      // #set-dev: that page is drawn when it is opened
    const seen = new Set(); for (const b of document.querySelectorAll('#set-tabs [role=tab]')) { b.click(); for (const q of want) if (document.querySelector(q)?.checkVisibility()) seen.add(q); }
    S.querySelector('[data-close]').click();
    return { bad, unseen: want.filter((q) => !seen.has(q)) };
  });
  t.ok(!homes.bad.length, tag + 'rule 2: every setting is in Settings, once', homes.bad);
  t.ok(phone ? homes.unseen.join() === '[data-switch="tips"],[data-switch="keys"]' : !homes.unseen.length, tag + 'rule 2: and it can be seen on one of its pages' + (phone ? ' (the two about keys: only with a keyboard)' : ''), homes.unseen);
  if (phone) {
    await tap(page, '#b-menu', true); await page.waitForTimeout(350);
    const m = await page.evaluate(() => { const r = document.getElementById('hmore').getBoundingClientRect(); return { w: r.width, W: innerWidth, h: r.height, H: innerHeight, ctl: document.querySelectorAll('#hmore :is([role=radio],[role=switch],select,input)').length }; });
    t.ok(Math.abs(m.w - m.W) < 1 && !m.ctl, tag + 'rule 2: the menu is a full-width sheet of links, no copies of settings', m);
    await page.tap('#dlinks [data-set-tab=mach]');
    t.ok(await page.evaluate(() => document.getElementById('set-t-mach').getAttribute('aria-selected') === 'true' && document.getElementById('mach-seg').checkVisibility()), tag + 'rule 2: a link of the menu opens its page of Settings');
    await close(page);
    /* pictures 14 and 17: the sheet ends where its last row ends, whatever the screen; the page under it is dimmed and a tap there closes it */
    const sheet = [], was = page.viewportSize();
    for (const width of [320, 390, 430]) for (const height of [568, 667, 844, 932]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(120); await page.tap('#b-menu'); await page.waitForTimeout(80);
      await page.evaluate(() => Promise.all(document.getElementById('hmore').getAnimations().map((a) => a.finished)));   // measured when it has come to rest
      const s = await page.evaluate(() => { const h = document.getElementById('hmore'), r = h.getBoundingClientRect(), last = Math.max(...[...h.querySelectorAll('button')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect().bottom)), under = innerHeight - r.bottom;
        return { top: r.top, w: r.width === innerWidth, empty: Math.round(r.bottom - last), fits: r.bottom <= innerHeight + 1, scroll: h.scrollHeight > h.clientHeight + 1, under: Math.round(under), dim: under < 8 || document.elementFromPoint(innerWidth / 2, innerHeight - 4).id === 'scrim' }; });
      if (s.top || !s.w || !s.fits || !s.dim || (!s.scroll && s.empty > 30)) sheet.push({ width, height, ...s });
      if (s.under > 20) { await page.touchscreen.tap(width / 2, height - 8); if (!(await page.waitForFunction(() => !document.getElementById('hmore').classList.contains('open'), null, { timeout: 3000 }).then(() => true, () => false))) { sheet.push({ width, height, tap: 'does not close it' }); await click(page, '#hmore-x'); } } else await click(page, '#hmore-x');
      await page.evaluate(() => Promise.all(document.getElementById('hmore').getAnimations().map((a) => a.finished)));
    }
    await page.setViewportSize(was); await page.waitForTimeout(200); await page.tap('#b-menu'); await page.waitForTimeout(350); await page.tap('#dlinks [data-set-tab=mach]');
    t.ok(!sheet.length, tag + 'rule 2: the menu is as tall as its rows, the page under it is dimmed, a tap there closes it (320, 390, 430 px wide, 568 to 932 high)', sheet);
  } else { await page.click('#b-mach'); t.ok(await page.evaluate(() => document.getElementById('mach-seg').checkVisibility()), tag + 'rule 2: the machine button opens Settings, Machine and tools'); }

  /* rule 3: the "?" */
  const q = '#set-body [data-page=mach] .q', isOpen = () => page.evaluate((s) => { const p = document.getElementById('qpop'), b = document.querySelector(s), r = p.getBoundingClientRect(); return { open: !p.hidden, exp: b.getAttribute('aria-expanded'), text: p.textContent.length, name: b.getAttribute('aria-label'), desc: (document.getElementById(b.getAttribute('aria-describedby')) || {}).textContent || '', inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; }, q);
  const full = (o) => o.open && o.exp === 'true' && o.text > 20 && o.name.length > 5 && o.desc.length > 20 && o.inside;
  if (phone) {
    await page.tap(q); const a = await isOpen(); t.ok(full(a), tag + 'rule 3: a tap opens the "?" inside the screen, with a name and a description', a);
    await page.tap('#m-set-t, #m-set .mt'); t.ok(!(await isOpen()).open, tag + 'rule 3: a tap elsewhere closes it');
    await page.tap(q); await page.tap(q); t.ok(!(await isOpen()).open, tag + 'rule 3: a second tap closes it');
    const small = await page.evaluate(() => [...document.querySelectorAll('#set-body [data-page=mach] :is(.q,.tile,.switch,select,input,.cbtn)')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => e.id || e.className));
    t.ok(!small.length, tag + 'rule 5: every target on the page is 44 px', small);
  } else {
    await page.hover(q); const a = await isOpen(); t.ok(full(a), tag + 'rule 3: the pointer over the "?" opens it, with a name and a description', a);
    await page.mouse.move(2, 2); await page.waitForTimeout(400); t.ok(!(await isOpen()).open, tag + 'rule 3: the pointer away closes it');
    await page.focus('#m-set [data-close]'); for (let i = 0; i < 30 && !(await page.evaluate((s) => document.activeElement === document.querySelector(s), q)); i++) await page.keyboard.press('Tab');
    const k = await isOpen(); t.ok(full(k), tag + 'rule 3: TAB to the "?" opens it', k);
    await page.keyboard.press('Escape'); t.ok(!(await isOpen()).open && await page.evaluate(() => !document.getElementById('m-set').hidden), tag + 'rule 3: ESC closes the "?" and leaves the dialog open');
    await page.keyboard.press('Enter'); t.ok((await isOpen()).open, tag + 'rule 3: ENTER opens it again'); await page.keyboard.press('Escape');
  }
  await close(page);
  const lone = await page.evaluate(() => { const has = (e) => !!e?.querySelector('.q'); return ['set.ckind', 'set.cut', 'set.thin', 'set.mat'].filter((k) => !has(document.querySelector(`#m-set [data-i18n="${k}"]`)?.closest('.srow'))).concat(has(document.querySelector('#zcard h2')) ? [] : ['forces']); });
  t.ok(!lone.length, tag + 'rule 3: Cutting forces, Coolant at M8, Cut and Thin walls each have their "?"', lone);

  /* rule 4: one choice component with one mark */
  const marks = await page.evaluate(() => { const out = {}; document.getElementById('b-gear').click(); document.getElementById('set-t-look').click(); const was = TNC_SETTINGS.get('env');
    for (const e of ['cold-steel', 'workshop-night', 'black']) { TNC_SETTINGS.set('env', e); const c = document.querySelector('#m-set [data-set=env] [aria-checked=true]'), s = getComputedStyle(c); out[e] = [s.borderTopColor, s.borderTopWidth, getComputedStyle(c, '::after').content].join(' '); }
    TNC_SETTINGS.set('env', was); document.querySelector('#m-set [data-close]').click();
    const odd = [...document.querySelectorAll('[role=radio]')].filter((e) => !e.matches('.tile,.mode,.ag-m')).map((e) => e.className || e.outerHTML.slice(0, 60)); return { out, odd, seg: document.querySelectorAll('.seg,.swatch').length }; });
  t.ok(new Set(Object.values(marks.out)).size === 1, tag + 'rule 4: the chosen mark is the same in every environment', marks.out);
  t.ok(!marks.odd.length && !marks.seg, tag + 'rule 4: every pick-one-of-few is the tile', marks);

  /* rules 5 and 4 (tabs), 6: every screen */
  const wide = await sweep(page, phone, () => layoutFaults(page, '.ttview,.tiles,.mhead'));
  t.ok(!wide.length, tag + 'rule 5: nothing is wider than the screen and tabs stand in one row, on every screen', wide);
  if (phone) {
    const keys = await sweep(page, phone, (name) => page.evaluate((n) => [...document.querySelectorAll('small,kbd,.kh,.khint,.back,.hint')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && !(n === 'help-keys' && e.closest('.klist'))).map((e) => e.className + ':' + e.textContent.trim().slice(0, 30)).concat(/SPACE (runs|kör)|ESC \/ M/.test(document.body.innerText) ? ['text'] : []).slice(0, 4), name));
    t.ok(!keys.length, tag + 'rule 6: no key hint or key legend on any screen', keys);
    await click(page, '#b-gear'); const x = await page.evaluate(() => { const b = document.querySelector('#m-set [data-close]'), i = b.querySelector('svg').getBoundingClientRect(); return { svg: i.width, name: b.textContent.trim().length }; }); await close(page);
    t.ok(x.svg > 8 && x.name > 2, tag + 'rule 6: Close is an X with a name', x);
    await page.evaluate(() => { document.getElementById('cmp-box').open = false; });
    const run = await page.evaluate(() => { document.getElementById('mt-side').click(); document.getElementById('st-diag').click(); document.getElementById('sp-diag').scrollIntoView(); const a = document.querySelector('#sp-diag .kv, #kv')?.getBoundingClientRect(), b = document.getElementById('stabs').getBoundingClientRect(); return { row: a && a.top, tabs: b.bottom }; });
    t.ok(run.row >= run.tabs - 1, tag + 'rule 5: the first row of Run is not cut under the tabs', run);
    const sk = await page.evaluate(() => { document.getElementById('b-tools').click(); const bad = []; const g = document.getElementById('sks').getBoundingClientRect(), rows = {}; for (const k of document.querySelectorAll('#sks .sk:not([hidden])')) { const r = k.getBoundingClientRect(), y = Math.round(r.top); rows[y] = [...(rows[y] || []), r]; }
      for (const y in rows) { const w = rows[y].reduce((a, r) => a + r.width, 0); if (w < g.width * 0.9) bad.push(y + ': ' + Math.round(w)); } document.getElementById('b-tools').click(); return bad; });
    t.ok(!sk.length, tag + 'rule 5: no orphan soft key, every row is full', sk);
  } else t.ok(await page.evaluate(() => document.getElementById('sb-hint').checkVisibility() && [...document.querySelectorAll('#sks .kh')].some((e) => e.checkVisibility())), tag + 'rule 6: with a mouse and a keyboard the key hints are there');

  /* rule 7 */
  const one = await page.evaluate(() => { TNC_UI.inspect('ref'); const r = document.getElementById('sp-ref').textContent, c = document.getElementById('cmp-box'), d = document.getElementById('sp-diag'); return { refs: [...document.querySelectorAll('#ref-pick .tile')].map((b) => b.dataset.ref), long: r.length, closed: !c.open, last: d.lastElementChild === c || d.contains(c), sys: /HEIDENHAIN/.test(d.textContent), about: /HEIDENHAIN/.test(document.querySelector('#set-body [data-page=about]').textContent) }; });
  t.ok(one.refs.join() === 'cycles,tools,machine', tag + 'rule 7: the reference holds cycles, tools and machine, no copy of the manual or the keys', one.refs);
  /* the list of keys: Help › Shortcuts and nowhere else. A copy is a screen with three or more of its lines, shown or folded */
  const list = await (async () => { const back = await SCREENS['help-keys'](page), r = await page.evaluate(() => ({ lists: document.querySelectorAll('.klist').length, lines: [...document.querySelectorAll('.klist span')].map((e) => e.textContent.trim()).filter((x) => x.length > 12) })); await back(); return r; })();
  const copies = await sweep(page, phone, async (name) => (name === 'help-keys' ? [] : page.evaluate((L) => { const text = document.body.innerText + ' ' + [...document.querySelectorAll('.modal:not([hidden]),.spane:not([hidden]),#mgt')].map((e) => e.textContent).join(' '), n = L.filter((x) => text.includes(x)); return document.querySelector('.modal:not([hidden]) .klist') || n.length > 2 ? n.slice(0, 3).concat('a second list') : []; }, list.lines)));
  t.ok(list.lists === 1 && list.lines.length > 15 && !copies.length, tag + 'rule 7: the list of keys exists exactly once, in Help › Shortcuts', { lists: list.lists, lines: list.lines.length, copies });
  await click(page, '#b-help'); await click(page, '#help-tabs [data-tab=manual]'); await click(page, '#help-body [data-keys-go]');
  t.ok(await page.evaluate(() => document.querySelector('#help-tabs [data-tab=keys]').getAttribute('aria-selected') === 'true' && !!document.querySelector('#help-body .klist')), tag + 'rule 7: the manual links to it'); await close(page);
  t.ok(!one.sys && one.about, tag + 'rule 7: the trademark line is in Settings, About and not in Diagnostics', one);

  /* rule 8 */
  await click(page, '#b-gear'); await click(page, '#set-t-adv'); await click(page, '#set-dev'); await click(page, '#dev-tabs [data-tab=history]');
  const hist = await page.evaluate(() => { const d = document.getElementById('dev-doc'), vs = [...window.TNC_HISTORY.matchAll(/^v(\d+)\.(\d+)(?:\.(\d+))?/gm)].map((m) => [m[0], +m[1] * 1e6 + +m[2] * 1e3 + +(m[3] || 0)]).sort((a, b) => b[1] - a[1]); return { first: d.querySelector('section h3').textContent, newest: vs[0][0], pre: d.querySelectorAll('pre').length, ws: getComputedStyle(d.querySelector('p')).whiteSpace, over: d.scrollWidth - d.clientWidth }; });
  t.ok(hist.first.startsWith(hist.newest) && !hist.pre && hist.ws === 'normal' && hist.over <= 1, tag + 'rule 8: the history starts with the newest version and flows to the width', hist);
  await close(page);

  /* rule 9 */
  const hold = await page.evaluate(async () => { const S = TNC_UI.state; TNC_TIER.set('paid'); let group = null; TNC_UI.on('tool', (e) => { group = e.holder; });
    TNC_UI.open('CRASH.H', ['BEGIN PGM CRASH MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-90', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 4 Z S3000', 'L Z+50 R0 FMAX M3', 'L X+50 Y+40 R0 FMAX', 'L Z-80 R0 F100', 'L Z+50 R0 FMAX M30', 'END PGM CRASH MM'].join('\n')); await new Promise((r) => setTimeout(r, 400));
    return { set: TNC_SETTINGS.get('holder'), drawn: group && group.visible, codes: (S.events || S.crashes || []).map((e) => e.code || e.msg), list: document.getElementById('elist').textContent }; });
  t.ok(hold.set === 'hide' && hold.drawn === false, tag + 'rule 9: the holder is not drawn by default', hold);
  t.ok(/HOLDER|HÅLLARE/i.test(hold.list), tag + 'rule 9: and the crash check still counts it', hold.list.slice(0, 200));
  if (phone) {
    const dro = await page.evaluate(() => { document.getElementById('mt-gfx').click(); TNC_UI.setMachine('430'); return new Promise((r) => setTimeout(() => { const p = [...document.querySelectorAll('#dro>.drow')].map((e) => e.getBoundingClientRect()); r({ n: p.length, rows: new Set(p.map((x) => Math.round(x.top))).size, right: Math.max(...p.map((x) => x.right)), W: innerWidth, density: TNC_UI.density() }); }, 500)); });
    t.ok(dro.n === 5 && dro.rows === 1 && dro.right <= dro.W && dro.density < 0.5, tag + 'rule 9: the position is one row with five axes, the effects are sparse', dro);
  }

  /* rule 10 */
  const path = await page.evaluate(async () => { document.getElementById('mt-pgm')?.click(); TNC_UI.setMachine('426'); await new Promise((r) => setTimeout(r, 500)); const b = document.getElementById('pathbox'), on = b.checkVisibility() && !!b.querySelector('svg line'); document.getElementById('b-path').click(); const off = !b.checkVisibility(); document.getElementById('b-path').click(); return { on, off, again: b.checkVisibility() }; });
  t.ok(path.on && path.off && path.again, tag + 'rule 10: the path drawing stands over the listing by default, one tap away', path);

  /* rule 11: in the free plan too */
  const tc = await page.evaluate(async (program) => { TNC_TIER.set('free'); TNC_UI.open('TWO.H', program); document.querySelector('.mode[data-m=full]').click(); await new Promise((r) => setTimeout(r, 300)); document.getElementById('b-start').click();
    for (let i = 0; i < 200 && TNC_UI.state.running; i++) { await new Promise((r) => setTimeout(r, 100)); if (!document.getElementById('m-hand').hidden) break; } const S = TNC_UI.state; return { hand: TNC_SETTINGS.get('hand'), dialog: !document.getElementById('m-hand').hidden, t: S.t, total: S.total }; }, TWO_TOOLS);
  t.ok(tc.hand === false && !tc.dialog && tc.total - tc.t < 0.01, tag + 'rule 11: the tool changes by itself, the free plan included', tc);

  /* picture 12 and 08 */
  await click(page, '#b-help'); await click(page, '#help-tabs [data-tab=ai]'); await click(page, '#help-ai-go');
  t.ok(await page.evaluate(() => !document.getElementById('m-new').hidden && !document.getElementById('new-ai').hidden), tag + 'picture 12: AI setup opens New program, AI'); await close(page);
  t.ok(await page.evaluate(() => { const x = document.querySelector('[data-set=decimal]').textContent; return x.includes('X+1,5') && x.includes('X+1.5'); }), tag + 'picture 08: the decimal character shows what it changes');
  t.ok(!page.errors.length, tag + 'no script errors', page.errors); await page.context().close();

  /* rule 5: the narrowest phone, and text at twice the size (half the width) */
  if (phone) for (const w of [320]) { const p = await open(true, lang, { size: { width: w, height: 640 } }); const bad = await sweep(p, true, () => layoutFaults(p, '.ttview,.tiles,.mhead')); t.ok(!bad.length, tag + `rule 5: nothing is wider than ${w} px`, bad); await p.context().close(); }
  else { const p = await open(false, lang, { size: { width: 720, height: 450 } }); const bad = await sweep(p, true, () => layoutFaults(p, '.tiles,.mhead')); t.ok(!bad.length, tag + 'rule 5: nothing is wider than the window at 200 % zoom', bad); await p.context().close(); }

  /* rule 5: the first-run card */
  const f = await open(phone, lang, { first: true }); await f.evaluate((l) => { TNC_SETTINGS.set('lang', l); }, lang); const boxes = []; let over = null;
  for (let i = 0; i < 4; i++) { await f.waitForTimeout(150); const b = await f.evaluate(() => { const c = document.getElementById('setup').getBoundingClientRect(), d = document.getElementById('dro').getBoundingClientRect(), bd = document.getElementById('setup-bd'); return { box: [c.left, c.top, c.width, c.height].map(Math.round).join(), over: !(d.bottom <= c.top || d.top >= c.bottom || d.right <= c.left || d.left >= c.right), clip: bd.scrollHeight - bd.clientHeight, labels: [...document.querySelectorAll('.vlab,.tnc-callouts,.callouts')].filter((e) => e.checkVisibility()).length }; });
    boxes.push(b.box); if (b.over || b.clip > 1 || b.labels) over = { step: i + 1, ...b }; if (i < 3) await click(f, '#setup-next'); }
  t.ok(new Set(boxes).size === 1, tag + 'rule 5: the first-run card keeps one size and place', boxes); t.ok(!over, tag + 'rule 5: it does not cover the position, nothing in it is cut, no labels behind it', over);
  await f.context().close();
}

/* a stored holder: what was only the old default is replaced, a choice stays */
{
  const got = [];
  for (const s of [{ v: 1, holder: 'show' }, { v: 1, holder: 'outline' }, { v: 2, holder: 'show' }]) { const p = await open(false, 'en', { set: s }); got.push(await p.evaluate(() => TNC_SETTINGS.get('holder'))); await p.context().close(); }
  t.ok(got.join() === 'hide,outline,show', 'rule 9: a stored choice of the holder is kept, the old default is not one', got);
  /* the change happens once: who picks Shown after it keeps it, however often the page is loaded */
  const p = await open(false, 'en', { set: { v: 1, holder: 'show' } }), now = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('tnc.settings.v1')); return s.v + ' ' + s.holder + ' ' + TNC_SETTINGS.get('holder'); }), seen = [await now()];
  await p.reload(); await p.waitForFunction(() => window.TNC_SETTINGS && document.querySelector('#dro .drow')); seen.push(await now());
  await click(p, '#b-gear'); await click(p, '#set-t-view'); await p.click('#set-body [data-set=holder] [data-v=show]'); seen.push(await now());
  for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForFunction(() => window.TNC_SETTINGS && document.querySelector('#dro .drow')); seen.push(await now()); }
  t.ok(seen.join() === '2 hide hide,2 hide hide,2 show show,2 show show,2 show show', 'rule 9: the old default is replaced once; Shown picked after that stays over reloads', seen); await p.context().close();
}
for (const [phone, lang] of [[true, 'en'], [false, 'sv'], [true, 'sv'], [false, 'en']]) if (!only.length || only.includes((phone ? 'phone-' : 'desktop-') + lang)) await run(phone, lang);
await browser.close();
process.exit(C.done());
