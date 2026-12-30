/* Injected into every page before its own scripts (browser.mjs, addInitScript): window.__perf.
 *
 * What a number means. An operation is timed from the input event's own timestamp (the moment Chrome received the key or
 * the click) to the end of the frame that shows the last change it caused:
 *   first     end of the main thread's work on the first frame after the input
 *   settled   end of the last frame that still changed something (the page's text, the stock mesh, the camera, the canvas
 *             size, the machine position); this is the item's number
 *   handler   the event handler alone
 *   work      the main thread's time in the handler and in the frames up to `settled`, without the waiting between them
 *   shown     Chrome's own Event Timing figure, input to pixels on the screen, in steps of 8 ms (the GPU's share is in it)
 * A frame ends when its rendering steps are done: a message posted from the first animation callback runs after them. */
(() => {
  if (window.__perf) return;
  const now = () => performance.now();
  const P = { spans: null, shown: [], ui: null, stock: null, marks: {} };
  window.__perf = P;

  /* ---------- frames ---------- */
  const raf = window.requestAnimationFrame.bind(window), port = new MessageChannel(), queue = [], waiters = [];
  let stamp = -1, frame = null, op = null;
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (t !== stamp) { stamp = t; frame = { at: t, start: now(), js: 0, ran: 0, end: 0 }; queue.push(frame); port.port2.postMessage(0); }
    const s = now(), f = frame;
    try { cb(t); } finally { f.ran = now(); f.js += f.ran - s; }
  });
  port.port1.onmessage = () => {
    const f = queue.shift(); if (!f) return;
    if (f.handler) { if (!f.op.first) f.op.handler = now(); return; }
    f.end = now();
    if (P.spans) P.spans.push(f);
    if (op) step(f);
    for (const w of waiters.splice(0)) w(f);
  };
  P.frame = () => new Promise((ok) => { waiters.push(ok); requestAnimationFrame(() => {}); });

  /* ---------- what counts as a change ---------- */
  /* text that moves on its own: clocks, the toast, the screen-reader line, the labels that follow the tool, and the list and
     count of saved programs, written again by the save 300 ms after a change */
  const OWN = '#runkv,#ovl-l,#ovl-r,#dro,#toast,#sr-live,#tip,#b-prof,#prof-saved,#up-box,#tab-progs,#proj-t,.tnc-callouts,.vlab,#zcard,#hdr-stat';
  const own = (n) => { const e = n.nodeType === 1 ? n : n.parentElement; return !!(e && e.closest && e.closest(OWN)); };
  let dirty = '', dirtyAt = 0;
  const nameOf = (n) => { const e = n.nodeType === 1 ? n : n.parentElement; return e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.classList && e.classList[0] ? '.' + e.classList[0] : '') : 'page'; };
  const watch = new MutationObserver((l) => { const r = l.find((x) => !own(x.target)); if (r) { dirtyAt = now(); dirty ||= nameOf(r.target) + (r.attributeName ? ' ' + r.attributeName : ''); } });
  function scene() {
    const u = P.ui; if (!u) return '';
    const c = u.camera.position, k = u.renderer.domElement, s = u.state, g = P.stock && P.stock.geometry;
    return [g ? g.uuid + g.attributes.position.version : '', c.x.toFixed(1), c.y.toFixed(1), c.z.toFixed(1), k.width, k.height, s.t, s.cursor,
      u.scene.background && u.scene.background.getHex ? u.scene.background.getHex() : ''].join();
  }

  /* ---------- one operation: arm(event type), the driver sends the input, then `await __perf.result` ---------- */
  P.arm = (type, o) => {
    o = o || {};
    const quiet = o.quiet || 160, until = o.until ? new Function('S', 'return (' + o.until + ')') : null;
    let done, sig = '', still = 0;
    P.result = new Promise((ok) => { done = ok; });
    const m = { t0: 0, handler: 0, first: 0, settled: 0, work: 0, workAt: 0, frames: 0 };
    dirty = '';
    watch.disconnect(); watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const take = (e) => {
      if (o.key && e.key !== o.key) return;
      removeEventListener(type, take, true);
      requestAnimationFrame(function on() { if (op === m) requestAnimationFrame(on); });   // a page that draws only on a change gives no frames of its own to count
      sig = scene(); m.t0 = e.timeStamp; m.in = now();
      op = m; m.o = o; queue.push({ handler: true, op: m }); port.port2.postMessage(0);
    };
    addEventListener(type, take, true);
    P.cancel = () => { removeEventListener(type, take, true); op = null; watch.disconnect(); };
    const begun = (f) => { m.first = f.end; if (!m.handler || m.handler > f.start) m.handler = f.start; m.work += m.handler - m.in; };
    m.step = (f) => {
      if (f.start < m.in) return;
      /* changed after this frame's own work was done (a file that was read, a timer): only the next frame shows it */
      if (dirty && dirtyAt > f.ran) { m.frames++; m.work += f.end - f.start; still = 0; if (!m.first) begun(f); return; }
      const s = scene(), ready = !until || until(P.ui && P.ui.state), changed = dirty !== '' || s !== sig;
      const what = dirty || (s !== sig ? 'the 3-D view' : ''); dirty = ''; sig = s; m.frames++; m.work += f.end - f.start;
      if (!m.first) begun(f);
      if (changed || !m.settled || (until && !m.was && ready)) { m.settled = f.end; m.workAt = m.work; still = 0; if (changed) m.last = what; }
      else still++;
      m.was = ready;
      if (o.first ? ready : ready && still >= (f.end - f.start > 100 ? 1 : 3) && f.end - m.settled > quiet) {   // slow frames (software WebGL): one still frame is enough
        op = null; watch.disconnect();
        later(() => { const e = P.shown.find((x) => Math.abs(x.t - m.t0) < 1);
          done({ from: m.t0, to: m.settled, ms: m.settled - m.t0, first: m.first - m.t0, handler: m.handler - m.in, work: m.workAt, shown: e ? e.d : null, last: m.last || '', frames: m.frames }); }, 0);
      }
    };
  };
  function step(f) { op.step(f); }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { P.shown.push({ t: e.startTime, d: e.duration, n: e.name }); if (P.shown.length > 40) P.shown.shift(); } }).observe({ type: 'event', durationThreshold: 16, buffered: true }); } catch {}
  /* the simulator saves the profile 300 ms after a change (and hides its toast later still). While a start state is made
     (home, before) its timers run at once, so that work is over before the clock starts and is never counted in the next operation. */
  const later = window.setTimeout.bind(window); let hurry = false;
  window.setTimeout = (fn, ms, ...a) => later(fn, hurry ? Math.min(ms || 0, 1) : ms, ...a);
  P.idle = async (ms) => { await new Promise((r) => later(r, ms || 30)); for (let i = 0; i < 3; i++) await P.frame(); hurry = false; };

  /* ---------- the load ---------- */
  const mark = (k) => { if (P.marks[k] == null) P.marks[k] = now(); };
  P.longtasks = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.longtasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  Object.defineProperty(window, 'TNC_ENGINE', { configurable: true, set(v) {
    Object.defineProperty(window, 'TNC_ENGINE', { value: v, writable: true, configurable: true });
    const load = v.load; mark('script');
    v.load = (b) => load(b).then((r) => { mark('engine'); return r; }); } });
  addEventListener('keydown', (e) => { if (P.keyAt == null && P.wantKey) { const s = e.timeStamp; P.frame().then((f) => { if (P.keyAt == null && document.body.dataset.mode === P.wantKey && document.querySelector('#plist .blk')) { P.keyAt = f.end; P.keySent = s; } }); } }, true);

  /* ---------- the simulator's plug-in bus: first in line, before the simulator's own plug-ins ---------- */
  window.TNC_UI_PLUGINS = [(ui) => {
    P.ui = ui; mark('ui');
    ui.on('scene', (e) => { P.stock = e.gStock; mark('program'); e.gStock.onBeforeRender = () => { P.pictured = true; }; });
    ui.on('ready', () => { mark('ready'); const look = () => P.frame().then((f) => { if (P.pictured) P.marks.frame = f.end; else look(); }); look(); });   // the first frame with the part in it
  }];

  /* ---------- the start state of an operation; none of this is timed ---------- */
  const $ = (id) => document.getElementById(id), click = (s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; };
  P.programs = {};
  P.home = (o) => {
    hurry = true;
    o = Object.assign({ machine: '426', pgm: 'NAMEPLATE.H', mode: 'test', speed: 4, at: 0, cursor: 0, env: 'cold-steel', holder: 'show', lang: 'en', quality: 'high', insp: false, menu: false }, o);
    const U = P.ui, S = U.state;
    U.modal(null);
    if (window.TNC_TIER && !TNC_TIER.paid()) TNC_TIER.set('paid');
    if ($('hmore').classList.contains('open')) click('#hmore-x');
    for (let i = 0; i < 6; i++) {
      if (S.wiz) click('.sk[data-a=wcancel]'); else if (S.editing) click('.sk[data-a=edesc]');
      else if (S.raw) $('raw').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      else if (S.mgt) click('#b-mgt'); else if (S.tt) click('#b-tools'); else if (S.pick) click('.sk[data-a=pickend]'); else break;
    }
    if (S.lesson) click('#coach-x');
    if ($('jobbar') && !$('jobbar').hidden) click('#jbb-x');
    if (S.flowView) click('#b-view');
    U.exec('stop');
    TNC_SETTINGS.set({ env: o.env, holder: o.holder, lang: o.lang, quality: o.quality, vice: 'auto', skip: false });
    [['fx', 'b-fx', true], ['fxCool', 'b-cool', true], ['fxFire', 'b-fire', false], ['labels', 'b-labels', true]].forEach(([k, id, v]) => { if (o[k] != null) v = o[k]; if (!!S[k] !== v) $(id).click(); });
    if (S.focusView === o.insp) click('#b-insp');
    if (o.tab && S.sideTab !== o.tab) click('#stabs [data-tab=' + o.tab + ']');
    U.setMachine(o.machine);
    const text = P.programs[o.pgm] || S.orig[o.machine][o.pgm];
    if (text == null) throw new Error('no program ' + o.pgm);
    if (o.reopen || S.pgm !== o.pgm || S.text !== text) U.open(o.pgm, text);
    if (S.view !== '3D' || S.cam) U.cameraPreset('orbit');
    click('.mode[data-m=' + o.mode + ']');
    if (S.speed !== o.speed) click('#spd [data-s="' + o.speed + '"]');
    U.exec('reset');
    $('fxmenu').open = !!o.menu;
    if (o.cursor) {
      const i = Math.min(o.cursor, S.res.blocks.length - 1), row = () => $('plist').querySelector('[data-i="' + i + '"]'), c = $('crt');
      if (!row()) { c.scrollTop = c.scrollHeight * i / S.res.blocks.length; c.dispatchEvent(new Event('scroll')); }   // a long listing has rows only in sight
      row().click();
    }
    if (o.at) { const s = $('scrub'); s.value = Math.round(o.at * 1000); s.dispatchEvent(new Event('input', { bubbles: true })); }
    if (o.click) [].concat(o.click).forEach((s) => { if (!click(s)) throw new Error('nothing to click: ' + s); });
    if (document.activeElement && document.activeElement !== document.body && !S.editing && !S.wiz) document.activeElement.blur();
    scrollTo(0, 0);
  };
})();
