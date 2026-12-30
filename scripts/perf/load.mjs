// Opening the offline page (file:// index.html), three ways: cold = the first visit ever (a new profile: Chrome has not compiled
// the page's shaders before), again = the next day (a new browser on a profile that has been here), warm = a reload. The first
// key that is answered, the browser's own phases from a trace, the parts of the start from a CPU profile; and the page's bytes.
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { cpuProfile, FILE_OF, launch, launchProfile, newPage, ROOT, SIM, SIM_URL, twice } from './browser.mjs';
import { flameHtml, hot, tree } from './flame.mjs';

const COLD = [
  ['paint', 'First paint', (m) => m.fp], ['content', 'First text or picture on screen', (m) => m.fcp], ['dom', 'Page read (DOMContentLoaded)', (m) => m.dcl], ['event', 'Load event', (m) => m.load],
  ['engine', 'Engine (WebAssembly) ready', (m) => m.engine], ['program', 'First program compiled', (m) => m.program], ['frame', 'First 3-D frame on screen', (m) => m.frame],
];
const ALL = [...COLD.map(([k, n]) => ['load.cold.' + k, n + ', first visit']),
  ['load.cold.key', 'First key press answered, first visit'], ['load.cold.blocked', 'Main thread blocked in tasks over 50 ms, all together, first visit'], ['load.cold.longest', 'Longest single task, first visit'],
  ['load.again.content', 'First text or picture on screen, next visit'], ['load.again.program', 'First program compiled, next visit'], ['load.again.frame', 'First 3-D frame on screen, next visit'], ['load.again.blocked', 'Main thread blocked in tasks over 50 ms, all together, next visit'],
  ['load.warm.content', 'First text or picture on screen, reload'], ['load.warm.frame', 'First 3-D frame on screen, reload'], ['load.heap', 'JavaScript memory after the load', 'MB'],
  ['load.phase.parse', 'Reading the HTML'], ['load.phase.compile', 'Compiling scripts'], ['load.phase.evaluate', 'Running scripts'], ['load.phase.layout', 'Style, layout and paint'], ['load.phase.gc', 'Garbage collection'],
  ['load.part.libraries', 'Libraries and data starting up (three.js, JSZip, texts)'], ['load.part.unpack', 'Engine unpacked from base64'], ['load.part.modules', 'The simulator\'s modules starting up'], ['load.part.scene', 'Building the 3-D scene'],
  ['load.part.shaders', 'WebGL: context, shader compile and link'], ['load.part.environment', 'Environment light (look.js, PMREM)'], ['load.part.boot', 'boot(): settings, first compile, lists, language'], ['load.part.first-draw', 'First draw calls (tick)']];
export const list = () => ALL.map(([id, name]) => ({ id, name }));
const NAME = Object.fromEntries(ALL.map(([id, name, unit]) => [id, { name, unit: unit || 'ms' }]));

const metrics = (page) => page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0], p = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, e.startTime])), m = __perf.marks;
  const long = __perf.longtasks.filter((t) => t.at < m.frame + 1);
  return { fp: p['first-paint'], fcp: p['first-contentful-paint'], dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, engine: m.engine, program: m.program, frame: m.frame,
    blocked: long.reduce((a, t) => a + t.ms, 0), longest: Math.max(0, ...long.map((t) => t.ms)), tasks: long.length, fonts: document.fonts.size };
});
const settled = (page) => page.waitForFunction(() => window.__perf && __perf.marks.frame && performance.getEntriesByType('navigation')[0].loadEventEnd && __perf.longtasks, null, { timeout: 60000 });

/** main-thread time by kind of work, from a Chrome trace: every event counts without what is nested in it */
export function phases(trace, until = Infinity) {
  const ev = trace.traceEvents, main = ev.filter((e) => e.name === 'thread_name' && e.args.name === 'CrRendererMain').map((e) => e.pid + ':' + e.tid);
  const count = Object.fromEntries(main.map((k) => [k, 0]));
  for (const e of ev) { const k = e.pid + ':' + e.tid; if (k in count && e.name === 'EvaluateScript') count[k]++; }
  const key = main.sort((a, b) => count[b] - count[a])[0];
  const KIND = [[/^ParseHTML$/, 'parse'], [/^(v8\.compile|V8\.Compile|V8\.CompileIgnition|v8\.produceCache|V8\.PreParse|V8\.Parse)/, 'compile'], [/^(EvaluateScript|FunctionCall|v8\.run|RunMicrotasks|FireAnimationFrame|TimerFire|EventDispatch|v8\.callFunction|V8\.Execute)/i, 'evaluate'],
    [/^(UpdateLayoutTree|RecalculateStyles|Layout|PrePaint|Paint|Layerize|Commit|UpdateLayer|HitTest|ScheduleStyle)/, 'layout'], [/^(MinorGC|MajorGC|V8\.GC|BlinkGC|V8\.External)/, 'gc']];
  const out = { parse: 0, compile: 0, evaluate: 0, layout: 0, gc: 0, other: 0 }, gc = [], stack = [];
  const own = ev.filter((e) => e.ph === 'X' && e.pid + ':' + e.tid === key).sort((a, b) => a.ts - b.ts || (b.dur || 0) - (a.dur || 0));
  const close = (e) => { out[e.kind] += Math.max(0, e.dur - e.inner) / 1000; };
  for (const e of own) {
    if (e.ts > until) break;
    const x = { ts: e.ts, dur: e.dur || 0, inner: 0, kind: (KIND.find(([r]) => r.test(e.name)) || [])[1] };
    while (stack.length && stack[stack.length - 1].ts + stack[stack.length - 1].dur <= x.ts) close(stack.pop());
    const up = stack[stack.length - 1];
    if (!x.kind) x.kind = up ? up.kind : 'other';                 // an event of no named kind belongs to what it runs in
    if (up) up.inner += x.dur;
    if (/^(MinorGC|MajorGC)$/.test(e.name)) gc.push(x.dur / 1000);
    stack.push(x);
  }
  while (stack.length) close(stack.pop());
  return { ...out, pauses: gc };
}
export const TRACE = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.compile', 'v8', 'v8.execute', 'blink.user_timing', 'loading', 'toplevel'];

const SHADER = /^(getContext|compileShader|linkProgram|getProgramParameter|getShaderParameter|getProgramInfoLog|getShaderInfoLog|getShaderSource|shaderSource|getActiveUniform|getActiveAttrib|getUniformLocation|getAttribLocation|createProgram|useProgram)$/;
/** the parts of the start, from a CPU profile: a sample belongs to the innermost named part it runs in */
function parts(profile) {
  const t = tree(profile), out = { libraries: 0, unpack: 0, modules: 0, scene: 0, shaders: 0, environment: 0, boot: 0, 'first-draw': 0 };
  (function walk(n, part) {
    if ((n.module === 'browser' && SHADER.test(n.fn)) || (n.module === 'three.js' && /getUniforms$/.test(n.fn))) part = 'shaders';   // getUniforms is where three.js waits for the link
    else if (n.module === 'sim/ui.js' && n.fn === 'buildScene') part = 'scene';
    else if (n.module === 'sim/ui.js' && n.fn === 'boot') part = 'boot';
    else if (n.module === 'sim/ui.js' && n.fn === 'tick') part = 'first-draw';
    else if (n.module === 'sim/look.js') part = 'environment';
    else if (n.module.startsWith('start:') || n.fn === 'instantiate') part = 'unpack';
    if (!part && n.module.startsWith('sim/') && n.module !== 'sim/engine.js') part = 'modules';
    if (!part && n.module !== 'browser' && n.module !== 'page' && n.module) part = 'libraries';
    if (part && n.fn !== '(garbage collector)') out[part] += n.self;
    for (const c of n.kids.values()) walk(c, part === 'unpack' && c.module.startsWith('sim/') && c.module !== 'sim/engine.js' ? 'modules' : part);
  })(t.root, null);
  return out;
}

/** Chrome answers each key event when the page has taken it, so this presses 4 (FULL-RUN) as fast as the page takes keys */
async function firstKey(t) {
  const b = await launch(t.gl), p = await newPage(b, { cpu: t.cpu }), end = Date.now() + 60000; let at = null;
  await p.page.addInitScript(() => { __perf.wantKey = 'full'; });
  await p.page.goto(SIM_URL, { waitUntil: 'commit' });
  while (at == null && Date.now() < end) {
    for (const type of ['keyDown', 'keyUp']) await p.cdp.send('Input.dispatchKeyEvent', { type, key: '4', code: 'Digit4', text: type === 'keyDown' ? '4' : undefined, windowsVirtualKeyCode: 52 }).catch(() => {});
    at = await p.page.evaluate(() => (window.__perf ? __perf.keyAt : null)).catch(() => null);
  }
  await b.close();
  if (at == null) throw new Error('no key was answered in 60 s');
  return at;
}

export async function run(t) {
  const { gl, cpu, runs } = t, got = {}, put = (id, v) => { if (!Number.isFinite(v)) return; got[id] ||= []; got[id].push(v); };
  let info = {};
  const timed = ['load.cold', 'load.warm', 'load.heap'].some(t.want), readable = async (page) => { await page.goto(SIM_URL, { waitUntil: 'commit' }); await settled(page); await page.waitForTimeout(150); return metrics(page); };
  for (let i = 0; timed && i < runs; i++) {
    const r = await twice(t, 'a first visit', async () => {
      const b = await launch(gl), p = await newPage(b, { cpu }), out = { m: await readable(p.page) };
      await p.cdp.send('HeapProfiler.collectGarbage');
      out.heap = await p.page.evaluate(() => performance.memory.usedJSHeapSize / 1048576);
      if (t.want('load.warm')) { await p.page.reload({ waitUntil: 'commit' }); await settled(p.page); out.warm = await metrics(p.page); }
      await b.close();
      return out;
    });
    for (const [k, , f] of COLD) put('load.cold.' + k, f(r.m));
    put('load.cold.blocked', r.m.blocked); put('load.cold.longest', r.m.longest); put('load.heap', r.heap);
    if (r.warm) { put('load.warm.content', r.warm.fcp); put('load.warm.frame', r.warm.frame); }
    info = { 'tasks over 50 ms': r.m.tasks, 'web fonts': r.m.fonts };
    if (t.want('load.cold.key')) put('load.cold.key', await twice(t, 'a first key press', () => firstKey(t)));
    t.tick();
  }
  if (t.want('load.again')) {
    const dir = mkdtempSync(join(tmpdir(), 'tnc-perf-'));
    try {
      for (let i = -1; i < runs; i++) {                          // the first one fills the profile and is thrown away
        const m = await twice(t, 'a next visit', async () => { const b = await launchProfile(gl, dir), p = await newPage(b, { cpu }), m = await readable(p.page); if (i < 0) await p.page.waitForTimeout(2000); await b.close(); return m; });
        if (i >= 0) { put('load.again.content', m.fcp); put('load.again.program', m.program); put('load.again.frame', m.frame); put('load.again.blocked', m.blocked); }
        t.tick();
      }
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  }
  if (t.want('load.phase') && !t.light) for (let i = 0; i < runs; i++) {
    const buf = await twice(t, 'a traced load', async () => { const b = await launch(gl), p = await newPage(b, { cpu }); await b.startTracing(p.page, { categories: TRACE }); await p.page.goto(SIM_URL, { waitUntil: 'commit' }); await settled(p.page); const x = await b.stopTracing(); await b.close(); return x; });
    const ph = phases(JSON.parse(buf.toString()));
    for (const k of ['parse', 'compile', 'evaluate', 'layout', 'gc']) put('load.phase.' + k, ph[k]);
    if (i === runs - 1) t.save(`load@${t.mode}.trace.json.gz`, gzipSync(buf));
    t.tick();
  }
  const profiled = t.want('load.part') && !t.light ? runs : t.flames ? 1 : 0;   // the flame graph alone needs one
  for (let i = 0; i < profiled; i++) {
    const last = i === profiled - 1, file = last ? t.path(`load@${t.mode}.cpuprofile`) : null;
    const profile = await twice(t, 'a profiled load', async () => { const b = await launch(gl), p = await newPage(b, { cpu });
      const r = await cpuProfile(p.cdp, async () => { await p.page.goto(SIM_URL, { waitUntil: 'commit' }); await settled(p.page); return p.page.evaluate(() => ({ from: 0, to: __perf.marks.frame })); }, { interval: 200, file }); await b.close(); return r.profile; });
    if (!t.light) for (const [k, v] of Object.entries(parts(profile))) put('load.part.' + k, v);
    if (last && t.flames) { writeFileSync(t.path(`load@${t.mode}.html`), flameHtml(profile, { title: `Load of the offline page (${t.mode})`, note: 'A first visit, from the start of the navigation to the first 3-D frame. The profiler itself slows a load by some percent.' })); t.flame('load', `load@${t.mode}`, hot(tree(profile))); }
    t.tick();
  }
  for (const [id, samples] of Object.entries(got)) if (t.want(id)) t.add({ id, name: NAME[id].name, unit: NAME[id].unit, group: 'load', samples, info: id === 'load.cold.blocked' ? info : undefined });
}

/* ---------- the bytes ---------- */
const br = (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).length;
export const sizes = (b) => ({ raw: b.length, gzip: gzipSync(b, { level: 9 }).length, brotli: br(b) });
/* what the first paint, and then the first 3-D frame of the first program, cannot do without; a judgement, not a measurement */
const NEEDED = (f) => (f === 'page (HTML)' || f === 'page (CSS)' ? 'first paint' : /^(three\.js|tnc_core\.wasm|start|sim\/(engine|settings|tier|unlock|machines|programs|tools3d|holderview|materials|look|profile|i18n|ui|callouts|dialogs|viz|bridge|autosave)\.js)$/.test(f) ? 'first program' : 'later');
export function breakdown(file = SIM) {
  const html = readFileSync(file, 'utf8'), rows = [];
  const add = (name, text, label) => rows.push({ name, label, needed: NEEDED(name), ...sizes(Buffer.from(text)) });
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('');
  let rest = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
  rest = rest.replace(/<script[^>]*>\/\* ===== (.*?) ===== \*\/\n([\s\S]*?)<\/script>/g, (_, label, text) => {
    const name = FILE_OF[label] || (/^three\.js/.test(label) ? 'three.js' : /^TNC engine module/.test(label) ? 'tnc_core.wasm' : /^TNC engine:/.test(label) ? 'sim/engine.js' : /^start:/.test(label) ? 'start' : /^showcase/.test(label) ? 'examples/showcase' : /^text: /.test(label) ? label.slice(6) : label.split(' ')[0]);
    add(name, text, label); return '';
  });
  add('page (CSS)', css, 'styles'); add('page (HTML)', rest, 'markup');
  return rows.sort((a, b) => b.raw - a.raw);
}
export const sizeList = () => [['size.page', 'index.html on disk'], ['size.gzip', 'index.html, gzip'], ['size.brotli', 'index.html, brotli']].map(([id, name]) => ({ id, name }));
export function runSizes(t) {
  const html = readFileSync(SIM), s = sizes(html), rows = breakdown(), kb = (v) => v / 1024;
  const sum = (n) => rows.filter((r) => r.needed === n).reduce((a, r) => a + r.gzip, 0);
  const info = { modules: rows, note: `gzip bytes by when they are needed: first paint ${Math.round(kb(sum('first paint')))} KB, first program ${Math.round(kb(sum('first program')))} KB, later ${Math.round(kb(sum('later')))} KB` };
  t.add({ id: 'size.page', name: 'index.html on disk', unit: 'KB', group: 'size', samples: [kb(s.raw)], info });
  t.add({ id: 'size.gzip', name: 'index.html, gzip', unit: 'KB', group: 'size', samples: [kb(s.gzip)] });
  t.add({ id: 'size.brotli', name: 'index.html, brotli', unit: 'KB', group: 'size', samples: [kb(s.brotli)] });
}
/** is the built page older than its sources? A fix that was not built would be measured as "no difference". */
export function stale() {
  const at = (f) => statSync(f).mtimeMs, built = at(SIM);
  const src = ['sim', 'sim/jobs', 'sim/engine', 'sim/vendor'].flatMap((d) => readdirSync(join(ROOT, d), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(d, e.name)));
  return src.filter((f) => at(join(ROOT, f)) > built + 2000);
}
