/* Runs inside the page (context.addInitScript, so it is there before the page's own code): window.__a11y.
   Measures, never changes: every probe returns plain rows {rule, wcag, impact, target, html, msg} for checks.mjs to record. */
(() => {
  if (window.__a11y) return;
  const A = { live: [] };
  window.__a11y = A;

  /* ---------- what an element is called, and whether a person can see it ---------- */
  const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[role=button],[role=link],[role=tab],[role=radio],[role=checkbox],[role=switch],[role=slider],[role=option],[role=menuitem],[contenteditable=true]';
  const STATES = '[aria-pressed],[aria-checked],[aria-selected],[aria-current]';
  A.INTERACTIVE = INTERACTIVE;
  A.vis = (e) => {
    if (!e?.isConnected || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('[inert]')) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1.5 && r.height > 1.5;
  };
  /** visible, and not the 1 px "for screen readers only" kind */
  A.seen = (e) => A.vis(e) && !/^rect\(0/.test(getComputedStyle(e).clip) && !e.closest('.sr-only');
  const KEYS = ['data-a', 'data-m', 'data-s', 'data-tab', 'data-go', 'data-pane', 'data-set', 'data-v', 'data-k', 'data-tt', 'data-act', 'data-pgm', 'data-i', 'data-cy', 'data-n', 'data-t', 'data-del', 'name'];
  const part = (e) => {
    if (e.id) return '#' + CSS.escape(e.id);
    const k = KEYS.find((x) => e.hasAttribute(x));
    const c = typeof e.className === 'string' && e.className.trim().split(/\s+/).find((x) => !/^(on|cur|sel|now|active|here|next)$/.test(x));
    return e.tagName.toLowerCase() + (c ? '.' + CSS.escape(c) : '') + (k ? `[${k}="${e.getAttribute(k).replace(/["\\]/g, '\\$&')}"]` : '');
  };
  /** a selector a person can read: from the nearest id down; ">> nth=n" when it is not unique */
  A.sel = (e) => {
    if (e?.nodeType !== 1) return 'document';
    if (e === document.documentElement) return 'html';
    if (e === document.body) return 'body';
    const parts = [part(e)];
    for (let p = e.parentElement; p && p !== document.body && !parts[0].startsWith('#') && parts.length < 4; p = p.parentElement) if (p.id || parts.length < 3) parts.unshift(part(p));
    const s = parts.join(' ');
    try { const all = [...document.querySelectorAll(s)]; return all.length > 1 ? `${s} >> nth=${all.indexOf(e)}` : s; } catch { return s; }
  };
  A.snip = (e) => (e.outerHTML || '').replace(/\s+/g, ' ').slice(0, 220);
  const row = (e, rule, wcag, impact, msg, key) => ({ rule, wcag, impact, msg, target: A.sel(e), html: A.snip(e), key });   // key: what counts as the same fault, when it is not the element
  const labelled = (e) => (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((i) => document.getElementById(i)?.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
  /** the name of a box (dialog, tab list, group, panel): only what was given to it, its content is not its name */
  A.given = (e) => labelled(e) || (e.getAttribute('aria-label') || e.getAttribute('title') || '').trim();
  A.name = (e) => {
    const by = labelled(e);
    const own = [...e.childNodes].map(function txt(n) { return n.nodeType === 3 ? n.data : n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true' && n.checkVisibility() ? (n.getAttribute('aria-label') ?? n.getAttribute('alt') ?? [...n.childNodes].map(txt).join('')) : ''; }).join('');
    return (by || e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => l.textContent).join(' ') || e.getAttribute('alt') || own || e.getAttribute('title') || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
  };
  A.tabbables = (root = document) => [...root.querySelectorAll(INTERACTIVE + ',iframe,audio[controls],video[controls]')].filter((e) => e.tabIndex >= 0 && !e.disabled && A.vis(e) && !(e.closest('details:not([open])') && !e.matches('summary')));
  A.dialog = () => [...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog[open]')].filter((e) => A.vis(e)).pop() || null;

  /* ---------- colour ---------- */
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const g = cv.getContext('2d', { willReadFrequently: true });
  A.rgba = (css) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  A.lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  A.ratio = (a, b) => { const [x, y] = [A.lum(a), A.lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  /** the colour really behind an element: every translucent layer composed down to the page */
  A.bg = (e) => { const stack = []; for (let n = e; n; n = n.parentElement) { const c = A.rgba(getComputedStyle(n).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 0.99) break; } let out = [255, 255, 255, 1]; while (stack.length) out = over(stack.pop(), out); return out; };

  /* ---------- names, roles, states ---------- */
  A.names = () => {
    const out = [], root = A.dialog() || document;
    const topmost = (e) => getComputedStyle(e).cursor === 'pointer' && (!e.parentElement || getComputedStyle(e.parentElement).cursor !== 'pointer');
    for (const e of root.querySelectorAll('*')) {
      if (!A.seen(e) || e.closest('svg') && e.tagName !== 'svg') continue;
      const react = Object.keys(e).find((k) => k.startsWith('__reactProps$'));
      const clicks = topmost(e) || (react && e[react]?.onClick && !e.matches('div'));
      if (clicks && !e.closest(INTERACTIVE + ',label') && !e.querySelector(INTERACTIVE)) out.push(row(e, 'mouse-only', '2.1.1', 'serious', 'can be clicked with a mouse but is not a control: no role, not in the Tab order'));
    }
    for (const e of root.querySelectorAll(INTERACTIVE)) {
      if (!A.vis(e)) continue;
      const looksOn = e.matches('button,[role=button]') && (/(^|\s)(on|active|sel)(\s|$)/.test(e.className) || e.dataset.on === '1');
      if (looksOn && !e.matches(STATES + ',[aria-expanded]')) out.push(row(e, 'state-not-exposed', '4.1.2', 'serious', 'looks switched on, but has no aria-pressed / aria-checked / aria-selected / aria-current'));
    }
    for (const l of root.querySelectorAll('[role=tablist]')) {
      const tabs = [...l.querySelectorAll('[role=tab]')].filter((t) => A.vis(t)); if (!tabs.length) continue;
      if (!A.given(l)) out.push(row(l, 'tablist-name', '4.1.2', 'moderate', 'the tab list has no name'));
      if (tabs.filter((t) => t.getAttribute('aria-selected') === 'true').length !== 1) out.push(row(l, 'tab-selected', '4.1.2', 'serious', 'not exactly one selected tab'));
      if (tabs.filter((t) => t.tabIndex >= 0).length !== 1) out.push(row(l, 'tab-roving', '4.1.2', 'moderate', `${tabs.filter((t) => t.tabIndex >= 0).length} tabs in the Tab order instead of one`));
      const rows = new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top / 8))).size, vertical = l.getAttribute('aria-orientation') === 'vertical';
      if (tabs.length > 2 && (vertical ? rows === 1 : rows === tabs.length)) out.push(row(l, 'tab-orientation', '4.1.2', 'moderate', vertical ? 'the tabs lie side by side but are said to be vertical: only Up and Down move between them' : 'the tabs lie one below the other but only Left and Right move between them'));
      for (const t of tabs) { const c = t.getAttribute('aria-controls'); if (!c || !document.getElementById(c)) out.push(row(t, 'tab-controls', '1.3.1', 'minor', c ? 'aria-controls names an element that does not exist' : 'the tab does not say which panel it opens (aria-controls)', A.sel(l))); }
      const on = tabs.find((t) => t.getAttribute('aria-selected') === 'true'), panel = on && (document.getElementById(on.getAttribute('aria-controls') || '') || (l.closest('[role=dialog]') || document).querySelector('[role=tabpanel]:not([hidden])'));
      if (on && !panel) out.push(row(l, 'tab-panel', '1.3.1', 'moderate', 'the tabs have no tabpanel'));
      else if (on && panel.getAttribute('aria-labelledby') !== on.id && A.given(panel) !== A.name(on)) out.push(row(panel, 'tabpanel-name', '1.3.1', 'minor', `the panel is named "${A.given(panel).slice(0, 40)}", not after its tab "${A.name(on)}"`));
    }
    for (const r of root.querySelectorAll('[role=radiogroup]')) {
      const rs = [...r.querySelectorAll('[role=radio]')].filter((x) => A.vis(x)); if (!rs.length) continue;
      if (!A.given(r)) out.push(row(r, 'radiogroup-name', '1.3.1', 'serious', 'the radio group has no name'));
      if (rs.filter((x) => x.getAttribute('aria-checked') === 'true').length > 1) out.push(row(r, 'radio-checked', '4.1.2', 'serious', 'more than one radio is checked'));
      if (rs.filter((x) => x.tabIndex >= 0).length !== 1) out.push(row(r, 'radio-roving', '4.1.2', 'moderate', `${rs.filter((x) => x.tabIndex >= 0).length} radios in the Tab order instead of one`));
    }
    for (const e of root.querySelectorAll('[aria-expanded][aria-controls]')) if (A.vis(e) && e.getAttribute('aria-expanded') === 'true' && !document.getElementById(e.getAttribute('aria-controls'))) out.push(row(e, 'expanded-target', '4.1.2', 'moderate', 'says it is expanded, but what it controls is not in the page'));
    for (const e of root.querySelectorAll('button,a[href],[role=tab],[role=radio]')) if (A.vis(e) && A.name(e) && !/[\p{L}\p{N}]/u.test(A.name(e))) out.push(row(e, 'symbol-name', '4.1.2', 'moderate', `the name is only a sign: "${A.name(e)}"`));
    return out;
  };

  /* ---------- a chosen control looks chosen without colour (or with 3:1 between the two states) ---------- */
  A.states = () => {
    const out = [], ATTR = ['aria-pressed', 'aria-checked', 'aria-selected'];
    const look = (e) => { const c = getComputedStyle(e), b = getComputedStyle(e, '::before'), a = getComputedStyle(e, '::after');
      return { c: A.rgba(c.color), bg: A.bg(e), bd: A.rgba(c.borderBottomColor), shape: [c.fontWeight, c.textDecorationLine, c.borderTopWidth, c.borderBottomWidth, c.borderBottomStyle, c.outlineStyle, e.matches('[role=switch]') && e.querySelector('i') ? getComputedStyle(e.querySelector('i'), '::before').left : '', /* the knob of a switch: its place is its shape */ c.boxShadow.replace(/(rgba?|color|oklab|lab)\([^)]*\)/g, '').trim(), b.content, a.content].join('|') }; };
    for (const at of ATTR) for (const on of document.querySelectorAll(`[${at}="true"]`)) {
      if (!A.vis(on)) continue;
      const box = on.closest('[role=tablist],[role=radiogroup],[role=group],fieldset,.tp-row,.seg') || on.parentElement;
      const off = [...box.querySelectorAll(`[${at}="false"]`)].find((x) => A.vis(x) && x.className === on.className) || [...box.querySelectorAll(`[${at}="false"]`)].find((x) => A.vis(x));
      if (!off) continue;
      const p = look(on), q = look(off);
      if (p.shape !== q.shape || A.ratio(p.c, q.c) >= 3 || A.ratio(p.bg, q.bg) >= 3 || A.ratio(p.bd, q.bd) >= 3) continue;
      out.push(row(on, 'state-by-colour', '1.4.1', 'serious', `chosen and not chosen differ only in colour, ${Math.max(A.ratio(p.c, q.c), A.ratio(p.bg, q.bg), A.ratio(p.bd, q.bd)).toFixed(2)}:1 at most`));
    }
    return out;
  };

  /* ---------- the edges of fields, icons, placeholders ---------- */
  A.nontext = () => {
    const out = [], root = A.dialog() || document;
    for (const e of root.querySelectorAll('input:not([type=hidden]):not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')) {
      if (!A.seen(e) || e.disabled || e.offsetHeight > 300) continue;   // an editor fills its pane: the pane's edge is its edge
      const c = getComputedStyle(e), around = A.bg(e.parentElement), wrap = e.parentElement;
      const edge = Math.max(parseFloat(c.borderBottomWidth) >= 1 && c.borderBottomStyle !== 'none' ? A.ratio(A.rgba(c.borderBottomColor), around) : 1, A.ratio(A.bg(e), around), A.ratio(A.bg(wrap), wrap.parentElement ? A.bg(wrap.parentElement) : around));
      if (edge < 3) out.push(row(e, 'field-edge', '1.4.11', 'moderate', `the edge of the field has ${edge.toFixed(2)}:1 against what is around it (needs 3:1)`, 'edge ' + edge.toFixed(1)));
      if (e.placeholder && !e.value) { const r = A.ratio(over(A.rgba(getComputedStyle(e, '::placeholder').color), A.bg(e)), A.bg(e)); if (r < 4.5) out.push(row(e, 'placeholder-contrast', '1.4.3', 'moderate', `the placeholder text has ${r.toFixed(2)}:1 (needs 4.5:1)`, 'placeholder ' + r.toFixed(1))); }
    }
    for (const s of root.querySelectorAll('button svg, a[href] svg')) {
      const b = s.closest('button,a'); if (!A.seen(s) || b.disabled || (b.innerText || '').trim()) continue;
      const c = getComputedStyle(s), col = c.stroke !== 'none' ? c.stroke : c.fill, r = A.ratio(A.rgba(col), A.bg(b));
      if (r < 3) out.push(row(b, 'icon-contrast', '1.4.11', 'serious', `the icon has ${r.toFixed(2)}:1 (needs 3:1)`));
    }
    return out;
  };

  /* ---------- target size: 24 px with the spacing exception (WCAG 2.5.8), 44 px on the phone layout ---------- */
  A.targets = (min) => {
    const out = [], root = A.dialog() || document;
    const list = [...root.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=tab],[role=radio]')].filter((e) => A.seen(e) && !e.disabled)
      .map((e) => { const l = e.matches('input[type=checkbox],input[type=radio]') && e.closest('label'); return { e, r: (l || e).getBoundingClientRect() }; });
    const inline = (e) => e.matches('a') && getComputedStyle(e).display === 'inline' && (e.parentElement.textContent || '').trim().length > e.textContent.trim().length + 8;
    for (const t of list) {
      const w = Math.round(t.r.width * 10) / 10, h = Math.round(t.r.height * 10) / 10;
      if ((w >= (t.e.matches('a') ? 24 : min) && h >= min) || inline(t.e)) continue;   // a link is as wide as its word
      if (min === 24) {
        const cx = t.r.left + t.r.width / 2, cy = t.r.top + t.r.height / 2;
        const near = list.some((o) => { if (o === t || o.e.contains(t.e) || t.e.contains(o.e)) return false;
          const small = o.r.width < 24 || o.r.height < 24, dx = small ? Math.abs(o.r.left + o.r.width / 2 - cx) : Math.max(o.r.left - cx, cx - o.r.right, 0), dy = small ? Math.abs(o.r.top + o.r.height / 2 - cy) : Math.max(o.r.top - cy, cy - o.r.bottom, 0);
          return Math.hypot(dx, dy) < (small ? 24 : 12); });
        if (!near) continue;
      }
      out.push(row(t.e, min === 24 ? 'target-24' : 'target-44', min === 24 ? '2.5.8' : '2.5.5 (house rule on phones)', min === 24 ? 'serious' : 'moderate', `${w} x ${h} px, needs ${min} x ${min}`));
    }
    return out;
  };

  /* ---------- headings, landmarks, the skip link ---------- */
  A.structure = (page) => {
    const out = [], dlg = A.dialog(), modal = dlg?.getAttribute('aria-modal') === 'true';
    const hs = [...(modal ? dlg : document).querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter((h) => h.checkVisibility({ visibilityProperty: true }) && !h.closest('[inert],[aria-hidden=true]')).map((h) => ({ h, n: +(h.getAttribute('aria-level') || h.tagName[1]) }));
    if (page && !modal) {
      const ones = hs.filter((x) => x.n === 1);
      if (ones.length !== 1) out.push({ ...row(ones[1]?.h || document.body, 'one-h1', '1.3.1', 'moderate', `${ones.length} level-one headings on the page`) });
      if (![...document.querySelectorAll('main,[role=main]')].some((m) => A.vis(m))) out.push(row(document.body, 'no-main', '1.3.1', 'moderate', 'no main landmark'));
    }
    if (modal && !hs.length) out.push(row(dlg, 'dialog-heading', '2.4.6', 'minor', 'the dialog has no heading: its title is plain text, so heading navigation finds nothing in it'));
    if (hs.length && !modal) hs.reduce((a, b) => { if (b.n > a.n + 1) out.push(row(b.h, 'heading-skip', '1.3.1', 'minor', `heading level ${b.n} "${b.h.textContent.trim().slice(0, 30)}" comes after level ${a.n}`)); return b; });
    return out;
  };

  /* ---------- text spacing and reflow ---------- */
  const cut = () => {
    const out = new Map();
    for (const e of (A.dialog() || document).querySelectorAll('button,a,label,p,span,h1,h2,h3,h4,dt,dd,td,th,li,legend,summary,b')) {
      if (!A.seen(e) || !e.textContent.trim() || e.closest('.crt pre,.callouts')) continue;
      const c = getComputedStyle(e), hx = c.overflowX !== 'visible' && c.overflowX !== 'auto' && c.overflowX !== 'scroll', hy = c.overflowY !== 'visible' && c.overflowY !== 'auto' && c.overflowY !== 'scroll';
      const dx = hx ? e.scrollWidth - e.clientWidth : 0, dy = hy ? e.scrollHeight - e.clientHeight : 0;
      if (dx > 2 || dy > 3) out.set(e, `${dx > 2 ? dx + ' px of its width' : dy + ' px of its height'} cut off: "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`);
    }
    return out;
  };
  A.cut = () => [...cut()].map(([e, m]) => row(e, 'text-cut', '1.4.10', 'moderate', m));
  A.spacing = async () => {
    const before = cut(), s = document.createElement('style'), wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    s.textContent = '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
    document.head.appendChild(s);
    await new Promise((r) => setTimeout(r, 250));
    const out = [...cut()].filter(([e]) => !before.has(e)).map(([e, m]) => row(e, 'text-spacing', '1.4.12', 'serious', 'with the reader\'s own text spacing, ' + m));
    const w2 = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    if (w2 > 1 && wide <= 1) out.push(row(document.body, 'text-spacing-page', '1.4.12', 'serious', `with the reader's own text spacing the page gets ${w2} px too wide`));
    s.remove();
    return out;
  };
  /** needs two-dimensional layout: a table, a drawing, the 3-D view, and the program listing (one NC block is one line on the control) */
  const TWO_D = 'table,.tblw,svg,canvas,pre,.crt,.gfx,textarea,.cm-scroller,.editor,.flowhost';
  A.reflow = () => {
    const out = [], de = document.documentElement, dlg = A.dialog(), extra = de.scrollWidth - de.clientWidth;
    if (extra > 1) {
      const wide = [...document.querySelectorAll('body *')].filter((e) => A.vis(e) && e.getBoundingClientRect().right > de.clientWidth + 1 && !e.closest(TWO_D)).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
      out.push(row(wide || document.body, 'page-too-wide', '1.4.10', 'serious', `at ${innerWidth} x ${innerHeight} CSS px the page is ${extra} px too wide`));
    }
    for (const e of (dlg || document).querySelectorAll('*')) {
      if (!A.vis(e) || e.closest(TWO_D) || e.matches('input,select,[role=tablist]')) continue;
      const c = getComputedStyle(e);
      if (/auto|scroll/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 2) { const t = [...e.querySelectorAll('*')].find((x) => x.scrollWidth > e.clientWidth + 2 || x.getBoundingClientRect().right > e.getBoundingClientRect().right + 2); if (!t?.closest(TWO_D)) out.push(row(e, 'sideways-scroll', '1.4.10', 'moderate', `scrolls sideways at ${innerWidth} px (${e.scrollWidth - e.clientWidth} px hidden)`)); }
    }
    for (const e of (dlg || document).querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')) {
      if (!A.seen(e) || e.closest('.skip,.skip-link,.gc-skip,' + TWO_D) || e.matches('.skip,.skip-link')) continue;
      const r = e.getBoundingClientRect(); let l = r.left, t = r.right, hid = null;
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX === 'hidden' || c.overflowX === 'clip') { const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.min(t, q.right); if (t - l < 4) { hid = p; break; } } if (/auto|scroll/.test(c.overflowX)) break; }
      if (hid) out.push(row(e, 'control-lost', '1.4.10', 'serious', `cannot be seen or scrolled to at ${innerWidth} px`));
    }
    // the labels of the 3-D view belong to it: not on top of the keys (the mouse goes through a label, so ask with the mouse switched on)
    const dock = document.querySelector('#dock');
    if (dock && A.vis(dock) && !dlg) for (const e of document.querySelectorAll('.tnc-callouts div,.vlab')) { if (!A.seen(e) || !e.textContent.trim()) continue; const r = e.getBoundingClientRect(), d = dock.getBoundingClientRect(), y = Math.max(r.top, d.top) + 3; if (r.bottom < d.top + 6 || r.top > d.bottom) continue;
      e.style.pointerEvents = 'auto'; const t = document.elementFromPoint(r.left + r.width / 2, y); e.style.pointerEvents = ''; if (t === e || e.contains(t)) out.push(row(e, 'labels-over-keys', '1.4.10 / 2.4.11', 'serious', `the label "${e.textContent.trim().slice(0, 40)}" of the 3-D view lies on top of the soft keys`)); }
    const bars = [...document.querySelectorAll('body *')].filter((e) => /fixed|sticky/.test(getComputedStyle(e).position) && A.vis(e) && !e.closest('[role=dialog],.modal,.setup,.toast,.pp-scrim') && !e.parentElement.closest('[data-a11y-bar]') && (e.setAttribute('data-a11y-bar', ''), true));
    let used = 0; for (const b of bars) { const r = b.getBoundingClientRect(); if (r.width > innerWidth * 0.6 && r.height < innerHeight) used += Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); }
    for (const b of bars) b.removeAttribute('data-a11y-bar');
    if (!dlg && used > innerHeight * 0.6) out.push(row(bars.sort((a, b) => b.offsetHeight - a.offsetHeight)[0], 'bars-fill-screen', '1.4.10', 'serious', `at ${innerWidth} x ${innerHeight} CSS px the fixed bars take ${Math.round(used)} of ${innerHeight} px: ${Math.round(innerHeight - used)} px are left for the content`));
    if (dlg) for (const x of dlg.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')) { if (!A.seen(x)) continue; x.scrollIntoView({ block: 'nearest' }); const r = x.getBoundingClientRect(); if (r.bottom < 4 || r.top > innerHeight - 4) out.push(row(x, 'dialog-off-screen', '1.4.10', 'serious', `at ${innerWidth} x ${innerHeight} CSS px this part of the dialog cannot be scrolled into view`)); }
    return out;
  };

  /* ---------- what is written on the screen (to compare languages) ---------- */
  A.texts = () => {
    const out = [], root = A.dialog() || document.body, mark = (e) => { const l = e.closest('[lang]'); return l && l !== document.documentElement ? l.getAttribute('lang') : ''; };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement, s = n.data.replace(/\s+/g, ' ').trim(); if (s && !e.closest('script,style,textarea,code') && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert]')) out.push({ s, t: A.sel(e), h: A.snip(e), lang: mark(e), via: 'text' }); }
    for (const e of root.querySelectorAll('[aria-label],[title],[placeholder],[data-tip],[alt]')) if (e.checkVisibility() && !e.closest('[inert]')) for (const a of ['aria-label', 'title', 'placeholder', 'data-tip', 'alt']) { const s = (e.getAttribute(a) || '').replace(/\s+/g, ' ').trim(); if (s) out.push({ s, t: A.sel(e), h: A.snip(e), lang: mark(e), via: a }); }
    return out;
  };

  /* ---------- text to photograph: over the 3-D view, and what axe could not decide ---------- */
  A.sample = (list) => {
    const floats = [...document.querySelectorAll('#tip,#toast')].filter((x) => A.seen(x)).map((x) => { const r = x.getBoundingClientRect(); return { e: x, r: { left: r.left - 24, top: r.top - 24, right: r.right + 24, bottom: r.bottom + 32 } }; });   // drawn on top with a shadow round them, and the mouse goes through them
    const out = [], done = new Set(), dlg = A.dialog(), modal = dlg?.getAttribute('aria-modal') === 'true' && dlg;
    for (const e of list) {
      if (!A.vis(e) || done.has(e) || (modal && !modal.contains(e))) continue; done.add(e);   // what lies under an open dialog is dimmed on purpose
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()); if (!own.length) continue;
      const c = getComputedStyle(e), px = parseFloat(c.fontSize), bold = (parseInt(c.fontWeight, 10) || 400) >= 700, svg = e instanceof SVGElement;
      let alpha = 1; for (let p = e; p; p = p.parentElement) alpha *= parseFloat(getComputedStyle(p).opacity);
      const col = A.rgba(svg ? c.fill : c.color); if (!col[3]) continue; col[3] *= alpha;   // drawn as an outline or a picture: tests/e2e/landing-contrast.mjs measures those
      // only what is really shown: the part inside every scrolling or cutting box around it
      const box = [0, 0, innerWidth, innerHeight]; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible' && !(p instanceof SVGElement)) { const q = p.getBoundingClientRect(); box[0] = Math.max(box[0], q.left); box[1] = Math.max(box[1], q.top); box[2] = Math.min(box[2], q.right); box[3] = Math.min(box[3], q.bottom); }
      const rects = own.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; })
        .map((r) => { const left = Math.max(r.left, box[0]), top = Math.max(r.top, box[1]), right = Math.min(r.right, box[2]), bottom = Math.min(r.bottom, box[3]); return { left, top, width: right - left, height: bottom - top, whole: bottom - top >= r.height - 1 }; })
        .filter((r) => r.whole && r.width > 2 && r.height > 2 && [2, r.width / 2, r.width - 2].every((dx) => [2, r.height / 2, r.height - 2].every((dy) => { const t = document.elementFromPoint(r.left + dx, r.top + dy); return t && (t === e || e.contains(t) || (c.pointerEvents === 'none' && (t.contains(e) || t.matches('canvas')))); })))   // nothing lies over it
        .filter((r) => !floats.some((f) => !f.e.contains(e) && r.left < f.r.right && r.left + r.width > f.r.left && r.top < f.r.bottom && r.top + r.height > f.r.top))
        // a row of the listing on its way under the bar below it lies in the bar's shadow: it is read one row further up
        .filter((r) => !e.closest('.blk,.mrow') || e.closest('.crt,.mgt').contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height + 44)))
        // the outer rows of a line hold no ink, and at the edge of a scrolling box they already show what is beside the box: the letters are measured, not the edge
        .map((r) => { const e = r.height > 12 ? 2 : 0; return [Math.floor(r.left), Math.ceil(r.top) + e, Math.ceil(r.width), Math.floor(r.height) - 2 * e]; });
      if (!rects.length) continue;
      out.push({ target: A.sel(e), html: A.snip(e), text: e.textContent.trim().slice(0, 40), col, rects, large: px >= 24 || (px >= 18.66 && bold), dead: !!e.closest(':disabled,[aria-disabled=true]') });
    }
    return out;
  };

  /* ---------- the focused element, for the Tab walk ---------- */
  let fid = 0;
  A.id = (e) => (e.__a11yId ??= ++fid);
  A.tabAll = () => { const d = A.dialog(), root = d?.getAttribute('aria-modal') === 'true' ? d : document; return A.tabbables(root).map((e) => ({ id: A.id(e), target: A.sel(e), html: A.snip(e) })); };
  A.focused = () => {
    const e = document.activeElement; if (!e || e === document.body || e === document.documentElement) return null;
    const r = e.getBoundingClientRect(), l = Math.max(r.left, 0), t = Math.max(r.top, 0), b = Math.min(r.bottom, innerHeight), rt = Math.min(r.right, innerWidth);
    let cover = null, hit = 0, n = 0;
    if (rt - l > 1 && b - t > 1) for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.15, 0.5, 0.85]) { n++; const x = document.elementFromPoint(l + (rt - l) * fx, t + (b - t) * fy); if (x && !e.contains(x) && !x.contains(e) && !x.closest('label')?.contains(e)) { hit++; cover = x; } }
    const was = A.prev?.isConnected ? A.prev.getBoundingClientRect() : null; A.prev = e;   // where the stop before is now: Tab may have scrolled
    const region = e.closest('[role=dialog],header,footer,aside,nav,section,form,main') || document.body;
    return { id: A.id(e), target: A.sel(e), html: A.snip(e), name: A.name(e).slice(0, 60), frame: e.tagName === 'IFRAME', rect: { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }, lines: [...e.getClientRects()].map((q) => [q.width, q.height]), from: was && { l: was.left, t: was.top, r: was.right, b: was.bottom, h: was.height }, offscreen: rt - l <= 1 || b - t <= 1, hidden: n > 0 && hit === n ? A.sel(cover) : '',
      ring: [e.tagName, String(e.className).split(' ')[0], getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineOffset, getComputedStyle(e).boxShadow === 'none' ? '' : 'shadow'].join(' '), region: A.id(region), inDialog: !!e.closest('[role=dialog],[role=alertdialog],dialog'), ringed: e.matches(':focus-visible') };
  };

  /* ---------- live regions: what a screen reader is told, and when ---------- */
  const LIVE = '[aria-live]:not([aria-live=off]),[role=status],[role=alert],[role=log]', last = new WeakMap();
  const said = (r) => { if (!r.isConnected || !r.checkVisibility()) { last.set(r, ''); return; } const s = r.innerText?.replace(/\s+/g, ' ').trim() ?? ''; if (s === (last.get(r) ?? '')) return; last.set(r, s);
    if (s) A.live.push({ at: Math.round(performance.now()), region: A.sel(r), how: r.getAttribute('role') === 'alert' || r.getAttribute('aria-live') === 'assertive' ? 'assertive' : 'polite', text: s.slice(0, 200) }); };
  const watch = () => { for (const r of document.querySelectorAll(LIVE)) last.set(r, r.checkVisibility() ? r.innerText?.replace(/\s+/g, ' ').trim() ?? '' : '');
    new MutationObserver((ms) => { const set = new Set(); for (const m of ms) { const e = m.target.nodeType === 1 ? m.target : m.target.parentElement, r = e?.closest(LIVE); if (r) set.add(r); m.addedNodes?.forEach((n) => { if (n.nodeType === 1) { if (n.matches(LIVE)) set.add(n); for (const x of n.querySelectorAll(LIVE)) set.add(x); } }); } set.forEach(said); })
      .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
