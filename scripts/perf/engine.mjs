// The Rust engine as WebAssembly in node, no browser: what one compile costs for the showcase programs, the shop fixtures,
// two long programs (5,000 and 20,000 blocks) and a sample of the research corpus (gitignored; skipped, and said so, where it is missing).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './browser.mjs';
import { PROGRAMS, SHOP_TOOLS } from './ops.mjs';
import { round } from './stats.mjs';

const SHOW = join(ROOT, 'examples', 'showcase');
const programs = () => [...readdirSync(SHOW).filter((f) => /\.H$/.test(f)).map((f) => ({ name: f.replace(/\.H$/, ''), machine: f.startsWith('15_') ? '430' : '426', text: readFileSync(join(SHOW, f), 'latin1') })),
  ...['HEXKEY24', 'TWOPART'].map((n) => ({ name: n, machine: '430', text: PROGRAMS[n + '.H'] })), ...['PERF_LONG', 'PERF_CAM'].map((n) => ({ name: n, machine: '426', text: PROGRAMS[n + '.H'] }))];
/* the corpus lies in the main checkout: this one, or the one node_modules is linked to when this is a worktree */
const home = () => { try { return dirname(realpathSync(join(ROOT, 'node_modules'))); } catch { return ROOT; } };
const corpusDir = () => [ROOT, home()].flatMap((r) => [join(r, 'search-heidenhain', 'clones'), join(r, 'local', 'media', 'search-heidenhain', 'clones')]).find(existsSync) || '';
export const list = () => [{ id: 'engine.load', name: 'Engine module compiled and started (node)' }, ...programs().map((p) => ({ id: 'engine.compile.' + p.name, name: `Engine: run, expand and check ${p.name}` })),
  { id: 'engine.corpus', name: 'Engine: the median program of the corpus sample' }, { id: 'engine.memory', name: 'Engine memory, high-water mark' }];

export function run(t) {
  const worker = fileURLToPath(new URL('./engine-worker.cjs', import.meta.url)), P = programs().filter((p) => t.want('engine.compile.' + p.name)), corpus = t.corpus && t.want('engine.corpus') ? corpusDir() : '';
  const go = (list, dir) => { const r = spawnSync(process.execPath, [worker, ROOT, t.runs, dir, t.corpus], { input: JSON.stringify({ programs: list, shop: SHOP_TOOLS }), encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error('engine worker: ' + r.stderr.slice(-400)); return JSON.parse(r.stdout); };
  if (t.want('engine.load')) { const s = Array.from({ length: t.runs + 1 }, () => go([], '').instantiate).slice(1); t.add({ id: 'engine.load', name: list()[0].name, unit: 'ms', group: 'engine', samples: s.map((x) => x.module + x.instance), info: { note: 'a fresh node process each time' } }); }
  if (!P.length && !corpus && !t.want('engine.memory')) return;
  const r = go(P.length ? P : programs(), corpus);
  for (const p of P.length ? r.programs : []) t.add({ id: 'engine.compile.' + p.name, name: `Engine: run, expand and check ${p.name}`, unit: 'ms', group: 'engine', samples: p.samples.map((s) => s.ms), sub: Object.fromEntries(['run', 'expand', 'analyse'].map((k) => [k, p.samples.map((s) => s[k])])),
    info: { blocks: p.blocks, moves: p.moves, segments: p.segs, errors: p.errors }, code: 'server/crates/tnc-core' });
  if (t.want('engine.memory')) t.add({ id: 'engine.memory', name: 'Engine memory, high-water mark', unit: 'MB', group: 'engine', samples: [r.memory], info: { 'node process, MB': round(r.rss) } });
  if (r.corpus) { const c = r.corpus, ms = c.passes.reduce((a, b) => a + b, 0) / c.passes.length;
    t.add({ id: 'engine.corpus', name: 'Engine: the median program of the corpus sample', unit: 'ms', group: 'engine', samples: c.median, info: { 'programs measured': c.taken, 'of': c.files, 'programs per second': round(c.taken / ms * 1000, 0), 'did not run': c.failed, slowest: c.slowest.map((x) => ({ ...x, ms: round(x.ms) })) } });
  } else if (t.corpus && t.want('engine.corpus')) t.note('engine.corpus: not measured, the research corpus is not on this PC (' + relative(ROOT, join(ROOT, 'search-heidenhain', 'clones')) + ')');
}
