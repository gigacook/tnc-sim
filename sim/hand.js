/* ==========================================================================
 * TNC 426 simulator  --  hand.js
 * The tool change by hand, a setting (Settings, Machine and tools; off by default, in every plan): when a run reaches a tool change, the
 * machine stops in feed hold and you do what Play has you do in the workshop: open the door, stop and lock out
 * the machine, take the wrench, loosen and take out the tool, hang it back, take the new holder from the rack,
 * fit it, clamp it, unlock, close the door. Then the run goes on.
 *
 * Not a second walk: the rules, the action list and every sentence are Play's own (web/src/play/game/machine.ts
 * step, actions.ts actionsFor, strings.ts), bundled by build.py as window.TNC_PLAYWALK. The rack holds this
 * machine's tool table (Play's step takes the rack as an argument). Setting off: the tool changer, nothing here runs.
 *
 *   TNC_HAND.open({tool, from, machine, label, tools}, done)   tool/from: tool numbers; tools: [{t,name,l,r}]
 *   TNC_HAND.isOpen()   TNC_HAND.act(id[, arg])  (one action by its Play id; what a click does)
 * ========================================================================== */
(function () {
  'use strict';
  var PW = window.TNC_PLAYWALK;
  if (!PW || typeof document === 'undefined') return;
  var T = function (k) { return window.TNC_I18N ? TNC_I18N.t(k) : k; };
  var lang = function () { var l = window.TNC_I18N && TNC_I18N.lang; return PW.STRINGS[l] ? l : 'en'; };
  var P = function (k) { var s = PW.STRINGS[lang()]; return (s && s[k]) || PW.STRINGS.en[k] || k; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var MACHINE_ACTS = ['openDoor', 'isolate', 'loosen', 'remove', 'fit', 'clamp', 'restore', 'closeDoor'];

  var css = document.createElement('style');
  css.textContent = [
    '.hd-line{font-size:13px;color:var(--gc-ink-2);line-height:1.5;margin:0 0 10px}',
    '.hd-goal{font-size:15px;line-height:1.5;margin:0 0 12px}',
    '.hd-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 12px}',
    '.hd-box{border:1px solid var(--gc-line-strong);border-radius:var(--gc-radius-md);padding:10px 12px;background:var(--gc-elevated);min-width:0}',
    '.hd-box h4{margin:0 0 2px;font-size:15px;font-weight:600}.hd-box .st{font-size:13px;color:var(--gc-ink-2);margin:0 0 8px;font-family:var(--gc-font-mono)}',
    '.hd-box .acts{display:flex;flex-direction:column;gap:6px}.hd-box .cbtn{min-height:44px;text-align:left;white-space:normal}',
    '.hd-box .cbtn.next{border-color:var(--gc-accent);box-shadow:inset 3px 0 0 var(--gc-accent)}',
    '.hd-box .acts.rack{max-height:min(320px,40vh);overflow:auto;padding:2px}',
    '.hd-hand{font-size:14px;margin:0 0 6px}.hd-say{min-height:1.5em;font-size:14px;color:var(--gc-warning,var(--gc-ink));margin:0;padding:6px 16px 0}.hd-say:empty{display:none}',
    '@media (max-width:720px){.hd-grid{grid-template-columns:1fr}}'
  ].join('\n');
  document.head.appendChild(css);

  var modal = document.createElement('div');
  modal.className = 'modal'; modal.id = 'm-hand'; modal.hidden = true;
  modal.innerHTML = '<div class="mcard sm" role="dialog" aria-modal="true" aria-labelledby="m-hand-t">' +
    '<div class="mhead"><span class="mt" id="m-hand-t"></span>' + TNC_PARTS.closeButton('hd-close') + '</div>' +
    '<p class="hd-say" id="hd-say" role="status" aria-live="polite"></p><div class="mbody" id="hd-body"></div></div>';
  document.body.appendChild(modal);

  var ui = null, cur = null;   // cur: {g, station, rack, want, done, label, said}

  function stationFor(machine) {
    var ids = Object.keys(PW.STATION_MACHINE);
    for (let i = 0; i < ids.length; i++) if (PW.STATION_MACHINE[ids[i]] === machine) return ids[i];
    return ids[0];
  }
  function toolName(id) { var t = cur.rack.find(function (x) { return x.id === id; }); return t ? id + (t.name && t.name !== id ? ' ' + t.name : '') : id; }
  /* the step a person standing there would take next: marked, and the focus goes to it */
  function nextId(acts) {
    var g = cur.g, s = g.stations[cur.station], has = function (id, arg) { return acts.some(function (a) { return a.id === id && (arg == null || a.arg === arg); }); };
    if ((s.phase === 'isolated' && s.equipped && s.equipped !== cur.want) || s.phase === 'toolSeated') { if (g.held !== 'wrench') return 'pick'; }
    if (s.phase === 'isolated' && s.equipped === cur.want) return 'restore';
    if (s.phase === 'isolated') return 'loosen';
    if (s.phase === 'spindleEmpty') { if (g.carrying === cur.want) return 'fit'; if (g.carrying) return 'rackPut'; return has('rackTake', cur.want) ? 'rackTake:' + cur.want : null; }
    if (s.phase === 'doorOpen') return s.equipped === cur.want ? 'closeDoor' : 'isolate';
    if (s.phase === 'floor') return 'openDoor';
    if (s.phase === 'toolLoose') return 'remove';
    if (s.phase === 'toolSeated') return 'clamp';
    return null;
  }
  function button(a, next) {
    var key = a.id + (a.arg ? ':' + a.arg : ''), label = P('a.' + a.id);
    if (a.id === 'rackTake') label += ' ' + toolName(a.arg);
    if (a.id === 'pick' || a.id === 'drop') label += ' ' + P('t.' + (a.arg || 'wrench')).toLowerCase();
    return '<button type="button" class="cbtn' + (key === next ? ' next' : '') + '" data-act="' + esc(a.id) + '"' + (a.arg ? ' data-arg="' + esc(a.arg) + '"' : '') + '>' + esc(label) + '</button>';
  }
  function render(focus) {
    if (!cur) return;
    var g = cur.g, s = g.stations[cur.station];
    var mAct = PW.actionsFor(cur.station, g, cur.rack).filter(function (a) { return MACHINE_ACTS.indexOf(a.id) >= 0; });
    var rAct = PW.actionsFor('rack', g, cur.rack).sort(function (a, b) { return (b.arg === cur.want) - (a.arg === cur.want); });   // the holder you need hangs first
    var wAct = PW.actionsFor('wrench', g, cur.rack).map(function (a) { return a.id === 'pick' ? a : { id: 'drop', arg: 'wrench', do: a.do }; });
    var next = nextId(mAct.concat(rAct, wAct));
    if (next === 'pick') next = 'pick:wrench';
    var hand = [g.held ? P('t.' + g.held) : null, g.carrying ? toolName(g.carrying) : null].filter(Boolean).join(' + ') || P('hud.nothing');
    document.getElementById('m-hand-t').textContent = T('hand.title').replace('{tool}', toolName(cur.want));
    document.getElementById('hd-close').textContent = T('btn.close');
    document.getElementById('hd-say').textContent = cur.said || '';   // outside the redrawn body: a live region that stays
    document.getElementById('hd-body').innerHTML =
      '<p class="hd-line">' + esc(T('hand.line')) + ' <button type="button" class="cbtn" id="hd-off">' + esc(T('hand.off')) + '</button></p>' +
      '<p class="hd-goal">' + esc(T('hand.goal').replace('{tool}', toolName(cur.want))) + '</p>' +
      '<p class="hd-hand"><b>' + esc(P('hud.hand')) + ':</b> <span id="hd-hand">' + esc(hand) + '</span></p>' +
      '<div class="hd-grid">' +
      '<section class="hd-box" data-box="machine"><h4>' + esc(T('hand.machine') + ' · ' + cur.label) + '</h4><p class="st">' + esc(P('p.' + s.phase)) + (s.equipped ? ' · ' + esc(toolName(s.equipped)) : '') + '</p><div class="acts">' + mAct.map(function (a) { return button(a, next); }).join('') + '</div></section>' +
      '<section class="hd-box" data-box="rack"><h4>' + esc(P('t.rack')) + '</h4><div class="acts rack">' + rAct.map(function (a) { return button(a, next); }).join('') + '</div></section>' +
      '<section class="hd-box" data-box="bench"><h4>' + esc(T('hand.bench')) + '</h4><p class="st">' + esc(P('t.wrench')) + '</p><div class="acts">' + wAct.map(function (a) { return button(a, next); }).join('') + '</div></section>' +
      '</div>';
    if (focus) {
      let nb = modal.querySelector('.cbtn.next') || modal.querySelector('.hd-box .cbtn');
      if (nb) try { nb.focus(); } catch (e) {}
    }
  }
  function finish() { var done = cur && cur.done; cur = null; if (ui) ui.modal(null); if (done) done(); }
  function act(id, arg) {
    if (!cur) return false;
    var e = null, g = cur.g, st = cur.station;
    if (id === 'pick') e = { type: 'PICK', item: arg || 'wrench' };
    else if (id === 'drop') e = { type: 'DROP' };
    else if (id === 'rackTake') e = { type: 'RACK_TAKE', tool: arg };
    else if (id === 'rackPut') e = { type: 'RACK_PUT' };
    else if (MACHINE_ACTS.indexOf(id) >= 0) e = { type: { openDoor: 'OPEN_DOOR', closeDoor: 'CLOSE_DOOR', isolate: 'ISOLATE', restore: 'RESTORE', loosen: 'LOOSEN', remove: 'REMOVE', fit: 'FIT', clamp: 'CLAMP' }[id], station: st };
    if (!e) return false;
    var r = PW.step(g, e, cur.rack);
    cur.said = r.refused ? P('r.' + r.refused) : '';
    if (!r.refused) cur.g = r.game;
    var s = cur.g.stations[st];
    if (s.phase === 'floor' && s.equipped === cur.want) {     // back on the floor, the door shut, the new tool clamped
      finish();
      return true;
    }
    render(true);
    return !r.refused;
  }
  modal.addEventListener('click', function (ev) {
    if (ev.target.closest('#hd-off')) { if (window.TNC_SETTINGS) TNC_SETTINGS.set('hand', false); finish(); return; }     // the setting off, and the changer does this one too
    var b = ev.target.closest('[data-act]'); if (!b) return;
    act(b.dataset.act, b.dataset.arg);
  });

  function open(o, done) {
    var station = stationFor(o.machine);
    var rack = (o.tools || []).map(function (t) { return { id: 'T' + t.t, name: t.name || '', l: +t.l || 0, r: +t.r || 0 }; });
    var want = 'T' + o.tool;
    if (!rack.some(function (x) { return x.id === want; })) rack.push({ id: want, name: '', l: 0, r: 0 });
    var from = o.from != null && o.from !== o.tool ? 'T' + o.from : null;
    if (from && !rack.some(function (x) { return x.id === from; })) rack.push({ id: from, name: '', l: 0, r: 0 });
    var g = PW.newGame();
    Object.keys(g.stations).forEach(function (k) { g.stations[k] = Object.assign({}, g.stations[k], { phase: 'floor', power: true, oil: 100, equipped: k === station ? from : null }); });
    g.active = null; g.held = null; g.carrying = null;
    cur = { g: g, station: station, rack: rack, want: want, done: done, label: o.label || o.machine, said: '' };
    render(false);
    if (ui) ui.modal('m-hand');
    render(true);
  }

  if (!window.TNC_UI_PLUGINS) window.TNC_UI_PLUGINS = [];
  window.TNC_UI_PLUGINS.push(function (u) { ui = u; });
  window.TNC_HAND = { open: open, act: act, isOpen: function () { return !!cur && !modal.hidden; }, get state() { return cur ? { phase: cur.g.stations[cur.station].phase, held: cur.g.held, carrying: cur.g.carrying, equipped: cur.g.stations[cur.station].equipped, want: cur.want } : null; } };
})();
