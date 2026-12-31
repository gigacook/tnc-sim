/* What one still picture cannot show: doing the work with keys only, what is spoken and when, motion, time, forms.
 * A flow = {id, app, title, look?, browsers?, run(page, x)}: run returns rows of faults ({rule, wcag, impact, target, msg}); none = passed. */
import { settle } from './env.mjs';
import { PROGRAMS, visit } from './surfaces.mjs';
import { WORK_STRINGS } from '../../web/src/lib/work-strings.ts';

const both = ['chromium', 'webkit'];
const bad = (rule, wcag, impact, target, msg, html = '') => ({ rule, wcag, impact, target, html, msg });
const up = async (page) => { await visit(page, { app: 'sim', go: async () => {} }, { sim: page.__sim }); };
const start = async (page, x) => { page.__sim = x.servers.sim; await up(page); };
const at = (page) => page.evaluate(() => { const S = TNC_UI.state; return { mode: S.mode, pgm: S.pgm, t: S.t, cursor: S.cursor, running: S.running, machine: S.machine, ovr: S.ovr, speed: S.speed, view: S.view, editing: S.editing, wiz: !!S.wiz, mgt: S.mgt, tt: S.tt, tools: JSON.stringify(TNC_UI.tools.get()), env: TNC_SETTINGS.get('env'), text: TNC_UI.program.text, cam: TNC_UI.camera.position.toArray().map((n) => Math.round(n)).join(), focus: document.activeElement?.id || document.activeElement?.tagName, run: document.getElementById('run-state').textContent }; });
const openText = (page, name, text) => page.evaluate(([n, t]) => TNC_UI.open(n, t, {}), [name, text]);
const press = async (page, ...ks) => { for (const k of ks) { await page.keyboard.press(k); await settle(page, 50); } };
const heard = (page) => page.evaluate(() => window.__a11y.live);
const deaf = (page) => page.evaluate(() => { window.__a11y.live.length = 0; });
/** Tab on until the control with this text has the focus */
async function tabToText(page, text, max = 60) {
  for (let i = 0; i < max; i++) { await page.keyboard.press('Tab'); if (await page.evaluate((t) => document.activeElement !== document.body && !!document.activeElement?.innerText?.includes(t) && document.activeElement.matches('a,button'), text)) return true; }
  return false;
}
/** Tab from the top of the page until the control has the focus */
async function tabTo(page, sel, max = 160) {
  for (let i = 0; i < max; i++) { if (await page.evaluate((s) => !!document.activeElement?.matches(s), sel)) return true; await page.keyboard.press('Tab'); }
  return false;
}

/* ---------- the simulator, keys only ---------- */
const TASKS = [
  // [what a person wants, the keys, how to see that it happened]
  ['run the program', async (p) => press(p, '4', ' '), (a, b) => b.running || b.t > a.t],
  ['stop it', async (p) => press(p, 'Escape'), (_, b) => !b.running],
  ['reset', async (p) => press(p, 'r'), (_, b) => b.t === 0],
  ['run one block', async (p) => press(p, '3', 's'), (a, b) => b.t > a.t || b.cursor !== a.cursor],
  ['scrub the time forward', async (p) => press(p, 'ArrowRight', 'ArrowRight'), (a, b) => b.t > a.t],
  ['change the speed', async (p) => press(p, '8'), (a, b) => b.speed !== a.speed],
  ['change the feed override', async (p) => press(p, '-'), (a, b) => b.ovr < a.ovr],
  ['move the block cursor', async (p) => press(p, 'Home', 'ArrowDown', 'ArrowDown'), (_, b) => b.cursor === 2],
  ['change the view', async (p) => press(p, 'g'), (a, b) => b.view !== a.view],
  ['edit a block', async (p) => { await press(p, '1', 'End', 'ArrowUp', 'e'); await p.keyboard.press('End'); await p.keyboard.type(' M9'); await press(p, 'Enter', 'Escape'); }, (a, b) => b.text !== a.text],
  ['insert a block with the dialog', async (p) => { await press(p, 'w'); await p.keyboard.type('5'); await press(p, 'Enter', 'Enter', 'Enter', 'End'); }, (a, b) => b.text !== a.text || b.wiz],
  ['undo', async (p) => { await press(p, 'Escape', 'Control+z'); }, (a, b) => b.text !== a.text || !b.wiz],
  ['open the program list and load a program', async (p) => press(p, 'Escape', 'm', 'ArrowDown', 'ArrowDown', 'Enter'), (a, b) => b.pgm !== a.pgm],
  ['open the tool table', async (p) => press(p, '2', 't'), (_, b) => b.tt],
  ['change a tool in the table', async (p) => { await tabTo(p, '#mgt input[data-k="r"]'); await p.keyboard.press('Control+a'); await p.keyboard.type('7.25'); await press(p, 'Enter'); }, (a, b) => b.tools !== a.tools],
  ['close the tool table', async (p) => press(p, 'Escape'), (_, b) => !b.tt],
];

const keysOnly = {
  id: 'flow.keys-tasks', app: 'sim', title: 'every job of the operator with the keyboard shortcuts', browsers: both,
  async run(page, x) {
    await start(page, x); const rows = [];
    await openText(page, 'KEYS', PROGRAMS.good); await settle(page, 200);
    for (const [what, keys, seen] of TASKS) { const a = await at(page); await keys(page); await settle(page, 250); const b = await at(page); if (!seen(a, b)) rows.push(bad('task-not-possible', '2.1.1', 'critical', what, `with the keyboard: "${what}" did not happen (focus on ${b.focus})`)); }
    return rows;
  },
};

const tabOnly = {
  id: 'flow.tab-tasks', app: 'sim', title: 'the same jobs with Tab, Enter and arrows only, no shortcuts', browsers: both,
  async run(page, x) {
    await start(page, x); const rows = [];
    await page.keyboard.press('Tab'); await settle(page);
    const first = await page.evaluate(() => ({ raw: !document.getElementById('raw').hidden && getComputedStyle(document.getElementById('raw')).display !== 'none', sel: document.activeElement === document.body ? 'body' : window.__a11y.sel(document.activeElement) }));
    if (first.raw && first.sel === '#raw') { rows.push(bad('tab-opens-editor', '2.1.1 / 3.2.1', 'serious', '#raw', 'on a freshly loaded page the first Tab opens the raw text editor over the listing instead of moving the focus to the first control')); await press(page, 'Escape'); }
    const tasks = [['#modes [data-m="full"]', null, 'choose the mode FULL RUN', async () => press(page, 'ArrowRight', 'ArrowRight'), (_, b) => b.mode === 'full'], ['#b-start', null, 'start the program', async () => press(page, 'Enter'), (a, b) => b.running || b.t > a.t],
      ['#b-stop', null, 'pause', async () => press(page, 'Enter'), (_, b) => !b.running], ['#b-reset', null, 'stop and rewind', async () => press(page, 'Enter'), (_, b) => b.t === 0],
      ['#scrub', null, 'scrub the time', async () => press(page, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'PageUp'), (a, b) => b.t > a.t], ['#b-gear', null, 'open the settings', async () => press(page, 'Enter'), (a, b) => b.focus !== a.focus]];
    const inSettings = async () => { await tabTo(page, '#set-tabs [aria-selected="true"]', 20); await press(page, 'ArrowDown'); return tabTo(page, '#set-body [data-set="env"] [aria-checked="true"]', 40); };
    for (const [sel, , what, act, seen] of tasks) {
      await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('.skip,header a,header button')?.focus(); });
      // the roving group is entered at its chosen radio
      const target = sel.startsWith('#modes') ? '#modes [role=radio]' : sel;
      if (!(await tabTo(page, target))) { rows.push(bad('not-reached', '2.1.1', 'critical', sel, `"${what}": 160 presses of Tab never reach the control`)); continue; }
      const a = await at(page); await act(); await settle(page, 300); const b = await at(page);
      if (!seen(a, b)) rows.push(bad('task-not-possible', '2.1.1', 'critical', sel, `"${what}" did not happen with the control focused`));
    }
    const a = await at(page); if (!(await inSettings())) rows.push(bad('not-reached', '2.1.1', 'critical', '#set-body [data-set="env"]', 'the background in Settings cannot be reached with Tab')); else { await press(page, 'ArrowRight'); await settle(page, 200); if ((await at(page)).env === a.env) rows.push(bad('task-not-possible', '2.1.1', 'critical', '#set-body [data-set="env"]', '"change the background" did not happen with the arrow keys')); }
    return rows;
  },
};

const camera = {
  id: 'flow.camera-keys', app: 'sim', title: 'the 3-D view: turn, zoom and pan without a mouse or a drag',
  async run(page, x) {
    await start(page, x); const rows = [], cam = async () => (await at(page)).cam;
    const c0 = await cam(); const presets = new Set([c0]);
    for (let i = 0; i < 4; i++) { await press(page, 'g'); await settle(page, 500); presets.add(await cam()); }
    if (presets.size < 4) rows.push(bad('view-presets', '2.1.1', 'serious', '#gl', `key G reaches ${presets.size} different views`));
    const focusable = await page.evaluate(() => { const g = document.getElementById('gl'); return g.tabIndex >= 0; });
    let moved = focusable; if (focusable) { await page.focus('#gl'); for (const k of ['ArrowLeft', 'ArrowUp', '+', 'PageDown', 'Shift+ArrowRight', 'Home']) { const b = await cam(); await press(page, k); await settle(page, 300); if (await cam() === b) { moved = false; rows.push(bad('view-key-dead', '2.1.1', 'serious', '#gl', `${k} does nothing on the focused 3-D view`)); } } }
    const buttons = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => window.__a11y.vis(b) && /\b(zoom|rotate|orbit|turn the)\b/i.test(window.__a11y.name(b))).length);
    if (!moved && !buttons) rows.push(bad('no-zoom-orbit-keys', '2.1.1 / 2.5.7 / 2.5.1', 'serious', '#gl', 'zoom, turn and pan in the 3-D view need a wheel, a drag or a pinch: no key and no button does it (only the four fixed views are reachable)'));
    return rows;
  },
};

const patterns = {
  id: 'flow.apg-patterns', app: 'sim', title: 'tab lists and radio groups: arrows, Home, End, focus moves with the choice', browsers: both,
  async run(page, x) {
    await start(page, x); const rows = [];
    const openers = [['', async () => {}], ['Settings', async () => { await page.click('#b-gear'); await page.click('#set-t-look'); }], ['Settings, machine', async () => { await page.click('#b-gear'); await page.click('#set-t-mach'); }], ['Help', async () => { await page.click('#b-help'); }], ['New program', async () => { await page.click('#b-new'); }], ['Inspector', async () => { await page.click('#b-insp'); }]];
    for (const [where, go] of openers) {
      await go(); await settle(page, 200);
      const groups = await page.evaluate(() => { const d = window.__a11y.dialog() || document; return [...d.querySelectorAll('[role=tablist],[role=radiogroup]')].filter((g) => window.__a11y.vis(g)).map((g) => ({ sel: window.__a11y.sel(g), next: g.getAttribute('aria-orientation') === 'vertical' ? 'ArrowDown' : 'ArrowRight', item: g.getAttribute('role') === 'tablist' ? '[role=tab]' : '[role=radio]', state: g.getAttribute('role') === 'tablist' ? 'aria-selected' : 'aria-checked' })); });
      for (const g of groups) {
        const read = () => page.evaluate(({ sel, item, state }) => { const [s, n] = sel.split(' >> nth='), box = document.querySelectorAll(s)[+n || 0]; if (!box) return null; const l = [...box.querySelectorAll(item)].filter((e) => window.__a11y.vis(e)); return { n: l.length, on: l.findIndex((e) => e.getAttribute(state) === 'true'), focus: l.indexOf(document.activeElement) }; }, g);
        await page.evaluate(({ sel, item, state }) => { const [s, n] = sel.split(' >> nth='), box = document.querySelectorAll(s)[+n || 0]; (box?.querySelector(`${item}[${state}=true]`) || box?.querySelector(item))?.focus(); }, g);
        const a = await read(); if (!a || a.n < 2) continue;
        const say = (rule, msg) => rows.push(bad(rule, '2.1.1 (ARIA APG)', 'moderate', g.sel, `${where ? where + ': ' : ''}${msg}`));
        await press(page, g.next); let b = await read(); if (!b || b.focus === a.focus || b.focus < 0) say('arrows-dead', `${g.next} does not move the focus inside the group`);
        else if (b.on !== b.focus) say('focus-without-choice', 'the arrow moves the focus but not the choice');
        if (g.item === '[role=tab]') { await press(page, 'End'); b = await read(); if (b?.focus !== b?.n - 1) say('end-dead', 'End does not go to the last tab'); await press(page, 'Home'); b = await read(); if (b?.focus !== 0) say('home-dead', 'Home does not go to the first tab'); }
      }
      if (where && where !== 'Inspector') { await page.keyboard.press('Escape'); await settle(page, 200); }
    }
    return rows;
  },
};

const lists = {
  id: 'flow.lists-spoken', app: 'sim', title: 'moving in the listing and in PGM MGT tells a screen reader where it is',
  async run(page, x) {
    await start(page, x); const rows = [];
    for (const [what, box, before, sel] of [['the program listing', '#plist', [], '.crt'], ['PGM MGT', '#mgt', ['m'], '#mgt']]) {
      await press(page, ...before); await settle(page, 900); await deaf(page); await press(page, 'ArrowDown'); await settle(page, 700);
      const told = (await heard(page)).length > 0, wired = await page.evaluate((s) => { const f = document.activeElement; return !!(f && f !== document.body && (f.getAttribute('aria-activedescendant') || f.closest(s))) || !!document.querySelector(`${s} [aria-current],${s} [aria-selected=true]`); }, box);
      if (!told && !wired) rows.push(bad('cursor-silent', '4.1.2 / 4.1.3', 'serious', sel, `${what}: the arrow keys move the highlighted row, but nothing says so (no focus, no aria-current, no aria-activedescendant, no live message)`));
    }
    return rows;
  },
};

const speech = {
  id: 'flow.live-states', app: 'sim', title: 'run states, errors, switches and messages are announced, fast values are not', browsers: both,
  async run(page, x) {
    await start(page, x); const rows = [];
    const expect = async (what, re, act, ms = 1200) => { await deaf(page); await act(); await settle(page, ms); const l = await heard(page); if (!l.some((h) => re.test(h.text))) rows.push(bad('not-announced', '4.1.3', 'serious', what, `"${what}" is not spoken${l.length ? ` (heard instead: ${l.map((h) => '"' + h.text.slice(0, 50) + '"').slice(0, 3).join(', ')})` : ''}`)); return l; };
    await openText(page, 'SPEECH', PROGRAMS.good); await settle(page, 600);
    await expect('RUNNING', /RUN/i, () => press(page, '4', '5', ' '));
    // one second and a half of running: the position, the time and the block must not be read out all the time
    await deaf(page); await settle(page, 2500); const during = await heard(page);
    if (during.length > 4) rows.push(bad('chatter', '4.1.3', 'serious', during[0].region, `${during.length} announcements in 2.5 seconds of an ordinary run, the first "${during[0].text.slice(0, 60)}"`));
    if (during.some((h) => h.how === 'assertive')) rows.push(bad('assertive-chatter', '4.1.3', 'serious', during.find((h) => h.how === 'assertive').region, 'an assertive announcement during an ordinary run'));
    await expect('FEED HOLD / stopped', /HOLD|STOP|PAUS|READY/i, () => press(page, 'Escape'));
    await expect('READY', /READY|RESET/i, () => press(page, 'r'));
    await expect('PROGRAM END', /END|COMPLETE|DONE/i, () => press(page, 'r', '9', ' '), 2500);
    await press(page, 'r', '3'); await settle(page, 600);
    const step = await expect('SINGLE BLOCK: the block that was run', /BLK|TOOL|L |BLOCK|\d/i, () => press(page, 's'));
    if (step.length && !step.some((h) => /BLK FORM|TOOL CALL|^\d+ |L [XYZ]/.test(h.text))) rows.push(bad('block-not-spoken', '4.1.3', 'moderate', '#sr-live', `in SINGLE BLOCK the state is spoken but not which block ran (heard: ${step.map((h) => '"' + h.text.slice(0, 40) + '"').join(', ')})`));
    await expect('feed override', /\d+ ?%/, () => press(page, '+'));
    await expect('errors in the program', /ERR|error|fault|1/i, () => openText(page, 'FAULTY', PROGRAMS.error), 1500);
    await openText(page, 'CRASH', PROGRAMS.crash);
    const c = await expect('CRASH', /CRASH|COLLISION|RAPID/i, () => press(page, '4', '9', ' '), 3000);
    if (c.length && !c.some((h) => h.how === 'assertive')) rows.push(bad('crash-polite', '4.1.3', 'moderate', '#alarm', 'the crash is spoken only politely'));
    await press(page, 'Escape'); await openText(page, 'SPEECH', PROGRAMS.good); await settle(page, 600);
    // on/off switches; one of several (the machine, the holder) stays pressed when it is pressed again
    const sw = await page.evaluate(() => [...document.querySelectorAll('button[aria-pressed]')].filter((b) => window.__a11y.vis(b) && [...b.parentElement.querySelectorAll(':scope > [aria-pressed]')].length === 1).map((b) => window.__a11y.sel(b)).slice(0, 12));
    for (const s of sw) { const [q, n] = s.split(' >> nth='); const l = page.locator(q).nth(+n || 0); const a = await l.getAttribute('aria-pressed').catch(() => null); if (a === null) continue; await l.focus(); await page.keyboard.press('Enter'); await settle(page, 120); const b = await l.getAttribute('aria-pressed').catch(() => null); if (b !== null && a === b) rows.push(bad('toggle-state-stuck', '4.1.2', 'serious', s, 'the switch was pressed and aria-pressed stayed ' + a)); }
    return rows;
  },
};

const canvas = {
  id: 'flow.canvas-text', app: 'sim', title: 'the 3-D picture in words: program, block, tool, position',
  async run(page, x) {
    await start(page, x); await openText(page, 'PICTURE', PROGRAMS.good); await settle(page, 300); await press(page, '3', 's', 's', 's', 's', 's', 's', 's'); await settle(page, 500);
    const t = await page.evaluate(() => { const g = document.getElementById('gl'); return [g.getAttribute('aria-label'), ...(g.getAttribute('aria-describedby') || '').split(/\s+/).map((i) => document.getElementById(i)?.innerText)].join(' ').replace(/\s+/g, ' ').trim(); });
    const rows = [], want = { 'the program': /PICTURE/, 'the block': /\b(BLK|block|N)\s*\d+|L [XZ]/i, 'the tool': /\bT\s?5\b|TOOL CALL 5|\bT5\b/, 'the position': /X\s*[+-]?\d/ };
    for (const [w, re] of Object.entries(want)) if (!re.test(t)) rows.push(bad('canvas-without-' + w.split(' ')[1], '1.1.1', 'moderate', '#gl', `the text alternative of the 3-D view does not say ${w}. It reads: "${t.slice(0, 140)}"`));
    const v = await page.evaluate(() => { const s = document.getElementById('scrub'); return { text: s.getAttribute('aria-valuetext'), now: s.value }; });
    if (!v.text) rows.push(bad('scrub-value', '4.1.2', 'moderate', '#scrub', `the time slider is read as a bare number ("${v.now}" of 1000), not as a time or a block (no aria-valuetext)`));
    return rows;
  },
};

const shortcuts = {
  id: 'flow.single-keys', app: 'sim', title: 'single-letter shortcuts (WCAG 2.1.4): quiet in text fields, and can be switched off or changed',
  async run(page, x) {
    await start(page, x); const rows = [];
    for (const [where, go, sel] of [['the file name in New program', '#b-new', '#m-new input[type=text]:visible, #m-new input:not([type]):visible'], ['the block line', null, '#dlg-in'], ['the raw editor', null, '#raw']]) {
      const before = await at(page);
      if (go) await page.click(go); else if (sel === '#dlg-in') await press(page, '1', 'ArrowDown', 'e'); else { await press(page, 'Escape'); await page.evaluate(() => document.activeElement?.blur()); await press(page, 'Tab'); }
      const f = page.locator(sel).first(); if (!(await f.count())) { rows.push(bad('field-not-found', 'suite', 'minor', sel, `the suite did not find ${where}`)); continue; }
      await f.focus(); await page.keyboard.type('rtmhn2'); await settle(page, 200); const b = await at(page), v = await f.inputValue();
      if (!v.toLowerCase().includes('rtmhn2') || b.mgt || b.tt || (sel !== '#dlg-in' && b.mode !== before.mode)) rows.push(bad('shortcut-in-field', '2.1.4', 'serious', sel, `typing in ${where} fires shortcuts (the field holds "${v.slice(0, 40)}")`));
      await press(page, 'Escape', 'Escape'); await settle(page, 200);
    }
    // on a focused button a letter still works as a shortcut: allowed only when it can be turned off or changed
    await up(page); await page.focus('#b-gear'); const a = await at(page); await press(page, 'm'); const fires = (await at(page)).mgt !== a.mgt; await press(page, 'Escape');
    await page.click('#b-gear'); let sw = 0; for (const t of ['general', 'look', 'view', 'mach', 'adv']) { await page.click('#set-t-' + t); sw += await page.evaluate(() => [...document.querySelectorAll('#set-body [data-set],#set-body label,#set-body button')].filter((e) => /shortcut|single[- ]key|keyboard/i.test(e.textContent + ' ' + (e.getAttribute('aria-label') || '')) && /off|disable|turn|on\b/i.test(e.textContent)).length); }
    const tips = await page.evaluate(async () => { TNC_SETTINGS.set({ keys: false }); return !!document.querySelector('#set-body [data-switch="keys"]'); }); await press(page, 'Escape'); await page.evaluate(() => document.activeElement?.blur()); await settle(page, 150); const c = await at(page); await press(page, 'm'); const still = !tips || (await at(page)).mgt !== c.mgt;   // the switch of Settings, General ("Shortcuts of one character"); before it there was only the one for the hints (tips)
    if (fires && still) rows.push(bad('single-key-no-switch', '2.1.4', 'serious', 'document (ui.js keydown)', `one-letter shortcuts (M, T, N, H, R, S, E, D, C …) work anywhere on the page and cannot be switched off or changed: ${sw ? 'Settings only hides their hints' : 'Settings has no switch for them'}. Speech input that says a word fires a row of them, D deletes a block`));
    return rows;
  },
};

/* ---------- motion and time ---------- */
const lumRun = () => new Promise((done) => { const src = document.getElementById('gl'), c = document.createElement('canvas'); c.width = 48; c.height = 30; const g = c.getContext('2d', { willReadFrequently: true }), out = [], t0 = performance.now();
  const f = () => { TNC_UI.render?.(); g.drawImage(src, 0, 0, 48, 30); const d = g.getImageData(0, 0, 48, 30).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += window.__a11y.lum([d[i], d[i + 1], d[i + 2]]); out.push([performance.now() - t0, s / (d.length / 4), d]); if (performance.now() - t0 < 2600) requestAnimationFrame(f); else done(out.map(([t, l], i) => [t, l, i ? out[i][2].reduce((n, v, k) => n + (Math.abs(v - out[i - 1][2][k]) > 6 ? 1 : 0), 0) : 0])); }; requestAnimationFrame(f); });

const motion = {
  id: 'flow.reduced-motion', app: 'sim', title: 'reduced motion: nothing that is not the cut itself moves', look: { motion: 'reduced' },
  async run(page, x) {
    await start(page, x); const rows = [];
    const css = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect.getComputedTiming().duration > 100)).map((a) => ({ n: a.animationName || a.transitionProperty, t: window.__a11y.sel(a.effect.target) })));
    for (const a of css) rows.push(bad('css-animation', '2.3.3', 'moderate', a.t, `the animation "${a.n}" runs although reduced motion is on`));
    const still = await page.evaluate(lumRun); const moving = still.slice(2).filter((f) => f[2] > 20).length;
    if (moving > 5) rows.push(bad('idle-motion', '2.2.2 / 2.3.3', 'moderate', '#gl', `the picture moves in ${moving} of ${still.length} frames while the program stands still`));
    await openText(page, 'MOTION', PROGRAMS.good); await settle(page, 300);
    const fx = await page.evaluate(() => { const S = TNC_UI.state; return { chips: S.fx, coolant: S.fxCool, fire: S.fxFire }; });
    if (fx.chips) rows.push(bad('chips-on', '2.3.3', 'moderate', '#b-fx', 'flying chips start switched on although reduced motion is on'));
    if (fx.coolant) rows.push(bad('coolant-on', '2.3.3', 'moderate', '#b-cool', 'the coolant spray starts switched on although reduced motion is on'));
    if (fx.fire) rows.push(bad('sparks-on', '2.3.3', 'moderate', '#b-fire', 'sparks start switched on although reduced motion is on'));
    const damp = await page.evaluate(() => TNC_UI.controls?.enableDamping); if (damp) rows.push(bad('camera-glide', '2.3.3', 'minor', '#gl', 'the camera glides on after a drag although reduced motion is on (enableDamping)'));
    await page.evaluate(() => TNC_UI.cameraPreset('part')); const p0 = (await at(page)).cam; await settle(page, 600); if ((await at(page)).cam !== p0) rows.push(bad('camera-easing', '2.3.3', 'minor', '#gl', 'the camera eases to a new view although reduced motion is on'));
    return rows;
  },
};

const flashes = {
  id: 'flow.flashing', app: 'sim', title: 'nothing flashes more than three times a second, also in a crash', look: { motion: 'full' },
  async run(page, x) {
    await start(page, x); const rows = []; await openText(page, 'CRASH', PROGRAMS.crash); await settle(page, 300); await press(page, '4', '8');
    const f = page.evaluate(lumRun); await press(page, ' '); const lum = await f; if (!lum.some((l) => l[1] > 0.001)) return [bad('blind', 'suite', 'minor', '#gl', 'the suite could not read the pixels of the 3-D view')];
    // a flash = a pair of opposing changes of 10 % relative luminance with the darker below 0.80 (WCAG 2.3.1)
    const turns = []; let from = lum[0][1], dir = 0; for (const [t, l] of lum) { if (dir >= 0 && l < from - 0.1) { turns.push(t); dir = -1; from = l; } else if (dir <= 0 && l > from + 0.1) { turns.push(t); dir = 1; from = l; } else if (dir > 0 ? l > from : l < from) from = l; }
    const worst = turns.reduce((m, t) => Math.max(m, turns.filter((u) => u >= t && u < t + 1000).length), 0) / 2; if (worst > 3) rows.push(bad('flash-3d', '2.3.1', 'critical', '#gl', `${worst} flashes in one second in the 3-D view`));
    await page.waitForSelector('#alarm.crash:not([hidden])', { timeout: 8000 });
    const an = await page.evaluate(() => { const e = document.getElementById('alarm'); return e.getAnimations().map((a) => ({ n: a.animationName, ms: a.effect.getTiming().duration, k: a.effect.getTiming().iterations, area: e.offsetWidth * e.offsetHeight })); });
    for (const a of an) if (1000 / a.ms > 3 && a.area > 21824) rows.push(bad('flash-alarm', '2.3.1', 'serious', '#alarm', `the alarm frame blinks ${(1000 / a.ms).toFixed(1)} times a second (${a.k} times, ${a.area} px²)`));
    return rows;
  },
};

const time = {
  id: 'flow.messages-time', app: 'sim', title: 'messages stay long enough to read, or can be brought back',
  async run(page, x) {
    await start(page, x); const rows = [];
    const stay = async (act, sel, on) => { await act(); const t0 = Date.now(); await page.waitForFunction(on, sel, { timeout: 4000 }).catch(() => {}); await page.waitForFunction(([s, f]) => !new Function('s', 'return (' + f + ')(s)')(s), [sel, String(on)], { timeout: 12000 }).catch(() => {}); return (Date.now() - t0) / 1000; };
    const visible = (s) => { const e = document.querySelector(s); return !!e && !e.hidden && (s !== '#toast' || e.classList.contains('on')); };
    const toast = await stay(() => page.evaluate(() => TNC_UI.say('SAVED · PROGRAM.H · 240 BLOCKS · TOOL TABLE AND PROJECT WRITTEN TO THE PROFILE')), '#toast', visible), need = 5;
    if (toast < need) rows.push(bad('toast-too-short', '2.2.1', 'serious', '#toast', `a message with ten words is gone after ${toast.toFixed(1)} s and cannot be brought back (${need} s or a way to read it again)`));
    return rows;
  },
};

const colour = {
  id: 'flow.colour-only', app: 'sim', title: 'never by colour alone: rapid and feed lines, faults in the listing, the forces card',
  async run(page, x) {
    await start(page, x); const rows = []; await openText(page, 'FAULTY', PROGRAMS.error); await settle(page, 300);
    // the rapid moves are a set of their own, drawn dashed; what else is solid (the feed moves, the grid) has the lines to itself
    const l = !(await page.evaluate(() => { let dashed = false; TNC_UI.scene.traverse((o) => { if (o.isLineSegments && o.material.isLineDashedMaterial && o.geometry.attributes.lineDistance && o.geometry.attributes.position?.count > 1) dashed = true; }); return dashed; }));
    const legend = await page.evaluate(() => { const e = document.querySelector('.lgd'); return e && window.__a11y.vis(e) ? getComputedStyle(e.querySelector('i,span')).borderTopStyle + '|' + e.innerText.replace(/\s+/g, ' ') : ''; });
    if (l) rows.push(bad('path-by-colour', '1.4.1', 'moderate', '#gl', `rapid and feed moves are solid lines in one set that differ only in colour${legend ? ` (the legend reads "${legend.split('|')[1].slice(0, 50)}")` : ''}`));
    await openText(page, 'FORCES', PROGRAMS.good); if (!(await page.locator('#ws-side').isVisible())) await page.click('#b-insp'); await page.click('#st-diag'); await page.evaluate(() => document.activeElement.blur()); await press(page, '4', '6', ' '); await page.waitForFunction(() => /\w/.test(document.getElementById('z-tag')?.textContent || ''), null, { timeout: 20000 }).catch(() => {});
    const z = await page.evaluate(() => { const m = document.getElementById('z-map'), t = document.getElementById('z-tag'); return { shown: window.__a11y.vis(m), label: m.getAttribute('aria-label') || '', tag: t?.textContent.trim() || '' }; }); await press(page, 'Escape');
    if (!z.shown) rows.push(bad('no-forces-card', 'suite', 'minor', '#z-map', 'the forces card was not on the screen: the check found nothing to look at')); else if (!z.tag || !/[:.]/.test(z.label)) rows.push(bad('zone-by-colour', '1.4.1', 'serious', '#z-map', `the zone the cut is in is shown by colour only (tag "${z.tag}", label "${z.label.slice(0, 60)}")`));
    await openText(page, 'FAULTY', PROGRAMS.error); await settle(page, 300);
    const err = await page.evaluate(() => [...document.querySelectorAll('#plist .blk.err,#plist .blk.warn')].filter((b) => window.__a11y.vis(b)).map((b) => ({ s: window.__a11y.sel(b), h: window.__a11y.snip(b), mark: getComputedStyle(b, '::before').content.replace(/none|normal|""/g, '') + getComputedStyle(b, '::after').content.replace(/none|normal|""/g, '') + [...b.querySelectorAll('svg,[title],[aria-label],.sr-only,i,em')].length, t: b.getAttribute('title') || b.getAttribute('aria-label') || '' })));
    if (!err.length) rows.push(bad('no-error-rows', 'suite', 'minor', '#plist', 'the program with faults shows no marked row: the check found nothing to look at'));
    for (const e of err) if (/^0?$/.test(e.mark) && !e.t) rows.push(bad('error-row-by-colour', '1.4.1', 'serious', e.s, 'the faulty block is marked with colour only: no sign, no text', e.h));
    return rows;
  },
};

const phoneSwipe = {
  id: 'flow.phone-gestures', app: 'sim', title: 'on a phone every swipe has a button', look: { view: 'phone' },
  async run(page, x) {
    await start(page, x); const rows = [];
    for (const p of ['pgm', 'gfx', 'side']) { await page.tap('#mt-' + p); await settle(page); if (!(await page.locator('#ws-' + p).isVisible())) rows.push(bad('pane-needs-swipe', '2.5.1', 'serious', '#mt-' + p, 'the workspace opens only with a swipe')); }
    await page.tap('#mt-gfx'); const zoom = await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => /zoom/i.test(window.__a11y.name(b))));
    if (!zoom) rows.push(bad('pinch-only', '2.5.1', 'serious', '#gl', 'zooming the 3-D view on a phone needs a pinch with two fingers: there is no button for it'));
    const scroll = await page.evaluate(() => getComputedStyle(document.getElementById('gl')).touchAction); if (scroll === 'none') { const r = await page.evaluate(() => { const b = document.getElementById('gl').getBoundingClientRect(); return b.height / innerHeight; }); if (r > 0.9) rows.push(bad('scroll-trap', '2.1.2', 'moderate', '#gl', 'the 3-D view fills the phone and swallows the scroll')); }
    return rows;
  },
};

const simForms = {
  id: 'flow.sim-form-errors', app: 'sim', title: 'a wrong code: the error is text, spoken and tied to its field', look: { tier: 'free' },
  async run(page, x) {
    await start(page, x); await page.click('#b-gear'); await page.click('#set-t-general'); await page.click('#unlock-have'); await deaf(page);
    const f = page.locator('#unlock-form input').first(); await f.fill('WRONG-CODE'); await page.keyboard.press('Enter'); await settle(page, 700);
    const r = await page.evaluate(() => { const i = document.querySelector('#unlock-form input'); return { invalid: i.getAttribute('aria-invalid'), tied: (i.getAttribute('aria-describedby') || i.getAttribute('aria-errormessage') || '').split(/\s+/).some((d) => document.getElementById(d)?.textContent.trim()), live: window.__a11y.live.map((l) => l.text), h: window.__a11y.snip(i) }; }), rows = [];
    if (!r.live.length) rows.push(bad('error-silent', '4.1.3', 'serious', '#unlock-form', 'a wrong code shows an error that is not spoken', r.h));
    if (r.invalid !== 'true') rows.push(bad('error-not-marked', '3.3.1', 'moderate', '#unlock-form input', 'after a wrong code the field is not marked as wrong (aria-invalid)', r.h));
    if (!r.tied) rows.push(bad('error-not-tied', '3.3.1 / 1.3.1', 'moderate', '#unlock-form input', 'the error text is not tied to its field (aria-describedby)', r.h));
    return rows;
  },
};

const mouseReturn = {
  id: 'flow.dialog-mouse-return', app: 'sim', title: 'a dialog opened with a click gives the focus back', browsers: both,
  async run(page, x) {
    await start(page, x); await page.click('#b-gear'); await settle(page, 200); await press(page, 'Escape'); await settle(page, 250);
    const f = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    return f === 'b-gear' ? [] : [bad('focus-not-returned-click', '2.4.3', 'minor', '#b-gear', `opened with a click and closed with Esc, the focus is on ${f} and not on the control (Safari gives a clicked button no focus)`)];
  },
};

/* ---------- the web app ---------- */
const errorOf = (page, sel) => page.evaluate((sel) => { const e = document.querySelector('.error,[role=alert]'), i = document.querySelector(sel); return { shown: !!e && window.__a11y.vis(e), role: e?.closest('[role=alert],[aria-live]') !== null && !!e, invalid: i?.getAttribute('aria-invalid') === 'true', html: e ? window.__a11y.snip(e) : '', sel: e ? window.__a11y.sel(e) : sel }; }, sel);
const appForms = {
  id: 'flow.app-sign-in-error', app: 'app', title: 'sign-in: wrong password, the error is spoken; the fields say what they are', browsers: both, signedOut: true,
  async run(page, x) {
    const rows = []; await page.goto(x.server.base + '/library'); await page.waitForSelector('form.auth');
    const auto = await page.evaluate(() => [...document.querySelectorAll('form.auth input')].map((i) => ({ s: window.__a11y.sel(i), t: i.type, a: i.autocomplete, h: window.__a11y.snip(i) })));
    for (const i of auto) if (!i.a || i.a === 'off') rows.push(bad('autocomplete', '1.3.5', 'moderate', i.s, `the ${i.t} field has no autocomplete token`, i.h));
    const inputs = page.locator('form.auth input'); await inputs.nth(0).fill('op@shop.test'); await inputs.nth(1).fill('wrong password here'); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.querySelector('.error,[role=alert]'), null, { timeout: 12000 }).catch(() => {});
    const e = await errorOf(page, 'form.auth input'); if (e.shown && !/password|e-?mail|wrong|incorrect/i.test(e.html.replace(/<[^>]*>/g, ''))) rows.push(bad('error-misleading', '3.3.1 / 3.3.3', 'moderate', e.sel, `after a wrong password the page says "${e.html.replace(/<[^>]*>/g, '')}": not what is wrong or what to do`, e.html));
    if (!e.shown) rows.push(bad('error-missing', '3.3.1', 'serious', 'form.auth', 'a wrong password shows no error text')); else if (!e.role) rows.push(bad('error-silent', '4.1.3', 'serious', e.sel, 'the error appears but is not spoken (no role=alert)', e.html));
    // the reason comes from the server as a code: the page says it in the person's own language, and marks which one that is
    for (const lang of ['sv', 'sr']) { const p = await x.open({ lang }, { base: x.server.base }); try { await p.goto(x.server.base + '/library'); await p.waitForSelector('form.auth'); const i = p.locator('form.auth input'); await i.nth(0).fill('op@shop.test'); await i.nth(1).fill('wrong password here'); await p.keyboard.press('Enter'); await p.waitForSelector('[role=alert]', { timeout: 12000 }).catch(() => {});
      const g = await p.evaluate(() => { const e = document.querySelector('[role=alert]'); return { text: e?.innerText ?? '', lang: e?.closest('[lang]').lang ?? '' }; }); if (g.text !== WORK_STRINGS[lang].wrongLogin || !g.lang.startsWith(lang)) rows.push(bad('error-language', '3.3.1 / 3.1.2', 'moderate', '[role=alert]', `with the language set to ${lang} the page says "${g.text}" marked lang="${g.lang}"`)); } finally { await p.context().close(); } }
    return rows;
  },
};
const appKeys = {
  id: 'flow.app-editor-trap', app: 'app', title: 'the program editor: Tab leaves it and changes nothing', browsers: both,
  async run(page, x) {
    const rows = []; await page.goto(`${x.server.base}/programs/${x.server.program}`); await page.waitForSelector('.cm-content'); await page.focus('.cm-content');
    const inEd = () => page.evaluate(() => !!document.activeElement?.closest('.cm-editor')); const before = await page.locator('.cm-content').innerText();
    await press(page, 'Tab'); const trapped = await inEd(); await press(page, 'Escape', 'Tab'); const out = !(await inEd());
    const told = await page.evaluate(() => { const c = document.querySelector('.cm-content'); const d = (c.getAttribute('aria-describedby') || '').split(/\s+/).map((i) => document.getElementById(i)?.textContent || '').join(' ') + (c.getAttribute('aria-label') || ''); return /esc/i.test(d); });
    if (trapped && !out) rows.push(bad('editor-trap', '2.1.2', 'critical', '.cm-content', 'Tab types a tab in the editor and Esc then Tab does not leave it either'));
    else if (trapped && !told) rows.push(bad('editor-exit-untold', '2.1.2', 'serious', '.cm-content', `Tab stays in the editor${(await page.locator('.cm-content').innerText()) !== before ? ' and changes the program' : ''}; Esc then Tab leaves it, but nothing on the page says so`));
    if ((await page.locator('.cm-content').innerText()) !== before) rows.push(bad('editor-tab-types', '3.2.1', 'moderate', '.cm-content', 'going through the page with Tab changes the program'));
    return rows;
  },
};
const appTasks = {
  id: 'flow.app-library-keys', app: 'app', title: 'the library with the keyboard: filter by project, open a program, make a new one', browsers: both,
  async run(page, x) {
    const rows = []; await page.goto(x.server.base + '/library'); await page.waitForSelector('table.programs');
    const li = page.locator('aside li, .sidebar li, nav li').filter({ hasText: 'Fixtures' }).first();
    if (await li.count()) { const ok = await li.evaluate((e) => e.matches('a,button,[tabindex]') || !!e.querySelector('a,button:not([aria-label*=elete]),[tabindex]')); if (!ok) rows.push(bad('project-mouse-only', '2.1.1', 'critical', 'li (project filter)', 'filtering the library by project works only with a mouse', await li.evaluate((e) => window.__a11y.snip(e)))); }
    // the same as a person does it: Tab to the filter, Enter, and the list is another one; the way back out of the trash is there too
    const names = () => page.locator('table.programs tbody td:first-child').allInnerTexts(), fresh = async () => { await page.goto(x.server.base + '/library'); await page.waitForSelector('table.programs'); };
    const choose = async (text, want) => {
      if (!(await tabToText(page, text))) { rows.push(bad('filter-not-reached', '2.1.1', 'critical', 'aside', `Tab does not reach "${text}"`)); return; }
      await page.keyboard.press('Enter'); await settle(page, 900); const now = await names();
      if (now.join() !== want) rows.push(bad('filter-does-nothing', '2.1.1', 'critical', 'aside', `Enter on "${text}" shows ${now.join(', ') || 'nothing'} and not ${want}`));
    };
    await choose('Fixtures', 'A11Y.H'); await fresh(); await choose('Trash', 'GONE.H');
    if (!(await tabToText(page, 'Restore'))) rows.push(bad('restore-not-reached', '2.1.1', 'critical', 'table.programs', 'a program in the trash cannot be brought back with the keyboard'));
    await fresh();
    const open = page.locator('table.programs a').first(); if (!(await open.count())) rows.push(bad('open-mouse-only', '2.1.1', 'critical', 'table.programs', 'a program cannot be opened with the keyboard')); else { await open.focus(); await page.keyboard.press('Enter'); await page.waitForURL(/programs\//, { timeout: 8000 }).catch(() => rows.push(bad('open-fails', '2.1.1', 'critical', 'table.programs a', 'Enter on a program does not open it')));
      await page.waitForSelector('.cm-content'); const f = await page.evaluate(() => document.activeElement === document.body || !document.activeElement); const title = await page.title(); if (!/A11Y|BROKEN/.test(title)) rows.push(bad('page-title', '2.4.2', 'moderate', 'title', `the program page is titled "${title}": it does not name the program`));
      if (f) rows.push(bad('route-focus', '2.4.3', 'moderate', 'body', 'after going to another page of the app the focus is on nothing and the change is not spoken')); }
    return rows;
  },
};
const appNarrow = {
  id: 'flow.app-program-narrow', app: 'app', title: 'the program page at 200 % zoom and on a phone still has its checks, versions, sharing and details',
  async run(page, x) {
    const rows = [], url = `${x.server.base}/programs/${x.server.program}`, // what a person can really bring under the finger: scrolled to, and not under something else
    tabs = (p) => p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { if (!window.__a11y.vis(b)) return false; b.scrollIntoView({ block: 'center', inline: 'center' }); const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && b.contains(t); }).map((b) => window.__a11y.name(b)));
    await page.goto(url); await page.waitForSelector('.cm-content'); await settle(page, 600); const wide = await tabs(page);
    for (const view of ['zoom200', 'phone']) { const p = await x.open({ view }, { base: x.server.base, cookie: x.server.cookie }); try { await p.goto(url); await p.waitForSelector('.cm-content'); await settle(p, 600); const now = await tabs(p), lost = wide.filter((w) => !now.includes(w)); if (lost.length) rows.push(bad('content-lost-' + view, '1.4.10', 'serious', '.ws-side', `${view === 'phone' ? 'on a phone' : 'at 200 % zoom'} the page has no way to: ${lost.join(', ')}`)); } finally { await p.context().close(); } }
    return rows;
  },
};
const appTitles = {
  id: 'flow.app-titles', app: 'app', title: 'each page of the app has its own title',
  async run(page, x) { const seen = new Map(), rows = []; for (const p of ['/work', '/library', '/tools', '/account', '/admin', `/programs/${x.server.program}`]) { await page.goto(x.server.base + p); await settle(page, 900); const t = await page.title(); if (seen.has(t)) rows.push(bad('same-title', '2.4.2', 'moderate', 'title', `${p} has the same title as ${seen.get(t)}: "${t}"`)); else seen.set(t, p); } return rows; },
};
const appRoutes = {
  id: 'flow.app-routes', app: 'app', title: 'going from page to page inside the app: the focus arrives, the new page is spoken, its words are in the chosen language', browsers: both,
  async run(page, x) {
    const rows = [];
    for (const lang of ['en', 'sv', 'sr']) {
      const p = await x.open({ lang }, { base: x.server.base, cookie: x.server.cookie }), t = WORK_STRINGS[lang];
      try {
        await p.goto(x.server.base + '/library'); await p.waitForSelector('table.programs');
        for (const [href, name] of [['/tools', t.tools], ['/account', t.account], ['/admin', t.users], ['/library', t.library]]) {
          await deaf(p); await p.focus(`#site-nav a[href="${href}"]`); await p.keyboard.press('Enter'); await p.waitForURL('**' + href); await settle(p, 600);
          const [title, focus, live] = [await p.title(), await p.evaluate(() => !!document.activeElement?.closest('main')), await heard(p)];
          if (!title.startsWith(name + ' ')) rows.push(bad('route-title', '2.4.2', 'moderate', 'title', `${href} in ${lang} is titled "${title}"`));
          if (!focus) rows.push(bad('route-focus', '2.4.3', 'moderate', 'main', `after going to ${href} the focus is not in the new page`));
          if (!live.some((l) => l.text === name)) rows.push(bad('route-silent', '4.1.3', 'moderate', '[role=status]', `going to ${href} in ${lang} is not spoken (heard: ${live.map((l) => l.text).join(' | ') || 'nothing'})`));
          // the names only a screen reader gets are in the chosen language, and say so; what stands on the screen is English
          const alien = await p.evaluate((lang) => [...document.querySelectorAll('main [aria-label], main .sr-only')].filter((e) => window.__a11y.vis(e) && !e.closest('[lang]').lang.startsWith(lang)).map((e) => e.getAttribute('aria-label') ?? e.textContent), lang);
          if (alien.length) rows.push(bad('hidden-words-language', '3.1.2', 'minor', 'main', `${href} in ${lang}: not marked as ${lang}: ${[...new Set(alien)].slice(0, 5).join(', ')}`));
        }
        await p.focus('#site-nav a[href="/work"]'); await p.keyboard.press('Enter'); await p.waitForSelector('.work'); await settle(p, 600);
        if (!(await p.evaluate(() => !!document.activeElement?.closest('main')))) rows.push(bad('route-focus', '2.4.3', 'moderate', 'main', 'after going to /work the focus is not in the new page'));
      } finally { await p.context().close(); }
    }
    return rows;
  },
};

/* ---------- the Play workshop ---------- */
const playKeys = {
  id: 'flow.play-keys', app: 'play', title: 'the workshop with keys: walk, open a station, come back with the focus', 
  async run(page, x) {
    const rows = []; await page.goto(x.server.url + '/play'); await page.waitForSelector('.land-start', { timeout: 30000 }); await page.focus('.land-start'); await page.keyboard.press('Enter'); await page.waitForSelector('.ob', { timeout: 40000 }); await press(page, 'Escape'); await settle(page, 500);
    const pose = () => page.evaluate(() => JSON.stringify(window.__tncPlay.pose())), p0 = await pose(); await page.locator('.shop-canvas').focus(); await page.keyboard.down('ArrowUp'); await settle(page, 900); await page.keyboard.up('ArrowUp'); if (await pose() === p0) rows.push(bad('walk-keys', '2.1.1', 'serious', '.shop-canvas', 'the arrow keys do not move the player'));
    const c = await page.evaluate(() => { const e = document.querySelector('.shop-canvas'); return { n: window.__a11y.name(e), d: (e.getAttribute('aria-describedby') || ''), r: e.getAttribute('role'), h: window.__a11y.snip(e) }; }); if (!c.n) rows.push(bad('canvas-name', '1.1.1', 'serious', '.shop-canvas', 'the 3-D workshop has no text alternative', c.h));
    await press(page, 'Tab'); if (await page.evaluate(() => document.activeElement?.matches('.shop-canvas'))) rows.push(bad('canvas-trap', '2.1.2', 'critical', '.shop-canvas', 'Tab does not leave the 3-D workshop'));
    return rows;
  },
};
const playSpeech = {
  id: 'flow.play-captions', app: 'play', title: 'what a character says is spoken, and stays until the person goes on',
  async run(page, x) {
    const rows = []; await page.goto(x.server.url + '/play'); await page.locator('.land-start').click(); await page.waitForSelector('.ob', { timeout: 40000 }); await press(page, 'Escape'); await settle(page, 500); await deaf(page); await page.evaluate(() => window.__tncPlay.visit('boss')); await settle(page, 1200);
    const l = await heard(page), box = await page.evaluate(() => { const e = document.querySelector('.npc'); return e ? { t: e.innerText, h: window.__a11y.snip(e), f: e.contains(document.activeElement) } : null; });
    if (!box) return [bad('no-caption', 'suite', 'minor', '.npc', 'the suite could not make a character speak')];
    if (!l.length && !box.f) rows.push(bad('caption-silent', '4.1.3', 'serious', '.npc', 'what the character says is not spoken and does not take the focus', box.h));
    await settle(page, 6000); if (!(await page.locator('.npc').isVisible())) rows.push(bad('caption-times-out', '2.2.1', 'serious', '.npc', 'the caption goes away by itself'));
    return rows;
  },
};
const playMotion = {
  id: 'flow.play-reduced-motion', app: 'play', title: 'the landing and the workshop with reduced motion', look: { motion: 'reduced' },
  async run(page, x) {
    const rows = []; await page.goto(x.server.url + '/play'); await page.waitForSelector('.land-start', { timeout: 30000 }); await settle(page, 1500);
    const l = await page.evaluate(() => ({ a: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 100).map((a) => window.__a11y.sel(a.effect.target)), v: [...document.querySelectorAll('video')].filter((v) => !v.paused).map((v) => window.__a11y.sel(v)) }));
    for (const t of l.a) rows.push(bad('css-animation', '2.3.3', 'moderate', t, 'an animation runs on the landing although reduced motion is on')); for (const t of l.v) rows.push(bad('video-plays', '2.2.2', 'serious', t, 'a video plays by itself although reduced motion is on'));
    return rows;
  },
};

export const FLOWS = [keysOnly, tabOnly, camera, patterns, lists, speech, canvas, shortcuts, motion, flashes, time, colour, phoneSwipe, mouseReturn, simForms, appForms, appKeys, appTasks, appNarrow, appTitles, appRoutes, playKeys, playSpeech, playMotion];
