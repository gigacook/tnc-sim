/* Behaviour freeze: the golden record of what the interpreter and its checks do, and the check that the engine matches it.
   node tests/parity.js            compare the engine (sim/engine/tnc_core.wasm, or TNC_WASM=<path>) with the record
   node tests/parity.js --record   re-record from the engine: only when behaviour changes on purpose, in the same commit
   --only <id part>   --show <n>   PARITY_FULL=1 keeps every segment instead of a digest (for a manual deep look)
   The record was first written from the JS engine (sim/core.js, stock.js, sim.js) before it was retired on 2026-10-17;
   the Rust engine matched it on every program, live and in full.
   Exit 1 on any difference; the first differences are printed with their path. */
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { programs } = require('./golden/programs.js'), { snapshot, canon, compact, diff } = require('./golden/snapshot.js');
const FILE = path.join(__dirname, 'golden', 'golden.jsonl.br');   // brotli with a 16 MB window: the programs repeat each other far apart, gzip's 32 KB window made the file five times bigger
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || true; };
const engine = () => require('./golden/engine-rust.js')();

/* a worker compares its share of the record's lines -> the differences, [line number, text] */
function compare(lines) {
  const E = engine(), out = [];
  for (const [i, line] of lines) {
    const g = JSON.parse(line);
    let d;
    try { d = diff(g.out, compact(canon(snapshot(E, g.src)))); } catch (e) { d = 'threw ' + (e && e.stack || e); }
    if (d) out.push([i, '  DIFF  ' + g.id + '  ' + d.slice(0, 400)]);
  }
  return out;
}
if (!isMainThread) parentPort.postMessage(compare(workerData));
else (async () => {
  if (arg('--record')) {
    const E = engine(), P = programs(), K = zlib.constants, ws = fs.createWriteStream(FILE);
    const br = zlib.createBrotliCompress({ params: { [K.BROTLI_PARAM_QUALITY]: 9, [K.BROTLI_PARAM_LGWIN]: 24 } });
    br.pipe(ws);
    for (const p of P) br.write(JSON.stringify({ id: p.id, src: p.src, out: compact(canon(snapshot(E, p.src))) }) + '\n');
    br.end(); await new Promise((r) => ws.on('finish', r));
    console.log('recorded ' + P.length + ' programs -> ' + path.relative(process.cwd(), FILE) + ' (' + (fs.statSync(FILE).size / 1e6).toFixed(1) + ' MB)');
    return;
  }
  const only = arg('--only'), t0 = Date.now(), cores = os.availableParallelism();
  const lines = [...zlib.brotliDecompressSync(fs.readFileSync(FILE)).toString('utf8').trim().split('\n').entries()].filter(([, l]) => !only || JSON.parse(l).id.includes(only));
  const diffs = (await Promise.all(Array.from({ length: cores }, (_, k) => new Promise((done, fail) => {   // a worker that dies fails the run
    let got;
    new Worker(__filename, { workerData: lines.filter((_, i) => i % cores === k) }).on('message', (m) => { got = m; }).on('error', fail)
      .on('exit', (code) => (got ? done(got) : fail(new Error('parity worker ' + k + ' exit ' + code))));
  })))).flat().sort((a, b) => a[0] - b[0]);
  const n = lines.length, bad = diffs.length;
  for (const [, d] of diffs.slice(0, +arg('--show') || 10)) console.log(d);
  console.log(`${n - bad} / ${n} programs identical to the record (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(bad ? 1 : 0);
})();
