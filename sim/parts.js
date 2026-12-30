/* ============================================================
   TNC_PARTS — the simulator's shared controls (docs/UI-STANDARD.md, rules 3, 4, 6 and 8). One of each, used everywhere:
     tiles()   pick one of a few: equal rectangles, the chosen one with a tick and a border, the same mark in every environment
     toggle()  on and off: one switch, its label inside it
     help()    an explanation behind a "?": hover and focus with a mouse or keyboard, tap on touch; ESC or a tap elsewhere closes it
     docHTML() a plain-text log (docs/HISTORY.txt, docs/FEATURES.txt) as flowing text, newest first
   and data-keys on <html>: there is a keyboard (a fine pointer that hovers, or a key was pressed outside a text field). Every key
   hint and key legend is shown only then (sim-shell.html, "key words").
   The text of a "?" sits in a hidden node next to its button (data-i18n keeps it in the interface language, aria-describedby
   gives it to a screen reader); the box on screen shows a copy of it.
   ============================================================ */
var TNC_PARTS = (function () {
  'use strict';
  function T(k) { return typeof TNC_I18N !== 'undefined' && TNC_I18N ? TNC_I18N.t(k) : k; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* opts: [[value, label, preview class?, second line?], ...]. o.attr: the data attribute of a choice (data-v), o.long: on a narrow
     screen one tile per row (labels that do not fit a third of 320 px) */
  function tiles(key, opts, cur, label, o) {
    o = o || {};
    var pic = opts.some(function (x) { return x[2]; }), long_ = o.long != null ? o.long : opts.length > 2 && opts.some(function (x) { return String(x[1]).length > 9 || x[3]; });
    var none = !opts.some(function (x) { return String(x[0]) === String(cur); });
    return '<div class="tiles' + (pic ? ' pic' : '') + (long_ ? ' long' : '') + '" role="radiogroup" aria-label="' + esc(label) + '" ' + (o.group || 'data-set="' + esc(key) + '"') + ' style="--n:' + (o.cols || opts.length) + '">' +
      opts.map(function (x, i) {
        var on = String(x[0]) === String(cur);
        return '<button type="button" class="tile" role="radio" aria-checked="' + on + '" tabindex="' + (on || (none && !i) ? 0 : -1) + '" ' + (o.attr || 'data-v') + '="' + esc(x[0]) + '">' +
          (x[2] ? '<span class="pv ' + x[2] + '" aria-hidden="true"><i></i><u></u></span>' : '') + '<span class="nm">' + esc(x[1]) + '</span>' + (x[3] ? '<span class="ex">' + esc(x[3]) + '</span>' : '') + '</button>';
      }).join('') + '</div>';
  }

  /* o.id, o.set (a boolean of settings.js), o.key (the shortcut, shown where there is a keyboard) */
  function toggle(label, on, o) {
    o = o || {};
    return '<button type="button" class="switch" role="switch" aria-checked="' + !!on + '"' + (o.id ? ' id="' + o.id + '"' : '') + (o.set ? ' data-switch="' + o.set + '"' : '') + '>' +
      '<span class="nm"' + (o.i18n ? ' data-i18n="' + o.i18n + '"' : '') + '>' + esc(label) + '</span>' + (o.key ? '<small class="kh" aria-hidden="true">' + esc(o.key) + '</small>' : '') + '<span class="knob" aria-hidden="true"></span></button>';
  }

  function setSwitch(b, on) { if (b) b.setAttribute('aria-checked', String(!!on)); }
  /* a settings row of one switch and its "?" */
  function switchRow(o) { return '<div class="srow sw">' + toggle(T(o.name), o.on, { id: o.id, set: o.set, i18n: o.name, key: o.key }) + help(o.name, o.help, o.extra) + '</div>'; }
  /* a settings row: the label with its "?", the control under it */
  function row(name, helpKey, control, o) {
    o = o || {};
    return '<div class="srow' + (o.cls ? ' ' + o.cls : '') + '"><div class="sh"><' + (o.for ? 'label for="' + o.for + '"' : 'span') + ' class="sl" data-i18n="' + esc(name) + '">' + esc(T(name)) + '</' + (o.for ? 'label' : 'span') + '>' + (helpKey ? help(name, helpKey, o.extra) : '') + '</div><div class="sc">' + control + '</div></div>';
  }

  /* ---------------- "?" ---------------- */
  var ICON = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.6 5.9a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.1.9-1.1 1.8M8 12.2v.3"/></svg>', seq = 0;
  function isFree() { return typeof TNC_TIER !== 'undefined' && !TNC_TIER.paid(); }
  /* name: what it explains (an i18n key); text: an i18n key, or a list of them (one paragraph each; "key!free": only while the plan is
     free); extra: ready text put after them */
  function help(name, text, extra) {
    var id = 'q-' + (++seq), ks = [].concat(text);
    return '<span class="qw"><button type="button" class="q" data-qn="' + esc(name) + '" aria-label="' + esc(T('q.name').replace('{n}', T(name))) + '" aria-expanded="false" aria-describedby="' + id + '">' + ICON + '</button><span class="qt" id="' + id + '" hidden>' +
      ks.map(function (k) { var f = /!free$/.test(k); k = k.replace(/!free$/, ''); return f ? '<span data-free="' + esc(k) + '">' + (isFree() ? esc(T(k)) : '') + '</span>' : '<span data-i18n="' + esc(k) + '">' + esc(T(k)) + '</span>'; }).join(' ') + (extra ? ' <span>' + esc(extra) + '</span>' : '') + '</span></span>';
  }
  /* the shell's places: <span data-help="key[ key…]" data-qn="name key"> */
  function fill(root) {
    [].forEach.call(root.querySelectorAll('[data-help]:empty'), function (n) { n.innerHTML = help(n.getAttribute('data-hn'), n.getAttribute('data-help').split(' ')); });
  }
  /* after a change of language or plan */
  function relabel() {
    [].forEach.call(document.querySelectorAll('.q[data-qn]'), function (b) { b.setAttribute('aria-label', T('q.name').replace('{n}', T(b.getAttribute('data-qn')))); });
    [].forEach.call(document.querySelectorAll('.qt [data-free]'), function (n) { n.textContent = isFree() ? T(n.getAttribute('data-free')) : ''; });
  }

  var pop = null, cur = null, pinned = false, wasOpen = false, timer = 0;
  function close() {
    clearTimeout(timer);
    if (cur) cur.setAttribute('aria-expanded', 'false');
    cur = null; pinned = false; if (pop) pop.hidden = true;
  }
  function open(b, pin) {
    clearTimeout(timer);
    if (cur !== b) { close(); cur = b; }
    pinned = pinned || !!pin;
    var src = document.getElementById(b.getAttribute('aria-describedby')); if (!src) return;
    pop.innerHTML = [].map.call(src.children, function (c) { return c.textContent.trim() ? '<p>' + esc(c.textContent) + '</p>' : ''; }).join('');
    b.setAttribute('aria-expanded', 'true'); pop.hidden = false; place();
  }
  function place() {
    var r = cur.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight, w = pop.offsetWidth, h = pop.offsetHeight, y = r.bottom + 6;
    if (y + h > H - 8) y = Math.max(8, r.top - h - 6);
    pop.style.left = Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; pop.style.top = y + 'px';
  }
  function later() { clearTimeout(timer); timer = setTimeout(function () { if (!pinned) close(); }, 180); }

  function start() {
    pop = document.createElement('div'); pop.className = 'qpop'; pop.id = 'qpop'; pop.hidden = true; pop.setAttribute('aria-hidden', 'true');   // for the eye: a screen reader has the same text as the button's description
    document.body.appendChild(pop);
    var q = function (e) { return e.target.closest ? e.target.closest('.q') : null; };
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      if (pop.contains(e.target)) { clearTimeout(timer); return; }
      var b = q(e); if (b) { if (b !== cur) open(b); else clearTimeout(timer); } else if (cur && !pinned && document.activeElement !== cur) later();
    });
    document.addEventListener('focusin', function (e) { var b = q(e); if (b) { if (b.matches(':focus-visible')) open(b); } else if (cur && !pop.contains(e.target)) close(); });
    document.addEventListener('focusout', function (e) { if (cur && e.target === cur && !pinned) later(); });
    document.addEventListener('pointerdown', function (e) { var b = q(e); wasOpen = !!b && b === cur && pinned; if (cur && !b && !pop.contains(e.target)) close(); }, true);
    document.addEventListener('click', function (e) {
      var b = q(e); if (!b) return;
      e.preventDefault();                                    // inside a <summary> or a <label> it does not work the thing around it
      if (e.detail ? wasOpen : b === cur && pinned) close(); else open(b, true);
      wasOpen = false;
    });
    /* ESC closes the "?" and nothing else: not the dialog it is in, and it is not NC STOP */
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
    window.addEventListener('scroll', function (e) { if (cur && !pop.contains(e.target)) { if (!cur.offsetParent) close(); else place(); } }, true);
    window.addEventListener('resize', close);
    fill(document); keys();
  }

  /* ---------------- is there a keyboard? ---------------- */
  function keys() {
    var h = document.documentElement, mq = null;
    var on = function () { h.setAttribute('data-keys', ''); };
    try { mq = window.matchMedia('(hover:hover) and (pointer:fine)'); if (mq.matches) on(); mq.addEventListener('change', function () { if (mq.matches) on(); }); } catch { on(); }
    window.addEventListener('keydown', function (e) {        // the letters of an on-screen keyboard go to a text field: they do not count
      if (e.isTrusted && !(e.target.matches && e.target.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable]'))) on();
    }, true);
  }

  /* ---------------- a plain-text log as flowing text ----------------
     HISTORY.txt: a section is a title line over a line of ---; the file runs oldest first, the screen newest first.
     FEATURES.txt: entries that start with a date (newest first), then headings in capitals that end with a colon. */
  function blocks(lines) {
    var out = '', para = [], items = null, item = null;
    var text = function (a) { return esc(a.join(' ').replace(/\s+/g, ' ').trim()); };
    var endItem = function () { if (item) { items.push(text(item)); item = null; } };
    var endList = function () { endItem(); if (items) { out += '<ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; items = null; } };
    var endPara = function () { if (para.length) { out += '<p>' + text(para) + '</p>'; para = []; } };
    lines.forEach(function (l) {
      var m = /^(\s*)[-*]\s+(.*)$/.exec(l), ind = /^\s*/.exec(l)[0].length;
      if (!l.trim()) { endPara(); endItem(); return; }
      if (/^[-=]{4,}\s*$/.test(l)) return;
      if (m) { endPara(); endItem(); if (!items) items = []; item = [m[2]]; return; }
      if (item && ind > 0) { item.push(l); return; }
      if (/^[A-Z0-9][^a-z]{3,}.*:\s*$/.test(l)) { endPara(); endList(); out += '<h4>' + esc(l.trim().replace(/:$/, '')) + '</h4>'; return; }
      if (/^\s+\S.*?(:|\s)\s{2,}\S/.test(l)) { endPara(); endItem(); if (!items) items = []; item = [l]; return; }     // "  Name:      value": a row of its own
      endList(); para.push(l);
    });
    endPara(); endList();
    return out;
  }
  function docHTML(src) {
    var L = String(src || '').replace(/\r/g, '').split('\n'), secs = [], i, m, dated = [], rest = [], tail = [], intro = [], at = null;
    while (L.length && !L[L.length - 1].trim()) L.pop();
    if (/^\(c\)/i.test(L[L.length - 1] || '')) tail = [L.pop()];
    var title = L[0] || '', p = 1; if (/^=+\s*$/.test(L[1] || '')) p = 2;
    if (L.some(function (l, n) { return n > 1 && /^-{8,}\s*$/.test(l) && /^\S/.test(L[n - 1]); })) {        // sections under a ruled title
      for (i = p; i < L.length; i++) {
        if (/^-{8,}\s*$/.test(L[i + 1] || '') && /^\S/.test(L[i])) { at = { t: L[i], b: [] }; secs.push(at); i++; continue; }
        (at ? at.b : intro).push(L[i]);
      }
      secs.reverse();
      return '<h3 class="dt">' + esc(title) + '</h3>' + blocks(intro) + secs.map(function (s) { return '<section><h3>' + esc(s.t.replace(/\s{2,}/g, ' · ')) + '</h3>' + blocks(s.b) + '</section>'; }).join('') + blocks(tail);
    }
    for (i = p; i < L.length; i++) {
      m = /^(\d{4}-\d\d-\d\d):\s*(.*)$/.exec(L[i]);
      if (m) { dated.push({ d: m[1], b: [m[2]] }); rest = dated[dated.length - 1].b; continue; }
      if (dated.length && rest !== secs && /^[A-Z][^a-z]{6,}/.test(L[i]) && !L[i - 1].trim()) { rest = secs; }   // the dated entries are over
      if (!dated.length) tail.unshift(L[i]); else rest.push(L[i]);
    }
    dated = dated.map(function (x, n) { x.n = n; return x; }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : a.n - b.n; });
    return '<h3 class="dt">' + esc(title) + '</h3>' + blocks(tail) + dated.map(function (x) { return '<section><h3>' + x.d + '</h3>' + blocks(x.b) + '</section>'; }).join('') + '<section>' + blocks(secs) + '</section>';
  }

  if (typeof document !== 'undefined') start();
  /* the close button of a dialog: the word and its key, or an X on touch (sim-shell.html). A dialog a module builds uses the same */
  function closeButton(id) { return '<button class="x" type="button" data-close><svg class="ic xi" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg><span id="' + id + '"></span> <small aria-hidden="true">ESC</small></button>'; }

  /* the tabs of a dialog that share one panel: which is chosen, and the panel is named after it */
  function tabs(list, panel, chosen) {
    [].forEach.call(list.children, function (b) {
      var on = b.getAttribute('data-tab') === chosen;
      if (!b.id) b.id = list.id + '-' + b.getAttribute('data-tab');
      b.setAttribute('aria-selected', on); b.setAttribute('aria-controls', panel.id);
      if (on) panel.setAttribute('aria-labelledby', b.id);
    });
  }

  return { closeButton: closeButton, tabs: tabs, tiles: tiles, toggle: toggle, help: help, fill: fill, relabel: relabel, setSwitch: setSwitch, switchRow: switchRow, row: row, close: close, docHTML: docHTML, esc: esc, get open() { return cur; } };
})();
if (typeof module !== 'undefined') module.exports = TNC_PARTS;
