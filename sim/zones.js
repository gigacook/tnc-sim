/* ==========================================================================
 * TNC 426 simulator  --  zones.js
 * Cutting forces while the tool cuts (P3 part 4e/f): the three zones FINE, NEVER FINE and UNKNOWN on a speed x feed
 * map lit live, load bars for force, power and torque against their limits, and a stall or a snapped tool that stops the
 * machine with one plain line and the number. Every number comes from the engine (tnc-core force.rs: zone(), the mean
 * chip thickness, the Kienzle model and its sourced table). The limits are not invented: the simulator holds no spindle
 * power, torque, tool breaking load or tool maker's window, so each is unknown until the user types it (kept in this
 * browser under tnc.zones.v1).
 *
 * The cut is measured on the 3-axis height field: for the current feed move, points just ahead of the cutter's leading
 * edge across its width show where material still stands, giving the width ae, the depth ap and whether the cutter
 * meets the material from one side (end milling) or around its centre (face milling).
 *
 * A plugin on the ui.js bus (TNC_UI_PLUGINS). Deleting this file and its MODULES line in build.py removes the card's
 * life and nothing else. Exposes TNC_ZONES (last answer, for tests and the next steps).
 * ========================================================================== */
var TNC_ZONES = (function () {
  'use strict';
  var LS = 'tnc.zones.v1';
  var api = { last: null, measure: null, limits: null };
  if (typeof window === 'undefined') return api;

  function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch (e) {} }
  /* Tool limits used to be stored under the bare T number, the same for every machine. Each such entry is carried over
     to that T number on every machine (where it applied until now), never over an entry already stored the new way,
     and the old key goes. A second run finds no bare key and changes nothing. True when something was moved. */
  function migrate(d, machines) {
    var moved = false;
    Object.keys(d.tool).forEach(function (k) {
      if (k.indexOf('|') >= 0) return;
      machines.forEach(function (m) { if (d.tool[m + '|' + k] == null) d.tool[m + '|' + k] = JSON.parse(JSON.stringify(d.tool[k])); });
      delete d.tool[k]; moved = true;
    });
    return moved;
  }
  api.migrate = migrate;
  var X = function (m, v) { return window.TNC_I18N ? TNC_I18N.x(m, v) : m.replace(/\{(\w+)\}/g, function (a, k) { return v && v[k] != null ? v[k] : a; }); };
  var T = function (k, f) { return window.TNC_I18N ? TNC_I18N.t(k, f) : f; };
  function comma() { try { return !!(window.TNC_SETTINGS && TNC_SETTINGS.decimalComma()); } catch (e) { return false; } }
  function num(x, d) {
    if (x == null || !isFinite(x)) return '--';
    if (d == null) d = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : Math.abs(x) >= 1 ? 2 : 3;
    var s = (+x).toFixed(d); return comma() ? s.replace('.', ',') : s;
  }
  function range(lo, hi, d) { return Math.abs(hi - lo) <= 1e-9 * Math.max(1, Math.abs(hi)) ? num(lo, d) : num(lo, d) + '–' + num(hi, d); }
  function css(name) { try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'gray'; } catch (e) { return 'gray'; } }
  function parse(v) { var x = parseFloat(String(v || '').replace(',', '.')); return isFinite(x) && x > 0 ? x : null; }

  /* ---- patterns: the zone is a word and a pattern, colour only adds to it ---- */
  function fillZone(g, zone, x, y, w, h) {
    var c = zone === 'fine' ? css('--gc-success') : zone === 'never' ? css('--gc-danger') : css('--gc-muted');
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.globalAlpha = zone === 'unknown' ? 0.10 : 0.22; g.fillStyle = c; g.fillRect(x, y, w, h);
    g.globalAlpha = zone === 'unknown' ? 0.55 : 0.75; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 1;
    var i, j;
    if (zone === 'never') { g.beginPath(); for (i = -h; i < w + h; i += 6) { g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); } g.stroke(); }
    else if (zone === 'unknown') { for (i = Math.floor(x / 6) * 6 + 3; i < x + w; i += 6) for (j = Math.floor(y / 6) * 6 + 3; j < y + h; j += 6) g.fillRect(i - 0.75, j - 0.75, 1.5, 1.5); }
    else { g.beginPath(); for (j = Math.floor(y / 8) * 8 + 4; j < y + h; j += 8) { g.moveTo(x, j); g.lineTo(x + w, j); } g.stroke(); }
    g.restore();
  }

  window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || [];
  window.TNC_UI_PLUGINS.push(function (ui) {
    var $ = function (id) { return document.getElementById(id); };
    var card = $('zcard'); if (!card) return;
    var cv = $('z-map'), tag = $('z-tag'), why = $('z-why'), bars = $('z-bars');
    var data = load(); data.spindle = data.spindle || {}; data.tool = data.tool || {};
    if (migrate(data, ui.machines ? ui.machines() : ['426', '430'])) save(data);
    var cur = null, map = null, mapKey = '', acc = 0, lastWhy = '', lastTool = null;

    function E() { return window.TNC_ENGINE && TNC_ENGINE.ready && TNC_ENGINE.ready() ? TNC_ENGINE : null; }
    function material() { return (window.TNC_MATERIALS && TNC_MATERIALS.current && TNC_MATERIALS.current.id) || 'aluminium'; }
    function toolOf(t) { let l = ui.tools.get(); for (let i = 0; i < l.length; i++) if (l[i].t === t) return l[i]; return null; }
    function machine() { return ui.state.machine || '426'; }
    /* a tool's limits belong to its place in a machine's tool table: the machine and the T number. That is what the
       table itself keys a tool by (ui.js mergeTools), and it stays the same when the tool's name, L or R is edited. */
    function toolKey(t) { return machine() + '|' + t; }
    function limits(t) {
      var sp = data.spindle[machine()] || {}, tl = data.tool[toolKey(t)] || {};
      return { limits: { power: sp.power || null, torque: sp.torque || null, force: tl.force || null },
        window: { vc: tl.vc || null, fz: tl.fz || null } };
    }
    api.limits = function (o) {           /* tests and the proof script: the same as typing into the card */
      if (o && o.spindle) data.spindle[machine()] = o.spindle;
      if (o && o.tool) data.tool[toolKey(o.tool.t)] = o.tool;
      save(data); fillInputs(); mapKey = ''; return data;
    };

    /* ---- measure the cut at the machine's position ---- */
    function measure() {
      var S = ui.state, s = S.seg, p = S.pos;
      if (!s || !p || s.kind !== 'feed' || !s.spindle || s.probe) return null;
      var ovr = S.ovr == null ? 100 : S.ovr;
      if (!(ovr > 0)) return null;            // feed held: no cut, the last cut stays on the card
      var tl = toolOf(s.tool), R = s.toolR, out = { t: s.tool, name: tl ? String(tl.name || '') : '', d: 2 * R, n: Math.abs(s.spindle), vf: s.f * ovr / 100 };
      if (!ui.hasHeightField()) { out.why = 'field'; return out; }
      var dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy);
      if (l <= Math.abs(s.b.z - s.a.z) || l < 1e-6) { out.why = 'plunge'; return out; }
      dx /= l; dy /= l;
      var K = 16, ahead = Math.max(0.3, R * 0.08), lo = null, hi = null, ap = 0, k, sOff, a, z;
      for (k = 0; k <= K; k++) {
        sOff = -R + 2 * R * k / K; a = Math.sqrt(Math.max(0, R * R - sOff * sOff)) + ahead;
        z = ui.surfaceAt(p.x - dy * sOff + dx * a, p.y + dx * sOff + dy * a);
        if (z > p.z + 0.02) { if (lo == null) lo = k; hi = k; ap = Math.max(ap, z - p.z); }
      }
      if (lo == null) return null;    // air: nothing to cut
      out.ae = Math.min(2 * R, (hi - lo + 1) * 2 * R / K); out.ap = ap;
      out.engage = (lo === 0 || hi === K) ? 'side' : 'centred';
      return out;
    }
    api.measure = measure;

    function ask(m, over) {
      var L = limits(m.t), q = { material: material(), tool: m.name, d: m.d, n: m.n, ae: m.ae, ap: m.ap, engage: m.engage, limits: L.limits, window: L.window };
      if (over && over.fz != null) q.fz = over.fz; else q.vf = m.vf;
      if (over && over.n != null) q.n = over.n;
      var r; try { r = E().FORCE.zone(q); } catch (e) { return null; }
      /* coolant (coolant.js, P3 part 6c): its sourced rule folds into the zone; NEVER FINE wins, an uncovered choice turns FINE unknown */
      try { if (r && window.TNC_COOLANT && TNC_COOLANT.fold) r = TNC_COOLANT.fold(r, m); } catch (e) {}
      return r;
    }

    /* ---- the plain words ---- */
    var WHAT = {
      force: 'the breaking load of this tool', power: 'the spindle power', torque: 'the spindle torque',
      fz: "the tool maker's cutting data", vc: "the tool maker's cutting data"
    };
    function settle(r, m) {
      if (m && m.why === 'plunge') return [X('a sideways cut (the milling model does not cover plunging)')];
      if (m && m.why === 'field') return [X('a height field to measure the cut on (this machine profile keeps its own material model)')];
      var need = [], c, i, w;
      for (i = 0; r && i < r.checks.length; i++) {
        c = r.checks[i]; if (c.state !== 'unknown') continue;
        if (c.what === 'cut') w = /ball mill/.test(c.why) ? 'a chip-thickness formula for ball mills' : /not an end mill/.test(c.why) ? 'a force model for this kind of tool'
          : /not in the force table/.test(c.why) ? 'a sourced force row for this material' : /gives no mc/.test(c.why) ? 'a sourced mc for this material' : 'a cut the formula covers (0 < ae ≤ D, a feed)';
        else if (c.what === 'coolant') w = c.need;
        else if (c.what === 'sources') w = 'a third source for this material (its two sources disagree)';
        else if (/disagree/.test(c.why)) w = 'a third source for this material (its two sources disagree around the limit)';
        else if (/outside the tool maker/.test(c.why)) w = "tool life data outside the tool maker's window";
        else w = WHAT[c.what];
        if (w && need.indexOf(w) < 0) need.push(w);
      }
      return need.map(function (x) { return X(x); });
    }
    function sentence(r, m) {
      if (!r) return X('No data here — would settle it: {list}.', { list: settle(null, m).join(', ') });
      let c = r.checks, f = r.forces, find = function (w) { for (let i = 0; i < c.length; i++) if (c[i].what === w) return c[i]; return null; }, k;
      if (r.stop === 'snap') { k = find('force'); return X('Tool snaps: force {v} N, this tool takes {l}.', { v: range(k.lo, k.hi, 0), l: num(k.limit, 0) }); }
      if (r.stop === 'stall') {
        k = find('power'); if (k && k.state === 'over') return X('Spindle stalls: power {v} kW, this spindle has {l}.', { v: range(k.lo, k.hi), l: num(k.limit) });
        k = find('torque'); return X('Spindle stalls: torque {v} Nm, this spindle has {l}.', { v: range(k.lo, k.hi), l: num(k.limit) });
      }
      if (r.zone === 'never') {
        k = find('fz'); if (k && k.state === 'over') return X('The edge rubs: fz {v} mm is under the tool maker\'s {l}.', { v: num(r.fz), l: num(k.limit) }) +
          (/stainless|inconel|titanium/.test(f ? f.material : '') ? ' ' + X('This material hardens under a rubbing edge.') : '');
        k = find('vc'); if (k && k.state === 'over') return X('Built-up edge: vc {v} m/min in steel is under the tool maker\'s {l}.', { v: num(r.vc, 0), l: num(k.limit, 0) });
      }
      if (r.zone === 'never' && r.coolant && r.coolant.zone === 'never' && window.TNC_COOLANT_RULES) return TNC_COOLANT_RULES.say(r.coolant, window.TNC_I18N ? TNC_I18N.lang : 'en');
      if (r.zone === 'fine') return X('Fine: inside the tool maker\'s window and under every limit.');
      return X('No data here — would settle it: {list}.', { list: settle(r, m).join(', ') });
    }

    /* ---- the bars ---- */
    function renderBars(r) {
      var rows = [['force', 'zone.force', 'Force', 'N', 0], ['power', 'zone.power', 'Power', 'kW', null], ['torque', 'zone.torque', 'Torque', 'Nm', null]];
      bars.innerHTML = '';
      rows.forEach(function (row) {
        var c = null, i; for (i = 0; r && r.checks && i < r.checks.length; i++) if (r.checks[i].what === row[0]) c = r.checks[i];
        var el = document.createElement('div'), lab = T(row[1], row[2]), v, txt, st;
        el.className = 'zbar';
        if (!r || !r.forces || !c) { st = 'unknown'; txt = T('zone.unk', 'unknown'); }
        else {
          st = c.state; v = range(c.lo, c.hi, row[4]) + ' ' + row[3];
          txt = c.limit != null ? v + ' / ' + num(c.limit, row[4]) + ' ' + row[3] : v + ' · ' + T('zone.limunk', 'limit unknown');
        }
        el.dataset.s = st;
        el.innerHTML = '<span class="zl"></span><span class="zv"></span><span class="zt" role="meter" aria-valuemin="0"><span class="zf"></span><span class="zb"></span></span>';
        el.querySelector('.zl').textContent = lab; el.querySelector('.zv').textContent = txt;
        var tr = el.querySelector('.zt'); tr.setAttribute('aria-label', lab + ': ' + txt);
        if (c && c.limit != null && r.forces) {
          let a = Math.min(1, c.lo / c.limit), b = Math.min(1, c.hi / c.limit);
          el.querySelector('.zf').style.width = (a * 100).toFixed(1) + '%';
          el.querySelector('.zb').style.left = (a * 100).toFixed(1) + '%'; el.querySelector('.zb').style.width = (Math.max(0, b - a) * 100).toFixed(1) + '%';
          tr.setAttribute('aria-valuemax', String(c.limit)); tr.setAttribute('aria-valuenow', String(+c.lo.toFixed(3)));
          tr.setAttribute('aria-valuetext', txt);
        } else { el.querySelector('.zf').style.width = '0'; tr.setAttribute('aria-valuemax', '1'); tr.setAttribute('aria-valuenow', '0'); tr.setAttribute('aria-valuetext', txt); }
        bars.appendChild(el);
      });
    }

    /* ---- the map: vc across, fz up, three zones for this material, tool, width and depth ---- */
    function buildMap(m, r) {
      var key = [material(), m.t, m.name, m.d, (m.ae || 0).toFixed(1), (m.ap || 0).toFixed(1), m.engage, JSON.stringify(limits(m.t)), Math.round(r.vc / 5), (r.fz || 0).toFixed(3), window.TNC_COOLANT && TNC_COOLANT.key ? TNC_COOLANT.key() : ''].join('|');
      if (key === mapKey && map) return; mapKey = key;
      var L = limits(m.t), win = L.window, chip = 0.012 * m.d + 0.005;     // the engine's CHIP_LOAD limit (sim.rs analyse)
      var vmax = Math.max(r.vc * 2, win.vc ? win.vc[1] * 1.25 : 0, 20), fmax = Math.max((r.fz || 0) * 2, win.fz ? win.fz[1] * 1.25 : 0, chip * 1.25);
      var NX = 32, NY = 20, cells = [], i, j, a;
      for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
        let vc = (i + 0.5) / NX * vmax, fz = (j + 0.5) / NY * fmax;
        a = ask(m, { fz: fz, n: vc * 1000 / (Math.PI * m.d) });
        cells.push(a ? a.zone : 'unknown');
      }
      map = { NX: NX, NY: NY, cells: cells, vmax: vmax, fmax: fmax, chip: chip };
    }
    function drawMap(r) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth || 320, h = cv.clientHeight || 200;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      var ink = css('--gc-ink-2'), line = css('--gc-line'), font = '11px ' + css('--gc-font-mono');
      var L = 34, B = 18, Tp = 6, Rt = 6, pw = w - L - Rt, ph = h - B - Tp;
      g.font = font; g.fillStyle = ink; g.textBaseline = 'middle';
      if (!map || map.none) {             /* before the first cut, or a cut the model has no answer for: unknown everywhere */
        fillZone(g, 'unknown', L, Tp, pw, ph);
        g.textAlign = 'center'; g.font = (map ? '600 ' : '') + font;
        g.fillText(map ? T('zone.unknown', 'UNKNOWN').toUpperCase() : T('zone.idle', 'The map lights while the tool cuts.'), L + pw / 2, Tp + ph / 2, pw - 8);
      } else {
        let cw = pw / map.NX, ch = ph / map.NY, i, j;
        for (j = 0; j < map.NY; j++) for (i = 0; i < map.NX; i++) fillZone(g, map.cells[j * map.NX + i], L + i * cw, Tp + ph - (j + 1) * ch, cw + 0.5, ch + 0.5);
        /* the engine's CHIP_LOAD line */
        let yc = Tp + ph - map.chip / map.fmax * ph;
        g.save(); g.setLineDash([4, 3]); g.strokeStyle = css('--gc-warning'); g.beginPath(); g.moveTo(L, yc); g.lineTo(L + pw, yc); g.stroke(); g.restore();
        g.textAlign = 'right'; g.fillStyle = css('--gc-warning'); g.fillText('CHIP_LOAD', L + pw - 3, yc - 7);
        /* axes */
        g.fillStyle = ink; g.textAlign = 'left'; g.fillText('0', L, h - B / 2);
        g.textAlign = 'right'; g.fillText(num(map.vmax, 0) + ' vc m/min', L + pw, h - B / 2);
        g.save(); g.translate(10, Tp + ph / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('fz mm', 0, 0); g.restore();
        g.textAlign = 'right'; g.fillText(num(map.fmax, 2), L - 3, Tp + 6); g.fillText('0', L - 3, Tp + ph - 4);
        /* now */
        if (r && r.fz != null) {
          let x = L + Math.min(1, r.vc / map.vmax) * pw, y = Tp + ph - Math.min(1, r.fz / map.fmax) * ph;
          g.strokeStyle = css('--gc-ink'); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x - 3, y); g.moveTo(x + 3, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y - 3); g.moveTo(x, y + 3); g.lineTo(x, y + 10); g.stroke();
          let word = T('zone.' + r.zone, r.zone).toUpperCase(), tx = x + (x > L + pw * 0.6 ? -14 : 14);
          g.font = '600 ' + font; g.textAlign = x > L + pw * 0.6 ? 'right' : 'left';
          let tw = g.measureText(word).width; g.fillStyle = css('--gc-canvas'); g.globalAlpha = 0.85;
          g.fillRect(g.textAlign === 'right' ? tx - tw - 3 : tx - 3, y - 18, tw + 6, 14); g.globalAlpha = 1;
          g.fillStyle = css('--gc-ink'); g.fillText(word, tx, y - 11);
        }
      }
      g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(L + 0.5, Tp + 0.5, pw - 1, ph - 1);
    }
    function legend() {
      [].forEach.call(card.querySelectorAll('.zleg canvas'), function (c) { var g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); fillZone(g, c.dataset.zone, 0, 0, c.width, c.height); });
    }

    function show(r, m) {
      api.last = r ? Object.assign({ measured: m }, r) : (m ? { zone: 'unknown', measured: m } : null);
      var z = r ? r.zone : (m ? 'unknown' : null);
      tag.dataset.z = z || 'unknown'; tag.textContent = z ? T('zone.' + z, z).toUpperCase() : '--';
      var text = m ? sentence(r, m) : '';                 // idle: the "--" says it; what the block is for stands behind its "?"
      if (text !== lastWhy) { why.textContent = text; lastWhy = text; }
      if (m && r && r.forces) buildMap(m, r); else if (m) { map = { none: true }; mapKey = ''; }
      cv.setAttribute('aria-label', T('zone.map', 'Speed × feed map') + (z ? ': ' + tag.textContent + '. ' + text : ''));
      renderBars(r); drawMap(r);
      return text;
    }

    function update(fire) {
      if (!E()) return;
      var m = measure(), r = null;
      if (m && m.name !== undefined && !m.why) r = ask(m);
      if (m && m.t !== lastTool) { lastTool = m.t; fillInputs(); }
      if (!m) return;                   // between cuts the last cut stays on the card
      cur = m;
      var text = show(r, m);
      if (fire && r && r.stop && ui.state.running) ui.halt(r.stop, text);
    }

    /* ---- the user's data ---- */
    function fillInputs() {
      var t = lastTool, sp = data.spindle[machine()] || {}, tl = t != null ? (data.tool[toolKey(t)] || {}) : {};
      var put = function (id, v) { var el = $(id); if (el && document.activeElement !== el) el.value = v == null ? '' : String(v).replace('.', comma() ? ',' : '.'); };
      put('z-kw', sp.power); put('z-nm', sp.torque); put('z-n', tl.force);
      put('z-vc0', tl.vc && tl.vc[0]); put('z-vc1', tl.vc && tl.vc[1]); put('z-fz0', tl.fz && tl.fz[0]); put('z-fz1', tl.fz && tl.fz[1]);
      var nl = $('z-n-l'); if (nl) nl.textContent = T('zone.n', 'Breaking load of this tool, N') + (t != null ? ' · T' + t : '');
      ['z-n', 'z-vc0', 'z-vc1', 'z-fz0', 'z-fz1'].forEach(function (id) { var el = $(id); if (el) el.disabled = t == null; });
    }
    function collect(d) {
      var v = function (id) { var el = $(id); return el ? parse(el.value) : null; };
      var pair = function (a, b) { return a != null && b != null && b > a ? [a, b] : null; };
      d.spindle[machine()] = { power: v('z-kw'), torque: v('z-nm') };
      if (lastTool != null) d.tool[toolKey(lastTool)] = { force: v('z-n'), vc: pair(v('z-vc0'), v('z-vc1')), fz: pair(v('z-fz0'), v('z-fz1')) };
      return d;
    }
    function readInputs() { save(collect(data)); mapKey = ''; if (cur) { let r = cur.why ? null : ask(cur); show(r, cur); } }
    // every keystroke is stored, so a reload before the box loses focus keeps it (these boxes are data-autosave-exempt
    // for that reason); the running cut takes the number only on "change", so a half-typed 1 of 12 kW never stops it
    function keepTyped() { save(collect(JSON.parse(JSON.stringify(data)))); }
    ['z-kw', 'z-nm', 'z-n', 'z-vc0', 'z-vc1', 'z-fz0', 'z-fz1'].forEach(function (id) { var el = $(id); if (el) { el.addEventListener('change', readInputs); el.addEventListener('input', keepTyped); } });

    ui.on('tick', function (dt, st) {
      acc += dt;
      if (st.running && st.cutting) { if (acc > 0.12) { acc = 0; update(true); } }
      else if (acc > 0.5) { acc = 0; update(false); }
    });
    ui.on('program', function () { cur = null; map = null; mapKey = ''; show(null, null); });
    ui.on('ready', function () { legend(); fillInputs(); show(null, null); update(false); });
    if (window.TNC_SETTINGS && TNC_SETTINGS.on) TNC_SETTINGS.on(function (keys) { if (keys.indexOf('lang') >= 0 || keys.indexOf('decimal') >= 0) setTimeout(function () { lastWhy = ''; fillInputs(); var r = cur && !cur.why ? ask(cur) : null; show(r, cur); }, 0); });
    window.addEventListener('resize', function () { drawMap(api.last && api.last.forces ? api.last : null); });
    api.refresh = function () { update(false); return api.last; };
  });
  return api;
})();
