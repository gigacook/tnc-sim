#!/usr/bin/env node
/* The swivel head of the TNC 430 in the 3-D view (sim/head3d.js), on the one offline file:
 *   node tests/ui/head.mjs          after python3 build.py
 * The specification is the operator's own sketch of the machine: B (outer, turns about Y) carries A (inner, turns about X,
 * holds the spindle) on its left side; tool direction = Ry(B)·Rx(A)·(0,0,-1), both right-handed.
 *  1. every pose of the sketch, read back from the scene graph (the head's own chain and the tool), within 1e-6
 *  2. between two poses, while running (TEST RUN, SINGLE BLOCK, FULL RUN), on the slider, and after RESET
 *  3. without cycle 19 X Y Z stay the machine's; with it the programmed Z runs along the head's spindle
 *  4. the angle arcs (viz.js), the position display and the two callouts say the same as the picture, in sv / en / sr
 *  5. "Tool holder" shown, hidden, outline; no head on the TNC 426; one head after edits and machine changes
 *  6. the head never covers the blank, in any fitted view; what it costs in draw calls
 * TNC_SHOTS=<folder> saves the pictures. */
import { offlineSim } from '../e2e/lib.mjs';

const { ok, context, open, shot, finish } = await offlineSim('swivel head');
const dir = (a, b) => { const A = a * Math.PI / 180, B = b * Math.PI / 180; return [-Math.sin(B) * Math.cos(A), Math.sin(A), -Math.cos(B) * Math.cos(A)]; };
const off = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
const f = (v) => v && v.map((x) => +x.toFixed(4)).join(' ');

const pgm = (name, body, z = 5) => `BEGIN PGM ${name} MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 5 Z S2000\nL X+50 Y+40 Z+${z} R0 FMAX M3\n${body}\nL Z+${z + 50} R0 FMAX M2\nEND PGM ${name} MM`;
/* the sketch's three cards and its slider pictures; B-185 is past the machine's limit, so there only the picture is set.
   A-180 B-180 is the tool-change position */
const POSES = [[-90, 0, 'Y-'], [0, -90, 'X+'], [-90, -90, 'Y-'], [0, -5], [-94, -5], [-180, -5], [-180, -89], [-180, -180, 'Z-'], [0, 0, 'Z-']];
const PAST = [[-86, -185], [-180, -185]];
const TURNS = POSES.map(([a, b]) => `L A${a} B${b} R0 FMAX`).join('\n');
const WALK = pgm('WALK', TURNS, 600);     // high over the part: the holder may turn right round without a crash
const NEAR = pgm('NEAR', TURNS);           // the tip 5 mm over the part: only looked at, never run (a lying holder would crash)
const CYC = (a, b) => pgm('PLANE', `CYCL DEF 19.0 WORKING PLANE\nCYCL DEF 19.1 A${a} B${b}\nL X+10 Y+10 Z+30 R0 FMAX\nL Z-5 R0 F500\nL X+30 R0 F500\nL Z+30 R0 FMAX\nCYCL DEF 19.0 WORKING PLANE\nCYCL DEF 19.1 A+0 B+0 C+0`);

async function sim({ machine = '430', lang = 'en', width = 1440, height = 900 } = {}) {
  const ctx = await context({ width, height });
  await ctx.addInitScript(([machine, lang]) => {
    if (localStorage.getItem('tnc.settings.v1') == null) {
      localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang, setup: 1, quality: 'low' }));
      localStorage.setItem('tnc.edition.core.v1', JSON.stringify({ machine }));
    }
    Object.defineProperty(window, 'TNC_TIER', { configurable: true, set(v) { Object.defineProperty(window, 'TNC_TIER', { value: v, writable: true, configurable: true }); v.set('paid'); } });
  }, [machine, lang]);
  const p = await open(ctx);
  await p.page.evaluate(() => {
    const V = TNC_UI.THREE.Vector3, arr = (v) => [v.x, v.y, v.z], find = (n) => TNC_UI.scene.getObjectByName(n);
    window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    /* the machine at time t, drawn */
    window.at = async (t) => { TNC_UI.state.running = false; TNC_UI.state.t = t; await frames2(); };
    /* everything the picture says about the head, from the world matrices */
    window.look = () => {
      const a = find('head-a'), b = find('head-b'), nose = find('head-nose'), tool = find('tool'), S = TNC_UI.state;
      if (!a || !b || !nose || !tool) return null;
      TNC_UI.scene.updateMatrixWorld(true);
      const at = (o, z) => new V(0, 0, z).applyMatrix4(o.matrixWorld), toward = (o) => at(o, -1).sub(at(o, 0)).normalize();
      const h = TNC_MACHINE_CONFIGS['430'].head, l = TNC_UI.tools.get().find((x) => x.t === S.seg.tool).l, arcEnd = (n) => { const g = find(n).geometry.attributes.position, i = g.count - 1;
        return arr(new V(g.getX(i), g.getY(i), g.getZ(i)).sub(new V(S.pos.x, S.pos.y, S.pos.z)).normalize()); };
      const g = S.seg, u = Math.min(1, Math.max(0, (S.t - g.t0) / Math.max(1e-9, g.t1 - g.t0))), angle = (n) => (g.a[n] || 0) + ((g.b[n] || 0) - (g.a[n] || 0)) * u;
      return { angles: [angle('a'), angle('b')], t: S.t, running: S.running, head: arr(toward(a)), tool: arr(toward(tool)), nose: arr(new V().subVectors(new V().setFromMatrixPosition(nose.matrixWorld), new V().setFromMatrixPosition(a.matrixWorld)).normalize()),
        tip: arr(at(a, -(h.pivotA + l))), pos: [S.pos.x, S.pos.y, S.pos.z], aX: a.matrixWorld.elements[12], bX: b.matrixWorld.elements[12], arcA: arcEnd('arc-a'), arcB: arcEnd('arc-b') };
    };
    window.heads = () => { let n = 0; TNC_UI.scene.traverse((o) => { if (o.name === 'head') n++; }); return n; };
    window.dro = () => Object.fromEntries([...document.querySelectorAll('#dro .drow')].map((d) => [d.querySelector('.ax').textContent, d.querySelector('.val').textContent]));
  });
  p.load = async (name, text) => { await p.page.evaluate(async ([n, t]) => { TNC_UI.open(n, t); await frames2(); }, [name, text]);
    return p.page.evaluate(() => TNC_UI.state.res.errors.map((e) => e.msg)); };
  p.key = async (text) => p.page.evaluate((t) => { const b = [...document.querySelectorAll('button.sk')].find((b) => b.innerText.replace(/\s+/g, ' ').trim().startsWith(t)); if (!b) throw new Error('no soft key ' + t); b.click(); }, text);
  return p;
}

console.log('TNC 430, the poses of the sketch');
const s = await sim(), { page } = s;
ok(!(await s.load('WALK', WALK)).length, 'the walk through the poses runs without errors');
if (!ok(await page.evaluate(() => heads()) === 1 && await page.evaluate(() => !!look()), 'the TNC 430 shows one swivel head: B body, A body, spindle nose, tool')) await finish();
const same = (v, a, b) => v && off(v.head, dir(a, b)) < 1e-6 && off(v.tool, dir(a, b)) < 1e-6 && off(v.nose, dir(a, b)) < 1e-6 && off(v.tip, v.pos) < 1e-6;
const turns = () => page.evaluate(() => TNC_UI.state.segs.filter((g) => g.a.a != null && g.t1 > g.t0).map((g) => ({ t0: g.t0, t1: g.t1, a: [g.a.a, g.a.b], b: [g.b.a, g.b.b] })));
const blocks = await turns();
const named = { 'X+': [1, 0, 0], 'Y-': [0, -1, 0], 'Z-': [0, 0, -1] };
for (const [a, b, way] of POSES) {
  const g = blocks.find((g) => g.b[0] === a && g.b[1] === b), v = g && await page.evaluate(async (t) => { await at(t); return look(); }, g.t1);
  ok(g && same(v, a, b) && (!way || off(v.head, named[way]) < 1e-6), `A${a} B${b}: spindle, nose and tool point the same way${way ? ', ' + way : ''}, and the tip is on the programmed point`, v ? `head ${f(v.head)} tool ${f(v.tool)} want ${f(dir(a, b))} tip ${f(v.tip)} pos ${f(v.pos)}` : 'no such move');
  if (v && a === 0 && b === 0) ok(v.aX < v.bX - 100, 'A0 B0: the A body is on the left side (X-) of B', `A ${v.aX} B ${v.bX}`);
  if (v && a === -180 && b === -180) ok(v.aX > v.bX + 100, 'A-180 B-180 (tool change): the A body is on the right', `A ${v.aX} B ${v.bX}`);
  if (v) ok(off(v.arcA, dir(a, b)) < 1e-5 && off(v.arcB, dir(0, b)) < 1e-5,   // the arcs are 32-bit floats
     `A${a} B${b}: the A arc ends where the tool points, the B arc where B alone points`, `A ${f(v.arcA)} B ${f(v.arcB)}`);
  if (g) await shot(page, `head-A${a}-B${b}.png`);
}
for (const [a, b] of PAST) {
  const v = await page.evaluate(async ([a, b]) => { const S = TNC_UI.state, g = S.segs[S.segs.length - 1], keep = [g.a, g.b]; g.a = { ...g.a, a, b, c: 0 }; g.b = { ...g.b, a, b, c: 0 }; await at(g.t1); const r = look(); [g.a, g.b] = keep; return r; }, [a, b]);
  ok(same(v, a, b), `A${a} B${b} (past the limit, picture only): the same formula`, v && f(v.head));
}

console.log('Between the poses');
let worst = 0;
for (const g of blocks) for (const u of [0.13, 0.5, 0.81]) { const v = await page.evaluate(async (t) => { await at(t); return look(); }, g.t0 + (g.t1 - g.t0) * u); const [a, b] = [0, 1].map((i) => g.a[i] + (g.b[i] - g.a[i]) * u);
  worst = Math.max(worst, off(v.head, dir(a, b)), off(v.tool, dir(a, b)), off(v.tip, v.pos)); }
ok(worst < 1e-6, `${blocks.length * 3} points inside the moves: head and tool are at the interpolated angles`, 'worst ' + worst);
const agrees = (v) => off(v.head, dir(...v.angles)) < 1e-6 && off(v.tool, v.head) < 1e-6;
const now = () => page.evaluate(() => look());
for (const [mode, name] of [['test', 'TEST RUN'], ['full', 'FULL RUN']]) {
  await page.evaluate((m) => document.querySelector(`.mode[data-m="${m}"]`).click(), mode);
  await page.evaluate(async () => { TNC_UI.exec('reset'); await frames2(); TNC_UI.state.speed = 16; TNC_UI.exec('start'); });
  const seen = []; for (let i = 0; i < 8; i++) { await page.waitForTimeout(150); seen.push(await now()); }
  ok(seen.every(agrees) && seen.filter((v) => v.running).length > 1 && new Set(seen.map((v) => f(v.head))).size > 1, `${name}: the head turns with the run`, seen.map((v) => `${v.t.toFixed(1)}:${f(v.head)}`).join(' | '));
}
await page.evaluate(() => document.querySelector('.mode[data-m="single"]').click());
await page.evaluate(async () => { TNC_UI.exec('reset'); await frames2(); });
const steps = []; for (let i = 0; i < 14; i++) { await page.evaluate(async () => { TNC_UI.exec('step'); await frames2(); }); steps.push(await now()); }
ok(steps.every(agrees) && ['Y-', 'X+'].every((w) => steps.some((v) => off(v.head, named[w]) < 1e-6)), 'SINGLE BLOCK: the head stands at each block\'s end', steps.map((v) => f(v.head)).join(' | '));
await page.evaluate(() => document.querySelector('.mode[data-m="test"]').click());
const slid = []; for (const v of [900, 350, 620]) { await page.evaluate(async (v) => { const e = document.getElementById('scrub'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await frames2(); }, v); slid.push(await now()); }
ok(slid.every(agrees) && new Set(slid.map((v) => f(v.head))).size === 3, 'the slider, forwards and back: the head follows', slid.map((v) => f(v.head)).join(' | '));
const back = await page.evaluate(async () => { TNC_UI.exec('reset'); await frames2(); return look(); });
ok(same(back, 0, 0), 'RESET: the head is back at A0 B0', f(back.head));

console.log('Position display');
const at90 = blocks.find((g) => g.b[0] === -94), half = await page.evaluate(async (t) => { await at(t); await new Promise((r) => setTimeout(r, 120)); return dro(); }, (at90.t0 + at90.t1) / 2);
const end = await page.evaluate(async (t) => { await at(t); await new Promise((r) => setTimeout(r, 120)); return { v: dro(), order: Object.keys(dro()) }; }, at90.t1);
ok(end.v.A === '-94.000' && end.v.B === '-5.000', 'A and B stand beside X Y Z', JSON.stringify(end.v));
ok(end.order.slice(0, 6).join(' ') === 'X Y Z B A S', 'in the machine\'s order (MP 7291)', end.order.join(' '));
ok(Math.abs(+half.A - (at90.a[0] + at90.b[0]) / 2) < 0.01, 'half way through a move they show the angle there', JSON.stringify(half));

console.log('Without and with cycle 19');
const moves = () => page.evaluate(async () => { const out = []; for (const g of TNC_UI.state.segs) { if (!(g.t1 > g.t0)) continue; await at((g.t0 + g.t1) / 2); out.push({ block: g.block, a: [g.a.a || 0, g.a.b || 0], b: [g.b.a || 0, g.b.b || 0], d: [g.b.x - g.a.x, g.b.y - g.a.y, g.b.z - g.a.z], head: look().head, cut: (TNC_STOCK.axis(g, 0.5) || [0, 0, 1]).map((v) => -v) }); } return out; });
await s.load('PLAIN', pgm('PLAIN', 'L A-90 B+0 R0 FMAX\nL Z+25 R0 FMAX\nL X+60 R0 FMAX\nL Y+50 R0 FMAX'));
let mv = await moves();
const turn = mv.find((m) => m.a[0] !== m.b[0]), rest = mv.filter((m) => m.a[0] === -90 && m.b[0] === -90);
ok(turn && Math.hypot(...turn.d) < 1e-9, 'L A-90 without cycle 19 turns the head and leaves X Y Z where they are', turn && f(turn.d));
ok(rest.length >= 3 && off(rest[0].d, [0, 0, 20]) < 1e-9 && off(rest[1].d, [10, 0, 0]) < 1e-9 && off(rest[2].d, [0, 10, 0]) < 1e-9 && rest.every((m) => off(m.head, [0, -1, 0]) < 1e-6), 'Z, X and Y still run along the machine\'s own axes, the head lying at Y-', rest.map((m) => f(m.d)).join(' | '));
for (const [a, b] of [[-90, 0], [-30, 0], [0, -90], [0, -30], [-40, -25]]) {
  const errors = await s.load('PLANE', CYC(a, b)); mv = await moves();
  const down = mv.find((m) => m.block === 8), side = mv.find((m) => m.block === 9), len = down ? Math.hypot(...down.d) : 0;
  ok(!errors.length && down && Math.abs(len - 35) < 1e-6 && off(down.d.map((v) => v / len), down.head) < 1e-6, `cycle 19 A${a} B${b}: a Z- move runs along the spindle, towards the tip`, down ? `moves ${f(down.d)}, spindle ${f(down.head)} ${errors}` : 'no move ' + errors);
  ok(side && Math.abs(side.d.reduce((t, v, i) => t + v * side.head[i], 0)) < 1e-6, `cycle 19 A${a} B${b}: an X move stays square to the spindle`, side && `moves ${f(side.d)}, spindle ${f(side.head)}`);
  const cut = mv.filter((m) => off(m.head, m.cut) > 1e-6);
  ok(mv.length && !cut.length, `cycle 19 A${a} B${b}: the material is cut along the axis the head shows, in every move`, cut[0] && `cut ${f(cut[0].cut)}, head ${f(cut[0].head)}`);
}

console.log('Tool holder setting, callouts, machines');
await s.load('WALK', WALK); await page.evaluate(async (t) => { await at(t); }, blocks[3].t1);
const drawn = async (v) => page.evaluate(async (v) => { TNC_SETTINGS.set('holder', v); await frames2(); const h = TNC_UI.scene.getObjectByName('head'); let solid = 0, lines = 0;
  h.traverse((o) => { if (!h.visible) return; if (o.isMesh && o.material.colorWrite) solid++; if (o.isLineSegments && o.visible) lines++; });
  const lab = [...document.querySelectorAll('.tnc-callouts div')].filter((e) => /^[AB] · /.test(e.textContent)); return { visible: h.visible, solid, lines, labels: lab.map((e) => e.textContent), shown: lab.filter((e) => !/-99999/.test(e.style.transform)).length }; }, v);
let d = await drawn('hide'); ok(!d.visible && d.shown === 0, 'Hidden: no head, and no callout left in the air', JSON.stringify(d));
d = await drawn('outline'); ok(d.visible && d.solid === 0 && d.lines === 1 && d.shown === 0, 'Outline: the spindle nose in thin lines, no lines of the big bodies across the view', JSON.stringify(d)); await shot(page, 'head-outline.png');
d = await drawn('show'); ok(d.visible && d.solid === 4 && d.lines === 0, 'Shown: the four bodies again', JSON.stringify(d));
for (const [lang, a, b] of [['sv', 'A · inre axel, håller spindeln', 'B · yttre axel, bär A'], ['sr', 'A · unutrašnja osa, nosi vreteno', 'B · spoljna osa, nosi A'], ['en', 'A · inner axis, holds the spindle', 'B · outer axis, carries A']]) {
  await page.evaluate(async (l) => { TNC_SETTINGS.set('lang', l); await frames2(); }, lang); d = await drawn('show');
  ok(d.labels.length === 2 && d.labels.includes(a) && d.labels.includes(b), `callouts on the A and the B body (${lang})`, d.labels.join(' | ')); }
const lab = () => page.evaluate(async () => { document.getElementById('b-labels').click(); await frames2(); return !!document.querySelector('.tnc-callouts').offsetParent; });
ok(!(await lab()) && await lab(), 'the labels control switches them off and on');
await page.evaluate(async () => { TNC_UI.addProgram('EDITED', TNC_UI.program.text.replaceAll('WALK', 'EDITED')); await frames2(); });
ok(await page.evaluate(() => heads()) === 1, 'after an edit there is still one head');
await page.evaluate(async () => { TNC_UI.setMachine('426'); await frames2(); });
ok(await page.evaluate(() => heads()) === 0 && !('A' in await page.evaluate(() => dro())), 'TNC 426: no head, no A and B');
await page.evaluate(async () => { TNC_UI.setMachine('430'); await frames2(); });
ok(await page.evaluate(() => heads()) === 1, 'back to the TNC 430: one head');

console.log('The part stays in sight; what the head costs');
await s.load('NEAR', NEAR);
const near = await turns();
for (const [a, b] of [[0, 0], [-90, 0], [0, -90], [-90, -90], [-180, -89], [-180, -180]]) for (const view of ['3-D VIEW', 'PLAN VIEW', 'FRONT', 'SIDE']) {
  await page.evaluate((t) => at(t), near.find((g) => g.b[0] === a && g.b[1] === b).t1); await s.key(view); await page.evaluate(() => frames2());
  const r = await page.evaluate(() => { const U = TNC_UI, r = U.renderer, head = U.scene.getObjectByName('head'), w = r.domElement.width, h = r.domElement.height, rt = new U.THREE.WebGLRenderTarget(w, h);
    const grab = () => { r.setRenderTarget(rt); r.clear(); r.render(U.scene, U.camera); const b = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b); r.setRenderTarget(null); return b; };
    const A = grab(); head.visible = false; const B = grab(); head.visible = true; rt.dispose();
    const differs = (i) => Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 3; let px = 0; for (let i = 0; i < A.length; i += 4) if (differs(i)) px++;
    /* points all over the blank's box (just inside its outline), put on the screen: none of those pixels may be the head's */
    const st = U.state.res.stock, v = new U.THREE.Vector3(), lerp = (a, b, u) => a + (b - a) * (0.03 + 0.94 * u); let covered = 0, seen = 0;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) for (let k = 0; k <= 4; k++) { v.set(lerp(st.x0, st.x1, i / 12), lerp(st.y0, st.y1, j / 12), lerp(st.z0, st.z1, k / 4)).project(U.camera);
      const x = Math.floor((v.x + 1) / 2 * w), y = Math.floor((v.y + 1) / 2 * h); if (x < 0 || y < 0 || x >= w || y >= h) continue; seen++; if (differs((y * w + x) * 4)) covered++; }
    /* a callout's dot stands on its own body, with nothing of the head, the tool or the blank before it */
    const ray = new U.THREE.Raycaster(), box = new U.THREE.Box3(new v.constructor(st.x0, st.y0, st.z0), new v.constructor(st.x1, st.y1, st.z1)), hit = new v.constructor(), tags = {};
    [...document.querySelectorAll('.tnc-callouts div')].forEach((e, i) => { const n = /^([AB]) · /.exec(e.textContent), dot = document.querySelectorAll('.tnc-callouts circle')[i]; if (!n || dot.getAttribute('opacity') !== '1') return;
      const g = U.renderer.domElement; ray.setFromCamera(new U.THREE.Vector2(+dot.getAttribute('cx') / g.clientWidth * 2 - 1, 1 - +dot.getAttribute('cy') / g.clientHeight * 2), U.camera);
      const all = []; [U.scene.getObjectByName('head'), U.scene.getObjectByName('tool')].forEach((o) => { o.traverse((m) => { if (m.isMesh && m.visible) all.push(m); }); });
      const first = ray.intersectObjects(all, false)[0], on = first && first.object.name === (n[1] === 'A' ? 'head-a-body' : 'head-b-body') ? first : null, b = ray.ray.intersectBox(box, hit) ? hit.distanceTo(U.camera.position) : Infinity;
      tags[n[1]] = !!on && on.distance < b; });
    return { px, covered, seen, tags }; });
  ok(r.px > 200 && r.seen > 400 && r.covered === 0, `A${a} B${b}, ${view}: the head is drawn and covers no point of the blank`, JSON.stringify(r));
  ok(Object.values(r.tags).every(Boolean) && (view !== '3-D VIEW' || 'A' in r.tags), `A${a} B${b}, ${view}: callouts ${Object.keys(r.tags).join(' and ') || '(none)'} point at their bodies`, JSON.stringify(r.tags));
}
const cost = await page.evaluate(() => { const U = TNC_UI, r = U.renderer, head = U.scene.getObjectByName('head'), n = () => { r.info.reset(); r.render(U.scene, U.camera); return { calls: r.info.render.calls, tris: r.info.render.triangles }; };
  const auto = r.info.autoReset; r.info.autoReset = false; head.visible = false; const without = n(); head.visible = true; head.traverse((o) => { o.frustumCulled = false; }); const withHead = n(); r.info.autoReset = auto; return { without, withHead }; });
ok(cost.withHead.calls - cost.without.calls <= 4, 'the whole head in view is four draw calls', JSON.stringify(cost));
// on a failure, say which object holds a position that is not a number (seen once on CI's renderer, never here)
const nan = s.errors.length ? await page.evaluate(() => { const out = []; TNC_UI.scene.traverse((o) => { const p = o.geometry?.attributes?.position; if (p && Array.prototype.some.call(p.array, (v) => Number.isNaN(v))) out.push((o.name || o.type) + ' < ' + (o.parent?.name || o.parent?.type) + ' < ' + (o.parent?.parent?.name || '')); }); return out.join('; '); }) : '';
ok(!s.errors.length && !s.requests.length, 'no page errors, nothing fetched', s.errors.concat(s.requests).join(' | ') + (nan ? ' :: NaN positions in: ' + nan : ''));
await s.ctx.close();

console.log('TNC 426, and a phone');
const old = await sim({ machine: '426' });
await old.load('FLAT', pgm('FLAT', 'L X+20 F500'));
ok(await old.page.evaluate(() => heads()) === 0 && !old.errors.length, 'a page that starts on the TNC 426 never makes a head', old.errors.join(' | '));
await old.ctx.close();
const phone = await sim({ width: 390, height: 844, lang: 'sv' });
await phone.load('WALK', WALK);
const pv = await phone.page.evaluate(async (t) => { await at(t); return look(); }, blocks[0].t1);
ok(same(pv, -90, 0) && !phone.errors.length, '390 px: the same head', phone.errors.join(' | ')); await shot(phone.page, 'head-phone.png');
await phone.ctx.close();
await finish();
