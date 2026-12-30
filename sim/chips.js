/* ==========================================================================
 * TNC 426 simulator  --  chips.js
 * Chips and sparks from the force model (P3 part 5). The shape, size, heat colour, spark count and haze of every chip
 * come from the engine's live answer for the cut (tnc-core force.rs zone(), read from TNC_ZONES.last: the mean chip
 * thickness hm, the cutting speed vc, kc and the cutting power Pc, and the tool maker's window checks). No second model.
 *
 *   shape   when (P3 part 5; per-group facts from Sandvik's workpiece-materials page)
 *   coil    steel, stainless or aluminium at the right feed: a spring, bright, clean edges
 *   curl    a light milling cut in aluminium (thin chip or a narrow cut): the comma chip
 *   c       steel at a good feed (a thick chip): short, thick, straw to blue from heat
 *   ribbon  a ductile metal whose feed is under the tool maker's window (engine: fz check "rub"): strings that do not
 *           break, wrap the tool and drag across the part
 *   saw     titanium and nickel alloys (Inconel): segmented, jagged back edge, hot colours
 *   crumb   grey cast iron and brass: short dark grains and a dust haze (a rubbing feed makes finer dust)
 *   smear   low speed in sticky steel (engine: vc check "bue"): torn surface, metal stuck on the edge
 *
 * Sparks only where they are real (P3 part 5b): dry steel at high speed, cast iron (short, orange), titanium (white,
 * bright); none in aluminium, brass, stainless or Inconel; a crash keeps fx.js's burst. Count and brightness follow the
 * cutting power Pc from the engine. Liquid coolant at the cut (M8 with flood or through the tool on the Cutting forces
 * card, coolant.js) means no sparks; oil mist, air and dry keep them (quench()).
 *
 * LOOK RULES, NOT DATA: the chip thickness where a steel chip turns from coil to C (0.06 mm), where an aluminium cut
 * counts as light (hm under 0.04 mm or ae under 0.3 D), the heat index kc x sqrt(vc) that picks the temper colour, and
 * the spark threshold for steel are picked by eye so the shapes read; the tool maker's chip-form charts that would set
 * them are not in the repo. They pick a picture, never a number shown to the user. Without a force answer (a ball mill,
 * a plunge, a material with no force row) the chip keeps its material's shape, a plain colour and no sparks, and the
 * card says the force model has no answer here.
 *
 * Drawn as lit, flat-shaded 3-D shapes (InstancedMesh, one draw per shape) that reflect the shop's environment map;
 * chip colours are sRGB numbers, converted to linear here. Sparks are camera-facing streaks (an opaque core in the spark's
 * colour under an additive halo) with a small bright head, starting at the top of the cut, short enough to stay on a
 * 100 mm part; titanium streaks burst into short children; a point light throws their glow on what is near. Chips pile
 * up on the part (a 2 mm height grid, so chips rest on chips; the cutter takes the pile where it passes) and stay until
 * the pool is full (the oldest goes first) or the run is reset. Reduced motion: chips appear
 * already lying by the cut, no flight, no tumbling, no flying sparks. The quality setting sets how many.
 *
 * A plugin on the ui.js bus. It tells fx.js to stop its own cutting chips and sparks (fx.set({cut:false})); deleting
 * this file and its MODULES line in build.py gives the old fx.js chips back. Exposes TNC_CHIPS (model, state).
 * ========================================================================== */
var TNC_CHIPS = (function () {
  'use strict';

  /* ---------------------------------------------------------------- the model (pure: node tests call it) */
  let GROUP = { aluminium: 'al', aerospace: 'al', brass: 'brass', steel: 'steel', ground: 'steel', stainless: 'stainless',
    'cast-iron': 'iron', cast: 'iron', titanium: 'ti', turbine: 'ni' };
  let DUCTILE = { al: 1, steel: 1, stainless: 1, ti: 1, ni: 1 };
  let SHAPES = ['coil', 'curl', 'c', 'ribbon', 'saw', 'crumb', 'smear'];
  let DEFAULT = { al: 'curl', brass: 'crumb', steel: 'coil', stainless: 'coil', iron: 'crumb', ti: 'saw', ni: 'saw' };
  let TEMPER = { steel: 1, stainless: 1, ti: 1, ni: 1 };          // these chips take temper (oxide) colours

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function check(r, what) { if (!r || !r.checks) return null; for (let i = 0; i < r.checks.length; i++) if (r.checks[i].what === what) return r.checks[i]; return null; }

  /* o = {material: preset id, r: the engine's zone answer or null, m: the measured cut {d, ae, ap, vf, n} or null, coolant}
     -> {shape, group, why, known, size (mm), rate (chips/s), heat 0..1 or null, sparks (per s), spark: kind, haze (per s)} */
  function model(o) {
    o = o || {};
    let g = GROUP[o.material] || 'steel', r = o.r || null, m = o.m || null, f = r && r.forces ? r.forces : null;
    let hm = r && r.hm != null && isFinite(r.hm) ? r.hm : null, vc = r && isFinite(r.vc) ? r.vc : null;
    let d = m && m.d > 0 ? m.d : 6, ae = m && m.ae > 0 ? m.ae : d / 2, ap = m && m.ap > 0 ? m.ap : 1;
    let out = { group: g, shape: DEFAULT[g], why: f ? 'group' : 'nodata', known: !!f, hm: hm, vc: vc,
      power: f ? f.power : null, kc: f ? f.kc : null, heat: null, sparks: 0, spark: null, haze: 0, size: 0, rate: 0 };
    let cfz = check(r, 'fz'), cvc = check(r, 'vc');
    if (cvc && cvc.state === 'over' && cvc.why === 'bue') { out.shape = 'smear'; out.why = 'bue'; }
    else if (cfz && cfz.state === 'over') { out.shape = DUCTILE[g] ? 'ribbon' : 'crumb'; out.why = DUCTILE[g] ? 'rub' : 'dust'; }
    else if (f && hm != null) {
      if (g === 'al') out.shape = (hm < 0.04 || ae < 0.3 * d) ? 'curl' : 'coil';
      else if (g === 'steel') out.shape = hm >= 0.06 ? 'c' : 'coil';
    }
    /* size: the chip grows with the cutter and the chip thickness (look scale, mm on screen) */
    out.size = clamp(0.8 + 0.08 * d + (hm != null ? 6 * hm : 0.3), 1.0, 3.8);
    /* rate: the volume cut per minute, Q = ae ap vf / 1000 cm³/min (Sandvik, milling formulas) */
    let q = m && m.vf > 0 ? ae * ap * m.vf / 1000 : 4;
    out.rate = clamp(22 + 16 * Math.sqrt(q), 18, 110);
    if (out.shape === 'crumb') { out.rate *= out.why === 'dust' ? 2.6 : 2; out.size *= out.why === 'dust' ? 0.22 : 0.34; out.haze = out.why === 'dust' ? 80 : g === 'brass' ? 60 : 40; }
    if (out.shape === 'ribbon') out.rate *= 0.25;
    if (out.shape === 'saw') { out.rate *= 0.6; out.size *= 0.75; }
    if (out.shape === 'smear') out.rate *= 0.3;
    if (f && vc != null) {
      /* heat index: specific cutting energy (kc, N/mm² = mJ/mm³) times the square root of the speed; a rubbing edge runs hotter */
      out.heat = clamp(f.kc / 1000 * Math.sqrt(Math.max(vc, 0) / 100) / 5 + (out.why === 'rub' ? 0.22 : 0) - (out.why === 'bue' ? 0.2 : 0), 0, 1);
      if (!o.coolant && f.power > 0) {
        let p = f.power;
        if (g === 'iron') { out.spark = 'iron'; out.sparks = clamp(p * 70, 14, 320); }
        else if (g === 'ti') { out.spark = 'ti'; out.sparks = clamp(p * 200, 40, 500);   /* count follows the power: a rubbing cut throws few */ }
        else if (g === 'steel' && out.heat >= 0.6) { out.spark = 'steel'; out.sparks = clamp(p * 50, 10, 260); }
      }
    }
    return out;
  }

  /* the plain line on the card (English is the key; sv and sr below) */
  let LINE = {
    coil: 'Chips: small tight coils, bright, clean edges.',
    curl: 'Chips: flat curls, a light cut in aluminium.',
    c: 'Chips: short thick C chips, {heat} from the heat.',
    ribbon: "Chips: long ribbons that do not break: the feed is under the tool maker's window, the edge rubs.",
    saw: 'Chips: sawtooth segments, hot.',
    crumb: 'Chips: short grains and dust.',
    dust: "Chips: fine dust: the feed is under the tool maker's window, the edge rubs.",
    smear: "Chips: torn and smeared, metal sticks on the edge: the speed is under the tool maker's window.",
    sparks: 'Sparks from {p} kW of cutting power.',
    nodata: 'No force answer here, so the chip keeps its material\'s shape, no heat colour and no sparks.'
  };
  let HEATW = ['bright', 'straw', 'brown', 'blue'];
  let TX = {
    sv: {
      'Chips: small tight coils, bright, clean edges.': 'Spånor: små täta spiraler, blanka, rena kanter.',
      'Chips: flat curls, a light cut in aluminium.': 'Spånor: platta lockar, ett lätt skär i aluminium.',
      'Chips: short thick C chips, {heat} from the heat.': 'Spånor: korta tjocka C-spånor, {heat} av värmen.',
      "Chips: long ribbons that do not break: the feed is under the tool maker's window, the edge rubs.": 'Spånor: långa band som inte bryts: matningen är under verktygstillverkarens fönster, eggen gnider.',
      'Chips: sawtooth segments, hot.': 'Spånor: sågtandade segment, heta.',
      'Chips: short grains and dust.': 'Spånor: korta korn och damm.',
      "Chips: fine dust: the feed is under the tool maker's window, the edge rubs.": 'Spånor: fint damm: matningen är under verktygstillverkarens fönster, eggen gnider.',
      "Chips: torn and smeared, metal sticks on the edge: the speed is under the tool maker's window.": 'Spånor: rivna och kladdiga, metall fastnar på eggen: hastigheten är under verktygstillverkarens fönster.',
      'Sparks from {p} kW of cutting power.': 'Gnistor från {p} kW skäreffekt.',
      "No force answer here, so the chip keeps its material's shape, no heat colour and no sparks.": 'Inget kraftsvar här, så spånan behåller materialets form, ingen värmefärg och inga gnistor.',
      bright: 'blanka', straw: 'halmgula', brown: 'bruna', blue: 'blå'
    },
    sr: {
      'Chips: small tight coils, bright, clean edges.': 'Strugotina: male guste spirale, sjajne, čistih ivica.',
      'Chips: flat curls, a light cut in aluminium.': 'Strugotina: ravni uvojci, lak rez u aluminijumu.',
      'Chips: short thick C chips, {heat} from the heat.': 'Strugotina: kratke debele C strugotine, {heat} od toplote.',
      "Chips: long ribbons that do not break: the feed is under the tool maker's window, the edge rubs.": 'Strugotina: duge trake koje se ne lome: pomak je ispod prozora proizvođača alata, sečivo trlja.',
      'Chips: sawtooth segments, hot.': 'Strugotina: testerasti segmenti, vreli.',
      'Chips: short grains and dust.': 'Strugotina: kratka zrna i prašina.',
      "Chips: fine dust: the feed is under the tool maker's window, the edge rubs.": 'Strugotina: fina prašina: pomak je ispod prozora proizvođača alata, sečivo trlja.',
      "Chips: torn and smeared, metal sticks on the edge: the speed is under the tool maker's window.": 'Strugotina: pocepana i razmazana, metal se lepi na sečivo: brzina je ispod prozora proizvođača alata.',
      'Sparks from {p} kW of cutting power.': 'Varnice od {p} kW snage rezanja.',
      "No force answer here, so the chip keeps its material's shape, no heat colour and no sparks.": 'Ovde nema odgovora za silu, pa strugotina zadržava oblik materijala, bez boje toplote i bez varnica.',
      bright: 'sjajne', straw: 'slamnate', brown: 'smeđe', blue: 'plave'
    }
  };
  function heatWord(h) { return h == null ? HEATW[0] : HEATW[h < 0.35 ? 0 : h < 0.55 ? 1 : h < 0.72 ? 2 : 3]; }
  function say(c, lang, comma) {
    let d = TX[lang] || {}, tr = function (s) { return Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s; };
    let key = c.why === 'nodata' ? null : (c.why === 'dust' ? 'dust' : c.shape);
    let s = key ? tr(LINE[key]).replace('{heat}', tr(heatWord(c.heat))) : tr(LINE.nodata);
    if (c.why === 'nodata') s = tr(LINE[c.shape === 'crumb' ? 'crumb' : c.shape]).replace('{heat}', tr(heatWord(null))) + ' ' + s;
    if (c.sparks > 0 && c.power != null) { let p = c.power.toFixed(c.power >= 10 ? 0 : 1); s += ' ' + tr(LINE.sparks).replace('{p}', comma ? p.replace('.', ',') : p); }
    return s;
  }

  /* does the coolant at the cut quench the sparks? Only liquid does: the coolant rule table's WET kinds (flood, through
     the tool; sim/coolant-rules.js). Oil mist and air blow, dry is dry: sparks stay. Without the coolant module M8 means
     flood. on: the program has coolant on (M8/M13/M14); kind: the kind picked on the Cutting forces card. */
  function quench(on, kind, rules) { if (!on) return false; if (!rules || !rules.WET || kind == null) return true; return !!rules.WET[kind]; }

  let api = { model: model, say: say, quench: quench, shapes: SHAPES, last: null, state: null };
  if (typeof window === 'undefined') return api;

  /* ---------------------------------------------------------------- the look */
  let G = 9810, TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hash(x, y, z) { let s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }

  /* temper colours on steel and titanium chips (bright metal, straw, brown, purple, blue): a look ramp, not data */
  let TEMP = [[0.0, null], [0.35, [0.78, 0.64, 0.38]], [0.55, [0.55, 0.37, 0.21]], [0.68, [0.36, 0.26, 0.40]], [0.82, [0.21, 0.27, 0.50]], [1.0, [0.24, 0.36, 0.60]]];
  function chipColour(base, group, h, out) {
    out[0] = base[0]; out[1] = base[1]; out[2] = base[2];
    if (h == null || !TEMPER[group] || h < 0.3) return out;
    let i, a, b, u;
    for (i = 1; i < TEMP.length; i++) if (h <= TEMP[i][0]) break;
    i = Math.min(i, TEMP.length - 1);
    a = TEMP[i - 1][1] || base; b = TEMP[i][1]; u = clamp((h - TEMP[i - 1][0]) / (TEMP[i][0] - TEMP[i - 1][0]), 0, 1);
    out[0] = a[0] + (b[0] - a[0]) * u; out[1] = a[1] + (b[1] - a[1]) * u; out[2] = a[2] + (b[2] - a[2]) * u;
    return out;
  }

  window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || [];
  window.TNC_UI_PLUGINS.push(function (ui) {
    let THREE = ui.THREE, scene = ui.scene;
    if (!THREE || !scene) return;
    let FX = window.TNC_FX && TNC_FX.instance;
    if (FX && FX.set) FX.set({ cut: false });
    let LK = (+THREE.REVISION >= 155) ? Math.PI : 1;

    function reduced() { try { return window.TNC_SETTINGS ? TNC_SETTINGS.reducedMotion() : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function quality() { try { return (window.TNC_SETTINGS && TNC_SETTINGS.get('quality')) || 'high'; } catch (e) { return 'high'; } }
    let CAP = { low: 260, medium: 700, high: 1400 }, SPARKCAP = { low: 200, medium: 450, high: 900 };
    let cap = CAP[quality()] || CAP.high, sparkCap = SPARKCAP[quality()] || SPARKCAP.high;

    let root = new THREE.Group(); root.name = 'TNC_CHIPS'; scene.add(root);

    /* ---- geometry: a band of box section along a path; sharp edges come from flat shading ---- */
    function band(n, at) {
      let pos = [], idx = [], k, j, P = new THREE.Vector3(), Q = new THREE.Vector3(), T = new THREE.Vector3(), W = new THREE.Vector3(), N = new THREE.Vector3();
      for (k = 0; k <= n; k++) {
        let t = k / n, a = at(t), b = at(Math.min(1, t + 1e-3)), c0 = at(Math.max(0, t - 1e-3));
        P.fromArray(a.p); T.fromArray(b.p).sub(Q.fromArray(c0.p)).normalize();
        W.fromArray(a.w); W.addScaledVector(T, -W.dot(T)).normalize(); N.crossVectors(T, W).normalize();
        let hw = a.wd / 2, ht = a.th / 2;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { pos.push(P.x + W.x * hw * s[0] + N.x * ht * s[1], P.y + W.y * hw * s[0] + N.y * ht * s[1], P.z + W.z * hw * s[0] + N.z * ht * s[1]); });
      }
      for (k = 0; k < n; k++) for (j = 0; j < 4; j++) {
        let a0 = k * 4 + j, a1 = k * 4 + (j + 1) % 4, b0 = a0 + 4, b1 = a1 + 4;
        idx.push(a0, b0, a1, a1, b0, b1);
      }
      idx.push(0, 1, 2, 0, 2, 3); let e = n * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); geo.center();
      return geo;
    }
    let Z = [0, 0, 1];
    function arcGeo(sweep, r0, r1, wd0, wd1, th0, th1, n) {
      return band(n, function (t) { let a = t * sweep, r = r0 + (r1 - r0) * t; return { p: [r * Math.cos(a), r * Math.sin(a), 0], w: Z, wd: wd0 + (wd1 - wd0) * t, th: th0 + (th1 - th0) * t }; });
    }
    function sawGeo() {
      let sh = new THREE.Shape(), A = 1.25 * Math.PI, teeth = 11, i, a, r;
      for (i = 0; i <= teeth * 2; i++) { a = i / (teeth * 2) * A; r = i % 2 ? 0.52 : 0.43; if (i === 0) sh.moveTo(r * Math.cos(a), r * Math.sin(a)); else sh.lineTo(r * Math.cos(a), r * Math.sin(a)); }
      for (i = 24; i >= 0; i--) { a = i / 24 * A; sh.lineTo(0.3 * Math.cos(a), 0.3 * Math.sin(a)); }
      let g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 4 }); g.center(); return g;
    }
    function lumpGeo(flat) {
      let g = flat ? (function () {
        let sh = new THREE.Shape(), i, a, r;
        for (i = 0; i < 11; i++) { a = i / 11 * TAU; r = 0.32 + 0.22 * hash(i, 3, 7); if (i === 0) sh.moveTo(r * Math.cos(a), r * Math.sin(a)); else sh.lineTo(r * Math.cos(a), r * Math.sin(a)); }
        return new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false });
      })() : new THREE.IcosahedronGeometry(0.5, 0);
      let p = g.attributes.position, i2, x, y, z, s;
      for (i2 = 0; i2 < p.count; i2++) {
        x = p.getX(i2); y = p.getY(i2); z = p.getZ(i2); s = 0.72 + 0.5 * hash(x.toFixed(3), y.toFixed(3), z.toFixed(3));
        if (flat) p.setXY(i2, x * (0.9 + 0.2 * hash(y, x, 1)), y); else p.setXYZ(i2, x * s, y * s * 0.8, z * s);
      }
      g.computeVertexNormals(); g.center(); return g;
    }
    /* a grain: an angular shard, flat in y, long in z; each instance stretches z, so some are needles, some flakes */
    function shardGeo() {
      let ring = 5, v = [], pos = [], k, a, j;
      for (k = 0; k < ring; k++) { a = (k + 0.35 * hash(k, 5, 9)) / ring * TAU; v.push([Math.cos(a) * (0.34 + 0.2 * hash(k, 1, 3)), Math.sin(a) * (0.12 + 0.07 * hash(k, 2, 8)), (hash(k, 7, 1) - 0.5) * 0.3]); }
      let tip = [0.08 * (hash(1, 1, 1) - 0.5), 0.03, 0.5], tail = [0.1 * (hash(2, 2, 2) - 0.5), -0.02, -0.42];
      for (k = 0; k < ring; k++) { j = (k + 1) % ring; pos.push.apply(pos, tip.concat(v[k], v[j])); pos.push.apply(pos, tail.concat(v[j], v[k])); }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.center(); return g;
    }
    /* a smear patch: a flat torn flake, long along x (laid along the feed) */
    function smearGeo() { let g = lumpGeo(true); g.scale(1.8, 1, 1); return g; }
    let GEO = {
      coil: band(90, function (t) { let a = t * 3.2 * TAU; return { p: [0.26 * Math.cos(a), 0.26 * Math.sin(a), t * 0.62], w: Z, wd: 0.15, th: 0.045 }; }),
      curl: arcGeo(1.25 * Math.PI, 0.26, 0.48, 0.34, 0.14, 0.05, 0.025, 30),
      c: arcGeo(1.35 * Math.PI, 0.3, 0.32, 0.26, 0.24, 0.12, 0.1, 30),
      c9: arcGeo(1.9 * Math.PI, 0.34, 0.16, 0.26, 0.2, 0.12, 0.09, 40),       /* the 6-9 chip: the radius shrinks along the arc */
      ribbon: band(120, function (t) { let a = t * 5 * TAU, r = 0.16 + 0.05 * Math.sin(t * 9); return { p: [r * Math.cos(a), r * Math.sin(a), t * 2.6 + 0.08 * Math.sin(t * 17)], w: [Math.cos(a), Math.sin(a), 0.4], wd: 0.11, th: 0.02 }; }),
      saw: sawGeo(),
      crumb: shardGeo(),
      smear: smearGeo(),
      lump: lumpGeo(false)
    };
    /* how a shape lies on the part, and how far its centre sits above the surface (in chip sizes) */
    let LIE = { coil: [Math.PI / 2, 0.27], curl: [0, 0.18], c: [0, 0.21], c9: [0, 0.21], ribbon: [Math.PI / 2, 0.2], saw: [0, 0.16], crumb: [Math.PI / 2, 0.15], smear: [0, 0.03] };
    let LOOK = { coil: [0.9, 0.26], curl: [0.9, 0.3], c: [0.85, 0.34], c9: [0.85, 0.34], ribbon: [0.9, 0.28], saw: [0.8, 0.42], crumb: [0.35, 0.82], smear: [0.3, 0.85] };

    /* ---- one instanced pool per shape; a hot chip glows through an extra emissive attribute ---- */
    let mats = [], mtx = new THREE.Matrix4(), vS = new THREE.Vector3(), vP = new THREE.Vector3(), qT = new THREE.Quaternion(), eT = new THREE.Euler(), col = new THREE.Color();
    function glowMaterial(metal, rough) {
      let m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: metal, roughness: rough, flatShading: true, envMapIntensity: 1.15 });
      m.onBeforeCompile = function (sh) {
        sh.vertexShader = 'attribute vec3 aGlow;\nvarying vec3 vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = aGlow;');
        sh.fragmentShader = 'varying vec3 vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vGlow;');
      };
      mats.push(m); return m;
    }
    function Pool(shape) {
      this.shape = shape; this.n = 0; this.head = 0;
      let geo = GEO[shape].clone();
      this.glow = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.glow.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aGlow', this.glow);
      this.mesh = new THREE.InstancedMesh(geo, glowMaterial(LOOK[shape][0], LOOK[shape][1]), cap);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.frustumCulled = false;
      this.mesh.setColorAt(0, col.setRGB(1, 1, 1)); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.mesh.name = 'chips-' + shape;
      root.add(this.mesh);
      this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.w = new Float32Array(cap * 3);
      this.q = []; for (let i = 0; i < cap; i++) this.q.push(new THREE.Quaternion());
      this.s = new Float32Array(cap); this.sz = new Float32Array(cap); this.age = new Float32Array(cap);
      this.g0 = new Float32Array(cap * 3); this.st = new Uint8Array(cap);      // st: 0 flying, 1 resting, 2 gone
      this.bounced = new Uint8Array(cap); this.wall = new Uint8Array(cap);   /* wall: a smear patch stuck on the slot wall */
    }
    Pool.prototype.add = function () {
      let i = this.head; this.head = (this.head + 1) % cap; if (this.n < cap) this.n++;
      this.mesh.count = this.n; this.age[i] = 0; this.bounced[i] = 0; this.wall[i] = 0; return i;
    };
    Pool.prototype.write = function (i) {
      let i3 = i * 3;
      vP.set(this.p[i3], this.p[i3 + 1], this.p[i3 + 2]);
      let s = this.st[i] === 2 ? 0 : this.s[i];
      vS.set(s, s, s * this.sz[i]);
      mtx.compose(vP, this.q[i], vS); this.mesh.setMatrixAt(i, mtx);
    };
    Pool.prototype.clear = function () { this.n = 0; this.head = 0; this.mesh.count = 0; };
    let POOLS = SHAPES.concat(['c9']), pools = {}; POOLS.forEach(function (s) { pools[s] = new Pool(s); });

    /* the pile: a coarse height grid (2 mm cells) of rested chips, so chips come to rest on chips */
    let HEAP = new Map(), HC = 2;
    function hkey(x, y) { return Math.floor(x / HC) * 100003 + Math.floor(y / HC); }
    function heapAt(x, y) { return HEAP.get(hkey(x, y)) || 0; }
    function heapClear(x, y, r) {        /* the cutter takes the pile with it where it passes */
      if (!HEAP.size) return;
      let x0 = Math.floor((x - r) / HC), x1 = Math.floor((x + r) / HC), y0 = Math.floor((y - r) / HC), y1 = Math.floor((y + r) / HC), a, b;
      for (a = x0; a <= x1; a++) for (b = y0; b <= y1; b++) HEAP.delete(a * 100003 + b);
    }

    /* ---- sparks: streaks with a bright head, additive, and a light that throws their glow on what is near ---- */
    let spP = new Float32Array(sparkCap * 3), spV = new Float32Array(sparkCap * 3), spA = new Float32Array(sparkCap), spL = new Float32Array(sparkCap), spK = new Uint8Array(sparkCap), spN = 0;
    /* each streak is a camera-facing quad: an opaque core in the spark's own colour (normal blending, not tone mapped, so
       it stays orange or white on a light part) over a wider additive halo */
    /* across the streak: bright in the middle, fading to nothing at the edges (a glow, not a flat sliver) */
    function profile(sharp) {
      let cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; let c2 = cv.getContext('2d'), gr = c2.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5 - sharp, 'rgba(255,255,255,' + (sharp < 0.2 ? 0.9 : 0.35) + ')'); gr.addColorStop(0.5, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5 + sharp, 'rgba(255,255,255,' + (sharp < 0.2 ? 0.9 : 0.35) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c2.fillStyle = gr; c2.fillRect(0, 0, 64, 4); return new THREE.CanvasTexture(cv);
    }
    function quadMesh(blend, order, sharp) {
      let g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(sparkCap * 12), 3), cl = new THREE.BufferAttribute(new Float32Array(sparkCap * 16), 4), idx = [], uv = new Float32Array(sparkCap * 8);
      for (let k = 0; k < sparkCap; k++) { let a = k * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); uv.set([0, 0.5, 1, 0.5, 0, 0.5, 1, 0.5], k * 8); }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      pos.setUsage(THREE.DynamicDrawUsage); cl.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', pos); g.setAttribute('color', cl); g.setIndex(idx); g.setDrawRange(0, 0);
      let m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: profile(sharp), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: blend }));
      m.frustumCulled = false; m.renderOrder = order; root.add(m);
      return { geo: g, pos: pos, col: cl };
    }
    let spHalo = quadMesh(THREE.AdditiveBlending, 6, 0.28), spCore = quadMesh(THREE.NormalBlending, 7, 0.15);
    let hdGeo = new THREE.BufferGeometry(), hdPos = new THREE.BufferAttribute(new Float32Array(sparkCap * 3), 3), hdCol = new THREE.BufferAttribute(new Float32Array(sparkCap * 3), 3);
    hdPos.setUsage(THREE.DynamicDrawUsage); hdCol.setUsage(THREE.DynamicDrawUsage); hdGeo.setAttribute('position', hdPos); hdGeo.setAttribute('color', hdCol); hdGeo.setDrawRange(0, 0);
    /* per kind (look values): tail and head colour (sRGB), life (s), speed (mm/s), drag (1/s), streak (s of motion), core
       width (mm), children (share of streaks that burst into 1-2 short sparks at their end: titanium's white burst) */
    function lin(c) { col.setRGB(c[0], c[1], c[2]).convertSRGBToLinear(); return [col.r, col.g, col.b]; }
    let SPK = {
      steel: { tail: lin([1.0, 0.45, 0.06]), head: lin([1.0, 0.7, 0.3]), life: [0.18, 0.4], v: [250, 600], drag: 6, k: 0.012, w: 0.3, light: 0xff9a40, kids: 0 },
      iron: { tail: lin([1.0, 0.45, 0.08]), head: lin([1.0, 0.68, 0.3]), life: [0.12, 0.28], v: [120, 280], drag: 10, k: 0.014, w: 0.35, light: 0xff8030, kids: 0 },
      ti: { tail: lin([1.0, 0.96, 0.88]), head: lin([1.0, 1.0, 1.0]), life: [0.3, 0.65], v: [90, 220], drag: 5, k: 0.02, w: 0.3, light: 0xfff4e0, kids: 0.7, up: [0.15, 0.6], beam: 0.35 },
      tikid: { tail: lin([1.0, 0.94, 0.82]), head: lin([1.0, 1.0, 1.0]), life: [0.06, 0.14], v: [120, 320], drag: 8, k: 0.012, w: 0.25, light: 0xfff4e0, kids: 0 }
    };
    let KIND = ['steel', 'iron', 'ti', 'tikid'];
    let beam = new THREE.PointLight(0xff9a40, 0, 140, 1); beam.name = 'spark-beam'; root.add(beam);
    let beamLevel = 0;

    /* ---- haze: a soft dust cloud for cast iron and brass ---- */
    let HZ = 400, hzP = new Float32Array(HZ * 3), hzV = new Float32Array(HZ * 3), hzA = new Float32Array(HZ), hzL = new Float32Array(HZ), hzN = 0, hzHead = 0;
    let hzGeo = new THREE.BufferGeometry(), hzPos = new THREE.BufferAttribute(new Float32Array(HZ * 3), 3), hzCol = new THREE.BufferAttribute(new Float32Array(HZ * 4), 4);
    hzPos.setUsage(THREE.DynamicDrawUsage); hzCol.setUsage(THREE.DynamicDrawUsage);
    hzGeo.setAttribute('position', hzPos); hzGeo.setAttribute('color', hzCol); hzGeo.setDrawRange(0, 0);
    let dot = (function () {
      let cv = document.createElement('canvas'); cv.width = cv.height = 64; let c2 = cv.getContext('2d'), gr = c2.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c2.fillStyle = gr; c2.fillRect(0, 0, 64, 64); let t = new THREE.CanvasTexture(cv); return t;
    })();
    let hzMat = new THREE.PointsMaterial({ size: 14, map: dot, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
    let haze = new THREE.Points(hzGeo, hzMat); haze.frustumCulled = false; haze.renderOrder = 3; root.add(haze);
    let hdMat = new THREE.PointsMaterial({ size: 1.4, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    let heads = new THREE.Points(hdGeo, hdMat); heads.frustumCulled = false; heads.renderOrder = 7; root.add(heads);

    /* ---- strings: a ribbon that does not break wraps the tool and drags across the part ---- */
    let STR = 10, strings = [], strHead = 0, ribMat = glowMaterial(0.9, 0.3); ribMat.side = THREE.DoubleSide; ribMat.flatShading = false;
    function makeString() {
      let MAX = 140, geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3), idx = [];
      for (let k = 0; k < MAX - 1; k++) { let a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      pos.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', pos); geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(MAX * 2 * 3), 3)); geo.setIndex(idx); geo.setDrawRange(0, 0);
      let mesh = new THREE.Mesh(geo, ribMat); mesh.frustumCulled = false; root.add(mesh);
      return { mesh: mesh, pos: pos, pts: [], MAX: MAX, live: false, phase: 0, wd: 0.6, lift: 0 };
    }
    for (let si = 0; si < STR; si++) strings.push(makeString());
    let ribCol = [0.8, 0.8, 0.8];
    function drawString(S) {
      let n = S.pts.length, a = S.pos.array, k, p, q, dx, dy, l, ox, oy, tw;
      for (k = 0; k < n; k++) {
        p = S.pts[k]; q = S.pts[Math.min(n - 1, k + 1)]; if (k === n - 1) q = p, p = S.pts[Math.max(0, k - 1)];
        dx = q[0] - p[0]; dy = q[1] - p[1]; l = Math.hypot(dx, dy) || 1; ox = -dy / l; oy = dx / l;
        tw = Math.cos(k * 0.7 + S.phase); p = S.pts[k];
        a[k * 6] = p[0] + ox * S.wd * tw; a[k * 6 + 1] = p[1] + oy * S.wd * tw; a[k * 6 + 2] = p[2] - 0.15 * Math.sin(k * 0.7 + S.phase);
        a[k * 6 + 3] = p[0] - ox * S.wd * tw; a[k * 6 + 4] = p[1] - oy * S.wd * tw; a[k * 6 + 5] = p[2] + 0.15 * Math.sin(k * 0.7 + S.phase);
      }
      S.pos.needsUpdate = true; S.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6); S.mesh.geometry.computeVertexNormals();
    }
    /* the nest around the cutter: a loose helix that grows while the edge rubs */
    let wrap = { mesh: null, turns: 0, built: 0, R: 0, t: 0 };
    function buildWrap(R, turns, h) {
      if (wrap.mesh) { root.remove(wrap.mesh); wrap.mesh.geometry.dispose(); }
      let g = band(Math.max(24, Math.round(turns * 40)), function (t) { let a = t * turns * TAU, r = R * (1.08 + 0.22 * Math.abs(Math.sin(t * 23)) + 0.14 * Math.sin(t * 7)); return { p: [r * Math.cos(a), r * Math.sin(a), h * (0.1 + 0.9 * t) + 1.3 * Math.sin(t * 31) + 0.8 * Math.sin(t * 13)], w: [0.25 * Math.cos(a), 0.25 * Math.sin(a), 1], wd: 0.9, th: 0.06 }; });
      g.computeBoundingBox(); g.translate(0, 0, -g.boundingBox.min.z); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      wrap.mesh = new THREE.Mesh(g, ribMat); wrap.mesh.frustumCulled = false; root.add(wrap.mesh); wrap.built = turns; wrap.R = R;
    }
    /* built-up edge: lumps of the work metal stuck on the cutting edges */
    let bue = { group: new THREE.Group(), n: 0, grow: 0 }, bueMat = glowMaterial(0.55, 0.65); root.add(bue.group);
    for (let bi = 0; bi < 6; bi++) { let lm = new THREE.Mesh(GEO.lump, bueMat); lm.visible = false; lm.geometry = GEO.lump.clone(); lm.geometry.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(lm.geometry.attributes.position.count * 3), 3)); bue.group.add(lm); }

    /* ---- state ---- */
    let cur = null, curKey = null, acc = { chip: 0, spark: 0, haze: 0, smear: 0 }, frame = 0, spin = 0;
    let lastLay = null, liveStr = [], tool = { x: 0, y: 0, z: 0, R: 3, on: false };
    let card = document.getElementById('z-chip'), lastLine = '';
    function material() { return (window.TNC_MATERIALS && TNC_MATERIALS.current && TNC_MATERIALS.current.id) || 'aluminium'; }
    function baseColour() {
      let c = (window.TNC_MATERIALS && TNC_MATERIALS.current && TNC_MATERIALS.current.chipColor) || 0xb8bec8;
      return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
    }
    function lang() { try { return window.TNC_I18N ? TNC_I18N.lang : 'en'; } catch (e) { return 'en'; } }
    function comma() { try { return !!(window.TNC_SETTINGS && TNC_SETTINGS.decimalComma()); } catch (e) { return false; } }
    function surf(x, y) { let z = ui.surfaceAt(x, y); return (typeof z === 'number' && !Number.isNaN(z) && z > -1e9 && z < 1e9) ? z : NaN; }

    function current(seg) {
      let z = window.TNC_ZONES ? TNC_ZONES.last : null, mat = material();
      if (z && z.measured && seg && z.measured.t !== seg.tool) z = null;
      let kind = null; try { kind = window.TNC_COOLANT && TNC_COOLANT.prefs ? TNC_COOLANT.prefs().kind : null; } catch (e) { kind = null; }
      let wet = quench(!!(seg && seg.coolant), kind, window.TNC_COOLANT_RULES || null), key = [mat, z, wet ? 1 : 0].join('|');
      if (z === curKey && cur && cur.mat === mat && cur.cool === wet) return cur;
      let c = model({ material: mat, r: z && z.checks ? z : null, m: z ? z.measured : (seg ? { d: 2 * seg.toolR } : null), coolant: wet });
      c.mat = mat; c.cool = wet; c.base = baseColour(); curKey = z; cur = c; api.last = c; void key;
      let line = say(c, lang(), comma());
      if (card && line !== lastLine) { card.textContent = line; lastLine = line; }
      return c;
    }

    /* ---- spawning ---- */
    let CC = [0, 0, 0];
    /* chip colours (materials.js chipColor, TEMP) are sRGB numbers; the shader works in linear light. The vendor bundle turns
       ColorManagement off (sim/vendor/three-entry.mjs), so setRGB's colour-space argument would do nothing: convert here */
    function setSRGB(c, r, g, b) { return c.setRGB(clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)).convertSRGBToLinear(); }
    function spawnChip(c, st, rm) {
      let P = pools[c.shape === 'c' && Math.random() < 0.4 ? 'c9' : c.shape], i = P.add(), i3 = i * 3, R = tool.R;
      let dx = st.dir.x, dy = st.dir.y, side = Math.random() < 0.5 ? 1 : -1, fw = rnd(-0.2, 0.7);
      let ox = -dy * side + dx * fw, oy = dx * side + dy * fw, ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
      let sz = c.size * rnd(0.75, 1.25);
      /* grains: brass breaks towards needles, cast iron towards short grains */
      P.s[i] = sz; P.sz[i] = c.shape !== 'crumb' ? 1 : c.group === 'brass' ? rnd(1.6, 3) : rnd(0.5, 1.4);
      if (c.shape === 'crumb') { let cm = P.mesh.material, br = c.group === 'brass'; if (cm.metalness !== (br ? 0.8 : LOOK.crumb[0])) { cm.metalness = br ? 0.8 : LOOK.crumb[0]; cm.roughness = br ? 0.42 : LOOK.crumb[1]; } cm.envMapIntensity = br ? 1.15 : 0.4; }
      let h = c.heat == null || !(c.shape === 'c' || c.shape === 'saw' || c.shape === 'ribbon') ? null : clamp(c.heat + rnd(-0.3, 0.1), 0, 1);   /* some land on straw */
      chipColour(c.base, c.group, h, CC);
      let lit = c.shape === 'crumb' ? (c.group === 'iron' ? rnd(0.3, 0.55) : rnd(0.7, 1.0)) : rnd(0.85, 1.12);
      P.mesh.setColorAt(i, setSRGB(col, CC[0] * lit, CC[1] * lit, CC[2] * lit));
      /* incandescent glow: sawtooth chips leave the cut hot; a very hot steel chip glows for a moment */
      let gl = 0;
      if (c.heat != null && (c.shape === 'saw' || (TEMPER[c.group] && c.heat > 0.8))) gl = (c.shape === 'saw' ? 0.6 + 0.9 * c.heat : 0.5 * (c.heat - 0.6)) * rnd(0.6, 1.2);
      P.g0[i3] = gl * 1.0; P.g0[i3 + 1] = gl * 0.32; P.g0[i3 + 2] = gl * 0.06;
      eT.set(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)); P.q[i].setFromEuler(eT);
      if (rm) {                          /* reduced motion: the chip appears already lying beside the cut */
        let d = R * rnd(1.15, 2.6), x = tool.x + ox * d - dx * rnd(0, R), y = tool.y + oy * d - dy * rnd(0, R), zs = surf(x, y);
        if (Number.isNaN(zs)) { P.st[i] = 2; P.write(i); } else rest(P, i, x, y, zs);
        P.g0[i3] = P.g0[i3 + 1] = P.g0[i3 + 2] = 0;
        P.mesh.instanceMatrix.needsUpdate = true; P.mesh.instanceColor.needsUpdate = true;
        return;
      }
      let top = surf(tool.x + ox * R * 1.1, tool.y + oy * R * 1.1); if (Number.isNaN(top)) top = tool.z + 2;
      P.p[i3] = tool.x + ox * R * 0.95; P.p[i3 + 1] = tool.y + oy * R * 0.95; P.p[i3 + 2] = Math.max(tool.z + rnd(0.2, 2.5), Math.min(top + 0.3, tool.z + 6));
      let sgn = st.sgn, tx = oy * sgn, ty = -ox * sgn, vPer = TAU * R * Math.abs(st.n) / 60;
      let fast = c.shape !== 'smear' && Math.random() < 0.45, spd = fast ? clamp(vPer * rnd(0.25, 0.7), 300, 1500) : rnd(60, 280), rad = spd * rnd(0.05, 0.35);
      P.v[i3] = tx * spd + ox * rad; P.v[i3 + 1] = ty * spd + oy * rad; P.v[i3 + 2] = fast ? rnd(150, 700) : rnd(120, 420);
      P.w[i3] = rnd(-14, 14); P.w[i3 + 1] = rnd(-14, 14); P.w[i3 + 2] = rnd(-14, 14);
      P.st[i] = 0; P.write(i);
    }
    let yaw = new THREE.Quaternion(), lie = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), ZA = new THREE.Vector3(0, 0, 1);
    /* zs is the part surface; the chip rests on the pile there and raises it (yw: a fixed yaw, else a random one) */
    function rest(P, i, x, y, zs, yw) {
      let i3 = i * 3, L = LIE[P.shape], k = hkey(x, y), hh = HEAP.get(k) || 0;
      lie.setFromAxisAngle(XA, L[0] + rnd(-0.25, 0.25)); yaw.setFromAxisAngle(ZA, yw != null ? yw : rnd(0, TAU)); P.q[i].copy(yaw).multiply(lie);
      P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = zs + hh + L[1] * P.s[i] * (P.shape === 'smear' ? P.sz[i] : 1);
      if (P.shape !== 'smear') HEAP.set(k, Math.min(hh + P.s[i] * 0.3, 8));
      P.v[i3] = P.v[i3 + 1] = P.v[i3 + 2] = 0; P.st[i] = 1; P.write(i);
    }
    function spawnSpark(c, st, at) {
      let kind = at ? 'tikid' : c.spark, i = spN < sparkCap ? spN++ : (Math.random() * sparkCap) | 0, i3 = i * 3, K = SPK[kind], R = tool.R, spd = rnd(K.v[0], K.v[1]);
      if (at) {                          /* a child of a titanium spark: a short burst from where its parent ended */
        let a = rnd(0, TAU), e = rnd(-0.2, 0.9);
        spP[i3] = at[0]; spP[i3 + 1] = at[1]; spP[i3 + 2] = at[2];
        spV[i3] = Math.cos(a) * spd; spV[i3 + 1] = Math.sin(a) * spd; spV[i3 + 2] = e * spd;
      } else {
        let dx = st.dir.x, dy = st.dir.y, side = Math.random() < 0.5 ? 1 : -1, fw = rnd(-0.1, 0.6);
        let ox = -dy * side + dx * fw, oy = dx * side + dy * fw, ol = Math.hypot(ox, oy) || 1; ox /= ol; oy /= ol;
        let tx = oy * st.sgn, ty = -ox * st.sgn, top = surf(tool.x + ox * R * 1.1, tool.y + oy * R * 1.1);
        if (Number.isNaN(top)) top = tool.z + 2;
        /* from the top of the cut, where the edge leaves the material (inside the slot the stock would hide them) */
        spP[i3] = tool.x + ox * R; spP[i3 + 1] = tool.y + oy * R; spP[i3 + 2] = Math.max(tool.z + 0.2, Math.min(top + 0.3, tool.z + 6));
        spV[i3] = tx * spd + ox * spd * rnd(0, 0.5) + rnd(-40, 40); spV[i3 + 1] = ty * spd + oy * spd * rnd(0, 0.5) + rnd(-40, 40); spV[i3 + 2] = spd * rnd(K.up ? K.up[0] : 0.15, K.up ? K.up[1] : 0.7);
      }
      spA[i] = 0; spL[i] = rnd(K.life[0], K.life[1]); spK[i] = KIND.indexOf(kind);
    }
    /* one streak quad: head (a) wide wa, tail (b) wide wb, head and tail colours with their alphas */
    function quad(p, c, i, ax, ay, az, bx, by, bz, sx, sy, sz, wa, wb, ch, ct, al, bl) {
      let o = i * 12, q = i * 16;
      p[o] = ax + sx * wa; p[o + 1] = ay + sy * wa; p[o + 2] = az + sz * wa; p[o + 3] = ax - sx * wa; p[o + 4] = ay - sy * wa; p[o + 5] = az - sz * wa;
      p[o + 6] = bx + sx * wb; p[o + 7] = by + sy * wb; p[o + 8] = bz + sz * wb; p[o + 9] = bx - sx * wb; p[o + 10] = by - sy * wb; p[o + 11] = bz - sz * wb;
      for (let k = 0; k < 4; k++) { let cl = k < 2 ? ch : ct, al2 = k < 2 ? al : bl; c[q + k * 4] = cl[0]; c[q + k * 4 + 1] = cl[1]; c[q + k * 4 + 2] = cl[2]; c[q + k * 4 + 3] = al2; }
    }
    function spawnHaze(rm) {
      let i = hzHead; hzHead = (hzHead + 1) % HZ; if (hzN < HZ) hzN++;
      let a = rnd(0, TAU), r = tool.R * rnd(0.5, 5), i3 = i * 3, top = surf(tool.x + Math.cos(a) * r, tool.y + Math.sin(a) * r);
      /* dust hangs low over the cut and the pile; it drifts, it does not rise like smoke */
      hzP[i3] = tool.x + Math.cos(a) * r; hzP[i3 + 1] = tool.y + Math.sin(a) * r; hzP[i3 + 2] = (Number.isNaN(top) ? tool.z : Math.max(tool.z, top)) + rnd(0.5, 4);
      hzV[i3] = rm ? 0 : rnd(-6, 6); hzV[i3 + 1] = rm ? 0 : rnd(-6, 6); hzV[i3 + 2] = rm ? 0 : rnd(1, 5);
      hzA[i] = 0; hzL[i] = rnd(1.4, 2.8);
    }

    /* ---- clear: a reset, a new program or a rewind empties the pile ---- */
    function clearAll() {
      POOLS.forEach(function (s) { pools[s].clear(); }); HEAP.clear();
      spN = 0; spHalo.geo.setDrawRange(0, 0); spCore.geo.setDrawRange(0, 0); hdGeo.setDrawRange(0, 0); hzN = 0; hzHead = 0; hzGeo.setDrawRange(0, 0); beam.intensity = 0; beamLevel = 0;
      strings.forEach(function (S) { S.pts.length = 0; S.live = false; S.mesh.geometry.setDrawRange(0, 0); }); liveStr = []; lastLay = null;
      if (wrap.mesh) { root.remove(wrap.mesh); wrap.mesh.geometry.dispose(); wrap.mesh = null; } wrap.turns = 0; wrap.built = 0;
      bue.grow = 0; bue.group.children.forEach(function (m) { m.visible = false; });
      acc.chip = acc.spark = acc.haze = acc.smear = 0;
    }
    if (FX && FX.clear) { let fxClear = FX.clear; FX.clear = function () { let r = fxClear.apply(FX, arguments); clearAll(); return r; }; }
    ui.on('program', clearAll);
    ui.on('tool', function () { if (wrap.mesh) { root.remove(wrap.mesh); wrap.mesh.geometry.dispose(); wrap.mesh = null; } wrap.turns = 0; wrap.built = 0; bue.grow = 0; bue.group.children.forEach(function (m) { m.visible = false; }); });
    ui.on('scene', function () { mats.forEach(function (m) { if (m.envMap !== scene.environment) { m.envMap = scene.environment || null; m.needsUpdate = true; } }); });

    /* ---- the frame ---- */
    let dir = { x: 1, y: 0 }, stp = { dir: dir, sgn: 1, n: 0 };
    ui.on('tick', function (dt, st) {
      if (!(dt > 0)) return;
      frame++;
      let S = ui.state, seg = st.seg, on = S.fx !== false, rm = reduced();
      if (scene.environment && mats[0].envMap !== scene.environment) mats.forEach(function (m) { m.envMap = scene.environment; m.needsUpdate = true; });
      if (st.pos) { tool.x = st.pos.x; tool.y = st.pos.y; tool.z = st.pos.z; }
      if (seg) {
        tool.R = Math.max(0.2, seg.toolR || 3); stp.sgn = seg.spindle < 0 ? -1 : 1; stp.n = seg.spindle || 0;
        let ddx = seg.b.x - seg.a.x, ddy = seg.b.y - seg.a.y, l = Math.hypot(ddx, ddy); if (l > 1e-6) { dir.x = ddx / l; dir.y = ddy / l; }
      }
      if (!rm && S.turning) spin += dt * Math.sign(seg.spindle) * -Math.min(Math.abs(seg.spindle) / 60, 9) * TAU * 0.25;
      let cutting = on && st.running && st.cutting && st.pos && seg && seg.spindle;
      let c = cutting ? current(seg) : null;
      let mul = Math.min(Math.pow(Math.max(1, +S.speed || 1), 0.45), 5) * (ui.density ? ui.density() : 1);
      api.state = { cutting: !!cutting, shape: c ? c.shape : (cur ? cur.shape : null), sparks: spN, strings: liveStr.length, wrap: wrap.turns, bue: bue.grow,
        counts: SHAPES.reduce(function (o, s) { o[s] = pools[s].n + (s === 'c' ? pools.c9.n : 0); return o; }, {}), haze: hzN, reduced: rm, line: lastLine };

      /* spawn */
      if (c) {
        acc.chip += dt * c.rate * mul;
        while (acc.chip >= 1) { acc.chip -= 1; if (c.shape !== 'smear') spawnChip(c, stp, rm); }   /* smear: nothing flies, smearTick lays the patches */
        if (c.sparks > 0 && !rm && S.fx !== false) { acc.spark += dt * c.sparks * mul; while (acc.spark >= 1) { acc.spark -= 1; spawnSpark(c, stp); } }
        if (c.haze > 0) { acc.haze += dt * c.haze * (rm ? 0.3 : 1) * (ui.density ? ui.density() : 1); while (acc.haze >= 1) { acc.haze -= 1; spawnHaze(rm); } }
        if (c.shape === 'ribbon') ribbonTick(c, dt, rm); else endStrings();
        if (c.shape === 'smear') smearTick(c, dt, rm); else bue.group.visible = bue.grow > 0;
        let K = c.spark ? SPK[c.spark] : null, target = K ? clamp(c.sparks / 200, 0.15, 1.3) * (K.beam || 1) : 0;
        if (K) beam.color.setHex(K.light);
        beamLevel += (target - beamLevel) * Math.min(1, dt * 8);
      } else { acc.chip = acc.spark = acc.haze = 0; endStrings(); beamLevel += (0 - beamLevel) * Math.min(1, dt * 10); }
      beam.position.set(tool.x, tool.y, tool.z + 6);
      beam.intensity = beamLevel * LK * 9 * (ui.density ? Math.sqrt(ui.density()) : 1) * (rm ? 1 : rnd(0.8, 1.1));
      if (wrap.mesh) { wrap.mesh.position.set(tool.x, tool.y, tool.z); wrap.mesh.rotation.z = spin; }
      bue.group.position.set(tool.x, tool.y, tool.z); bue.group.rotation.z = spin;

      /* chips */
      let kickR2 = (tool.R + 1.2) * (tool.R + 1.2), spinning = !!(seg && seg.spindle);
      if (cutting && !rm) heapClear(tool.x, tool.y, tool.R + 0.5);
      POOLS.forEach(function (s) {
        let P = pools[s], dirty = false, gdirty = false, i, i3, drag = Math.exp(-3.5 * dt), ga = P.glow.array;
        for (i = 0; i < P.n; i++) {
          if (P.st[i] === 2) continue;
          i3 = i * 3; P.age[i] += dt;
          if (P.g0[i3] > 0) {
            let k = Math.exp(-P.age[i] / 0.9); ga[i3] = P.g0[i3] * k; ga[i3 + 1] = P.g0[i3 + 1] * k * k; ga[i3 + 2] = P.g0[i3 + 2] * k * k * k; gdirty = true;
            if (k < 0.02) { P.g0[i3] = P.g0[i3 + 1] = P.g0[i3 + 2] = 0; ga[i3] = ga[i3 + 1] = ga[i3 + 2] = 0; }
          } else if (ga[i3] !== 0) { ga[i3] = ga[i3 + 1] = ga[i3 + 2] = 0; gdirty = true; }
          if (P.st[i] === 1) {
            if (rm || !spinning || s === 'smear' || ((i + frame) & 3)) {
              if (((i + frame) & 15) === 0 && !P.wall[i]) { let rz = surf(P.p[i3], P.p[i3 + 1]); if (Number.isNaN(rz) || rz + (s === 'smear' ? 0 : heapAt(P.p[i3], P.p[i3 + 1])) < P.p[i3 + 2] - P.s[i] * 0.6 - 0.4) { if (rm) { if (!Number.isNaN(rz)) { rest(P, i, P.p[i3], P.p[i3 + 1], rz); dirty = true; } else { P.st[i] = 2; P.write(i); dirty = true; } } else P.st[i] = 0; } }
              continue;
            }
            let kx = P.p[i3] - tool.x, ky = P.p[i3 + 1] - tool.y, kd = kx * kx + ky * ky;
            if (kd < kickR2 && P.p[i3 + 2] > tool.z - 1 && P.p[i3 + 2] < tool.z + 60) {
              kd = Math.sqrt(kd) || 1; kx /= kd; ky /= kd; let ks = rnd(250, 800);
              P.v[i3] = ky * stp.sgn * ks + kx * 150; P.v[i3 + 1] = -kx * stp.sgn * ks + ky * 150; P.v[i3 + 2] = rnd(150, 450);
              P.w[i3] = rnd(-10, 10); P.w[i3 + 1] = rnd(-10, 10); P.w[i3 + 2] = rnd(-10, 10); P.st[i] = 0; P.bounced[i] = 0;
            } else continue;
          }
          /* flying */
          P.v[i3 + 2] -= G * dt; P.v[i3] *= drag; P.v[i3 + 1] *= drag; P.v[i3 + 2] *= drag;
          let ox = P.p[i3], oy = P.p[i3 + 1], oz = P.p[i3 + 2], nx = ox + P.v[i3] * dt, ny = oy + P.v[i3 + 1] * dt, nz = oz + P.v[i3 + 2] * dt;
          let sz = surf(nx, ny), sh = Number.isNaN(sz) ? 0 : heapAt(nx, ny);
          if (Number.isNaN(sz)) { if (nz < tool.z - 250) { P.st[i] = 2; P.write(i); dirty = true; continue; } }
          else if (nz < sz + sh) {
            if (oz >= sz + sh - 0.05) {
              if (P.v[i3 + 2] < -260 && !P.bounced[i]) { nz = sz + sh + 0.05; P.v[i3 + 2] *= -0.25; P.v[i3] *= 0.45; P.v[i3 + 1] *= 0.45; P.bounced[i] = 1; }
              else { rest(P, i, nx, ny, sz); dirty = true; continue; }
            } else {
              nx = ox; ny = oy; P.v[i3] *= -0.3; P.v[i3 + 1] *= -0.3;
              let so = surf(ox, oy); if (!Number.isNaN(so) && nz < so) { rest(P, i, ox, oy, so); dirty = true; continue; }
            }
          }
          P.p[i3] = nx; P.p[i3 + 1] = ny; P.p[i3 + 2] = nz;
          eT.set(P.w[i3] * dt, P.w[i3 + 1] * dt, P.w[i3 + 2] * dt); qT.setFromEuler(eT); P.q[i].multiply(qT);
          P.write(i); dirty = true;
        }
        if (dirty) { P.mesh.instanceMatrix.needsUpdate = true; if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true; }
        if (gdirty) P.glow.needsUpdate = true;
      });

      /* sparks */
      if (spN > 0) {
        let i, i3, t, K, f, cam = ui.camera ? ui.camera.position : null, kids = [];
        for (i = spN - 1; i >= 0; i--) {
          K = SPK[KIND[spK[i]]]; spA[i] += dt; t = spA[i] / spL[i];
          if (t >= 1) {           /* a titanium spark may burst into short children; then swap the last one in */
            i3 = i * 3; if (K.kids && Math.random() < K.kids) kids.push([spP[i3], spP[i3 + 1], spP[i3 + 2]]);
            let j = --spN, j3 = j * 3; if (i !== j) { for (let q = 0; q < 3; q++) { spP[i3 + q] = spP[j3 + q]; spV[i3 + q] = spV[j3 + q]; } spA[i] = spA[j]; spL[i] = spL[j]; spK[i] = spK[j]; }
            continue;
          }
          i3 = i * 3; let drs = Math.exp(-K.drag * dt);
          spV[i3 + 2] -= G * 0.1 * dt;   /* look: speeds are scaled down to stay on a 100 mm part, so is the fall */ spV[i3] *= drs; spV[i3 + 1] *= drs; spV[i3 + 2] *= drs;
          spP[i3] += spV[i3] * dt; spP[i3 + 1] += spV[i3 + 1] * dt; spP[i3 + 2] += spV[i3 + 2] * dt;
          if (spV[i3 + 2] < 0) { let sz2 = surf(spP[i3], spP[i3 + 1]); if (!Number.isNaN(sz2) && spP[i3 + 2] < sz2 && spP[i3 + 2] > sz2 - 6 + spV[i3 + 2] * dt) {   /* the step may be longer than 6 mm */ spP[i3 + 2] = sz2 + 0.02; spA[i] = Math.max(spA[i], spL[i] * 0.75); spV[i3 + 2] *= -0.35; spV[i3] *= 0.6; spV[i3 + 1] *= 0.6; } }
        }
        kids.forEach(function (p) { let n = 1 + (Math.random() < 0.5 ? 1 : 0); while (n--) spawnSpark(null, null, p); });
        let hp = spHalo.pos.array, hc = spHalo.col.array, cp = spCore.pos.array, cc = spCore.col.array;
        for (i = 0; i < spN; i++) {
          i3 = i * 3; K = SPK[KIND[spK[i]]]; t = spA[i] / spL[i]; f = Math.pow(1 - t, 1.2);
          let ax = spP[i3], ay = spP[i3 + 1], az = spP[i3 + 2], vx = spV[i3], vy = spV[i3 + 1], vz = spV[i3 + 2], vl = Math.hypot(vx, vy, vz) || 1;
          let len = clamp(vl * K.k, 1.5, 6), dx = vx / vl, dy = vy / vl, dz = vz / vl, bx = ax - dx * len, by = ay - dy * len, bz = az - dz * len;
          /* the side of the quad: across the streak and across the line of sight */
          let ex = cam ? cam.x - ax : 0, ey = cam ? cam.y - ay : -1, ez = cam ? cam.z - az : 0;
          let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex, sl = Math.hypot(sx, sy, sz) || 1;
          sx /= sl; sy /= sl; sz /= sl;
          let core = t < 0.8 ? 1 : (1 - t) / 0.2, near = cam ? clamp(Math.hypot(ex, ey, ez) / 60, 0.2, 1) : 1;   /* near the camera: no wide blades */
          quad(cp, cc, i, ax, ay, az, bx, by, bz, sx, sy, sz, K.w * 0.5 * near, K.w * 0.2 * near, K.head, K.tail, core, core * 0.7);
          quad(hp, hc, i, ax, ay, az, bx, by, bz, sx, sy, sz, K.w * 1.6 * near, K.w * 0.5 * near, K.head, K.tail, 0.8 * core, 0.15 * core);
          hdPos.array[i3] = ax; hdPos.array[i3 + 1] = ay; hdPos.array[i3 + 2] = az;
          hdCol.array[i3] = K.head[0] * f * 1.4; hdCol.array[i3 + 1] = K.head[1] * f * 1.4; hdCol.array[i3 + 2] = K.head[2] * f * 1.4;
        }
        spHalo.pos.needsUpdate = spHalo.col.needsUpdate = spCore.pos.needsUpdate = spCore.col.needsUpdate = true; hdPos.needsUpdate = true; hdCol.needsUpdate = true;
      }
      spHalo.geo.setDrawRange(0, spN * 6); spCore.geo.setDrawRange(0, spN * 6); hdGeo.setDrawRange(0, spN);

      /* haze */
      if (hzN > 0) {
        /* dust darker than the part (cast iron) or a dull yellow (brass); buffer colours are linear, so convert */
        let hp = hzPos.array, hc = hzCol.array, gb = cur && cur.base ? cur.base : [0.4, 0.4, 0.42], dk = cur && cur.group === 'brass' ? 0.62 : 0.5;
        setSRGB(col, gb[0] * dk, gb[1] * dk, gb[2] * dk); let gc = [col.r, col.g, col.b];
        let left = false;
        for (let hi = 0; hi < hzN; hi++) {
          let h3 = hi * 3, h4 = hi * 4; hzA[hi] += dt; let ht = hzA[hi] / hzL[hi];
          if (ht >= 1) { hc[h4 + 3] = 0; continue; }
          left = true;
          hzP[h3] += hzV[h3] * dt; hzP[h3 + 1] += hzV[h3 + 1] * dt; hzP[h3 + 2] += hzV[h3 + 2] * dt;
          hp[h3] = hzP[h3]; hp[h3 + 1] = hzP[h3 + 1]; hp[h3 + 2] = hzP[h3 + 2];
          hc[h4] = gc[0]; hc[h4 + 1] = gc[1]; hc[h4 + 2] = gc[2]; hc[h4 + 3] = 0.4 * Math.min(1, ht * 6) * Math.sqrt(1 - ht);
        }
        if (!left) hzN = hzHead = 0;                                            // all of it is gone: nothing left to draw
        hzPos.needsUpdate = true; hzCol.needsUpdate = true; hzGeo.setDrawRange(0, hzN);
      }
    });

    /* ribbons: a few strings stay on the cutter; every 0.7 mm of travel lays a point of each on the cut behind it */
    function ribbonTick(c, dt, rm) {
      let R = tool.R, k, S;
      if (!liveStr.length) {
        for (k = 0; k < 3; k++) {
          S = strings[strHead]; strHead = (strHead + 1) % STR;
          S.pts.length = 0; S.live = true; S.phase = rnd(0, TAU); S.wd = clamp(c.size * 0.22, 0.35, 0.9); S.a = k / 3 * TAU + rnd(-0.4, 0.4); S.off = [0.3, 1.25, 1.9][k] + rnd(-0.15, 0.15); liveStr.push(S);
        }
        chipColour(c.base, c.group, c.heat, ribCol); setSRGB(ribMat.color, ribCol[0], ribCol[1], ribCol[2]);
        lastLay = null;
      }
      let moved = !lastLay || Math.hypot(tool.x - lastLay[0], tool.y - lastLay[1]) > 0.7;
      liveStr.forEach(function (S, n) {
        let a = S.a + spin * 0.15, hx = tool.x + Math.cos(a) * R * 1.05, hy = tool.y + Math.sin(a) * R * 1.05, hz = tool.z + 0.6 + n * 0.7;
        if (moved) {
          let side = Math.sin(S.a) >= 0 ? 1 : -1, back = R * rnd(0.6, 1.3);
          let lx = tool.x - dir.x * back + (-dir.y) * side * R * S.off, ly = tool.y - dir.y * back + dir.x * side * R * S.off, lz = surf(lx, ly);
          lx += rnd(-0.6, 0.6); ly += rnd(-0.6, 0.6); lz = surf(lx, ly); if (!Number.isNaN(lz)) { if (S.pts.length && S.pts[S.pts.length - 1].head) S.pts.pop(); S.pts.push([lx, ly, lz + 0.12]); if (S.pts.length >= S.MAX) S.pts.shift(); }
        }
        if (S.pts.length && S.pts[S.pts.length - 1].head) S.pts.pop();
        let hp = [hx, hy, hz]; hp.head = true; S.pts.push(hp);
        if (S.pts.length > 1) drawString(S);
      });
      if (moved) lastLay = [tool.x, tool.y];
      /* the nest grows while the edge rubs, up to six turns */
      wrap.t += dt; wrap.turns = Math.min(6, 0.8 + wrap.t * 1.2);
      if (!wrap.mesh || wrap.turns - wrap.built >= 0.5 || Math.abs(wrap.R - R) > 1e-3) { buildWrap(R, wrap.turns, Math.max(4, Math.min(3 * R, 12))); }
    }
    function endStrings() {
      if (!liveStr.length) return;
      liveStr.forEach(function (S) { if (S.pts.length && S.pts[S.pts.length - 1].head) { let p = S.pts.pop(), z = surf(p[0], p[1]); if (!Number.isNaN(z)) S.pts.push([p[0], p[1], z + 0.12]); } S.live = false; if (S.pts.length > 1) drawString(S); });
      liveStr = []; wrap.t = 0;
    }
    /* smear: metal builds up on the edges and tears off onto the floor of the cut */
    function smearTick(c, dt, rm) {
      bue.grow = Math.min(1, bue.grow + dt * 0.5); bue.group.visible = true;
      chipColour(c.base, c.group, null, CC); setSRGB(bueMat.color, CC[0] * 0.85, CC[1] * 0.85, CC[2] * 0.85);
      bue.group.children.forEach(function (m, k) {
        let a = k / 6 * TAU, R = tool.R, top = surf(tool.x + R * 1.6, tool.y), ap = Number.isNaN(top) ? 2 : clamp(top - tool.z, 0.5, 4 * R); m.visible = true;
        let s = (0.7 + 0.4 * hash(k, 1, 2)) * Math.max(0.9, R * 0.5) * (0.4 + 0.6 * bue.grow);
        /* stuck at the tip, along the edges: long in z like metal welded on the flute */
        m.position.set(Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08, ap * 0.4 + (ap + R) * (k + hash(k, 4, 6)) / 6); m.scale.set(s * 0.8, s * 0.8, s * 2.2);
      });
      acc.smear += dt * Math.max(c.rate, 20);
      while (acc.smear >= 1) {
        acc.smear -= 1;
        let P = pools.smear, i = P.add(), back = tool.R * rnd(0.1, 3.5), sd = rnd(-0.7, 0.7) * tool.R;   /* inside the cut: the torn floor */
        let x = tool.x - dir.x * back - dir.y * sd, y = tool.y - dir.y * back + dir.x * sd, z = surf(x, y);
        P.s[i] = c.size * rnd(0.35, 0.75); P.sz[i] = rnd(0.4, 0.8); P.g0[i * 3] = P.g0[i * 3 + 1] = P.g0[i * 3 + 2] = 0;
        chipColour(c.base, c.group, null, CC); let lt = rnd(0.55, 0.8); P.mesh.setColorAt(i, setSRGB(col, CC[0] * lt, CC[1] * lt, CC[2] * lt));
        let wl = Math.random() < 0.4 ? (Math.random() < 0.5 ? 1 : -1) : 0, wx = tool.x - dir.x * back - dir.y * wl * tool.R * 1.6, wy = tool.y - dir.y * back + dir.x * wl * tool.R * 1.6, wt = wl ? surf(wx, wy) : NaN;
        if (wl && !Number.isNaN(z) && !Number.isNaN(wt) && wt - z > 0.8) {   /* torn metal smeared on the wall of the cut */
          let i3 = i * 3; x = tool.x - dir.x * back - dir.y * wl * tool.R * 0.97; y = tool.y - dir.y * back + dir.x * wl * tool.R * 0.97;
          yaw.setFromAxisAngle(ZA, Math.atan2(dir.y, dir.x) + rnd(-0.2, 0.2)); lie.setFromAxisAngle(XA, Math.PI / 2 + rnd(-0.2, 0.2)); P.q[i].copy(yaw).multiply(lie);
          P.p[i3] = x; P.p[i3 + 1] = y; P.p[i3 + 2] = z + rnd(0.3, Math.max(0.4, wt - z - 0.3)); P.v[i3] = P.v[i3 + 1] = P.v[i3 + 2] = 0; P.st[i] = 1; P.wall[i] = 1; P.write(i);
        } else if (!Number.isNaN(z)) rest(P, i, x, y, z, Math.atan2(dir.y, dir.x) + rnd(-0.3, 0.3));   /* torn along the feed */ else { P.st[i] = 2; P.write(i); }
        P.mesh.instanceMatrix.needsUpdate = true; P.mesh.instanceColor.needsUpdate = true;
      }
    }

    api.clear = clearAll;
    api.pools = pools;
    api.sparkPoints = function () { return Array.prototype.slice.call(spP, 0, spN * 3); };   /* read-only: the live spark heads (captures, tests) */
  });
  return api;
})();
if (typeof module !== 'undefined') module.exports = TNC_CHIPS;
