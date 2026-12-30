/* The columns of the map: what is checked on a surface. Each check records its cell (R.pass / R.fail / R.skip); a cell nobody
   recorded shows as MISSING and fails the run. `on` says which surfaces and looks a check belongs to. */
import { axeSource, settle } from './env.mjs';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'];

/* What axe does not look at, and why. Nothing else is left out, and no rule is switched off. */
export const EXCLUDED = [
  { apps: ['app', 'play'], selector: 'iframe', reason: 'the simulator inside the frame is scanned as its own page (the sim.* rows); axe would report the same faults once per shell' },
];

const all = (page, rows, R, S, V, check) => R.rows(page, S, V, check, rows);

/* ---------- pixels: a blank page that reads photographs ---------- */
const photo = async (page, clip) => 'data:image/png;base64,' + (await page.screenshot({ clip, animations: 'allow', caret: 'initial' })).toString('base64');
const readInk = async ({ png, items }) => {
  const img = new Image(); img.src = png; await img.decode();
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const { lum } = window.__a11y;
  return items.map((it) => { const rs = []; const [r, gg, b, a] = it.col;
    for (const [x, y, w, h] of it.rects) { const W = Math.min(w, cv.width - x), H = Math.min(h, cv.height - y); if (W < 1 || H < 1) continue; const d = g.getImageData(x, y, W, H).data;
      for (let i = 0; i < d.length; i += 4) { const bg = lum([d[i], d[i + 1], d[i + 2]]), fg = lum([r * a + d[i] * (1 - a), gg * a + d[i + 1] * (1 - a), b * a + d[i + 2] * (1 - a)]); rs.push((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)); } }
    rs.sort((p, q) => p - q); return rs.length ? rs[Math.floor(rs.length * 0.02)] : null; });   // the worst 2 % of the pixels decide, not one stray pixel
};
/** two photographs of the same place, focused and not: how many of the pixels that changed stand out by 3:1, from what was there before or
    from what is around them (a ring drawn over the control's own light edge changes little there and is still seen against the page) */
const readRing = async ([a, b]) => {
  const px = async (png) => { const img = new Image(); img.src = png; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, cv.width, cv.height).data; };
  const [p, q] = [await px(a), await px(b)], { ratio } = window.__a11y, same = (i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) < 24;
  const tally = new Map(); for (let i = 0; i < p.length; i += 4) if (same(i)) { const k = q[i] + ',' + q[i + 1] + ',' + q[i + 2]; tally.set(k, (tally.get(k) ?? 0) + 1); }
  const around = ([...tally].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '0,0,0').split(',').map(Number); let strong = 0, any = 0, best = 1;
  for (let i = 0; i < p.length; i += 4) { if (same(i)) continue; any++; const on = [p[i], p[i + 1], p[i + 2]], r = Math.max(ratio(on, [q[i], q[i + 1], q[i + 2]]), ratio(on, around)); if (r > best) best = r; if (r >= 3) strong++; }
  return { strong, any, best };
};

/* ---------- the checks of a still page ---------- */
export async function axe(page, S, V, R) {
  await page.evaluate(axeSource);
  const skip = EXCLUDED.filter((x) => x.apps.includes(S.app)).map((x) => [x.selector]);
  const r = await page.evaluate(async ([TAGS, exclude]) => {
    const short = (l) => l.map((v) => ({ id: v.id, impact: v.impact, help: v.help, tags: v.tags, nodes: v.nodes.map((n) => { let e = null; try { e = document.querySelector(n.target[0]); } catch { /* a shadow tree */ } return { target: e ? window.__a11y.sel(e) : n.target.join(' '), css: n.target.join(' '), html: n.html.replace(/\s+/g, ' ').slice(0, 220), why: (n.failureSummary || '').replace(/^Fix [^\n]*\n/, '').replace(/\s+/g, ' ').slice(0, 260) }; }) }));
    const o = await window.axe.run({ include: [['html']], exclude }, { runOnly: { type: 'tag', values: TAGS }, rules: { 'label-content-name-mismatch': { enabled: true } }, resultTypes: ['violations', 'incomplete'], iframes: false });
    return { bad: short(o.violations), open: short(o.incomplete.filter((x) => x.id === 'color-contrast')), ran: o.passes.length + o.violations.length };
  }, [TAGS, skip]);
  const wcag = (t) => t.filter((x) => /^wcag\d{3,}$/.test(x)).map((x) => x.slice(4).replace(/^(\d)(\d)(\d+)$/, '$1.$2.$3')).join(', ') || 'best practice';
  await all(page, r.bad.flatMap((v) => v.nodes.map((n) => ({ rule: v.id, wcag: wcag(v.tags), impact: v.impact, target: n.target, html: n.html, msg: `${v.help}. ${n.why}` }))), R, S, V, 'axe');
  return r.open.flatMap((v) => v.nodes.map((n) => n.css));
}

/** text axe could not judge, text over the 3-D view, and greyed text that still answers: measured against the photographed background */
const OVER = { sim: '#ovl-l, #ovl-l *, #ovl-r, #ovl-r *, #dro *, .lgd *, #callouts *, .callouts *, .vlab, .ghost .gs, .sk .kh, [aria-disabled=true], [aria-disabled=true] *, .blk.cur *, .blk.err *, .blk.warn *, .alarm *',
  play: '.hud *, .npc *, .shop-cross', app: '[aria-disabled=true], .cm-line *', site: '[aria-disabled=true]' };
export async function contrast(page, S, V, R, lab, unsure = []) {
  await page.evaluate(() => { if (window.TNC_UI) TNC_UI.state.running = false; });   // a moving label would be measured in one place and photographed in another
  const items = await page.evaluate(([sels, more]) => { const l = []; for (const s of [...sels, more]) try { l.push(...document.querySelectorAll(s)); } catch { /* not a plain selector */ } return window.__a11y.sample(l); }, [unsure, OVER[S.app]]);
  // all text goes, not only the measured pieces: the position display writes itself anew many times a second
  const off = await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;transition:none!important}svg text,svg tspan{fill:transparent!important}' }).catch(() => null);
  const rows = [];
  if (items.length && off) {
    await settle(page, 60);
    const ratio = await lab.evaluate(readInk, { png: await photo(page), items });
    items.forEach((it, i) => { const need = it.large ? 3 : 4.5; if (ratio[i] == null) return;
      if (it.dead) { if (ratio[i] < 3) rows.push({ rule: 'faint-disabled', wcag: '1.4.3 (exempt when it cannot be used)', impact: 'minor', target: it.target, html: it.html, msg: `switched off, "${it.text}" has ${ratio[i].toFixed(2)}:1: hard to read what it would do` }); }
      else if (ratio[i] < need) rows.push({ rule: 'text-contrast', wcag: '1.4.3', impact: ratio[i] < 3 ? 'serious' : 'moderate', target: it.target, html: it.html, msg: `"${it.text}" has ${ratio[i].toFixed(2)}:1 against the pixels behind it (needs ${need}:1)` }); });
  }
  await off?.evaluate((s) => s.remove());
  rows.push(...(await page.evaluate(() => window.__a11y.nontext())));
  await all(page, rows, R, S, V, 'contrast');
}

export const states = async (page, S, V, R) => all(page, await page.evaluate(() => window.__a11y.states()), R, S, V, 'states');
export const names = async (page, S, V, R) => all(page, await page.evaluate(() => window.__a11y.names()), R, S, V, 'names');
export const structure = async (page, S, V, R) => all(page, await page.evaluate((p) => window.__a11y.structure(p), S.page), R, S, V, 'structure');
export const targets = async (page, S, V, R) => all(page, await page.evaluate((m) => window.__a11y.targets(m), V.view === 'phone' ? 44 : 24), R, S, V, 'targets');
export const spacing = async (page, S, V, R) => all(page, await page.evaluate(() => window.__a11y.spacing()), R, S, V, 'spacing');
export async function reflow(page, S, V, R) {
  await all(page, await page.evaluate(() => [...window.__a11y.reflow(), ...window.__a11y.cut()]), R, S, V, 'reflow');
}

/** the accessibility tree as the browser gives it to a screen reader: saved per surface, and read for what makes no sense */
export async function tree(page, S, V, R) {
  const y = await page.locator('html').ariaSnapshot(); R.save(`tree/${S.id.replace(/[^\w.-]+/g, '_')}-${V.browser}-${V.view}-${V.lang}.yaml`, y);
  const rows = [], bad = (rule, line, msg, impact = 'serious') => rows.push({ rule, wcag: '4.1.2', impact, target: 'accessibility tree', html: line.trim().slice(0, 160), msg: `${line.trim().slice(0, 80)} ${msg}`, key: line.trim().slice(0, 60) });
  for (const line of y.split('\n')) {
    if (/^\s*- (button|link|textbox|checkbox|radio|combobox|slider|tab|switch|spinbutton|searchbox|dialog|tablist|radiogroup|meter|img|region)( \[[^\]]*\])*:?$/.test(line)) bad('no-name', line, 'has a role but no name');
    if (/\b(undefined|NaN|\[object|null)\b/.test(line)) bad('broken-name', line, 'a name or text shows a program fault');
  }
  await all(page, rows, R, S, V, 'tree');
}

/* ---------- language ---------- */
const HTML_LANG = { sv: /^sv/, en: /^en/, sr: /^sr-Latn/ };
/** the same in every language: NC words, names, numbers, units, keys, programs */
const NEUTRAL = /^(?:[^\p{L}]*|(?:[A-Z]{1,5}\d*[.,:+\-/×]?\s*)+|.*\.(?:H|T|ZIP|json)\b.*|TNC.*|NC SW.*|Svenska|English|Srpski|AI|MAX|OVR|START|STOP|RESET|ENT|END|DEL|ESC|TEST|PLAN|Status|Program|Operator|GitHub|HEIDENHAIN|DR\. JOHANNES.*|[\d.,×x ]+\s*(?:mm|cm³|rpm|°|%|s|min|N|Nm|kW)?|5511|fil15|dmc125|.*@.*|https?:.*|Cold Steel|Workshop Night)$/u;
const ENGLISH = /\b(the|and|of|to|is|are|with|your|you|for|from|this|not|no|in|on|or|by|as|at|be|it|that|all|open|close|save|load|tool|list|block|blocks|name|back|abort|finish|cancel|store|table|file|files|program|programs|holder|length|radius|current|select|loading|question|menu|keys|machine|speed|feed|blank|view|wait|next|step|click|type|needs|used|own|new|old|step|entry|required|created|edited|bytes|project|show|hide|drop|anywhere|closes|stores|value)\b/i;
/** words that are spelled the same in that language: BLOCK and PROGRAM are Swedish too, PROGRAM is Serbian too */
const SAME = { sv: /^(?:PROGRAM ›|BLOCK (?:\d+|--)?)$/, sr: /^PROGRAM ›$/ };
/** English that comes from the program on the screen or from a standard, not from the simulator's own words */
const CONTENT = /^(; ?|BEGIN PGM|END PGM|BLK FORM|TOOL (CALL|DEF)|CYCL|LBL|CALL|L |C |CC |ISO \d+|N\d+ )/;
export async function language(page, S, V, R, store) {
  const lang = V.lang, t = await page.evaluate(() => ({ lang: document.documentElement.lang, texts: window.__a11y.texts() })), rows = [];
  if (!HTML_LANG[lang].test(t.lang)) rows.push({ rule: 'html-lang', wcag: '3.1.1', impact: 'serious', target: 'html', html: `<html lang="${t.lang}">`, msg: `the page is set to ${lang}, <html lang> says "${t.lang}"` });
  if (lang === 'en') store.en = new Set(t.texts.map((x) => x.s));
  else if (store.en) for (const x of t.texts) {
    if (x.lang || !store.en.has(x.s) || NEUTRAL.test(x.s) || SAME[lang].test(x.s) || CONTENT.test(x.s) || !ENGLISH.test(x.s)) continue;
    rows.push({ rule: 'english-left', wcag: '3.1.2', impact: 'moderate', target: x.t, html: x.h, msg: `still in English on the ${lang} page, and not marked lang="en" (${x.via}): "${x.s.slice(0, 90)}"`, key: 'english in ' + x.t.split(' ')[0] });   // one fault per place: its sentences are listed with it
  }
  await all(page, rows, R, S, V, 'language');
}

/* ---------- the keyboard: walk with Tab from a fresh page ---------- */
export async function keyboard(page, S, V, R, lab, seen, max = 260) {
  const rows = [], add = (f, rule, wcag, impact, msg, key) => rows.push({ rule, wcag, impact, msg, target: f?.target ?? 'document', html: f?.html ?? '', key });
  const wait = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // Safari does not stop at links with Tab unless the person asks for it in its settings: there, links are not expected
  const expected = (l) => V.browser === 'webkit' ? l.filter((x) => !x.html.startsWith('<a ')) : l;
  const list = expected(await page.evaluate(() => window.__a11y.tabAll())), modal = await page.evaluate(() => window.__a11y.dialog()?.getAttribute('aria-modal') === 'true');
  const stops = [], order = [], first = list[0];
  await page.keyboard.press('Shift');   // from here on the browser shows focus the way it does for a person with a keyboard
  if (!modal) {
    // a page: the first Tab after arriving belongs to the first control (the skip link where there is one)
    const f0 = await page.evaluate(() => window.__a11y.focused());
    if (!f0 && S.fresh) { await page.keyboard.press('Tab'); await wait(); const f = await page.evaluate(() => window.__a11y.focused());
      if (first && f && f.id !== first.id) add(f, 'first-tab', '2.4.3', 'serious', `the first Tab on the page goes to "${f.name}" and not to the first control "${first.target}"`); }
    if (first) await page.evaluate((id) => window.__a11y.tabbables().find((e) => window.__a11y.id(e) === id)?.focus(), first.id);
  }
  else { await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await wait(); }
  let same = 0, f = await page.evaluate(() => window.__a11y.focused());
  if (modal && !f?.inDialog) add(f, 'focus-not-moved', '2.4.3', 'serious', 'the dialog is open and the focus is not in it');
  const visited = new Set();
  for (let i = 0; i < max; i++) {
    if (f) {
      if (visited.has(f.id) && stops.at(-1)?.id !== f.id) break;                 // round again
      if (stops.at(-1)?.id === f.id) { if (++same >= 3 && !f.frame) { add(f, 'keyboard-trap', '2.1.2', 'critical', 'Tab does not leave this control'); break; } if (f.frame) break; }
      else { same = 0; stops.push(f); visited.add(f.id); }
      if (modal && !f.inDialog) { add(f, 'focus-escapes', '2.4.3', 'serious', 'Tab leaves the open dialog'); break; }
      if (f.offscreen) add(f, 'focus-off-screen', '2.4.7', 'serious', 'has the focus but is not on the screen');
      else if (f.hidden) add(f, 'focus-covered', '2.4.11', 'serious', `has the focus but lies wholly under ${f.hidden}`);
      const once = `${V.browser}|${V.view}|${V.env}|${V.skin}|${f.target}`;
      if (!f.offscreen && !f.hidden && !f.frame && f.ringed && !seen.has(once)) {
        seen.add(once);
        const pad = 5, { width, height } = page.viewportSize(), clip = { x: Math.max(0, f.rect.l - pad), y: Math.max(0, f.rect.t - pad) };
        clip.width = Math.min(width, f.rect.r + pad) - clip.x; clip.height = Math.min(height, f.rect.b + pad) - clip.y;
        if (clip.width > 2 && clip.height > 2) {
          const on = await photo(page, clip), pos = await page.evaluate(() => [scrollX, scrollY]);
          await page.evaluate(() => { window.__a11yFocus = document.activeElement; document.activeElement.blur(); }); await wait();
          const off = await photo(page, clip);
          await page.evaluate(([x, y]) => { const e = window.__a11yFocus; if (e?.isConnected) e.focus({ preventScroll: true }); scrollTo(x, y); }, pos); await wait();
          const d = await lab.evaluate(readRing, [on, off]), w = clip.width - 2 * pad, h = clip.height - 2 * pad,
            // a link that wraps has a ring round each piece of it: the box round all pieces is mostly other words, and its ring is not what a person expects to see
            need = f.lines.length > 1 ? f.lines.reduce((n, [w, h]) => n + Math.max(8, 4 * (w + h) - 16), 0) : Math.max(8, 4 * (w + h) - 16);
          if (d.any < 6) add(f, 'focus-invisible', '2.4.7', 'serious', 'nothing changes on the screen when it gets the focus', f.ring);
          else if (d.strong < need * 0.6) add(f, 'focus-weak', '2.4.13 / 1.4.11', 'moderate', `the focus mark is ${d.strong} px² at 3:1 or more, a 2 px ring here is ${Math.round(need)} px² (best ${d.best.toFixed(1)}:1)`, f.ring);   // the same style on the same kind of control is one fault
        }
      }
    } else if (stops.length) break;                                             // out of the page
    await page.keyboard.press('Tab'); await wait();
    f = await page.evaluate(() => window.__a11y.focused());
  }
  // everything in the Tab order was reached (a control that appeared or went away meanwhile does not count)
  const now = new Set((await page.evaluate(() => window.__a11y.tabAll())).map((x) => x.id));
  const missed = list.filter((x) => now.has(x.id) && !visited.has(x.id)), frame = stops.at(-1)?.frame;
  const never = missed.length > 6 ? [{ ...missed[0], rule: 'tab-goes-round' }] : missed;
  if (!frame && stops.length < max) for (const m of never) if (m.rule) add(m, m.rule, '2.1.1 / 2.1.2', 'serious', `Tab goes round ${stops.length} control${stops.length > 1 ? 's' : ''} (${stops.slice(0, 4).map((x) => x.name || x.target).join(', ')}) and never reaches the other ${missed.length}, from ${missed[0].target} on`); else add(m, 'not-reached', '2.1.1', 'serious', `in the page and focusable, but ${stops.length} presses of Tab never reach it`);
  // the order follows the eye: inside one region the next stop is not straight above, and not to the left on the same line
  for (let i = 1; i < stops.length; i++) { const a = stops[i - 1], b = stops[i]; if (a.region !== b.region || b.offscreen || a.offscreen || b.id === first?.id) continue;   // the first again: round the dialog
    const p = b.from, up = p && b.rect.b <= p.t + 2 && b.rect.l < p.r - 4, mid = p && Math.min(p.b, b.rect.b) - Math.max(p.t, b.rect.t) > 0.5 * Math.min(p.h, b.rect.h), left = mid && b.rect.r <= p.l + 2;
    if (up || left) order.push({ rule: 'focus-order', wcag: '2.4.3', impact: 'moderate', target: b.target, html: b.html, msg: `Tab goes from "${a.name || a.target}" ${up ? 'up' : 'left'} to "${b.name || b.target}": against the order on the screen` }); }
  await all(page, [...rows, ...order], R, S, V, 'keyboard');
  R.count('tab stops walked', stops.length);
}

/* ---------- a dialog, opened with the keyboard from its control ---------- */
export async function modal(page, S, V, R) {
  const rows = [], add = (target, rule, wcag, impact, msg) => rows.push({ rule, wcag, impact, msg, target, html: '' });
  const d = await page.evaluate(() => { const e = window.__a11y.dialog(); if (!e) return null; const f = document.activeElement;
    return { sel: window.__a11y.sel(e), name: window.__a11y.given(e).slice(0, 80), modal: e.getAttribute('aria-modal'), inside: e.contains(f), on: f ? window.__a11y.sel(f) : '' }; });
  if (!d) { await all(page, [{ rule: 'no-dialog', wcag: '4.1.2', impact: 'serious', target: S.id, html: '', msg: 'it opened, but nothing on the page has the role dialog' }], R, S, V, 'dialog'); return; }
  if (!d.name) add(d.sel, 'dialog-name', '4.1.2', 'serious', 'the dialog has no name');
  const beside = d.modal === 'false';   // a card beside the page (the first-run setup): it says so, is announced, and the page stays usable
  if (d.modal !== 'true' && !beside) add(d.sel, 'dialog-modal', '4.1.2', 'moderate', 'the dialog does not say it is modal');
  if (!d.inside && !beside) add(d.sel, 'focus-not-moved', '2.4.3', 'serious', `the dialog opened and the focus stayed on ${d.on || 'the page'}`);
  const n = (await page.evaluate(() => window.__a11y.tabAll())).length + 3;
  if (!beside) for (const k of ['Tab', 'Shift+Tab']) for (let i = 0; i < n; i++) { await page.keyboard.press(k); const f = await page.evaluate(() => window.__a11y.focused()); if (f && !f.inDialog) { add(f.target, 'focus-escapes', '2.4.3', 'serious', `${k} leaves the open dialog`); break; } }
  await page.keyboard.press('Escape'); await settle(page, 250);
  const left = await page.evaluate((s) => { const e = window.__a11y.dialog(); return e && window.__a11y.sel(e) === s; }, d.sel);
  if (left) add(d.sel, 'esc-does-not-close', '2.1.2', 'serious', 'Esc does not close the dialog');
  else if (S.opener) {
    // the control that opened it, or MENU when that control went away with the drawer
    const back = await page.evaluate(() => { const f = document.activeElement; return f && f !== document.body ? window.__a11y.sel(f) : ''; });
    const right = await page.locator(S.opener).first().evaluate((e) => e === document.activeElement || (!window.__a11y.vis(e) && document.activeElement?.id === 'b-menu'));
    if (!right) add(d.sel, 'focus-not-returned', '2.4.3', 'serious', `after Esc the focus is on ${back || 'nothing'} and not on ${S.opener}`);
  }
  await all(page, rows, R, S, V, 'dialog');
}

/* ---------- forced colours (Windows high contrast) ---------- */
export async function forced(page, S, V, R) {
  const rows = await page.evaluate(() => { const A = window.__a11y, out = A.states().map((r) => ({ ...r, rule: 'forced-state', msg: 'in Windows high contrast, ' + r.msg }));
    for (const e of document.querySelectorAll('input:not([type=hidden]):not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')) if (A.seen(e)) { const c = getComputedStyle(e); if (c.borderBottomStyle === 'none' || parseFloat(c.borderBottomWidth) === 0) out.push({ rule: 'forced-field', wcag: '1.4.11', impact: 'moderate', target: A.sel(e), html: A.snip(e), msg: 'in Windows high contrast the field has no edge' }); }
    for (const e of document.querySelectorAll('button svg,a svg')) { const b = e.closest('button,a'); if (!A.seen(e) || (b.innerText || '').trim()) continue; const c = getComputedStyle(e), col = c.stroke !== 'none' ? c.stroke : c.fill; if (A.ratio(A.rgba(col), A.bg(b)) < 3) out.push({ rule: 'forced-icon', wcag: '1.4.11', impact: 'serious', target: A.sel(b), html: A.snip(b), msg: 'in Windows high contrast the icon disappears' }); }
    return out; });
  await all(page, rows, R, S, V, 'forced');
}

/** the columns of the map, in order: [id, what it asks, where it applies] */
export const COLUMNS = [
  ['axe', 'axe-core: WCAG 2.2 A, AA and best practice'],
  ['names', 'every control has a name, a role and a state; tabs and radio groups are wired; nothing is for the mouse only'],
  ['tree', 'the accessibility tree a screen reader gets'],
  ['structure', 'headings and landmarks'],
  ['contrast', 'text over the 3-D view and what axe could not judge, by pixels; field edges, icons, placeholders'],
  ['states', 'chosen and not chosen differ by more than colour'],
  ['language', 'the lang attribute; no English left on a Swedish or Serbian page'],
  ['targets', '24 px targets, 44 px on the phone layout'],
  ['spacing', 'the reader\'s own text spacing cuts nothing'],
  ['reflow', '200 % and 400 % zoom, 320 px wide'],
  ['keyboard', 'Tab reaches everything, in order, visibly, without a trap'],
  ['dialog', 'named, modal, focus in, Tab stays, Esc closes, focus back'],
  ['forced', 'Windows high contrast'],
];
