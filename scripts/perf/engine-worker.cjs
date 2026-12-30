/* The engine alone, in its own node process (engine.mjs starts it): what sim/ui.js compile() asks of it for one program,
   run + expand + analyse, without the page. Prints one JSON object. argv: root, runs, corpus folder or '', every n-th file */
const fs = require('fs'), os = require('os'), path = require('path');
try { os.setPriority(os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* not allowed here: noisier numbers, nothing else */ }
const [, , root, runsArg, corpus, everyArg] = process.argv, runs = +runsArg, every = +everyArg;
let inst = null; const Real = WebAssembly.Instance;
WebAssembly.Instance = function (m, i) { inst = new Real(m, i); return inst; };
const now = () => performance.now(), wasm = fs.readFileSync(process.env.TNC_WASM || path.join(root, 'sim', 'engine', 'tnc_core.wasm'));
const a = now(), mod = new WebAssembly.Module(wasm), b = now(); new Real(mod, {}); const c = now();
const eng = require(path.join(root, 'tests', 'golden', 'engine-rust.js'))();
const mem = () => inst.exports.memory.buffer.byteLength / 1048576;
const out = { instantiate: { module: b - a, instance: c - b }, programs: [], corpus: null };
function once(text, o) {
  const t0 = now(), r = eng.run(text, o), t1 = now(), ex = eng.expand(r), t2 = now(), st = r.stock;
  if (st && st.x1 > st.x0 && st.y1 > st.y0 && st.z1 > st.z0) eng.analyse(r, ex, eng.grid(st, ex.segs));
  const t3 = now(); return { ms: t3 - t0, run: t1 - t0, expand: t2 - t1, analyse: t3 - t2, moves: r.moves.length, segs: ex.segs.length, blocks: r.blocks.length, errors: r.errors.length };
}
const holder = { stack: () => 100 }, tools = JSON.parse(fs.readFileSync(0, 'utf8'));
for (const p of tools.programs) {
  const o = { tools: p.machine === '430' ? tools.shop.concat(eng.TOOLS.filter((x) => !tools.shop.some((y) => y.t === x.t))) : eng.TOOLS, machine: p.machine === '430' ? eng.MACHINES['430'] : null, holder };
  const m0 = mem(), s = []; for (let i = 0; i < runs + 2; i++) { const r = once(p.text, o); if (i > 1) s.push(r); }
  out.programs.push({ name: p.name, samples: s.map((x) => ({ ms: x.ms, run: x.run, expand: x.expand, analyse: x.analyse })), blocks: s[0].blocks, moves: s[0].moves, segs: s[0].segs, errors: s[0].errors, grew: mem() - m0 });
}
if (corpus) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d + '/' + e.name) : /\.h$/i.test(e.name) ? [d + '/' + e.name] : []);
  const files = walk(corpus).sort(), take = files.filter((_, i) => i % every === 0), rows = [], passes = [];
  let failed = 0;
  for (let k = 0; k < Math.min(runs, 3); k++) { let sum = 0; take.forEach((f, i) => { try { const r = once(fs.readFileSync(f, 'latin1'), { autoTools: true, holder }); sum += r.ms; if (!rows[i]) rows[i] = { file: path.relative(corpus, f).replace(/\\/g, '/'), blocks: r.blocks, segs: r.segs, ms: [] }; rows[i].ms.push(r.ms); } catch { failed++; } }); passes.push(sum); }
  const mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1], done = rows.filter(Boolean).map((r) => ({ ...r, ms: mid(r.ms) }));
  out.corpus = { files: files.length, taken: take.length, failed, passes, median: passes.map((_, k) => mid(rows.filter((r) => r && r.ms[k] != null).map((r) => r.ms[k]))), slowest: done.sort((x, y) => y.ms - x.ms).slice(0, 20) };
}
out.memory = mem(); out.rss = process.memoryUsage().rss / 1048576;
process.stdout.write(JSON.stringify(out));
