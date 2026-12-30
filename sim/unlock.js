/* ==========================================================================
 * TNC 426 simulator  --  unlock.js
 * A personal code: the full (paid) simulator on this browser, wherever the simulator runs (the public /sim/ page, the
 * shop, the web app with a server, the desktop app, the offline single file).
 *
 * Honest note: a code checked in the browser on a static page is a courtesy lock, not security. The page is public; anyone
 * who reads this file can call TNC_TIER.set('paid'). It keeps the free tier honest for people who use the page as it is.
 *
 *   - the code is stored under localStorage "tnc.unlock.v1" and checked again on every load and on every change from
 *     another tab (the storage event); a stored code that no longer matches is forgotten
 *   - ?code=XXXX in the address puts the code in and is removed from the address bar; ?code=off forgets it
 *   - the check: SHA-256 of 'tnc-sim-unlock:' + the code upper-cased with everything that is not a letter or digit removed,
 *     against HASHES below (the codes themselves are not in any tracked file). Web Crypto when the browser has it, else a
 *     plain-script SHA-256 (seen 2026-12-21: a file:// page in Chromium has crypto.subtle and isSecureContext true;
 *     the fallback is for browsers that hide it, tests/ui/unlimited.mjs runs it with crypto.subtle removed).
 *   - test seam: a page may define window.TNC_UNLOCK_HASHES (an array of hex hashes) before this file loads; it replaces
 *     the list.
 *   - the line #unlock-line in Settings, General, Plan (#plan-slot): "I have a code" (a field + OK) while free; "Personal code on this browser ·
 *     Turn off" while a code is active; hidden when the account's plan is paid already.
 * Sets TNC_TIER's "code" source (tier.js); no other flag.
 * ========================================================================== */
(function (root) {
  'use strict';
  var KEY = 'tnc.unlock.v1', SALT = 'tnc-sim-unlock:';
  var TRACKED = [
    '0cdb7505e0a82306b6896cb0a7415af92265f455ac570f0fa2bdf5c75ca75ae3',
    'c3ebfd170dc4f232a93c4c33d03d9b8808530fb26839c0f504dbed22067e88ee'
  ];
  var HASHES = (root.TNC_UNLOCK_HASHES && root.TNC_UNLOCK_HASHES.length) ? root.TNC_UNLOCK_HASHES.map(String) : TRACKED;

  function normalize(code) { return String(code == null ? '' : code).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  /* plain-script SHA-256 of a string (UTF-8), hex */
  function sha256Fallback(str) {
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
      0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
      0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
      0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
      0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
      0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = unescape(encodeURIComponent(str)), n = bytes.length, i, j, t;
    var words = new Array(((n + 9 + 63) >> 6) << 4).fill(0);
    for (i = 0; i < n; i++) words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
    words[n >> 2] |= 0x80 << (24 - (n % 4) * 8);
    words[words.length - 1] = (n * 8) >>> 0;
    words[words.length - 2] = Math.floor(n / 0x20000000);
    var W = new Array(64), a, b, c, d, e, f, g, h, t2;
    function r(x, k) { return (x >>> k) | (x << (32 - k)); }
    for (i = 0; i < words.length; i += 16) {
      a = H[0]; b = H[1]; c = H[2]; d = H[3]; e = H[4]; f = H[5]; g = H[6]; h = H[7];
      for (j = 0; j < 64; j++) {
        if (j < 16) W[j] = words[i + j] | 0;
        else W[j] = (((r(W[j - 2], 17) ^ r(W[j - 2], 19) ^ (W[j - 2] >>> 10)) + W[j - 7]) | 0) +
          ((r(W[j - 15], 7) ^ r(W[j - 15], 18) ^ (W[j - 15] >>> 3)) + W[j - 16]) | 0;
        t = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[j] + W[j]) | 0;
        t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }

  function subtle() { try { return root.crypto && root.crypto.subtle && typeof TextEncoder !== 'undefined' ? root.crypto.subtle : null; } catch { return null; } }

  /* the hash of a code, hex; a Promise either way */
  function hash(code) {
    var s = SALT + normalize(code), cs = subtle();
    if (!cs) return Promise.resolve(sha256Fallback(s));
    return cs.digest('SHA-256', new TextEncoder().encode(s)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    }, function () { return sha256Fallback(s); });
  }
  function check(code) {
    if (!normalize(code)) return Promise.resolve(false);
    return hash(code).then(function (h) { return HASHES.indexOf(h) >= 0; });
  }

  var api = { KEY: KEY, HASHES: HASHES, TRACKED: TRACKED, normalize: normalize, sha256Fallback: sha256Fallback, hash: hash, check: check };
  root.TNC_UNLOCK = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;   // node: the functions only

  /* ---------------- the page ---------------- */
  var TIER = root.TNC_TIER;
  function store(v) { try { if (v == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* storage off: this load only */ } }
  function stored() { try { return localStorage.getItem(KEY) || ''; } catch { return mem; } }
  var mem = '';
  function T(k) { return root.TNC_I18N ? TNC_I18N.t(k) : k; }
  function announce(msg) {
    var el = document.getElementById('sr-live'); if (!el || !msg) return;
    el.textContent = ''; setTimeout(function () { el.textContent = msg; }, 60);
  }

  var active = false;                                       // a good code is in force on this page
  function use(good) { active = good; if (TIER) TIER.set(good ? 'paid' : 'free', { from: 'code' }); render(); return good; }
  /* apply what is stored now; resolves to true when a code is active */
  function apply() {
    var c = stored() || mem;
    return check(c).then(function (good) {
      if (c && !good) { store(null); mem = ''; }
      return use(good);
    });
  }
  /* type or link a code; resolves to true when it is a good one (a wrong one changes nothing) */
  function enter(code) {
    var c = normalize(code);
    return check(c).then(function (good) {
      if (!good) return false;
      mem = c; store(c);
      return use(true);
    });
  }
  function off() { mem = ''; store(null); use(false); }
  api.enter = enter; api.off = off; api.apply = apply; api.active = function () { return active; };

  /* ?code= in the address: take it, then take it out of the address bar */
  (function fromAddress() {
    var u; try { u = new URL(location.href); } catch { return; }
    if (!u.searchParams.has('code')) return;
    var v = u.searchParams.get('code') || '';
    if (v.toLowerCase() === 'off') store(null); else if (normalize(v)) { mem = normalize(v); store(mem); }
    u.searchParams.delete('code');
    try { history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash); } catch { /* file:// may refuse: the code is stored anyway */ }
  })();

  /* ---------------- the code entry: Settings > General > Plan ---------------- */
  var line, haveBtn, form, input, msg, onLine, offBtn;
  function el(tag, attrs, text) {
    var n = document.createElement(tag), k;
    for (k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  function build() {
    var slot = document.getElementById('plan-slot');
    if (!slot || document.getElementById('unlock-line')) return;
    var css = el('style');
    css.textContent = '#unlock-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}' +
      '#unlock-line form{display:flex;flex-wrap:wrap;align-items:center;gap:6px}' +
      '#unlock-line input{font:inherit;font-size:13px;min-height:32px;padding:0 8px;color:var(--gc-ink);background:transparent;' +
      'border:1px solid var(--gc-line-strong);border-radius:var(--gc-radius-btn);min-width:0;width:14em;max-width:100%}' +
      '#unlock-line .cbtn,#unlock-line input{min-height:44px}';
    document.head.appendChild(css);
    line = el('div', { 'class': 'tier-line', id: 'unlock-line' });
    haveBtn = el('button', { type: 'button', 'class': 'cbtn', id: 'unlock-have', 'aria-expanded': 'false', 'aria-controls': 'unlock-form', 'data-i18n': 'unlock.have' }, T('unlock.have'));
    form = el('form', { id: 'unlock-form', hidden: '' });
    var lab = el('label', { 'for': 'unlock-code', 'data-i18n': 'unlock.label' }, T('unlock.label'));
    input = el('input', { id: 'unlock-code', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
      'data-i18n-ph': 'unlock.ph', placeholder: T('unlock.ph') });
    var ok = el('button', { type: 'submit', 'class': 'cbtn pri', 'data-i18n': 'unlock.ok' }, T('unlock.ok'));
    form.append(lab, input, ok);
    msg = el('span', { id: 'unlock-msg' });
    /* a wrong code: the words, and the field says it is the one they are about */
    function wrong(on) { msg.textContent = on ? T('unlock.bad') : ''; if (on) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'unlock-msg'); } else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); } }
    input.addEventListener('input', function () { wrong(false); });
    onLine = el('span', { id: 'unlock-on', 'data-i18n': 'unlock.on' }, T('unlock.on'));
    offBtn = el('button', { type: 'button', 'class': 'cbtn', id: 'unlock-off', 'data-i18n': 'unlock.off' }, T('unlock.off'));
    line.append(haveBtn, form, msg, onLine, offBtn);
    slot.appendChild(line);

    function close(focus) { form.hidden = true; haveBtn.setAttribute('aria-expanded', 'false'); if (focus) haveBtn.focus(); }
    haveBtn.addEventListener('click', function () {
      var open = form.hidden; form.hidden = !open; haveBtn.setAttribute('aria-expanded', String(open)); wrong(false);
      if (open) { input.value = ''; input.focus(); }
    });
    /* the simulator's own keys do not reach a field (ui.js skips INPUT); Esc closes here and goes no further */
    form.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      enter(input.value).then(function (good) {
        if (good) { input.value = ''; close(false); wrong(false); offBtn.focus(); announce(T('unlock.done')); }
        else { wrong(true); announce(T('unlock.bad')); input.focus(); input.select(); }
      });
    });
    offBtn.addEventListener('click', function () { off(); haveBtn.focus(); announce(T('unlock.offdone')); });
    render();
  }
  function render() {
    if (!line) return;
    line.hidden = !active && !!TIER && TIER.source() === 'host';   // a paid account needs no code
    haveBtn.hidden = active; if (active) { form.hidden = true; haveBtn.setAttribute('aria-expanded', 'false'); msg.textContent = ''; }
    onLine.hidden = offBtn.hidden = !active;
  }

  function later(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else setTimeout(fn, 0); }
  later(build);
  if (TIER && TIER.on) TIER.on(render);
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { mem = ''; apply(); } });
  apply();
})(typeof window !== 'undefined' ? window : globalThis);
