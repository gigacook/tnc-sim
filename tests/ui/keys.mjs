#!/usr/bin/env node
/* The keyboard shortcuts of the offline page, the way an operator with a mouse and a PC keyboard uses them.
 *
 *   python build.py && node tests/ui/keys.mjs
 *
 * 1. Every shortcut from every place the mouse can leave the focus: a fresh page, a mode tab, a soft key, RESET, the scrubber, the
 *    3-D view, a listing row, a closed dialog, an imported file, lists, radio buttons, tabs, a lesson.
 * 2. Every key the page advertises: the list is read from the page (soft-key captions, tooltips, effect buttons, the help
 *    list), a caption this test cannot press is a failure, and a key must do exactly what a click on its button does.
 * 3. The layouts: Swedish, Serbian Latin, Serbian Cyrillic (which key types what: the Windows layout files), the numpad,
 *    Caps Lock, AltGr, a key held down.
 * 4. What must keep its keys: text fields, the raw text, the block line, a control reached with TAB.
 *
 * Chromium always, WebKit too when Playwright has it. KEYS_ONLY=places,advertised,layouts,keeps runs some of the four parts,
 * KEYS_BROWSER=chromium|webkit one of the browsers.
 */
import { webkit } from 'playwright';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checks, launch, ROOT } from '../e2e/lib.mjs';

const FILE = process.env.TNC_SIM_PAGE || join(ROOT, 'index.html');
if (!existsSync(FILE)) {
  console.error('index.html missing: run python build.py');
  process.exit(1);
}
/* a short program: a compile takes a moment, and the state is rebuilt before every key */
const PROGRAM = ['BEGIN PGM KEYS MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 4 Z S3000', 'L Z+50 R0 FMAX M3', 'L X+10 Y+10 R0 FMAX', 'L Z-1 R0 F100',
  ...Array.from({ length: 12 }, (_, i) => [`L X+${90 - i} R0 F200`, `L X+${10 + i} Y+${12 + i} R0`]).flat(), 'L Z+50 R0 FMAX M5', 'M30', 'END PGM KEYS MM'].join('\n');
const FIXTURE = { name: 'KEYFILE.H', mimeType: 'text/plain', buffer: Buffer.from(PROGRAM.replace(/KEYS/g, 'KEYFILE').replace(/\n/g, '\r\n')) };
const only = (process.env.KEYS_ONLY || '').split(',').filter(Boolean);
const want = (part) => !only.length || only.includes(part);

/* ---------- a page: the paid plan (scrub, speeds), the first-run setup done ---------- */
async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.addInitScript(() => {
    localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 2, lang: 'en', setup: 1 }));
    Object.defineProperty(window, 'TNC_TIER', { configurable: true, set(v) {
      Object.defineProperty(window, 'TNC_TIER', { value: v, writable: true, configurable: true }); v.set('paid'); } });
  });
  const page = await ctx.newPage();
  page.files = 0; page.saved = 0; page.asked = 0; page.errors = [];
  page.on('filechooser', () => { page.files++; });
  page.on('download', () => { page.saved++; });
  page.on('dialog', (d) => { page.asked++; d.dismiss(); });
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.goto(pathToFileURL(FILE).href);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 90000 });
  await page.evaluate((program) => {
    const $ = (s) => document.querySelector(s), S = TNC_UI.state; TNC_UI.open('KEYS.H', program); const text = TNC_UI.program.text;
    window.T = {
      /* back to one known state: TEST, block 5, 4x, nothing open, no focus */
      base() {
        for (const b of document.querySelectorAll('.modal:not([hidden]) [data-close]')) b.click();
        if (S.lesson) $('#coach-x').click();
        if (S.wiz || S.editing) $('#sks [data-a=wcancel],#sks [data-a=edesc]')?.click();
        if (S.pick) { S.pick = null; }
        S.polarArm = false;
        if (S.tt) $('#b-tools').click();
        if (S.mgt) $('#b-mgt').click();
        if (S.raw) { document.getElementById('raw').value = S.text; document.getElementById('raw').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' })); }
        if (S.flowView) $('#b-view').click();
        if (!S.focusView) $('#b-insp').click();
        if (S.text !== text) TNC_UI.changeProgram(TNC_UI.program.name, text);
        for (const [k, id] of [['fx', 'b-fx'], ['fxCool', 'b-cool'], ['fxFire', 'b-fire'], ['labels', 'b-labels']]) if (!S[k]) document.getElementById(id).click();
        TNC_SETTINGS.set('holder', 'show'); TNC_SETTINGS.set('skip', false); TNC_SETTINGS.set('path', 'show');
        $('#modes [data-m=test]').click(); $('#spd [data-s="4"]').click(); S.ovr = 100; S.view = '3D';
        TNC_UI.exec('reset'); S.cursor = 5; S.k = null; document.getElementById('alarm').hidden = true; document.getElementById('toast').textContent = '';
        document.activeElement?.blur();
      },
      /* what can be seen of the state; while the machine runs, only what does not move */
      snap() {
        const o = {}, moving = /^(t|k|cursor|execB|stepTo|total|shake)$/;
        for (const [k, v] of Object.entries(S)) if (/^(string|number|boolean)$/.test(typeof v) && !/^(text|insertPending)$/.test(k) && !(S.running && (moving.test(k) || typeof v === 'number') && !/^(speed|ovr)$/.test(k))) o[k] = v;
        o.text = S.text.length + ':' + S.text.split('\n').slice(0, 9).join('|'); o.modal = $('.modal:not([hidden])')?.id || '';
        o.sks = [...document.querySelectorAll('#sks .sk')].map((b) => b.dataset.a).join(); o.line = document.getElementById('dlg-in').value;
        o.ask = document.getElementById('dlg-pr').textContent; o.pick = !!S.pick; o.toast = document.getElementById('toast').textContent;
        o.wiz = S.wiz ? S.wiz.spec.key + S.wiz.i : ''; o.holder = TNC_SETTINGS.get('holder'); o.skip = !!TNC_SETTINGS.get('skip'); o.lesson = S.lesson ? S.lesson.i : -1;
        return o;
      },
    };
  }, PROGRAM);
  return page;
}
const snap = async (page) => ({ ...(await page.evaluate(() => T.snap())), files: page.files, saved: page.saved, asked: page.asked });
/** does what `how` does; for a save or a load it waits until the download or the file dialog is there (or 3 s have gone) */
async function doing(page, key, how) {
  const ev = { s: 'download', o: 'filechooser' }[/^Control\+([so])$/.exec(key)?.[1]], come = ev && page.waitForEvent(ev, { timeout: 20000 }).catch(() => {});
  await how(); await come;
}
const press = (page, key) => doing(page, key, () => page.keyboard.press(key));

/* ---------- the shortcuts: key (Playwright name), what it is, whether it did it; prep = the state it needs ---------- */
const mode = (m) => (b, a) => a.mode === m;
const speed = (v) => (b, a) => a.speed === v;
const flips = (k) => (b, a) => a[k] !== b[k];
const LIST = [
  [' ', 'SPACE = NC START / NC STOP', (b, a) => (b.mode === 'single' ? a.cursor === b.cursor + 1 : a.running !== b.running)],
  ['s', 'S = single block', (b, a) => (b.running ? !a.running : a.cursor === b.cursor + 1)],
  ['r', 'R = reset', (b, a) => a.t === 0 && a.k === 0 && !a.running],
  ['Escape', 'ESC = NC STOP', (b, a) => !a.running, 'running'],
  ['1', '1 = PRG EDIT', mode('edit')], ['2', '2 = TEST', mode('test'), 'full'], ['3', '3 = SINGLE-BLOCK', mode('single'), 'full'], ['4', '4 = FULL-RUN', mode('full')],
  ['F1', 'F1 = PRG EDIT', mode('edit')], ['F2', 'F2 = TEST', mode('test'), 'full'], ['F3', 'F3 = SINGLE-BLOCK', mode('single'), 'full'], ['F4', 'F4 = FULL-RUN', mode('full')],
  ['5', '5 = 1x', speed(1)], ['6', '6 = 4x', speed(4), 'fast'], ['7', '7 = 16x', speed(16)], ['8', '8 = 50x', speed(50)], ['9', '9 = MAX', speed(0)],
  ['ArrowDown', '↓ = next block', (b, a) => a.cursor === b.cursor + 1 && a.mode === b.mode], ['ArrowUp', '↑ = previous block', (b, a) => a.cursor === b.cursor - 1 && a.mode === b.mode],
  ['ArrowRight', '→ = 1 s forward', (b, a) => Math.abs(a.t - b.t - 1) < 0.01 && a.mode === b.mode], ['ArrowLeft', '← = 1 s back', (b, a) => Math.abs(b.t - a.t - 1) < 0.01, 'later'],
  ['Shift+ArrowRight', '⇧→ = 5 s forward', (b, a) => Math.abs(a.t - b.t - 5) < 0.01],
  ['Home', 'HOME = first block', (b, a) => a.cursor === 0], ['End', 'END = last block', (b, a) => a.cursor > 20], ['PageDown', 'PGDN = 12 blocks on', (b, a) => a.cursor === b.cursor + 12], ['PageUp', 'PGUP = 12 blocks back', (b, a) => a.cursor === Math.max(0, b.cursor - 12)],
  ['Enter', 'ENTER = one block', (b, a) => a.cursor === b.cursor + 1, 'still'], ['Enter', 'ENTER in PRG EDIT = edit the block', (b, a) => a.editing, 'edit'],
  ['e', 'E = edit', (b, a) => a.editing], ['i', 'I = insert', (b, a) => a.editing && a.text !== b.text], ['d', 'D = delete', flips('text')], ['Delete', 'DEL = delete', flips('text')], ['c', 'C = copy', flips('text')],
  ['Control+z', 'CTRL+Z = undo', flips('text'), 'edited'], ['Control+y', 'CTRL+Y = redo', flips('text'), 'undone'], ['Control+Shift+z', 'CTRL+SHIFT+Z = redo', flips('text'), 'undone'],
  ['Control+s', 'CTRL+S = save', (b, a) => a.saved === b.saved + 1], ['Control+o', 'CTRL+O = load', (b, a) => a.files === b.files + 1],
  ['m', 'M = programs', (b, a) => a.mgt], ['t', 'T = tool table', (b, a) => a.tt], ['n', 'N = new program', (b, a) => a.modal === 'm-new', 'nolesson'], ['h', 'H = help', (b, a) => a.modal === 'm-help'], [',', ', = settings', (b, a) => a.modal === 'm-set'],
  ['v', 'V = flowchart', flips('flowView')], ['f', 'F = inspector', flips('focusView')], ['g', 'G = view', flips('view')],
  ['y', 'Y = CYCL DEF', (b, a) => a.pick, 'edit'], ['w', 'W = TOOL CALL', (b, a) => /TOOL/.test(a.wiz), 'edit'], ['a', 'A = APPR/DEP', (b, a) => a.pick, 'edit'], ['q', 'Q = Q parameter', (b, a) => a.wiz !== '', 'edit'],
  ['+', '+ = feed override up', (b, a) => a.ovr === b.ovr + 10], ['-', '− = feed override down', (b, a) => a.ovr === b.ovr - 10],
  ['p', 'P = chips', flips('fx')], ['k', 'K = coolant', flips('fxCool')], ['b', 'B = smoke', flips('fxFire')], ['l', 'L = labels', flips('labels')], ['o', 'O = holder', flips('holder')],
];
/* WebKit draws the 3-D view in software here (a key takes a second): the whole list on a fresh page, one key of each kind from every other place */
const FEW = /^( |s|r|3|Arrow(Down|Right)|Enter|h|Control\+z)$/;
/* before the mouse goes to its place: the state a shortcut needs to show its effect */
const PREP = {
  running: () => TNC_UI.exec('start'), full: () => document.querySelector('#modes [data-m=full]').click(), edit: () => document.querySelector('#modes [data-m=edit]').click(),
  fast: () => document.querySelector('#spd [data-s="16"]').click(), later: () => TNC_UI.state.t = 20, still: () => {}, nolesson: () => {},
  edited: () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true, cancelable: true })),
  undone: () => { for (const [key, ctrlKey] of [['d', false], ['z', true]]) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true })); },
};

/* ---------- 1. the places the mouse leaves the focus ---------- */
async function places(page, c, tag) {
  const at = async (sel, fx = 0.5, fy = 0.5) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width * fx, r.y + r.height * fy]; };
  const click = async (sel, fx, fy) => page.mouse.click(...(await at(sel, fx, fy)));
  const inspector = () => page.evaluate(() => { if (TNC_UI.state.focusView) document.getElementById('b-insp').click(); });
  const dialogs = (n) => page.waitForFunction((k) => document.querySelectorAll('.modal:not([hidden])').length === k, n, { timeout: 60000 });
  const dialog = (sel) => async () => { await click(sel); await dialogs(1); await page.keyboard.press('Escape'); await dialogs(0); };
  // [place, how the mouse gets there, the shortcuts (a key, or the state one starts from) that cannot show their effect from it]
  const PLACES = [
    ['a fresh page', async () => {}],
    ['a click on the mode tab SINGLE-BLOCK', () => click('#modes [data-m=single]'), 'running full edit'],
    ['a click on the soft key START', () => click('#sks [data-a=start]'), 'still later edit', () => page.evaluate(() => TNC_UI.state.running)],
    ['a click on the soft key STOP', () => click('#sks [data-a=stop]'), 'running edit'],
    ['a click on RESET', () => click('#b-reset'), 'running later ArrowUp'],
    ['a drag of the scrubber', async () => { const [x0, y] = await at('#scrub', 0.05), [x1] = await at('#scrub', 0.2); await page.mouse.move(x0, y); await page.mouse.down(); await page.mouse.move(x1, y, { steps: 3 }); await page.mouse.up(); }, 'running'],
    ['a click in the 3-D view', () => click('#gl')],
    ['a click on a listing row', () => click('#plist .blk:nth-child(8)')],
    ['the help, closed with ESC', dialog('#b-help'), 'running'],
    ['the settings, closed with ESC', dialog('#b-gear'), 'running'],
    ['the new-program dialog, closed with ESC', dialog('#b-new'), 'running'],
    ['the profile, closed with ESC', dialog('#b-prof'), 'running'],
    ['a click on a speed button', () => click('#spd [data-s="4"]'), 'fast'],
    ['a background chosen in Settings, closed with ESC', async () => { await click('#b-gear'); await click('#set-t-look'); await click('#set-body [data-set=env] [data-v=cold-steel]'); await page.keyboard.press('Escape'); await dialogs(0); }, 'running'],
    ['a click on an inspector tab', async () => { await inspector(); await click('#st-ref'); }],
    ['a page chosen in the reference', async () => { await inspector(); await click('#st-ref'); await click('#ref-pick [data-ref=tools]'); }],
    ['a "?" clicked open and shut', async () => { await click('.tp .q'); await click('.tp .q'); }],
    ['an effect switched in Settings, closed with ESC', async () => { await click('#b-gear'); await click('#set-t-view'); await click('#b-fx'); await click('#b-fx'); await page.keyboard.press('Escape'); await dialogs(0); }, 'running'],
  ];
  const run = async (name, go, skip = '', ready) => {
    const bad = [], no = skip.split(' ');
    let n = 0;
    for (const [key, what, did, prep] of LIST) {
      if (no.includes(prep || key) || (/webkit/.test(tag) && name !== 'a fresh page' && !FEW.test(key))) continue;
      await page.evaluate(() => T.base());
      if (prep) await page.evaluate(PREP[prep]);
      await go();
      if (ready && !(await ready())) { bad.push(what + ' (the place was not reached)'); continue; }
      const b = await snap(page);
      if (b.running && /^(Arrow|Shift|Home|End|Page)/.test(key)) continue;   // the run moves the cursor and the time by itself
      await press(page, key);
      const a = await snap(page); n++;
      if (!did(b, a)) bad.push(what);
    }
    c.ok(!bad.length, `${tag} after ${name}: ${n} shortcuts act`, bad.join(' · '));
  };
  for (const [name, go, skip, ready] of PLACES) await run(name, go, skip, ready);

  // TAB is the raw text only where no control has the focus: the page itself and the listing the mouse just clicked
  const rawBy = async (go) => { await page.evaluate(() => T.base()); await go(); await page.keyboard.press('Tab'); const open = await page.evaluate(() => TNC_UI.state.raw && document.activeElement.id === 'raw'); await page.keyboard.press('Tab'); return open && !(await page.evaluate(() => TNC_UI.state.raw)); };
  c.ok(await rawBy(async () => {}), `${tag} TAB opens the raw text while no control has the focus and TAB closes it`);
  { const p = await page.context().newPage(); await p.goto(page.url()); await p.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 90000 }); await p.keyboard.press('Tab');   // nothing done on the page yet: the first control, as the manual says
    const f = await p.evaluate(() => ({ raw: TNC_UI.state.raw, at: document.activeElement.className || document.activeElement.id })); c.ok(!f.raw && f.at !== '', `${tag} the first TAB on a new page goes to the first control and opens nothing`, JSON.stringify(f)); await p.close(); }
  c.ok(await rawBy(() => click('#plist .blk:nth-child(8)')), `${tag} TAB opens the raw text after a click on a listing row and TAB closes it`);
  const next = async () => { await page.keyboard.press('Tab'); return page.evaluate(() => TNC_UI.state.raw || document.activeElement.id === 'crt' || document.activeElement === document.body); };
  c.ok(!(await next()), `${tag} the next TAB goes on from the listing to the next control (no keyboard trap)`);
  await page.evaluate(() => T.base()); await click('#b-reset');
  c.ok(await page.evaluate(() => document.activeElement.id !== 'b-reset') || !(await next()), `${tag} TAB from a clicked button moves the focus, as the help says`);

  // an imported program, then the keys without another click
  await page.evaluate(() => T.base());
  await page.keyboard.press('m');
  const chooser = page.waitForEvent('filechooser');
  await click('#sks [data-a=load]');
  await (await chooser).setFiles(FIXTURE);
  await page.waitForFunction(() => /KEYFILE/.test(TNC_UI.program.name) && !TNC_UI.state.mgt, null, { timeout: 15000 });
  const seen = [];
  for (const [key, did] of [['s', (b, a) => a.cursor > b.cursor], [' ', (b, a) => a.running !== b.running], ['Escape', (b, a) => !a.running], ['r', (b, a) => a.t === 0], ['3', mode('single')], [' ', (b, a) => a.cursor > b.cursor], ['ArrowDown', (b, a) => a.cursor === b.cursor + 1]]) {
    const b = await snap(page); await page.keyboard.press(key); if (!did(b, await snap(page))) seen.push(key === ' ' ? 'SPACE' : key);
  }
  c.ok(!seen.length, `${tag} after importing a program file: S, SPACE, ESC, R, 3, SPACE, ↓ act at once`, seen.join(' '));

  // a lesson on screen: N = the next step, the run keys as always, also after a click on its own button
  await page.reload(); await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5);
  await page.keyboard.press('h'); await page.locator('#help-body [data-i], #help-body button').first().click();
  if (c.ok(await page.waitForFunction(() => TNC_UI.state.lesson && !document.getElementById('coach').hidden, null, { timeout: 5000 }).then(() => true, () => false), `${tag} a lesson opens from the help`)) {
    const step = () => page.evaluate(() => TNC_UI.state.lesson?.i), on = () => page.evaluate(() => TNC_UI.state.running);
    const s0 = await step(); await page.keyboard.press('n'); const s1 = await step(); await click('#coach-next'); const s2 = await step();
    c.ok(s1 === s0 + 1 && s2 === s0 + 2, `${tag} N is the next lesson step, as its button`, `${s0} ${s1} ${s2}`);
    await page.keyboard.press('Escape'); const r0 = await on(); await page.keyboard.press(' '); const r1 = await on();
    c.ok(!r0 && r1 && (await step()) === s2, `${tag} after a click on the lesson's button SPACE is NC START, not that button again`, `${r0} ${r1}`);
  }
}

/* ---------- 2. what the page advertises, read from the page ---------- */
const CAP = { SPACE: ' ', ESC: 'Escape', ENTER: 'Enter', '⇧ ENTER': 'Shift+Enter', DEL: 'Delete', DELETE: 'Delete', TAB: 'Tab', END: 'End', '−': '-', '/': '/', 'CTRL Z': 'Control+z', 'CTRL Y': 'Control+y', 'CTRL S': 'Control+s', 'CTRL O': 'Control+o' };
const keysOf = (cap) => (CAP[cap] ? [CAP[cap]] : /^(F\d|[A-Z0-9+,#])$/.test(cap) ? [cap.length > 1 ? cap : cap.toLowerCase()] : / \/ /.test(cap) ? cap.split(' / ').flatMap(keysOf) : [null]);
async function advertised(page, c, tag) {
  const js = (fn, a) => page.evaluate(fn, a), act = (a) => page.evaluate((a) => document.querySelector(`#sks [data-a="${a}"]`).click(), a);
  const x10 = () => js(() => { const i = document.getElementById('dlg-in'); i.value = 'X10'; i.setSelectionRange(3, 3); });
  const toEdit = () => js(() => { document.querySelector('#modes [data-m=edit]').click(); });
  const STATES = {
    'PRG EDIT': toEdit, TEST: async () => {}, 'SINGLE-BLOCK': () => js(() => document.querySelector('#modes [data-m=single]').click()), 'FULL-RUN': () => js(() => document.querySelector('#modes [data-m=full]').click()),
    'the tool table': () => js(() => document.getElementById('b-tools').click()), 'the programs': () => js(() => document.getElementById('b-mgt').click()),
    'CYCL DEF': async () => { await toEdit(); await act('cycldef'); }, 'a cycle group': async () => { await toEdit(); await act('cycldef'); await js(() => document.querySelector('#sks [data-a^="cg:"]').click()); }, 'APPR/DEP': async () => { await toEdit(); await act('apprdep'); },
    'a coordinate question': async () => { await toEdit(); await act('w:L'); await x10(); },
    'the block line': async () => { await toEdit(); await js(() => { const S = TNC_UI.state; S.cursor = S.res.blocks.findIndex((b) => /^L /.test(b.raw)); }); await act('ed'); },
    'a stored block in its dialog': async () => { await toEdit(); await js(() => { const S = TNC_UI.state; S.cursor = S.res.blocks.findIndex((b) => /^L /.test(b.raw)); }); await act('ed'); await act('redlg'); await x10(); },
  };
  const diff = (a, b) => Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  let n = 0;
  const bad = [];
  /** the click and the key from the same state end in the same state, and that is another one */
  const same = async (where, name, cap, enter, click) => {
    for (const key of keysOf(cap)) {
      if (!key) { bad.push(`${where}: "${name}" shows ${cap}, a key this test cannot press`); continue; }
      const go = async (how) => { await js(() => T.base()); await enter(); const f = page.files, s = page.saved, q = page.asked, b = await snap(page); await doing(page, key, how); const a = await snap(page); return [{ ...b, files: 0, saved: 0, asked: 0 }, { ...a, files: page.files - f, saved: page.saved - s, asked: page.asked - q }]; };
      const [, byClick] = await go(click), [b, byKey] = await go(() => page.keyboard.press(key)); n++;
      if (cap === 'G' && where !== 'x') { if (b.view === byKey.view) bad.push(`${where}: G does not change the view`); continue; }        // one key for the four view keys: it goes round them
      if (cap === '− / +') { if (!/^X[-+]10$/.test(byKey.line)) bad.push(`${where}: ${key} is no sign key (${byKey.line})`); continue; }       // the key toggles, − and + set
      const d = diff(byClick, byKey);
      if (d.length) bad.push(`${where}: ${cap} is not "${name}" (${d.map((k) => `${k}: click ${byClick[k]}, key ${byKey[k]}`).join('; ').slice(0, 160)})`);
      else if (!diff(b, byKey).length && !/^(ESC|CTRL [YZ]|R)$/.test(cap)) bad.push(`${where}: ${cap} "${name}" does nothing`);          // nothing to stop, undo or reset here: tested in part 1
    }
  };
  for (const [where, enter] of Object.entries(STATES)) {
    await js(() => T.base()); await enter();
    const caps = await js(() => [...document.querySelectorAll('#sks .sk')].filter((b) => b.querySelector('.kh')).map((b) => ({ a: b.dataset.a, cap: b.querySelector('.kh').textContent, name: b.firstChild.textContent + ' ' + (b.childNodes[2]?.textContent || '') })));
    if (!caps.length) bad.push(`${where}: no soft key shows a key`);
    for (const { a, cap, name } of caps) await same(where, name.trim(), cap, enter, () => act(a));
  }
  c.ok(!bad.length, `${tag} every soft key does the same by its key as by a click (${n} keys in ${Object.keys(STATES).length} rows)`, bad.join(' | '));

  n = 0; bad.length = 0;
  await js(() => T.base());
  const marked = await js(() => [...document.querySelectorAll('[data-key]')].map((b) => ({ id: b.id, cap: b.dataset.key })).concat([...document.querySelectorAll('#m-set .switch .kh')].map((s) => ({ id: s.parentNode.id, cap: s.textContent }))));
  for (const { id, cap } of marked) await same('#' + id, id, cap, async () => { if (id === 'insp-x') await js(() => document.getElementById('b-insp').click()); }, () => js((id) => document.getElementById(id).click(), id));
  c.ok(marked.length >= 14 && !bad.length, `${tag} every button that shows a key does the same by that key (${n} keys)`, bad.join(' | '));

  // the help list: every key in it is pressed in part 1; a new row must at least change something
  await js(() => T.base()); await page.keyboard.press('h'); await js(() => document.querySelector('#help-tabs [data-tab=keys]').click());
  const rows = await js(() => [...document.querySelectorAll('#help-body .klist kbd')].map((k) => k.textContent));
  const tested = new Set(LIST.map(([k]) => k.toLowerCase())), NAMES = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight', HOME: 'Home', END: 'End', PGUP: 'PageUp', PGDN: 'PageDown', 'CTRL+Z': 'Control+z', 'CTRL+S': 'Control+s', 'CTRL+O': 'Control+o' };
  const ELSEWHERE = /^(TAB|N \(.*\)|3-D VIEW|PRG EDIT|COORDINATES \?)$/;   // TAB and the lesson in part 1, the 3-D view in part 4, the two dialogs in the soft keys above
  const missing = [];
  for (const row of rows.filter((r) => !ELSEWHERE.test(r))) {
    const range = /^(F?)(\d) – \1(\d)$/.exec(row);
    const list = range ? Array.from({ length: range[3] - range[2] + 1 }, (_, i) => range[1] + (+range[2] + i)) : row === '/' ? ['/'] : row.split(/ · | \/ |\/| /);
    for (const cap of list) {
      const key = NAMES[cap] || keysOf(cap)[0];
      if (key && tested.has(key.toLowerCase())) continue;
      await js(() => T.base()); const b = await snap(page); if (key) await page.keyboard.press(key);
      if (!key || !diff(b, await snap(page)).length) missing.push(cap);
    }
  }
  c.ok(rows.length >= 25 && !missing.length, `${tag} every key of the shortcut list in the help acts (${rows.length} rows)`, missing.join(' '));
  await js(() => T.base()); await page.keyboard.press('f');
  const f = await js(() => ({ hint: document.getElementById('sb-hint').textContent, open: !TNC_UI.state.focusView }));
  c.ok(/^F .*H /.test(f.hint) && f.open, `${tag} the status bar's hint is true (${f.hint})`);
  const views = new Set(); await js(() => T.base()); for (let i = 0; i < 4; i++) { await page.keyboard.press('g'); views.add((await snap(page)).view); }
  c.ok(views.size === 4, `${tag} G goes round the four views its soft keys name`, [...views].join(' '));
}

/* ---------- 3. layouts ---------- */
const CYR = { q: 'љ', w: 'њ', e: 'е', r: 'р', t: 'т', y: 'ѕ', u: 'у', i: 'и', o: 'о', p: 'п', a: 'а', s: 'с', d: 'д', f: 'ф', g: 'г', h: 'х', j: 'ј', k: 'к', l: 'л', z: 'з', x: 'џ', c: 'ц', v: 'в', b: 'б', n: 'н', m: 'м' };
const SV = { '+': ['Minus'], '-': ['Slash'], ',': ['Comma'], '#': ['Digit3', true], '/': ['Digit7', true], '=': ['Digit0', true], _: ['Slash', true] }, SR = { ...SV, '+': ['Equal'] };
const swap = (k) => ({ y: 'z', z: 'y' })[k] || k;
/** character -> what the layout sends for it: [code, shift, key] */
const LAYOUTS = {
  Swedish: (k) => (SV[k] ? [SV[k][0], !!SV[k][1], k] : ['Key' + k.toUpperCase(), false, k]),
  'Serbian Latin': (k) => (SR[k] ? [SR[k][0], !!SR[k][1], k] : ['Key' + swap(k).toUpperCase(), false, k]),
  'Serbian Cyrillic': (k) => (SR[k] ? [SR[k][0], !!SR[k][1], k] : ['Key' + swap(k).toUpperCase(), false, CYR[k]]),
};
async function layouts(page, c, tag, cdp) {
  /** one key press with this code and key: from the browser itself in Chromium, as an event in WebKit (no way to set the layout there) */
  const send = async ({ code, key, shift, ctrl, alt, repeat }) => {
    if (!cdp) return page.evaluate((m) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { ...m, bubbles: true, cancelable: true })), { code, key, shiftKey: !!shift, ctrlKey: !!ctrl, altKey: !!alt, repeat: !!repeat });
    const m = { code, key, modifiers: (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0), autoRepeat: !!repeat }, text = key.length === 1 && !ctrl && !alt ? key : undefined;
    await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...m, text }); if (!repeat) await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...m });
  };
  const start = async (prep) => { await page.evaluate(() => T.base()); if (prep) await page.evaluate(PREP[prep]); return snap(page); };
  for (const [name, map] of Object.entries(LAYOUTS)) {
    const bad = []; let n = 0;
    for (const [key, what, did, prep] of LIST) {
      const ctrl = /^Control\+/.test(key), ch = key.replace(/^(Control\+)?(Shift\+)?/, ''); if (ch.length !== 1 || /[\d ]/.test(ch)) continue;   // named keys and digits are the same keys on all of them
      const [code, shift, k] = map(ch), b = await start(prep);
      await doing(page, key, () => send({ code, key: k, shift: shift || /Shift/.test(key), ctrl })); n++;
      if (!did(b, await snap(page))) bad.push(what);
    }
    c.ok(n >= 30 && !bad.length, `${tag} ${name} layout: ${n} character shortcuts act`, bad.join(' · '));
  }
  // the characters of the coordinate question that move: # is Shift+3, the signs have their own keys
  await page.evaluate(() => { T.base(); document.querySelector('#modes [data-m=edit]').click(); document.querySelector('#sks [data-a="w:L"]').click(); const i = document.getElementById('dlg-in'); i.value = 'X10'; i.setSelectionRange(3, 3); });
  await send({ code: 'Slash', key: '-' }); const minus = (await snap(page)).line; await send({ code: 'Minus', key: '+' }); const plus = (await snap(page)).line;
  await page.evaluate(() => { document.getElementById('dlg-in').value = ''; }); await send({ code: 'Digit3', key: '#', shift: true }); const real = (await snap(page)).line;
  c.ok(minus === 'X-10' && plus === 'X+10' && /^X\S+ Y\S+ Z/.test(real), `${tag} coordinate question, Swedish layout: − + and # (actual position)`, `${minus} ${plus} ${real}`);

  const one = async (what, ev, did, prep) => { const b = await start(prep); await send(ev); const a = await snap(page); c.ok(did(b, a), `${tag} ${what}`, JSON.stringify(Object.fromEntries(diffs(b, a)))); };
  const diffs = (b, a) => Object.keys(a).filter((k) => a[k] !== b[k]).map((k) => [k, String(a[k]).slice(0, 40)]), nothing = (b, a) => !diffs(b, a).length;
  // the numpad
  await one('numpad + is the feed override', { code: 'NumpadAdd', key: '+' }, (b, a) => a.ovr === 110);
  await one('numpad − is the feed override', { code: 'NumpadSubtract', key: '-' }, (b, a) => a.ovr === 90);
  await one('numpad ENTER steps one block', { code: 'NumpadEnter', key: 'Enter' }, (b, a) => a.cursor === b.cursor + 1);
  await one('numpad 3 is SINGLE-BLOCK', { code: 'Numpad3', key: '3' }, mode('single'));
  await one('numpad 7 is 16x', { code: 'Numpad7', key: '7' }, speed(16));
  await one('numpad 8 without Num Lock is ↑', { code: 'Numpad8', key: 'ArrowUp' }, (b, a) => a.cursor === b.cursor - 1);
  await one('the numpad decimal comma (Swedish, Serbian) does not open the settings', { code: 'NumpadDecimal', key: ',' }, nothing);
  // Shift+0 is "=" on a Swedish and a Serbian keyboard, Shift+7 is "/": neither is a speed, a mode or the override
  await one('Shift+0 (=) is not the feed override', { code: 'Digit0', key: '=', shift: true }, nothing);
  await one('Shift+7 (/) is not 16x', { code: 'Digit7', key: '/', shift: true }, (b, a) => a.speed === b.speed && a.mode === b.mode);
  await one('the + key of an English keyboard works without Shift', { code: 'Equal', key: '=' }, (b, a) => a.ovr === 110);
  // Caps Lock
  await one('Caps Lock: S steps', { code: 'KeyS', key: 'S' }, (b, a) => a.cursor === b.cursor + 1);
  await one('Caps Lock: CTRL+Z undoes', { code: 'KeyZ', key: 'Z', ctrl: true }, flips('text'), 'edited');
  await one('Caps Lock: CTRL+Y redoes', { code: 'KeyY', key: 'Y', ctrl: true }, flips('text'), 'undone');
  // AltGr = CTRL+ALT on Windows: characters, never commands
  for (const [key, code] of [['€', 'KeyE'], ['đ', 'KeyS'], ['@', 'KeyV'], ['{', 'KeyB'], ['s', 'KeyS'], ['z', 'KeyZ']]) await one(`AltGr+${code.slice(3)} (${key}) is no shortcut`, { code, key, ctrl: true, alt: true }, nothing, 'still');
  // a key held down is one press; the cursor, the scrubbing and the override go on
  const held = async (key, code, times, prep) => { const b = await start(prep); for (let i = 0; i < times; i++) await send({ code, key, repeat: i > 0 }); return [b, await snap(page)]; };
  let [b, a] = await held(' ', 'Space', 4); c.ok(a.running, `${tag} SPACE held down starts once, it does not start and stop in turn`);
  [b, a] = await held('s', 'KeyS', 4); c.ok(a.cursor === b.cursor + 1, `${tag} S held down is one block`, `${b.cursor} ${a.cursor}`);
  [b, a] = await held('Delete', 'Delete', 4); c.ok(a.text.split(':')[0] < b.text.split(':')[0] && (await page.evaluate(() => TNC_UI.state.text.split('\n').length)) + 1 === (await page.evaluate(() => { T.base(); return TNC_UI.state.text.split('\n').length; })), `${tag} DEL held down deletes one block`);
  [b, a] = await held('ArrowDown', 'ArrowDown', 4); c.ok(a.cursor === b.cursor + 4, `${tag} ↓ held down goes on`, `${b.cursor} ${a.cursor}`);
  if (cdp) for (let i = 0; i < 1; i++) for (const k of [['Space', ' '], ['KeyS', 's'], ['Delete', 'Delete'], ['ArrowDown', 'ArrowDown']]) await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: k[0], key: k[1] });
}

/* ---------- 4. what keeps its keys ---------- */
async function keeps(page, c, tag) {
  const js = (fn, a) => page.evaluate(fn, a), base = () => js(() => T.base()), val = (sel) => js((s) => document.querySelector(s).value, sel);
  const quiet = ['mode', 'speed', 'ovr', 'cursor', 'k', 'running', 'modal', 'view', 'mgt', 'text', 'saved', 'files'], same = (a, b) => quiet.filter((k) => a[k] !== b[k]).join(' ');
  const TYPED = 's r1+,Home e';
  // text fields: every character is text, no shortcut acts
  for (const [name, sel, enter] of [
    ['the project name', '#proj-name', () => js(() => { document.getElementById('b-insp').click(); document.getElementById('tab-progs').click(); document.getElementById('pj-box').open = true; })],
    ['the spindle power (in Settings)', '#z-kw', () => js(() => document.getElementById('z-open').click())],
    ['a name in the tool table', '#mgt .ttab input[data-k=name]', () => js(() => document.getElementById('b-tools').click())],
  ]) {
    await base(); await enter(); await page.locator(sel).first().click(); await js((s) => { document.querySelector(s).value = ''; }, sel);
    const b = await snap(page); await page.keyboard.type(TYPED); await page.keyboard.press('Home'); await page.keyboard.press('Delete');
    const a = await snap(page), v = await val(sel);
    c.ok(v === TYPED.slice(1) && !same(a, b), `${tag} typing in ${name} is text`, `${v} · ${same(a, b)}`);
    await js((s) => { document.querySelector(s).value = ''; }, sel);
    await page.keyboard.press('Escape'); const s0 = await snap(page); await page.keyboard.press('s');
    c.ok((await snap(page)).cursor === s0.cursor + 1, `${tag} ESC leaves ${name}, and S steps again`);
  }
  await base(); await js(() => { document.getElementById('b-insp').click(); document.getElementById('tab-progs').click(); document.getElementById('pj-box').open = true; TNC_UI.exec('start'); });
  await page.focus('#proj-name'); await page.keyboard.press('Escape');
  c.ok(!(await snap(page)).running, `${tag} ESC in a field is NC STOP too`);

  await base(); await page.keyboard.press('Tab'); await js(() => { const r = document.getElementById('raw'); r.setSelectionRange(0, 0); });
  let b = await snap(page); await page.keyboard.type('1s +'); let a = await snap(page);
  c.ok((await val('#raw')).startsWith('1s +') && !same(a, b), `${tag} typing in the raw text is text`, same(a, b));
  await page.locator('#b-reset').click(); await page.keyboard.press('d'); await page.keyboard.press('Control+z'); await page.keyboard.press('3'); a = await snap(page);
  c.ok(a.mode === 'single' && a.text === b.text && (await val('#raw')).startsWith('1s +'), `${tag} raw text open, focus outside it: 3 acts, D and CTRL+Z do not touch the hidden listing`, same(a, b));
  const saved = page.saved; await page.focus('#raw'); await press(page, 'Control+s'); a = await snap(page);
  c.ok(page.saved === saved + 1 && !a.raw && a.text.includes('1s +'), `${tag} CTRL+S in the raw text stores and saves it`);

  await base(); await js(() => { TNC_UI.state.cursor = 6; }); await page.keyboard.press('e'); b = await snap(page);
  await page.keyboard.press('Control+a'); await page.keyboard.type('; s1 +r'); const n0 = page.saved; await press(page, 'Control+s'); a = await snap(page);
  c.ok(page.saved === n0 + 1 && !a.editing && a.text.includes('; s1 +r') && a.mode === b.mode, `${tag} the block line: every character is text, CTRL+S stores the block and saves the program`, `${page.saved - n0} ${a.text.slice(0, 160)}`);

  // a control reached with TAB keeps its own keys; the others stay shortcuts
  const tabTo = async (id) => { await js(() => T.base()); await js((id) => { const all = [...document.querySelectorAll('button,input,select,summary,[tabindex="0"]')].filter((x) => x.offsetParent && x.tabIndex >= 0 && !x.disabled); all[all.findIndex((x) => x.id === id) - 1].focus(); }, id); await page.keyboard.press('Tab'); return (await js(() => document.activeElement.id)) === id; };
  if (c.ok(await tabTo('b-help'), `${tag} TAB reaches the Help button`)) { await page.keyboard.press(' '); c.ok((await snap(page)).modal === 'm-help' && !(await snap(page)).running, `${tag} SPACE presses the button TAB went to`); }
  await tabTo('b-help'); b = await snap(page); await page.keyboard.press('s'); c.ok((await snap(page)).cursor === b.cursor + 1, `${tag} S steps while that button has the focus`);
  if (c.ok(await tabTo('scrub'), `${tag} TAB reaches the scrubber`)) {
    const v0 = +(await val('#scrub')); await page.keyboard.press('ArrowRight'); const v1 = +(await val('#scrub')); await page.keyboard.press('End'); const v2 = +(await val('#scrub'));
    c.ok(v1 === v0 + 1 && v2 === 1000, `${tag} the arrows and END move the scrubber`, `${v0} ${v1} ${v2}`);
    b = await snap(page); await page.keyboard.press('r'); c.ok((await snap(page)).t === 0 && b.t > 0, `${tag} R resets while the scrubber has the focus`);
  }
  await base(); await page.focus('#modes [data-m=test]'); await page.keyboard.press('ArrowRight'); b = await snap(page); await page.keyboard.press('s'); a = await snap(page);
  c.ok(b.mode === 'single' && a.cursor === b.cursor + 1, `${tag} mode tabs reached with the keyboard: the arrow chooses the mode, S steps`, `${b.mode} ${b.cursor} ${a.cursor}`);

  // the 3-D view: its keys act while TAB has put the focus on it, and never after a click on it
  const cam = () => js(() => [...TNC_UI.camera.position.toArray(), ...TNC_UI.controls.target.toArray()].map((v) => v.toFixed(2)).join()), VIEW = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift+ArrowLeft', 'Shift+ArrowUp', '+', '-', 'PageUp', 'PageDown', 'Home'];
  if (c.ok(await tabTo('gl'), `${tag} TAB reaches the 3-D view`)) {
    b = await snap(page); const dead = [];
    for (const k of VIEW) { const v = await cam(); await page.keyboard.press(k); if (await cam() === v) dead.push(k); }
    a = await snap(page); c.ok(!dead.length && !same(a, b) && a.t === b.t, `${tag} arrows, SHIFT + arrows, + - PAGE UP / DOWN and HOME move the picture and nothing else`, `${dead.join(' ')} · ${same(a, b)}`);
    await page.keyboard.press('s'); c.ok((await snap(page)).cursor === b.cursor + 1, `${tag} S steps while the 3-D view has the focus`);
    await page.keyboard.press('Tab'); c.ok(await js(() => document.activeElement.id !== 'gl'), `${tag} TAB leaves the 3-D view`);
  }
  await base(); await js(() => document.activeElement?.blur()); await page.locator('#gl').click({ position: { x: 300, y: 300 } }); { const v = await cam(); b = await snap(page); await page.keyboard.press('ArrowDown'); await page.keyboard.press('+'); a = await snap(page);
    c.ok(await cam() === v && a.cursor === b.cursor + 1 && a.ovr > b.ovr, `${tag} after a click on the 3-D view ↓ moves the block cursor and + is the override`, `${b.cursor} ${a.cursor} ${b.ovr} ${a.ovr}`); }
  // shortcuts of one character switched off (Settings, General)
  await base(); await js(() => { TNC_SETTINGS.set('keys', false); document.activeElement?.blur(); }); b = await snap(page);
  for (const k of ['s', 'm', 'd', '3', '+', ',', '/']) await page.keyboard.press(k);
  a = await snap(page); const caps = await js(() => [...document.querySelectorAll('#sks .kh')].map((e) => e.textContent).filter((x) => x.length === 1).length + document.querySelectorAll('[aria-keyshortcuts="M"]').length);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('F3'); const on = await snap(page); await js(() => { TNC_SETTINGS.set('keys', true); }); await page.keyboard.press('m');
  c.ok(!same(a, b) && !caps && on.cursor === b.cursor + 1 && on.mode === 'single' && (await snap(page)).mgt, `${tag} shortcuts of one character off: letters, digits and signs do nothing and are not shown, ↓ and F3 act; on again: M acts`, `${same(a, b)} ${caps} ${on.mode}`);
  await page.keyboard.press('Escape');

  // the keys of a view act on what is on screen
  await base(); await js(() => document.getElementById('b-tools').click()); b = await snap(page);
  for (const k of ['Delete', 'd', 'i', 'c', 'ArrowDown', 'Control+z']) await page.keyboard.press(k);
  a = await snap(page); c.ok(a.text === b.text && a.cursor === b.cursor && a.tt && !a.editing, `${tag} the tool table is open: DEL, D, I, C, ↓, CTRL+Z leave the program behind it alone`, same(a, b));
  for (const k of ['Escape', 'End', 't']) { await base(); await js(() => document.getElementById('b-tools').click()); await page.keyboard.press(k); c.ok(!(await snap(page)).tt, `${tag} ${k} closes the tool table, as its head line says`); }
  await base(); await js(() => document.getElementById('b-tools').click()); await page.locator('#mgt .ttab input[data-k=name]').first().click(); await page.keyboard.press('Escape');
  c.ok(!(await snap(page)).tt, `${tag} ESC closes the tool table from inside a field`);
  await base(); await page.keyboard.press('m'); await page.keyboard.press('4'); await page.keyboard.press('7'); await page.keyboard.press('h'); a = await snap(page); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  c.ok(a.mode === 'full' && a.speed === 16 && a.modal === 'm-help' && !(await snap(page)).mgt, `${tag} the program list is open: 4, 7 and H act, ESC goes back`, JSON.stringify([a.mode, a.speed, a.modal]));
  // the field of a dialog that ESC just closed has the focus until the next frame: the next key is a shortcut already
  await base(); b = await snap(page);
  await js(() => { document.activeElement.blur(); for (const [key, code] of [['n', 'KeyN'], ['Escape', 'Escape'], ['s', 'KeyS']]) (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true })); });
  c.ok((await snap(page)).cursor === b.cursor + 1, `${tag} N, ESC, S pressed within one frame: S steps`);
  // an alarm on screen does not take NC STOP
  await base(); await js(() => { TNC_UI.exec('start'); document.getElementById('alarm').hidden = false; }); await page.keyboard.press('Escape'); a = await snap(page);
  await page.keyboard.press('Escape'); c.ok(!a.running && (await js(() => document.getElementById('alarm').hidden)), `${tag} with a message on screen ESC stops the run first and closes the message next`);
  // the first-run setup is a card, not a wall
  await base(); await js(() => { document.getElementById('setup').hidden = false; }); b = await snap(page); await page.keyboard.press('s'); a = await snap(page); await page.keyboard.press('Escape');
  c.ok(a.cursor === b.cursor + 1 && (await js(() => document.getElementById('setup').hidden)), `${tag} the first-run setup is open: S steps, ESC closes the setup`);
}

/* ---------- both browsers ---------- */
const browsers = [['chromium', (await launch(['--disable-gpu-vsync', '--disable-frame-rate-limit'])).browser]];
if (existsSync(webkit.executablePath())) browsers.push(['webkit', await webkit.launch()]);
else console.log('  SKIP  webkit is not installed for Playwright');
const c = checks('keyboard shortcuts, offline page');
for (const [name, browser] of browsers) {
  if (process.env.KEYS_BROWSER && process.env.KEYS_BROWSER !== name) { await browser.close(); continue; }
  const tag = `[${name}]`;
  for (const [part, fn] of Object.entries({ places, advertised, layouts, keeps })) {
    if (!want(part)) continue;
    const page = await open(browser);
    try { await fn(page, c, tag, name === 'chromium' && part === 'layouts' ? await page.context().newCDPSession(page) : null); } catch (e) { c.ok(false, `${tag} ${part} ran to its end`, String(e.message).split('\n')[0]); }
    c.ok(!page.errors.length, `${tag} ${part}: no page error`, page.errors.slice(0, 3).join(' | '));
    await page.context().close();
  }
  await browser.close();
}
process.exit(c.done());
