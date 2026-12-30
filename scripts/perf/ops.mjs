// Every operation a user can do in the simulator that changes its state, taken from sim/ui.js (the global key handler, the
// soft keys, act()), sim/sim-shell.html (every button) and the plug-ins. Each one starts from a known state (home, before),
// is done the way a user does it (a key or a click through the browser's input pipeline) and timed by probe.js.
//
//   id      what budgets.json, --only and compare.mjs name it by          core  also measured in software and at 4x CPU slowdown
//   home    the start state, see __perf.home in probe.js                  on    the event the clock starts at (default keydown)
//   until   not finished before this is true (S = the simulator's state)  first the first frame after the input is the answer
//   code    where the work is done
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './browser.mjs';

const read = (...p) => readFileSync(join(ROOT, ...p), 'latin1').replace(/\r/g, '');
const SHOP = join(ROOT, 'tests', 'fx-shop');
const HEAVY = '08_CONTOUR_ISLAND.H';

/** a long program of the kind a CAM system writes: `n` short straight moves, a level deeper every 1000, on a 200 x 150 blank */
export function longProgram(name, n) {
  const l = [`BEGIN PGM ${name} MM`, 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+200 Y+150 Z+0', 'TOOL CALL 5 Z S3000', 'L Z+50 R0 FMAX M3', 'L X+20 Y+75 R0 FMAX', 'L Z+2 R0 FMAX M8'];
  for (let i = 0; i < n; i++) { const a = i * 0.05, r = 10 + (i % 1000) * 0.055; l.push(`L X${(100 + r * Math.cos(a)).toFixed(3)} Y${(75 + r * Math.sin(a)).toFixed(3)}${i % 1000 ? '' : ` Z-${(1 + Math.floor(i / 1000) * 0.5).toFixed(1)} F1200`}`.replace(/([XY])(\d)/g, '$1+$2')); }
  return [...l, 'L Z+50 R0 FMAX M9', 'L Z+100 R0 FMAX M2', `END PGM ${name} MM`].join('\n');
}
/** a contour that takes about 6 s at 1x: short enough to run to the end at every speed */
export const shortProgram = () => ['BEGIN PGM PERF_SHORT MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 5 Z S3000', 'L X+10 Y+10 R0 FMAX M3', 'L Z+2 R0 FMAX', 'L Z-2 F2000 M8',
  'L X+90 F4000', 'L Y+70', 'L X+10', 'L Y+10', 'L Z+20 R0 FMAX M9 M2', 'END PGM PERF_SHORT MM'].join('\n');
/** the two shop programs of tests/fx-shop (HEXKEY24, TWOPART) and the tools they call */
export const SHOP_TOOLS = read('tests', 'fx-shop', 'shop-tools.t').split('\n').map((l) => /^(\d+)\s+(\S+)\s+([+-][\d.]+)\s+([+-][\d.]+)/.exec(l)).filter(Boolean).map((m) => ({ t: +m[1], name: m[2], l: +m[3], r: +m[4] }));
export const PROGRAMS = { 'PERF_LONG.H': longProgram('PERF_LONG', 5000), 'PERF_CAM.H': longProgram('PERF_CAM', 20000), 'PERF_SHORT.H': shortProgram(), 'HEXKEY24.H': read('tests', 'fx-shop', 'HEXKEY24.H').trim(), 'TWOPART.H': read('tests', 'fx-shop', 'TWOPART.H').trim() };
const PROGRAM_IDS = Object.fromEntries(['HEXKEY24', 'TWOPART'].map((n) => [n, '430']));

/** once per page: the programs above, the shop's tools on the 430, and another feed for every block that is stored */
export const prepare = (page) => page.evaluate(([programs, tools]) => {
  let n = 0; __perf.feed = () => 600 + (n++ % 90);
  Object.assign(__perf.programs, programs);
  const U = __perf.ui; U.setMachine('430'); U.tools.set(tools); U.setMachine('426');
}, [PROGRAMS, SHOP_TOOLS]);

const key = (k) => (e) => e.page.keyboard.press(k);
const click = (sel) => (e) => e.page.click(sel);
const pick = (sel, value) => (e) => e.page.selectOption(sel, value);
const inPage = (fn, arg) => (e) => e.page.evaluate(fn, arg);
const scrubTo = (f) => async (e) => { const b = await e.page.locator('#scrub').boundingBox(); await e.page.mouse.click(b.x + 8 + (b.width - 16) * f, b.y + b.height / 2); };
const settings = (tab) => async (e) => { await e.page.keyboard.press(','); await e.page.click(`#set-tabs [data-tab=${tab}]`); };
const help = (tab) => async (e) => { await e.page.keyboard.press('h'); if (tab) await e.page.click(`#help-tabs [data-tab=${tab}]`); };
/* the block line open on a block, with another feed typed in: what Enter then stores */
const typed = (block) => inPage((i) => { const S = __perf.ui.state, d = document.getElementById('dlg-in'); S.cursor = i; dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
  if (S.wiz) throw new Error('block ' + i + ' opened as a dialog'); d.value = d.value.replace(/\s*F\d+/, '') + ' F' + __perf.feed(); d.dispatchEvent(new Event('input', { bubbles: true })); }, block);
const swipe = (dir) => (e) => e.page.evaluate(async (dir) => {
  const el = document.querySelector('#gfx-rt'), y = el.getBoundingClientRect().top + 8, x0 = dir < 0 ? 330 : 60, x1 = dir < 0 ? 60 : 330;
  const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y }), fire = (type, x, end) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t(x)], targetTouches: end ? [] : [t(x)], changedTouches: [t(x)] }));
  fire('touchstart', x0); for (let i = 1; i <= 4; i++) { await new Promise((r) => setTimeout(r, 16)); fire('touchmove', x0 + (x1 - x0) * i / 4); } fire('touchend', x1, true);
}, dir);

/** all operations; `names` = {426: [...], 430: [...]}, the programs the simulator offers */
export function operations(names) {
  const L = [], add = (id, name, o) => L.push({ id: 'op.' + id, name, ...o });

  /* ---- programs: chosen in the program list (M), opened with Enter: parse, run, check, build the scene, draw ---- */
  const openable = [...names['426'].map((n) => [n, '426']), ...names['430'].filter((n) => !names['426'].includes(n)).map((n) => [n, '430']), ...Object.entries(PROGRAM_IDS).map(([n, m]) => [n + '.H', m]), ['PERF_LONG.H', '426'], ['PERF_CAM.H', '426']], BLOCKS = { 'PERF_LONG.H': ' (5,000 blocks)', 'PERF_CAM.H': ' (20,000 blocks)' };
  for (const [n, m] of openable) add('open.' + n.replace(/\.H$/, ''), 'Open program ' + n.replace(/\.H$/, '') + (BLOCKS[n] || ''), {
    home: { machine: m, pgm: n === '13_RADIUS_COMP.H' ? '10_COOLANT_SWEEP.H' : '13_RADIUS_COMP.H' }, key: 'Enter', act: key('Enter'), core: n === 'NAMEPLATE.H' || n === HEAVY, code: 'sim/ui.js openPgm, compile',
    before: inPage((n) => { const U = __perf.ui, S = U.state; if (S.pgms[S.machine][n] == null) S.pgms[S.machine][n] = __perf.programs[n]; document.getElementById('b-mgt').click(); S.mgtSel = Object.keys(S.pgms[S.machine]).filter((x) => x !== 'LESSON.H').indexOf(n); }, n) });

  /* ---- editing, in PRG EDIT ---- */
  const edit = { mode: 'edit', cursor: 40 };
  add('edit.open', 'Edit: open a block on the block line (E)', { home: edit, act: key('e'), code: 'sim/ui.js beginEdit' });
  add('edit.key', 'Edit: one key typed on the block line', { home: edit, before: key('e'), act: key('L'), key: 'L', core: true, code: 'sim/ui.js ghostUpdate' });
  add('edit.store', 'Edit: store the block (Enter): recompile and redraw', { home: edit, before: typed(40), key: 'Enter', act: key('Enter'), core: true, code: 'sim/ui.js endEdit, compile' });
  add('edit.store-heavy', 'Edit: store a block of CONTOUR_ISLAND', { home: { ...edit, pgm: HEAVY, cursor: 10 }, before: typed(10), key: 'Enter', act: key('Enter'), code: 'sim/ui.js endEdit, compile' });
  add('edit.store-long', 'Edit: store a block of a 5,000 block program', { home: { ...edit, pgm: 'PERF_LONG.H', cursor: 2000 }, before: typed(2000), key: 'Enter', act: key('Enter'), code: 'sim/ui.js endEdit, compile' });
  add('edit.insert', 'Edit: insert a block (I)', { home: edit, act: key('i'), code: 'sim/ui.js insertBlock' });
  add('edit.delete', 'Edit: delete a block (D)', { home: edit, act: key('d'), code: 'sim/ui.js deleteBlock' });
  add('edit.copy', 'Edit: copy a block (C)', { home: edit, act: key('c'), code: 'sim/ui.js copyBlock' });
  add('edit.undo', 'Undo (Ctrl+Z)', { home: edit, before: key('d'), key: 'z', act: key('Control+z'), code: 'sim/ui.js undo' });
  add('edit.redo', 'Redo (Ctrl+Y)', { home: edit, before: async (e) => { await e.page.keyboard.press('d'); await e.page.keyboard.press('Control+z'); }, key: 'y', act: key('Control+y'), code: 'sim/ui.js redo' });
  add('edit.raw-open', 'Raw text editor: open (Tab)', { home: edit, act: key('Tab'), code: 'sim/ui.js toggleRaw' });
  add('edit.raw-store', 'Raw text editor: leave with a change (Tab)', { home: edit, before: async (e) => { await e.page.keyboard.press('Tab'); await e.page.evaluate(() => { const r = document.getElementById('raw'); r.value = r.value.replace(/F\d+(?=\n)/, 'F' + __perf.feed()); }); }, key: 'Tab', act: key('Tab'), code: 'sim/ui.js toggleRaw' });

  /* ---- the programming dialogs ---- */
  add('ask.cycles', 'CYCL DEF: the cycle groups (Y)', { home: edit, act: key('y'), code: 'sim/ui.js act cycldef' });
  add('ask.tool', 'TOOL CALL dialog: first question (W)', { home: edit, act: key('w'), code: 'sim/ui.js startWiz' });
  add('ask.path', 'Path key L: first question', { home: edit, on: 'click', act: click('.sk[data-a="w:L"]'), code: 'sim/ui.js startWiz' });
  add('ask.answer', 'Path key L: answer a question (Enter)', { home: edit, before: async (e) => { await e.page.click('.sk[data-a="w:L"]'); await e.page.keyboard.type('X10Y20'); }, key: 'Enter', act: key('Enter'), code: 'sim/ui.js wizAccept' });
  add('ask.store', 'Path key L: finish the block (End)', { home: edit, before: async (e) => { await e.page.click('.sk[data-a="w:L"]'); await e.page.keyboard.type('X10Y20'); }, key: 'End', act: key('End'), code: 'sim/ui.js wizFinish, compile' });

  /* ---- the block cursor ---- */
  add('cursor.down', 'Block cursor down in PRG EDIT', { home: edit, act: key('ArrowDown'), core: true, code: 'sim/ui.js markRows, traceFor' });
  add('cursor.down-run', 'Block cursor down in TEST: the machine follows', { home: { cursor: 60 }, act: key('ArrowDown'), code: 'sim/ui.js selectStep, seek' });
  add('cursor.up-run', 'Block cursor up in TEST: the machine goes back', { home: { cursor: 120 }, act: key('ArrowUp'), core: true, code: 'sim/ui.js selectStep, rewind' });
  add('cursor.last', 'Last block (End)', { home: { mode: 'edit' }, act: key('End'), code: 'sim/ui.js moveCursor' });
  add('cursor.long', 'Block cursor down in a 5,000 block program', { home: { ...edit, pgm: 'PERF_LONG.H', cursor: 2000 }, act: key('ArrowDown'), code: 'sim/ui.js markRows, traceFor' });
  add('cursor.long-run', 'Block cursor up in a 5,000 block program in TEST', { home: { pgm: 'PERF_LONG.H', cursor: 4000 }, act: key('ArrowUp'), code: 'sim/ui.js selectStep, rewind' });

  /* ---- modes and run ---- */
  for (const [k, m, from] of [['1', 'edit', 'test'], ['2', 'test', 'edit'], ['3', 'single', 'test'], ['4', 'full', 'test']]) add('mode.' + m, `Mode ${k}: ${m}`, { home: { mode: from }, act: key(k), core: k === '1', code: 'sim/ui.js setMode' });
  add('run.start', 'NC START: the first moving frame (Space)', { home: { mode: 'full' }, act: key('Space'), first: true, until: 'S.t>0', core: true, code: 'sim/ui.js start' });
  add('run.stop', 'NC STOP (Space)', { home: { mode: 'full', at: 0.2, speed: 1 }, before: key('Space'), act: key('Space'), first: true, code: 'sim/ui.js stop' });
  add('run.reset', 'RESET from half way (R)', { home: { mode: 'full', at: 0.5 }, act: key('r'), core: true, code: 'sim/ui.js reset, rewind' });
  add('run.speed', 'Speed 50x (8)', { home: { mode: 'full' }, act: key('8'), code: 'sim/ui.js setSpeed' });
  add('run.override', 'Feed override up (+)', { home: { mode: 'full' }, before: inPage(() => { __perf.ui.state.ovr = 100; }), act: key('+'), code: 'sim/ui.js act ovru' });
  add('step.first', 'Single block: the first one', { home: { mode: 'single' }, act: key('Space'), core: true, code: 'sim/ui.js stepBlock' });
  add('step.typical', 'Single block: one that cuts, half way', { home: { mode: 'single', cursor: 80 }, act: key('Space'), core: true, code: 'sim/ui.js stepBlock, applyCuts' });
  add('step.loop', 'Single block: inside a long loop (Q_PATTERN, 5,479 steps)', { home: { mode: 'single', pgm: '11_Q_PATTERN.H', cursor: 25 }, act: key('Space'), code: 'sim/ui.js stepBlock' });
  add('step.hexkey', 'Single block: inside the hexagon loop (HEXKEY24)', { home: { mode: 'single', machine: '430', pgm: 'HEXKEY24.H', cursor: 25 }, act: key('Space'), code: 'sim/ui.js stepBlock' });

  /* ---- moving through the run ---- */
  add('seek.forward', 'Scrub 1 s forward (right arrow)', { home: { at: 0.5 }, act: key('ArrowRight'), core: true, code: 'sim/ui.js seek, applyCuts' });
  add('seek.back', 'Scrub 1 s back (left arrow): recuts from the start', { home: { at: 0.5 }, act: key('ArrowLeft'), core: true, code: 'sim/ui.js seek, rewind' });
  add('seek.jump', 'Scrub: a jump from the start to 90 %', { home: {}, on: 'pointerdown', act: scrubTo(0.9), code: 'sim/ui.js seek, applyCuts' });
  add('seek.jump-back', 'Scrub: a jump back from the end to 10 %', { home: { at: 1 }, on: 'pointerdown', act: scrubTo(0.1), code: 'sim/ui.js seek, rewind' });
  add('seek.back-heavy', 'Scrub 1 s back at the end of CONTOUR_ISLAND', { home: { pgm: HEAVY, at: 1 }, act: key('ArrowLeft'), core: true, code: 'sim/ui.js seek, rewind' });
  add('seek.back-long', 'Scrub 1 s back at the end of a 5,000 block program', { home: { pgm: 'PERF_LONG.H', at: 1 }, act: key('ArrowLeft'), code: 'sim/ui.js seek, rewind' });

  /* ---- the 3-D view ---- */
  for (const [v, from, n] of [['top', '3D', 'plan'], ['front', 'TOP', 'front'], ['side', 'FRONT', 'side'], ['3d', 'SIDE', '3-D']]) add('view.' + v, `View: ${n} (G)`, { home: {}, before: inPage((f) => { __perf.ui.state.view = f; }, from), act: key('g'), core: v === 'top', code: 'sim/ui.js setView, fitCamera' });
  add('view.zoom', 'Zoom with the wheel', { home: {}, on: 'wheel', first: true, before: (e) => e.page.hover('#gl'), act: (e) => e.page.mouse.wheel(0, 120), code: 'three.js OrbitControls' });
  for (const h of ['hide', 'outline', 'show']) add('holder.' + h, 'Tool holder: ' + h, { home: { holder: h === 'show' ? 'hide' : 'show' }, on: 'click', act: click(`#vlook [data-set=holder] [data-v=${h}]`), code: 'sim/settings.js set, sim/holderview.js' });
  for (const v of ['cold-steel', 'workshop-night', 'black']) add('background.' + v, 'Background: ' + v, { home: { env: v === 'black' ? 'cold-steel' : 'black' }, on: 'click', act: click(`#vlook [data-set=env] [data-v=${v}]`), core: v === 'black', code: 'sim/ui.js envApply' });
  for (const [k, id, n] of [['p', 'chips', 'Chips and sparks'], ['k', 'coolant', 'Coolant'], ['b', 'smoke', 'Smoke and fire'], ['l', 'labels', 'Labels']]) add('toggle.' + id, `${n} on / off (${k.toUpperCase()})`, { home: {}, act: key(k), core: id === 'coolant', code: 'sim/ui.js tog, syncToggles' });
  add('toggle.vice', 'Vice off', { home: { menu: true }, on: 'click', act: click('#vicebox [data-v=off]'), code: 'sim/ui.js compile' });
  add('toggle.material', 'Stock material: steel', { home: { menu: true }, before: inPage(() => { TNC_MATERIALS.select('aluminium'); }), on: 'change', act: async (e) => { await e.page.locator('#fxmenu select').filter({ has: e.page.locator('option[value=stainless]') }).first().selectOption('steel'); }, code: 'sim/materials.js' });
  add('toggle.quality', 'Graphics quality: low', { home: {}, before: settings('look'), on: 'click', act: click('#set-body [data-set=quality] [data-v=low]'), code: 'sim/ui.js qualityApply' });

  /* ---- machine, language, window ---- */
  add('machine.430', 'Machine 426 to 430', { home: {}, before: inPage(() => { __perf.ui.state.cur['430'] = 'NAMEPLATE.H'; }), on: 'click', act: click('#mach-seg [data-m="430"]'), core: true, code: 'sim/ui.js setMachine, compile' });
  add('machine.426', 'Machine 430 to 426', { home: { machine: '430' }, before: inPage(() => { __perf.ui.state.cur['426'] = 'NAMEPLATE.H'; }), on: 'click', act: click('#mach-seg [data-m="426"]'), code: 'sim/ui.js setMachine, compile' });
  for (const [l, from] of [['sv', 'en'], ['en', 'sv'], ['sr', 'en']]) add('language.' + l, 'Language: ' + l, { home: { lang: from }, before: settings('general'), on: 'click', act: click(`#set-body [data-set=lang] [data-v=${l}]`), core: l === 'sv', code: 'sim/i18n.js set, sim/ui.js langSync' });
  add('window.resize', 'Window made narrower (1440 to 1200 px)', { home: {}, before: (e) => e.page.setViewportSize({ width: 1440, height: 900 }), on: 'resize', act: (e) => e.page.setViewportSize({ width: 1200, height: 900 }), after: (e) => e.page.setViewportSize({ width: 1440, height: 900 }), code: 'sim/ui.js resize, layout' });

  /* ---- dialogs and panels ---- */
  add('dialog.new', 'New program: open (N)', { home: {}, act: key('n'), core: true, code: 'sim/ui.js openNew' });
  add('dialog.new-ai', 'New program: the AI tab', { home: {}, before: key('n'), on: 'click', act: click('#new-t-ai'), code: 'sim/aigen.js' });
  add('dialog.new-create', 'New program: create', { home: {}, before: key('n'), on: 'click', act: click('#ns-go'), code: 'sim/ui.js ns-go' });
  add('dialog.help', 'Help: open (H)', { home: {}, act: key('h'), code: 'sim/ui.js renderHelp' });
  for (const t of ['break', 'jobs', 'manual', 'keys', 'ai']) add('dialog.help-' + t, 'Help: tab ' + t, { home: {}, before: help(), on: 'click', act: click(`#help-tabs [data-tab=${t}]`), code: t === 'jobs' ? 'sim/jobs/jobs-ui.js' : 'sim/ui.js renderHelp' });
  add('dialog.help-close', 'Help: close (Esc)', { home: {}, before: help(), key: 'Escape', act: key('Escape'), code: 'sim/ui.js closeModal' });
  add('dialog.settings', 'Settings: open (,)', { home: {}, act: key(','), core: true, code: 'sim/ui.js renderSettings' });
  for (const t of ['look', 'help', 'adv', 'about', 'general']) add('dialog.settings-' + t, 'Settings: tab ' + t, { home: {}, before: settings(t === 'general' ? 'look' : 'general'), on: 'click', act: click(`#set-tabs [data-tab=${t}]`), code: 'sim/ui.js renderSettings' });
  add('dialog.settings-close', 'Settings: close (Esc)', { home: {}, before: settings('general'), key: 'Escape', act: key('Escape'), code: 'sim/ui.js closeModal' });
  add('dialog.profile', 'Profile: open', { home: {}, on: 'click', act: click('#b-prof'), code: 'sim/ui.js renderProfile' });
  add('dialog.dev', 'Developer log: open', { home: {}, before: settings('adv'), on: 'click', act: click('#set-dev'), code: 'sim/ui.js renderDev' });
  add('dialog.dev-history', 'Developer log: version history', { home: {}, before: async (e) => { await settings('adv')(e); await e.page.click('#set-dev'); }, on: 'click', act: click('#dev-tabs [data-tab=history]'), code: 'sim/ui.js renderDev' });
  add('panel.programs', 'Program list: open (M)', { home: {}, act: key('m'), core: true, code: 'sim/ui.js renderMgt' });
  add('panel.programs-down', 'Program list: next file (down)', { home: {}, before: key('m'), act: key('ArrowDown'), code: 'sim/ui.js renderMgt' });
  add('panel.programs-close', 'Program list: close (Esc)', { home: {}, before: key('m'), key: 'Escape', act: key('Escape'), code: 'sim/ui.js closeMgt' });
  add('panel.tools', 'Tool table: open (T)', { home: {}, act: key('t'), code: 'sim/ui.js renderTT' });
  add('panel.tools-close', 'Tool table: close (Esc)', { home: {}, before: key('t'), key: 'Escape', act: key('Escape'), code: 'sim/ui.js closeTT' });
  add('panel.inspector', 'Inspector: open (F)', { home: {}, act: key('f'), code: 'sim/ui.js toggleFocus, resize' });
  add('panel.inspector-close', 'Inspector: close (F)', { home: { insp: true }, act: key('f'), code: 'sim/ui.js toggleFocus, resize' });
  add('panel.reference', 'Inspector: Reference tab', { home: { insp: true, tab: 'diag' }, on: 'click', act: click('#st-ref'), code: 'sim/ui.js renderRef' });
  add('panel.reference-page', 'Inspector: another reference page', { home: { insp: true, tab: 'ref' }, before: pick('#ref-sel', 'keys'), on: 'change', act: pick('#ref-sel', 'cycles'), code: 'sim/ui.js renderRef' });
  add('panel.my-programs', 'Inspector: my programs', { home: { insp: true, tab: 'diag' }, on: 'click', act: click('#tab-progs'), code: 'sim/ui.js renderUserPrograms' });
  add('panel.flow', 'Flow view: open (V)', { home: {}, act: key('v'), core: true, code: 'sim/flow.js' });
  add('panel.flow-close', 'Flow view: close (V)', { home: {}, before: key('v'), act: key('v'), code: 'sim/ui.js toggleFlow' });
  add('panel.flow-long', 'Flow view: open on a 5,000 block program', { home: { pgm: 'PERF_LONG.H' }, act: key('v'), code: 'sim/flow.js' });

  /* ---- lessons and jobs ---- */
  add('learn.start', 'Start lesson 1', { home: {}, before: help('learn'), on: 'click', act: click('#help-body .lcard >> nth=0'), code: 'sim/ui.js startLesson, compile' });
  add('learn.next', 'Next lesson step (N)', { home: {}, before: async (e) => { await help('learn')(e); await e.page.click('#help-body .lcard >> nth=0'); }, act: key('n'), code: 'sim/ui.js coachStep, compile' });
  add('learn.job', 'Open job 1: the sheet and its drawing', { home: {}, before: help('jobs'), on: 'click', act: click('#help-body [data-job] >> nth=0'), code: 'sim/jobs/jobs-ui.js open, drawing' });

  /* ---- files ---- */
  const chooser = async (e, files) => { const [fc] = await Promise.all([e.page.waitForEvent('filechooser'), e.page.keyboard.press('Control+o')]); return fc.setFiles(files); };
  add('file.import', 'Import a program (HEXKEY24.H)', { home: { machine: '430' }, on: 'change', until: "/^HEXKEY24/.test(S.pgm)", act: (e) => chooser(e, join(SHOP, 'HEXKEY24.H')), after: inPage(() => { const S = __perf.ui.state; for (const n of Object.keys(S.pgms['430'])) if (/^HEXKEY24_/.test(n)) delete S.pgms['430'][n]; }), code: 'sim/ui.js importFiles' });
  add('file.import-long', 'Import a 5,000 block program', { home: {}, on: 'change', until: "/^LONG_IMP/.test(S.pgm)", act: (e) => chooser(e, { name: 'LONG_IMP.H', mimeType: 'text/plain', buffer: Buffer.from(PROGRAMS['PERF_LONG.H']) }), after: inPage(() => { const S = __perf.ui.state; __perf.home({}); for (const n of Object.keys(S.pgms['426'])) if (/^LONG_IMP/.test(n)) delete S.pgms['426'][n]; }), code: 'sim/ui.js importFiles, compile' });
  add('file.import-tools', 'Import a tool table', { home: { machine: '430' }, on: 'change', before: inPage(() => { const S = __perf.ui.state; S.tools['430'] = []; }), until: "(S.tools['430']||[]).length>3", act: (e) => chooser(e, join(SHOP, 'shop-tools.t')), code: 'sim/profile.js readFile, sim/ui.js mergeTools' });
  add('file.save', 'Save as .H (Ctrl+S)', { home: {}, key: 's', act: async (e) => { const d = e.page.waitForEvent('download'); await e.page.keyboard.press('Control+s'); await (await d).delete().catch(() => {}); }, code: 'sim/ui.js saveH, listing' });

  /* ---- the free plan: a tool change by hand ---- */
  add('hand.open', 'Free plan: the tool change by hand opens', { home: { mode: 'full', speed: 1 }, before: inPage(() => { TNC_TIER.set('free'); __perf.ui.state.inSpindle = null; }), act: key('Space'), until: "!document.getElementById('m-hand').hidden", code: 'sim/hand.js open' });

  /* ---- phone (390 x 844, touch) ---- */
  for (const [p, from] of [['pgm', 'gfx'], ['gfx', 'side'], ['side', 'gfx']]) add('phone.tab-' + p, 'Phone: workspace ' + p, { phone: true, home: {}, before: (e) => e.page.tap('#mt-' + from), on: 'click', act: (e) => e.page.tap('#mt-' + p), code: 'sim/ui.js showPane' });
  add('phone.swipe', 'Phone: swipe from Graphics to Status', { phone: true, home: {}, before: (e) => e.page.tap('#mt-gfx'), on: 'touchend', act: swipe(-1), code: 'sim/ui.js onSwipe, showPane' });
  add('phone.menu', 'Phone: MENU opens', { phone: true, home: {}, on: 'click', act: (e) => e.page.tap('#b-menu'), code: 'sim/ui.js openDrawer' });
  add('phone.menu-close', 'Phone: MENU closes', { phone: true, home: {}, before: (e) => e.page.tap('#b-menu'), on: 'click', act: (e) => e.page.tap('#hmore-x'), code: 'sim/ui.js closeDrawer' });
  add('phone.softkeys', 'Phone: next soft-key row', { phone: true, home: { mode: 'edit' }, before: (e) => e.page.tap('#mt-pgm'), on: 'click', act: (e) => e.page.tap('#sk-next'), code: 'sim/ui.js pageSK' });
  return L;
}
