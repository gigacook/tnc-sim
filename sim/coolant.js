/* ==========================================================================
 * TNC 426 simulator  --  coolant.js
 * Coolant (P3 part 6): the five kinds, the wet look, and the right-and-wrong rule fed into the cutting-force zones.
 *
 *   kinds   the program switches coolant (M8, M13, M14 on; M9, M5+M9, M2/M30 off); the card picks WHAT comes out at M8:
 *           flood, through the tool, mist (a few ml of oil per hour), air or dry. Coolant off is dry.
 *   look    flood and through the tool wet the part: a darker, glossier film that spreads from the cut over the top,
 *           pools milky in pockets, runs off the edges as a milky sheet and pools on the table, where it foams at the
 *           drain; steam rises where it meets a hot cut (the chip heat from chips.js / the force model). Through the
 *           tool sprays from the cutter itself (no nozzle). Mist leaves a thin sheen and a fine cloud from the nozzle,
 *           air a blast that dries the part. Reduced motion: nothing flies or flows, the wet film, pools and a still
 *           steam haze stay. The quality setting sets the grid and how many droplets, puffs and bubbles.
 *   rule    coolant-rules.js (Sandvik's rule, a source on every row): its answer folds into the zones (zones.js asks
 *           TNC_COOLANT.fold), so "coolant on and off in hot rough milling" is a NEVER FINE reason and an uncovered
 *           combination says "no data here". One plain line on the Cutting forces card names the kind, the rule and
 *           its source. "On and off" is seen live: one tool's rough cuts both with and without liquid coolant.
 *
 * LOOK RULES, NOT DATA: how fast the film spreads and dries, how deep a pocket must be to pool, how much steam a hot
 * cut makes, and every colour here are picked by eye so the picture reads; they never show a number to the user.
 *
 * A plugin on the ui.js bus. It tells fx.js which part of the coolant fx.js still draws (fx.set({jet, nozzle}): the
 * flood jet stays fx.js's). Deleting this file, coolant-rules.js and their MODULES lines gives the old coolant back
 * and the zones without a coolant rule. Exposes TNC_COOLANT.
 * ========================================================================== */
var TNC_COOLANT = (function () {
  'use strict';
  let R = typeof TNC_COOLANT_RULES !== 'undefined' ? TNC_COOLANT_RULES : null;
  let api = { fold: null, key: null, state: null };
  if (typeof window === 'undefined' || !R) return api;

  let LS = 'tnc.coolant.v1';
  let prefs = (function () { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } })();
  if (R.KINDS.indexOf(prefs.kind) < 0) prefs.kind = 'flood';
  if (['auto', 'rough', 'finish'].indexOf(prefs.op) < 0) prefs.op = 'auto';
  prefs.thin = !!prefs.thin;
  function savePrefs() { try { localStorage.setItem(LS, JSON.stringify(prefs)); } catch (e) {} }

  let UI = null, sw = { tool: null, wet: null, switching: false };
  function material() { return (window.TNC_MATERIALS && TNC_MATERIALS.current && TNC_MATERIALS.current.id) || 'aluminium'; }
  function lang() { try { return window.TNC_I18N ? TNC_I18N.lang : 'en'; } catch (e) { return 'en'; } }
  /* the kind at the cut right now: the card's choice while the program has coolant on, dry otherwise */
  function liveKind() { let s = UI && UI.state.seg; return s && s.coolant ? prefs.kind : 'dry'; }
  function ctx(m, vc) {
    return { material: material(), kind: liveKind(), op: prefs.op === 'auto' ? R.op(m) : prefs.op, opAuto: prefs.op === 'auto',
      thin: prefs.thin, switching: sw.switching, vc: vc };
  }
  api.verdict = function (m, vc) { return R.verdict(ctx(m, vc)); };
  api.fold = function (r, m) { return r ? R.fold(r, R.verdict(ctx(m, r.vc))) : r; };
  api.key = function () { return [liveKind(), prefs.op, prefs.thin ? 1 : 0, sw.switching ? 1 : 0].join(','); };
  api.prefs = function (o) {          /* tests and the proof script: the same as using the card */
    if (o) { if (R.KINDS.indexOf(o.kind) >= 0) prefs.kind = o.kind; if (o.op) prefs.op = o.op; if (o.thin != null) prefs.thin = !!o.thin; savePrefs(); syncCard(); }
    return { kind: prefs.kind, op: prefs.op, thin: prefs.thin };
  };
  let syncCard = function () {};

  window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || [];
  window.TNC_UI_PLUGINS.push(function (ui) {
    UI = ui;
    let THREE = ui.THREE, scene = ui.scene, renderer = ui.renderer, camera = ui.camera;
    let FX = window.TNC_FX && TNC_FX.instance;
    function reduced() { try { return window.TNC_SETTINGS ? TNC_SETTINGS.reducedMotion() : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function quality() { try { return (window.TNC_SETTINGS && TNC_SETTINGS.get('quality')) || 'high'; } catch (e) { return 'high'; } }
    let Q = { low: { grid: 32, steam: 90, drops: 300, foam: 60, mist: 120 }, medium: { grid: 48, steam: 170, drops: 700, foam: 120, mist: 240 },
      high: { grid: 64, steam: 260, drops: 1400, foam: 200, mist: 400 } };
    let q = Q[quality()] || Q.high;
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

    /* ---------------------------------------------------------------- the card */
    let LABEL = {
      sv: { 'Coolant at M8': 'Kylning vid M8', 'Cut': 'Skär', 'auto (from the cut)': 'auto (från skäret)', 'rough': 'grov', 'finish': 'fin', 'Thin walls': 'Tunna väggar',
        'The coolant rule shows while the tool cuts.': 'Kylregeln visas medan verktyget skär.' },
      sr: { 'Coolant at M8': 'Hlađenje na M8', 'Cut': 'Rez', 'auto (from the cut)': 'auto (iz reza)', 'rough': 'grubo', 'finish': 'fino', 'Thin walls': 'Tanki zidovi',
        'The coolant rule shows while the tool cuts.': 'Pravilo hlađenja se prikazuje dok alat seče.' }
    };
    function L(s) { let t = LABEL[lang()]; return t && t[s] ? t[s] : s; }
    let box = null, why = null, lastWhy = '';
    (function buildCard() {
      let chip = document.getElementById('z-chip'); if (!chip || !chip.parentNode) return;
      let st = document.createElement('style');
      st.textContent = '.zcool{margin-top:6px;display:grid;gap:4px;font-size:12.5px;color:var(--gc-ink-2)}' +
        '.zcool .zr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:6px;align-items:center}' +
        '.zcool select{min-width:0;background:var(--gc-canvas);color:var(--gc-ink);border:1px solid var(--gc-line-strong);border-radius:var(--gc-radius-md);padding:4px 6px;font:inherit;min-height:30px}' +
        '.zcool .zchk{display:flex;gap:6px;align-items:center;min-height:30px}' +
        '@media (pointer:coarse){.zcool select,.zcool .zchk{min-height:44px}}';
      document.head.appendChild(st);
      box = document.createElement('div'); box.className = 'zcool'; box.id = 'c-box';
      box.innerHTML = '<div class="zr"><label for="c-kind" id="c-kind-l"></label><select id="c-kind"></select></div>' +
        '<div class="zr"><label for="c-op" id="c-op-l"></label><select id="c-op"></select></div>' +
        '<label class="zchk"><input type="checkbox" id="c-thin"><span id="c-thin-l"></span></label>' +
        '<p class="note" id="c-why" aria-live="polite"></p>';
      chip.parentNode.insertBefore(box, chip.nextSibling);
      why = box.querySelector('#c-why');
      box.querySelector('#c-kind').addEventListener('change', function (e) { prefs.kind = e.target.value; savePrefs(); changed(); });
      box.querySelector('#c-op').addEventListener('change', function (e) { prefs.op = e.target.value; savePrefs(); changed(); });
      box.querySelector('#c-thin').addEventListener('change', function (e) { prefs.thin = e.target.checked; savePrefs(); changed(); });
    })();
    syncCard = function () {
      if (!box) return;
      box.querySelector('#c-kind-l').textContent = L('Coolant at M8');
      box.querySelector('#c-op-l').textContent = L('Cut');
      box.querySelector('#c-thin-l').textContent = L('Thin walls');
      let k = box.querySelector('#c-kind'), o = box.querySelector('#c-op');
      k.innerHTML = R.KINDS.map(function (x) { return '<option value="' + x + '">' + R.kindName(x, lang()) + '</option>'; }).join('');
      o.innerHTML = ['auto', 'rough', 'finish'].map(function (x) { return '<option value="' + x + '">' + L(x === 'auto' ? 'auto (from the cut)' : x) + '</option>'; }).join('');
      k.value = prefs.kind; o.value = prefs.op; box.querySelector('#c-thin').checked = prefs.thin;
      lastWhy = ''; showWhy();
    };
    function changed() { if (window.TNC_ZONES && TNC_ZONES.refresh) try { TNC_ZONES.refresh(); } catch (e) {} lastWhy = ''; showWhy(); }
    function liveVerdict() {
      let z = window.TNC_ZONES ? TNC_ZONES.last : null;
      return z && z.coolant ? z.coolant : null;
    }
    function showWhy() {
      if (!why) return;
      let v = liveVerdict(), t = v ? R.say(v, lang()) : R.kindName(prefs.kind, lang()) + ' · ' + L('The coolant rule shows while the tool cuts.');
      /* the zone line already says it: show the source's own words instead */
      let zw = document.getElementById('z-why');
      if (v && zw && zw.textContent === t) t = v.quote ? '“' + v.quote + '” (' + v.src.name + ')' : t;
      if (t !== lastWhy) { why.textContent = t; lastWhy = t; }
    }
    syncCard();
    if (window.TNC_SETTINGS && TNC_SETTINGS.on) TNC_SETTINGS.on(function (keys) {
      if (keys.indexOf('lang') >= 0) setTimeout(syncCard, 0);
      if (keys.indexOf('quality') >= 0) { q = Q[quality()] || Q.high; }
    });

    /* ---------------------------------------------------------------- shared drawing bits */
    function canvasTex(n, paint) { let c = document.createElement('canvas'); c.width = c.height = n; paint(c.getContext('2d'), n); let t = new THREE.CanvasTexture(c); return t; }
    let softTex = canvasTex(64, function (g, n) { let r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
    let dropTex = canvasTex(32, function (g, n) { let r = g.createRadialGradient(n * 0.4, n * 0.4, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.7, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
    let bubTex = canvasTex(32, function (g, n) { g.clearRect(0, 0, n, n); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 2, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,1)'; g.stroke();
      g.beginPath(); g.arc(n * 0.38, n * 0.36, n * 0.1, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,1)'; g.fill(); });

    /* points with their own size and colour, sized in mm (perspective camera) */
    function Points(cap, tex, blending) {
      let g = new THREE.BufferGeometry();
      this.pos = new THREE.BufferAttribute(new Float32Array(cap * 3), 3); this.size = new THREE.BufferAttribute(new Float32Array(cap), 1); this.col = new THREE.BufferAttribute(new Float32Array(cap * 4), 4);
      [this.pos, this.size, this.col].forEach(function (a) { a.setUsage(THREE.DynamicDrawUsage); });
      g.setAttribute('position', this.pos); g.setAttribute('aSize', this.size); g.setAttribute('aCol', this.col); g.setDrawRange(0, 0);
      this.mat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: tex }, uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: blending || THREE.NormalBlending,
        vertexShader: 'attribute float aSize; attribute vec4 aCol; varying vec4 vC; uniform float uScale;\nvoid main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; vC = aCol; }',
        fragmentShader: 'uniform sampler2D uTex; varying vec4 vC;\nvoid main(){ vec4 t = texture2D(uTex, gl_PointCoord); float a = vC.a * t.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb * mix(0.85, 1.0, t.r), a); }' });
      this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
      this.cap = cap; this.n = 0;
      this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.age = new Float32Array(cap); this.life = new Float32Array(cap);
      this.s0 = new Float32Array(cap); this.s1 = new Float32Array(cap); this.a = new Float32Array(cap); this.k = new Uint8Array(cap);
      scene.add(this.mesh);
    }
    Points.prototype.add = function (x, y, z, vx, vy, vz, life, s0, s1, a, k) {
      if (this.n >= this.cap) return -1;
      let i = this.n++, i3 = i * 3; this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z; this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
      this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a[i] = a; this.k[i] = k || 0; return i;
    };
    Points.prototype.kill = function (i) {
      let j = --this.n; if (i === j) return; let i3 = i * 3, j3 = j * 3;
      for (let c = 0; c < 3; c++) { this.p[i3 + c] = this.p[j3 + c]; this.v[i3 + c] = this.v[j3 + c]; }
      this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j]; this.a[i] = this.a[j]; this.k[i] = this.k[j];
    };
    Points.prototype.write = function (rgb, alphaAt) {
      let P = this.pos.array, S = this.size.array, C = this.col.array, i, t, a;
      for (i = 0; i < this.n; i++) {
        t = clamp(this.age[i] / this.life[i], 0, 1); a = alphaAt(t, i);
        P[i * 3] = this.p[i * 3]; P[i * 3 + 1] = this.p[i * 3 + 1]; P[i * 3 + 2] = this.p[i * 3 + 2];
        S[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t);
        C[i * 4] = rgb[0]; C[i * 4 + 1] = rgb[1]; C[i * 4 + 2] = rgb[2]; C[i * 4 + 3] = a * this.a[i];
      }
      this.pos.needsUpdate = true; this.size.needsUpdate = true; this.col.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.n);
    };
    Points.prototype.clear = function () { this.n = 0; this.mesh.geometry.setDrawRange(0, 0); };

    let steam = new Points(q.steam, softTex), drops = new Points(q.drops, dropTex), mist = new Points(q.mist, softTex), foam = new Points(q.foam, bubTex);
    let airGeo = new THREE.BufferGeometry(), AIRN = 90, airPos = new THREE.BufferAttribute(new Float32Array(AIRN * 6), 3), airCol = new THREE.BufferAttribute(new Float32Array(AIRN * 8), 4);
    airGeo.setAttribute('position', airPos); airGeo.setAttribute('color', airCol); airGeo.setDrawRange(0, 0);
    let air = new THREE.LineSegments(airGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    air.frustumCulled = false; scene.add(air);
    let airT = new Float32Array(AIRN), airOn = 0;

    /* ---------------------------------------------------------------- the wet part: film, pools, sheet, table pool, drain */
    let P = null;                    // everything that belongs to one scene (one stock)
    function dropScene() {
      if (!P) return;
      [P.film, P.table, P.drain].concat(P.sheets).forEach(function (m) { if (m && m.parent) m.parent.remove(m); if (m && m.geometry) m.geometry.dispose(); });
      P.tex.dispose(); P.ttex.dispose(); P = null;
    }
    let MILK = new THREE.Color(0.8, 0.82, 0.76), DARK = new THREE.Color(0.02, 0.025, 0.03);
    function buildScene(ev) {
      dropScene();
      let st = ev && ev.stock, gStock = ev && ev.gStock, root = ev && ev.partRoot;
      if (!st || !root) return;
      let w = st.x1 - st.x0, h = st.y1 - st.y0, n = q.grid, NX = w >= h ? n : Math.max(8, Math.round(n * w / h)), NY = h > w ? n : Math.max(8, Math.round(n * h / w));
      P = { st: st, NX: NX, NY: NY, w: w, h: h, wet: new Float32Array(NX * NY), pool: new Float32Array(NX * NY), z: new Float32Array(NX * NY), sheets: [], edge: [new Float32Array(NX), new Float32Array(NX), new Float32Array(NY), new Float32Array(NY)], acc: 0, zAcc: 9, dry: true };
      P.data = new Uint8Array(NX * NY * 4); P.tex = new THREE.DataTexture(P.data, NX, NY, THREE.RGBAFormat); P.tex.magFilter = P.tex.minFilter = THREE.LinearFilter; P.tex.needsUpdate = true;
      let U = { uWet: { value: P.tex }, uBox: { value: new THREE.Vector4(st.x0, st.y0, w, h) }, uTop: { value: st.z1 }, uMilk: { value: MILK }, uDark: { value: DARK }, uT: { value: 0 } };
      P.U = U;
      /* film: the stock's own height-field geometry, drawn again on top: dark and glossy where wet, milky where it pools */
      if (gStock && gStock.geometry) {
        let fm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0.0, transparent: true, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, envMapIntensity: 0.35 });
        fm.onBeforeCompile = function (sh) {
          Object.assign(sh.uniforms, U);
          sh.vertexShader = 'varying vec3 vCw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCw = position;');
          sh.fragmentShader = 'varying vec3 vCw; uniform sampler2D uWet; uniform vec4 uBox; uniform float uTop; uniform vec3 uMilk; uniform vec3 uDark; uniform float uT;\n' +
            sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' +
              '  vec4 wt = texture2D(uWet, (vCw.xy - uBox.xy) / uBox.zw);\n' +
              '  float pl = wt.g * smoothstep(0.08, 0.6, uTop - vCw.z);\n' +
              '  float rip = 0.92 + 0.08 * sin(vCw.x * 0.9 + uT * 2.1) * sin(vCw.y * 1.1 - uT * 1.7);\n' +
              '  diffuseColor.rgb = mix(uDark, uMilk * rip, pl * 0.85);\n' +
              '  diffuseColor.a = clamp(wt.r * 0.75 * (1.0 - pl) + pl * 0.6, 0.0, 0.95);\n' +
              '  if (diffuseColor.a < 0.01) discard;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uMilk * 0.22 * pl;');
        };
        P.film = new THREE.Mesh(gStock.geometry, fm); P.film.renderOrder = 2; P.film.name = 'coolant-film'; root.add(P.film);
      }
      /* the sheet that runs off the four edges: milky streaks moving down, as wet as the edge above them */
      let sheetMat = new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uMilk: U.uMilk }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'attribute float aU; attribute float aV; attribute float aW; attribute float aL; varying float vU; varying float vV; varying float vW; varying float vL;\nvoid main(){ vU = aU; vV = aV; vW = aW; vL = aL; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uT; uniform vec3 uMilk; varying float vU; varying float vV; varying float vW; varying float vL;\n' +
          'float h(float x){ return fract(sin(x * 12.9898) * 43758.5453); }\n' +
          'void main(){ float x = vU * vL;\n' +
          '  float n = 0.5 + 0.5 * sin(x * 1.3 + 3.0 * sin(x * 0.37) + 1.7 * sin(x * 0.11));\n' +
          '  float fl = fract(vV * vL / 7.0 - uT * 1.1 + 0.35 * sin(x * 0.8));\n' +
          '  float a = vW * (0.06 + 0.34 * n * n) * (0.55 + 0.45 * smoothstep(0.0, 0.7, fl)); if (a < 0.01) discard;\n' +
          '  gl_FragColor = vec4(uMilk * (0.85 + 0.2 * n), clamp(a, 0.0, 0.45)); }' });
      let sides = [[NX, function (i) { return [st.x0 + w * i / (NX - 1), st.y0, 0, -1]; }, w], [NX, function (i) { return [st.x0 + w * i / (NX - 1), st.y1, 0, 1]; }, w],
        [NY, function (j) { return [st.x0, st.y0 + h * j / (NY - 1), -1, 0]; }, h], [NY, function (j) { return [st.x1, st.y0 + h * j / (NY - 1), 1, 0]; }, h]];
      sides.forEach(function (sd, k) {
        let m = sd[0], g = new THREE.BufferGeometry(), pos = new Float32Array(m * 2 * 3), au = new Float32Array(m * 2), av = new Float32Array(m * 2), aw = new Float32Array(m * 2), al = new Float32Array(m * 2), idx = [], i;
        for (i = 0; i < m; i++) {
          let e = sd[1](i), o = 0.15;
          pos.set([e[0] + e[2] * o, e[1] + e[3] * o, st.z1], i * 6); pos.set([e[0] + e[2] * o * 3, e[1] + e[3] * o * 3, st.z0 - 0.2], i * 6 + 3);
          au[i * 2] = au[i * 2 + 1] = i / (m - 1); av[i * 2] = 0; av[i * 2 + 1] = 1; al[i * 2] = al[i * 2 + 1] = sd[2];
          if (i < m - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
        }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.BufferAttribute(au, 1)); g.setAttribute('aV', new THREE.BufferAttribute(av, 1));
        g.setAttribute('aW', new THREE.BufferAttribute(aw, 1)); g.setAttribute('aL', new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
        g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.aW.setUsage(THREE.DynamicDrawUsage);
        let mesh = new THREE.Mesh(g, sheetMat); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.name = 'coolant-sheet'; mesh.userData.k = k; mesh.userData.at = sd[1];
        root.add(mesh); P.sheets.push(mesh);
      });
      /* the table around the part: where the sheet lands it pools; a drain at one corner, foam on it */
      let m = Math.max(w, h) * 0.55, TX = 64, TY = 64;
      P.tb = { x0: st.x0 - m, y0: st.y0 - m, w: w + 2 * m, h: h + 2 * m, NX: TX, NY: TY, lev: new Float32Array(TX * TY), z: st.z0 - 0.24 };
      P.drainAt = { x: st.x0 - m * 0.5, y: (st.y0 + st.y1) / 2, r: Math.max(4, Math.min(w, h) * 0.08) };
      P.tdata = new Uint8Array(TX * TY * 4); P.ttex = new THREE.DataTexture(P.tdata, TX, TY, THREE.RGBAFormat); P.ttex.magFilter = P.ttex.minFilter = THREE.LinearFilter; P.ttex.needsUpdate = true;
      let TU = { uLev: { value: P.ttex }, uT: U.uT, uMilk: U.uMilk, uDrain: { value: new THREE.Vector3(P.drainAt.x, P.drainAt.y, P.drainAt.r) }, uBox: { value: new THREE.Vector4(P.tb.x0, P.tb.y0, P.tb.w, P.tb.h) } };
      let tm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.6 });
      tm.onBeforeCompile = function (sh) {
        Object.assign(sh.uniforms, TU);
        sh.vertexShader = 'varying vec3 vTw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTw = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = 'varying vec3 vTw; uniform sampler2D uLev; uniform float uT; uniform vec3 uMilk; uniform vec3 uDrain; uniform vec4 uBox;\n' +
          'float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' +
          sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' +
            '  vec4 lv = texture2D(uLev, (vTw.xy - uBox.xy) / uBox.zw);\n' +
            '  float edge = smoothstep(0.1, 0.45, lv.r);\n' +
            '  float dd = length(vTw.xy - uDrain.xy);\n' +
            '  float fo = lv.g * smoothstep(uDrain.z * 3.2, uDrain.z * 1.05, dd) * step(uDrain.z * 0.7, dd);\n' +
            '  float cells = smoothstep(0.35, 0.65, hh(floor(vTw.xy * 1.6 + vec2(0.0, floor(uT * 1.5)))));\n' +
            '  diffuseColor.rgb = mix(uMilk * (0.9 + 0.08 * sin(vTw.x * 0.6 + uT * 1.3)), vec3(0.97), fo * (0.55 + 0.45 * cells));\n' +
            '  diffuseColor.a = clamp(edge * 0.72 + fo * 0.25, 0.0, 0.95);\n' +
            '  if (diffuseColor.a < 0.01) discard;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.3 * (edge + fo);');
      };
      P.table = new THREE.Mesh(new THREE.PlaneGeometry(P.tb.w, P.tb.h), tm); P.table.position.set(P.tb.x0 + P.tb.w / 2, P.tb.y0 + P.tb.h / 2, P.tb.z); P.table.renderOrder = 1; P.table.name = 'coolant-table';
      root.add(P.table);
      let dg = new THREE.Group(), grate = new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.7, roughness: 0.5 }), ring = new THREE.MeshStandardMaterial({ color: 0x7c8590, metalness: 0.85, roughness: 0.3 });
      let hole = new THREE.Mesh(new THREE.CircleGeometry(P.drainAt.r, 28), grate); dg.add(hole);
      let rim = new THREE.Mesh(new THREE.RingGeometry(P.drainAt.r, P.drainAt.r * 1.25, 28), ring); rim.position.z = 0.02; dg.add(rim);
      for (let b = -2; b <= 2; b++) { let bar = new THREE.Mesh(new THREE.PlaneGeometry(P.drainAt.r * 1.8 * Math.sqrt(1 - (b / 2.6) * (b / 2.6)), P.drainAt.r * 0.12), ring); bar.position.set(0, b * P.drainAt.r * 0.36, 0.03); dg.add(bar); }
      dg.position.set(P.drainAt.x, P.drainAt.y, P.tb.z - 0.03); dg.name = 'coolant-drain'; P.drain = dg; root.add(dg);
      P.drain.visible = false;
      P.zAcc = 9;
    }

    /* ---- the wet grid: spread from the cut, run downhill, pool in pockets, run off the edges, dry slowly ---- */
    let STEP = 0.1;
    function wetStep(o) {
      let NX = P.NX, NY = P.NY, st = P.st, W = P.wet, PL = P.pool, Z = P.z, i, j, k, cx, cy, d;
      let dx = P.w / (NX - 1), dy = P.h / (NY - 1);
      if (P.zAcc > 0.4) { P.zAcc = 0; for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) Z[j * NX + i] = ui.surfaceAt(st.x0 + i * dx, st.y0 + j * dy); }
      let liquid = o.liquid, cap = o.kind === 'mist' ? 0.32 : 1, src = o.src;
      /* source: around the cutter (flood: where the jet lands; through the tool: from the cutter itself) */
      if (src) {
        let R = src.R * (o.kind === 'mist' ? 2.2 : 3.2) + 4;
        for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
          cx = st.x0 + i * dx - src.x; cy = st.y0 + j * dy - src.y; d = Math.sqrt(cx * cx + cy * cy);
          if (d < R) { k = j * NX + i; W[k] = Math.min(cap, W[k] + (1 - d / R) * (o.kind === 'mist' ? 0.08 : 0.9)); }
        }
      }
      /* air dries what it blows on */
      if (o.kind === 'air' && o.at) {
        for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) { cx = st.x0 + i * dx - o.at.x; cy = st.y0 + j * dy - o.at.y; d = cx * cx + cy * cy; if (d < 900) { k = j * NX + i; W[k] *= 0.82; PL[k] *= 0.9; } }
      }
      /* spread: the film creeps outward while liquid keeps coming, faster downhill */
      if (liquid) {
        let nw = new Float32Array(W);
        for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
          k = j * NX + i; let best = W[k], z0 = Z[k], nb = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]];
          for (let a = 0; a < 4; a++) { let ii = nb[a][0], jj = nb[a][1]; if (ii < 0 || jj < 0 || ii >= NX || jj >= NY) continue; let kk = jj * NX + ii, f = Z[kk] > z0 + 0.05 ? 0.97 : 0.93; if (W[kk] * f > best) best = W[kk] * f; }
          nw[k] = Math.min(cap, best);
        }
        W.set(nw);
      }
      /* pools: liquid collects where the floor lies below the top (pockets, slots) and levels out across the pocket */
      if (liquid && cap >= 1) {
        for (k = 0; k < NX * NY; k++) if (W[k] > 0.45 && st.z1 - Z[k] > 0.15) PL[k] = Math.min(1, PL[k] + STEP * 0.45);
        for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
          k = j * NX + i; if (st.z1 - Z[k] <= 0.15) continue;
          if (i > 0 && PL[k - 1] * 0.985 > PL[k]) PL[k] = PL[k - 1] * 0.985; if (j > 0 && PL[k - NX] * 0.985 > PL[k]) PL[k] = PL[k - NX] * 0.985;
        }
        for (j = NY - 1; j >= 0; j--) for (i = NX - 1; i >= 0; i--) {
          k = j * NX + i; if (st.z1 - Z[k] <= 0.15) continue;
          if (i < NX - 1 && PL[k + 1] * 0.985 > PL[k]) PL[k] = PL[k + 1] * 0.985; if (j < NY - 1 && PL[k + NX] * 0.985 > PL[k]) PL[k] = PL[k + NX] * 0.985;
        }
      }
      /* drying: slow when nothing comes (look rule) */
      if (!liquid) for (k = 0; k < NX * NY; k++) { W[k] = Math.max(0, W[k] - STEP * (o.kind === 'air' ? 0.02 : 0.004)); PL[k] = Math.max(0, PL[k] - STEP * 0.003); }
      for (k = 0; k < NX * NY; k++) { if (st.z1 - Z[k] <= 0.15) PL[k] *= 0.9; P.data[k * 4] = Math.round(clamp(W[k], 0, 1) * 255); P.data[k * 4 + 1] = Math.round(clamp(PL[k], 0, 1) * 255); P.data[k * 4 + 3] = 255; }
      P.tex.needsUpdate = true;
      /* the edges: how much runs off each side (only liquid that keeps coming runs) */
      let E = P.edge, run = liquid && cap >= 1 ? 1 : 0, sum = 0;
      for (i = 0; i < NX; i++) { E[0][i] = run * W[NX + i] * W[i]; E[1][i] = run * W[(NY - 2) * NX + i] * W[(NY - 1) * NX + i]; }
      for (j = 0; j < NY; j++) { E[2][j] = run * W[j * NX + 1] * W[j * NX]; E[3][j] = run * W[j * NX + NX - 2] * W[j * NX + NX - 1]; }
      P.sheets.forEach(function (mesh) {
        let k2 = mesh.userData.k, e = E[k2], g = mesh.geometry, aw = g.attributes.aW.array, pos = g.attributes.position.array, m = e.length, ii2;
        for (ii2 = 0; ii2 < m; ii2++) {
          let v = e[ii2]; aw[ii2 * 2] += (v - aw[ii2 * 2]) * 0.35; aw[ii2 * 2 + 1] = aw[ii2 * 2]; sum += aw[ii2 * 2];
          let p = mesh.userData.at(ii2), zt = k2 < 2 ? Z[(k2 === 0 ? 0 : (NY - 1) * NX) + ii2] : Z[ii2 * NX + (k2 === 2 ? 0 : NX - 1)];
          pos[ii2 * 6 + 2] = isFinite(zt) ? zt : st.z1; void p;
        }
        g.attributes.aW.needsUpdate = true; g.attributes.position.needsUpdate = true;
      });
      P.sheet = sum;
      /* the table: sheet water lands by its side and spreads; a runnel carries it to the drain; foam where it drains */
      let T = P.tb, LV = T.lev, tx, ty, tk;
      function tadd(x, y, v) { tx = Math.round((x - T.x0) / T.w * (T.NX - 1)); ty = Math.round((y - T.y0) / T.h * (T.NY - 1)); if (tx >= 0 && ty >= 0 && tx < T.NX && ty < T.NY) { tk = ty * T.NX + tx; LV[tk] = Math.min(1, LV[tk] + v); } }
      for (i = 0; i < NX; i++) { tadd(st.x0 + i * dx, st.y0 - 2, E[0][i] * 0.25); tadd(st.x0 + i * dx, st.y1 + 2, E[1][i] * 0.25); }
      for (j = 0; j < NY; j++) { tadd(st.x0 - 2, st.y0 + j * dy, E[2][j] * 0.25); tadd(st.x1 + 2, st.y0 + j * dy, E[3][j] * 0.25); }
      if (sum > 0.5) { for (let s = 0; s <= 24; s++) { let u = s / 24; tadd(st.x0 + (P.drainAt.x - st.x0) * u, P.drainAt.y + 3 * Math.sin(u * 7), 0.05); } }
      let nl = new Float32Array(LV);
      for (ty = 0; ty < T.NY; ty++) for (tx = 0; tx < T.NX; tx++) {
        tk = ty * T.NX + tx; let b2 = LV[tk];
        if (tx > 0) b2 = Math.max(b2, LV[tk - 1] * 0.8); if (tx < T.NX - 1) b2 = Math.max(b2, LV[tk + 1] * 0.8);
        if (ty > 0) b2 = Math.max(b2, LV[tk - T.NX] * 0.8); if (ty < T.NY - 1) b2 = Math.max(b2, LV[tk + T.NX] * 0.8);
        nl[tk] = sum > 0.5 ? b2 : Math.max(0, LV[tk] - STEP * 0.002);
      }
      LV.set(nl);
      let dxT = Math.round((P.drainAt.x - T.x0) / T.w * (T.NX - 1)), dyT = Math.round((P.drainAt.y - T.y0) / T.h * (T.NY - 1)), dl = LV[dyT * T.NX + dxT] || 0;
      P.drainLevel = dl; P.tableMax = 0;
      for (tk = 0; tk < LV.length; tk++) { P.tdata[tk * 4] = Math.round(LV[tk] * 255); P.tdata[tk * 4 + 1] = Math.round(clamp(dl * 1.6, 0, 1) * 255); P.tdata[tk * 4 + 3] = 255; if (LV[tk] > P.tableMax) P.tableMax = LV[tk]; }
      P.ttex.needsUpdate = true;
      P.drain.visible = P.tableMax > 0.05;
      P.dry = !liquid && !src && P.tableMax === 0 && sum < 1e-6 && !W.some(Boolean) && !PL.some((v) => v > 1e-6);
    }
    function clearWet() {
      if (!P) return;
      P.wet.fill(0); P.pool.fill(0); P.tb.lev.fill(0); P.data.fill(0); P.tdata.fill(0); P.tex.needsUpdate = true; P.ttex.needsUpdate = true; P.sheet = 0; P.drainLevel = 0; P.tableMax = 0;
      P.sheets.forEach(function (m) { m.geometry.attributes.aW.array.fill(0); m.geometry.attributes.aW.needsUpdate = true; }); P.drain.visible = false;
    }

    ui.on('scene', buildScene);
    ui.on('program', function () { clearWet(); steam.clear(); drops.clear(); mist.clear(); foam.clear(); sw.tool = null; sw.wet = null; sw.switching = false; });
    ui.on('tool', function () { sw.tool = null; sw.wet = null; sw.switching = false; });
    if (FX && FX.clear) { let fxClear = FX.clear; FX.clear = function () { let r = fxClear.apply(FX, arguments); clearWet(); steam.clear(); drops.clear(); mist.clear(); foam.clear(); return r; }; }

    /* ---------------------------------------------------------------- the frame */
    let lastFx = null, heat = 0, t = 0, steamAcc = 0, dropAcc = 0, mistAcc = 0, foamAcc = 0;
    let STEAM = [0.94, 0.96, 0.98], DROP = [0.84, 0.9, 0.94], MISTC = [0.9, 0.92, 0.9], FOAM = [0.98, 0.98, 0.96];
    ui.on('tick', function (dt, st) {
      if (!(dt > 0)) return;
      let S = ui.state, seg = st.seg, rm = reduced(), show = S.fxCool !== false, kind = liveKind();
      let running = !!st.running, spinning = !!(seg && seg.spindle), pos = st.pos;
      /* what fx.js still draws: its flood jet and nozzle for flood; the nozzle alone for mist and air */
      let fxk = kind === 'flood' ? 'jn' : (kind === 'mist' || kind === 'air') ? 'n' : '';
      if (FX && FX.set && fxk !== lastFx) { FX.set({ jet: fxk.indexOf('j') >= 0, nozzle: fxk.indexOf('n') >= 0 }); lastFx = fxk; }
      if (!rm) t += dt; if (P) P.U.uT.value = t;
      let sc = renderer.domElement.height / (2 * Math.tan((camera.fov || 40) * Math.PI / 360));
      steam.mat.uniforms.uScale.value = drops.mat.uniforms.uScale.value = mist.mat.uniforms.uScale.value = foam.mat.uniforms.uScale.value = sc;
      [steam.mesh, drops.mesh, mist.mesh, foam.mesh, air].forEach(function (m) { m.visible = show; });
      if (P) { let wet = show && !P.dry; if (P.film) P.film.visible = wet; P.table.visible = wet; P.sheets.forEach(function (m) { m.visible = wet; }); }
      let liquid = running && spinning && !!R.WET[kind], cutting = running && st.cutting && spinning && pos;
      /* the live verdict: switching = one tool's rough cuts both with and without liquid coolant */
      let z = window.TNC_ZONES ? TNC_ZONES.last : null;
      if (cutting && z && z.coolant && z.coolant.op === 'rough' && seg) {
        let wet = !!R.WET[kind];
        if (sw.tool === seg.tool && sw.wet !== null && sw.wet !== wet) sw.switching = true;
        sw.tool = seg.tool; sw.wet = wet;
      }
      showWhy();
      /* heat at the cut: the chip heat from chips.js (the force model), else a little */
      let ch = window.TNC_CHIPS && TNC_CHIPS.last, ht = cutting ? (ch && ch.heat != null ? ch.heat : 0.3) : 0;
      heat += (ht - heat) * Math.min(1, dt * 4);
      let R0 = seg ? Math.max(0.3, seg.toolR || 3) : 3;
      /* wet grid */
      if (P) {
        P.acc += dt * Math.min(4, Math.max(1, Math.pow(+S.speed || 1, 0.5))); P.zAcc += dt;
        while (P.acc >= STEP) {
          P.acc -= STEP;
          let src = running && spinning && pos && (R.WET[kind] || kind === 'mist') && pos.z < P.st.z1 + 25 ? { x: pos.x, y: pos.y, R: R0 } : null;
          if (P.dry && !src && !(kind === 'air' && running && pos)) continue;                  // nothing to spread, run off or dry
          wetStep({ kind: kind, liquid: liquid && pos && pos.z < P.st.z1 + 25, src: src, at: kind === 'air' && running && pos ? pos : null });
        }
      }
      /* steam: liquid coolant on a hot cut */
      if (show && cutting && liquid && heat > 0.2) {
        steamAcc += dt * (rm ? 0.3 : 1) * (12 + 60 * heat);
        while (steamAcc >= 1) {
          steamAcc -= 1; let an = rnd(0, Math.PI * 2), rr = R0 * rnd(0.4, 1.6), top = ui.surfaceAt(pos.x, pos.y);
          let zz = Math.max(pos.z, Math.min(top, pos.z + 6)) + rnd(0, 1.5);
          steam.add(pos.x + Math.cos(an) * rr, pos.y + Math.sin(an) * rr, zz, rm ? 0 : rnd(-8, 8), rm ? 0 : rnd(-8, 8), rm ? 0 : rnd(18, 45), rnd(1.4, 2.6), R0 * rnd(0.9, 1.3) + 3, R0 * rnd(2.6, 3.6) + 10, 0.3 + 0.25 * heat, 0);
        }
      } else steamAcc = 0;
      /* through the tool: a spray from the cutter itself */
      if (show && kind === 'through' && running && spinning && pos && !rm) {
        dropAcc += dt * (cutting ? 1600 : 800) * (q.drops / 1400);
        let sg = seg && seg.spindle < 0 ? -1 : 1;
        while (dropAcc >= 1) {
          dropAcc -= 1; let a2 = rnd(0, Math.PI * 2), sp = rnd(250, 800), tg = rnd(200, 600) * sg;
          let dx0 = pos.x + Math.cos(a2) * R0 * 0.9, dy0 = pos.y + Math.sin(a2) * R0 * 0.9, dz0 = ui.surfaceAt(pos.x + Math.cos(a2) * R0 * 1.6, pos.y + Math.sin(a2) * R0 * 1.6);
          drops.add(dx0, dy0, Math.max(pos.z, Math.min(isFinite(dz0) ? dz0 : pos.z, pos.z + 30)) + rnd(0.2, 1.5),
            Math.cos(a2) * sp + Math.sin(a2) * tg, Math.sin(a2) * sp - Math.cos(a2) * tg, rnd(600, 1500), rnd(0.25, 0.6), rnd(0.7, 1.3), rnd(0.5, 0.9), 0.85, 0);
        }
      } else dropAcc = 0;
      /* mist and air: from fx.js's nozzle position toward the cutter */
      let nz = null;
      if (pos && (kind === 'mist' || kind === 'air')) { nz = { x: pos.x + 0.78 * (R0 + 36), y: pos.y + 0.625 * (R0 + 36), z: pos.z + 60 }; }
      if (show && kind === 'mist' && running && spinning && nz && !rm) {
        mistAcc += dt * 160 * (q.mist / 400);
        while (mistAcc >= 1) {
          mistAcc -= 1; let u0 = rnd(0, 0.15), ex = pos.x + 0.78 * R0 * 0.9, ey = pos.y + 0.625 * R0 * 0.9, ez = pos.z + 3, L2 = 0.45;
          mist.add(nz.x + (ex - nz.x) * u0, nz.y + (ey - nz.y) * u0, nz.z + (ez - nz.z) * u0, (ex - nz.x) / L2 + rnd(-15, 15), (ey - nz.y) / L2 + rnd(-15, 15), (ez - nz.z) / L2 + rnd(-10, 10), rnd(0.7, 1.4), rnd(1, 2), rnd(7, 14), 0.2, 0);
        }
      } else mistAcc = 0;
      airOn = show && kind === 'air' && running && spinning && nz ? 1 : 0;
      /* air: the blast throws dust and spray off the cut, away from the nozzle */
      if (airOn && cutting && !rm) {
        mistAcc += dt * 90 * (q.mist / 400);
        while (mistAcc >= 1) {
          mistAcc -= 1; let ux = -0.78, uy = -0.625, aa = rnd(-0.9, 0.9), ca = Math.cos(aa), sa = Math.sin(aa), sp2 = rnd(150, 450);
          mist.add(pos.x + rnd(-R0, R0), pos.y + rnd(-R0, R0), Math.max(pos.z, ui.surfaceAt(pos.x, pos.y)) + rnd(0.5, 2), (ux * ca - uy * sa) * sp2, (ux * sa + uy * ca) * sp2, rnd(20, 120), rnd(0.5, 1.1), rnd(2, 4), rnd(9, 18), 0.55, 1);
        }
      }
      /* foam at the drain while the table drains */
      if (show && P && P.drainLevel > 0.15) {
        foamAcc += dt * 30 * P.drainLevel * (rm ? 0 : 1);
        if (rm && foam.n < q.foam * 0.6) foamAcc += 50;
        while (foamAcc >= 1) {
          foamAcc -= 1; let fa = rnd(0, Math.PI * 2), fr = P.drainAt.r * rnd(0.85, 2.6);
          foam.add(P.drainAt.x + Math.cos(fa) * fr, P.drainAt.y + Math.sin(fa) * fr, P.tb.z + 0.15, rm ? 0 : rnd(-2, 2), rm ? 0 : rnd(-2, 2), 0, rm ? 1e9 : rnd(2, 5), rnd(0.6, 2.2), rnd(0.8, 2.6), 0.9, 0);
        }
      }
      /* move */
      let i, i3, G = 9810;
      for (i = steam.n - 1; i >= 0; i--) { steam.age[i] += dt; if (steam.age[i] >= steam.life[i]) { steam.kill(i); continue; } i3 = i * 3; steam.p[i3] += steam.v[i3] * dt; steam.p[i3 + 1] += steam.v[i3 + 1] * dt; steam.p[i3 + 2] += steam.v[i3 + 2] * dt; steam.v[i3 + 2] *= Math.exp(-0.6 * dt); }
      for (i = mist.n - 1; i >= 0; i--) { mist.age[i] += dt; if (mist.age[i] >= mist.life[i]) { mist.kill(i); continue; } i3 = i * 3; let dm = Math.exp(-4 * dt); mist.v[i3] *= dm; mist.v[i3 + 1] *= dm; mist.v[i3 + 2] *= dm; mist.p[i3] += mist.v[i3] * dt; mist.p[i3 + 1] += mist.v[i3 + 1] * dt; mist.p[i3 + 2] += mist.v[i3 + 2] * dt; }
      for (i = drops.n - 1; i >= 0; i--) {
        drops.age[i] += dt; if (drops.age[i] >= drops.life[i]) { drops.kill(i); continue; }
        i3 = i * 3; drops.v[i3 + 2] -= G * dt; let dr = Math.exp(-4 * dt); drops.v[i3] *= dr; drops.v[i3 + 1] *= dr;
        drops.p[i3] += drops.v[i3] * dt; drops.p[i3 + 1] += drops.v[i3 + 1] * dt; drops.p[i3 + 2] += drops.v[i3 + 2] * dt;
        let sz = ui.surfaceAt(drops.p[i3], drops.p[i3 + 1]); if (typeof sz === 'number' && drops.v[i3 + 2] < 0 && drops.p[i3 + 2] < sz) drops.kill(i);
      }
      for (i = foam.n - 1; i >= 0; i--) { foam.age[i] += dt; if (foam.age[i] >= foam.life[i]) { foam.kill(i); continue; } i3 = i * 3; foam.p[i3] += foam.v[i3] * dt; foam.p[i3 + 1] += foam.v[i3 + 1] * dt; }
      steam.write(STEAM, function (u) { return Math.min(1, u * 6) * (1 - u) * (1 - u); });
      mist.write(MISTC, function (u) { return Math.min(1, u * 8) * (1 - u); });
      drops.write(DROP, function (u) { return 1 - u * u; });
      foam.write(FOAM, function (u) { return Math.min(1, u * 5) * (u > 0.85 ? (1 - u) / 0.15 : 1); });
      /* air: short fast streaks along the blast */
      let ap = airPos.array, ac = airCol.array, nA = 0;
      if (airOn && !rm) {
        for (i = 0; i < AIRN; i++) {
          /* along the blast to the cutter, then on past it, skimming the part (the air carries on) */
          airT[i] += dt * rnd(1.6, 2.6); if (airT[i] > 1.9) airT[i] -= 1.9;
          let u1 = airT[i], u2 = u1 + 0.14, jx = ((i * 7) % 9 - 4) * 1.4, jy = ((i * 3) % 9 - 4) * 1.4;
          let ex2 = pos.x + 0.78 * R0 * 0.9, ey2 = pos.y + 0.625 * R0 * 0.9, ez2 = Math.max(pos.z, ui.surfaceAt(pos.x, pos.y)) + 2;
          let at = function (u) { let k = Math.min(u, 1), x = nz.x + (ex2 - nz.x) * u + jx * u, y = nz.y + (ey2 - nz.y) * u + jy * u, z = u <= 1 ? nz.z + (ez2 - nz.z) * k : ez2 + (u - 1) * 6; return [x, y, z]; };
          let A1 = at(u1), A2 = at(u2);
          ap.set([A1[0], A1[1], A1[2], A2[0], A2[1], A2[2]], nA * 6);
          let fade = u1 < 1 ? 0.9 : 0.9 * (1.9 - u1) / 0.9;
          ac.set([0.85, 0.93, 1, 0.1, 0.92, 0.97, 1, fade], nA * 8); nA++;
        }
      }
      airPos.needsUpdate = true; airCol.needsUpdate = true; airGeo.setDrawRange(0, nA * 2);
      api.state = { kind: prefs.kind, live: kind, liquid: liquid, switching: sw.switching, heat: heat, reduced: rm,
        wet: P ? P.wet.reduce(function (a, b) { return a + b; }, 0) / P.wet.length : 0, pool: P ? Math.max.apply(null, P.pool) : 0,
        sheet: P ? P.sheet || 0 : 0, table: P ? P.tableMax || 0 : 0, drain: P ? P.drainLevel || 0 : 0,
        steam: steam.n, drops: drops.n, mist: mist.n, foam: foam.n, air: nA, line: lastWhy };
    });
  });
  return api;
})();
