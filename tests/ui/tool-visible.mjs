#!/usr/bin/env node
/* The tool stays in sight on a big blank (a 2 m plate, an 8 mm cutter feeding a ~1 m arc with M3 and M8), on the one
 * offline file:
 *   node tests/ui/tool-visible.mjs          after python3 build.py
 * 1. the fitted view holds the tool wherever the cutting moves take it (also where it feeds beyond the blank's edge),
 *    at 1440 x 900 and on a 390 px phone
 * 2. the cutter is drawn while the spindle turns (pixels differ with and without it), with the holder shown, hidden
 *    or as an outline (hidden and outline hold all the time, running or stopped), chips and coolant on; the cutter
 *    is a separate part from the holder, so it stays drawn when the holder is hidden
 * 3. no X / Y / Z value label sits on the tool
 * 4. zoomed far out, the far clipping plane still holds the blank and the tool
 * TNC_SHOTS=<folder> saves the pictures. */
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIM = join(ROOT, 'index.html');
if (!existsSync(SIM)) { console.error('index.html missing: run python3 build.py'); process.exit(1); }
const SHOTS = process.env.TNC_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, name, detail = '') => { if (c) { pass++; console.log('  ok    ' + name); } else { fail++; console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : '')); } };

/* a made-up plate job: approach from outside the blank at full depth, then a 1-degree polar arc in a loop */
const PGM = `0 BEGIN PGM BIGARC MM
1 BLK FORM 0.1 Z X-1000 Y+0 Z-40
2 BLK FORM 0.2 X+1000 Y+1000 Z+0
3 TOOL CALL 14 Z S1200 F400
4 CC X+0 Y+0
5 Q1 = 180
6 Q2 = 950
7 Q4 = 150
8 L Z+150 R0 FMAX
9 LP PR+1040 PA+Q1 R0 FMAX
10 L Z-10 R0 F2000 M3 M8
11 LBL 7
12 LP PR+Q2 PA+Q1 R0 F2000
13 Q1 = Q1 - 1
14 FN 11: IF +Q1 GT +Q4 GOTO LBL 7
15 L Z+150 R0 FMAX M5 M9
16 END PGM BIGARC MM
`;

const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: ARGS }).catch((e) => {
  if (process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM)) return chromium.launch({ args: ARGS, executablePath: process.env.PW_CHROMIUM });
  throw e; });

async function sim(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width <= 900, hasTouch: width <= 900, deviceScaleFactor: 1, offline: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1, quality: 'low' })); } catch {} });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(pathToFileURL(SIM).href);
  await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 30000 });
  await page.evaluate((t) => TNC_UI.open('BIGARC', t), PGM);
  await page.waitForFunction(() => TNC_UI.state.segs.length > 20 && TNC_UI.framing().fitted, null, { timeout: 15000 });
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}
/* put the machine at time t (stopped), two frames later */
const at = (page, t) => page.evaluate(async (t) => { const S = TNC_UI.state; S.running = false; S.t = t;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
/* drawn at all: the frame with the tool minus the frame without it, in the renderer (labels are HTML, not in here) */
const drawn = (page, holder = '') => page.evaluate((holder) => {
  const U = TNC_UI, r = U.renderer, sc = U.scene, cam = U.camera; let tool = null;
  sc.traverse((o) => { if (!tool && o.name === 'tool' && o.isGroup) tool = o; });
  if (!tool) return -1;
  const hd = tool.children.find((o) => o.name === 'holder');
  /* the holder setting holds all the time (running or stopped), so this is how it looks while the spindle turns too;
     the cutter is its own part of the tool group, not a child of the holder, so hiding the holder leaves it drawn */
  if (holder && hd) TNC_HOLDERVIEW.apply(hd, holder, U.THREE);
  const w = r.domElement.width, h = r.domElement.height, rt = new U.THREE.WebGLRenderTarget(w, h);
  const grab = () => { r.setRenderTarget(rt); r.clear(); r.render(sc, cam); const b = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, b); r.setRenderTarget(null); return b; };
  const A = grab(); tool.visible = false; const B = grab(); tool.visible = true; rt.dispose();
  let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 12) n++;
  if (holder && hd) TNC_HOLDERVIEW.apply(hd, 'show', U.THREE);
  return n;
}, holder);
const inView = (page) => page.evaluate(() => { const f = TNC_UI.framing(), t = f.tool, v = f.view;
  return t ? { t, v, inside: t.x0 >= v.x0 - 1 && t.x1 <= v.x1 + 1 && t.y0 >= v.y0 - 1 && t.y1 <= v.y1 + 1 } : null; });
const labelsOnTool = (page) => page.evaluate(() => { const f = TNC_UI.framing(), t = f.tool; if (!t) return [];
  return [...document.querySelectorAll('.vlab')].filter((e) => !e.hidden && e.offsetParent).filter((e) => { const b = e.getBoundingClientRect();
    return b.right > t.x0 + 2 && b.left < t.x1 - 2 && b.bottom > t.y0 + 2 && b.top < t.y1 - 2; }).map((e) => e.textContent); });

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log(`Big blank, ${W} x ${H}`);
  const { ctx, page, errors } = await sim(W, H);
  // 1. every cutting move in the fitted view (rapids to a clearance height may leave it: the fit keeps the part big)
  const times = await page.evaluate(() => { const f = TNC_UI.state.segs.filter((s) => s.kind !== 'rapid'), n = 12;
    return Array.from({ length: n + 1 }, (_, k) => { const s = f[Math.round(k * (f.length - 1) / n)]; return (s.t0 + s.t1) / 2; }); });
  const out = [];
  for (const t of times) { await at(page, t); const v = await inView(page); if (!v || !v.inside) out.push(t.toFixed(1)); }
  ok(!out.length, 'the fitted view holds the tool at every cutting move', 'outside at t = ' + out.join(', '));
  // 2. cutting with the spindle on, coolant on: the cutter is drawn, with every holder setting
  const tc = await page.evaluate(() => { const s = TNC_UI.state.segs.find((s) => s.kind !== 'rapid' && s.spindle && s.a.z < -1 && s.a.y > 200); return s ? (s.t0 + s.t1) / 2 : 0; });
  await at(page, tc);
  ok(await page.evaluate(() => !!(TNC_UI.state.seg && TNC_UI.state.seg.spindle)), 'the spindle turns at the sampled point');
  for (const mode of ['show', 'hide', 'outline']) {
    const n = await drawn(page, mode);
    /* the holder shown: a body you can see; hidden or outlined, the 8 mm cutter alone, down in its slot (a few px on a phone) */
    ok(mode === 'show' ? n > 20 : n > 0, `holder ${mode}: the tool is drawn while the spindle turns`, n + ' px');
  }
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `tool-visible-${W}.png`) });
  // 3. no value label on the tool
  const on = await labelsOnTool(page);
  ok(!on.length, 'no X / Y / Z value label covers the tool', on.join(' | '));
  // 4. zoomed far out: still inside the far plane
  const far = await page.evaluate(async () => { const U = TNC_UI, c = U.camera, tg = U.controls.target;
    c.position.sub(tg).multiplyScalar(4).add(tg); c.updateMatrixWorld();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const st = U.state.res.stock; let worst = 0;
    for (const x of [st.x0, st.x1]) for (const y of [st.y0, st.y1]) for (const z of [st.z0, st.z1]) worst = Math.max(worst, c.position.distanceTo(new U.THREE.Vector3(x, y, z)));
    return { far: c.far, worst }; });
  ok(far.far > far.worst, 'zoomed out 4x: the far plane is past the farthest blank corner', `far ${Math.round(far.far)}, corner ${Math.round(far.worst)}`);
  ok(await drawn(page) > 0, 'zoomed out 4x: the tool is still drawn');
  ok(!errors.length, 'no page errors', errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
