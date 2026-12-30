// What a developer waits for: the page build and the test files that need no cargo and no browser suite. (The parity freeze,
// the browser suite and cargo are left out on purpose: minutes long, and run once per batch of work.)
import { spawnSync } from 'node:child_process';
import { chrome, ROOT } from './browser.mjs';

const PY = process.platform === 'win32' ? 'python' : 'python3';
const JOBS = [['dev.build', 'python build.py', PY, ['build.py']],
  ...['manual', 'post', 'part', 'polar', 'showcase', 'chips', 'coolant', 'i18n', 'jobs'].map((n) => ['dev.test.' + n, `node tests/${n}.js`, process.execPath, [`tests/${n}.js`]]),
  ['dev.test.frozen', 'node tests/frozen.mjs', process.execPath, ['tests/frozen.mjs']], ['dev.test.ai-loop', 'node tests/ai/loop.js', process.execPath, ['tests/ai/loop.js']],
  ['dev.test.learn', 'node --test calc, learn', process.execPath, ['--test', 'tests/calc.test.mjs', 'tests/learn.test.mjs']], ['dev.test.play', 'node --test tests/play', process.execPath, ['--test', 'tests/play/index.ts']]];
export const list = () => JOBS.map(([id, name]) => ({ id, name }));

/* These write tracked files that are generated. Only those are put back, and only when they were unchanged before: a source
   file that somebody edits while this runs is never touched. */
const GENERATED = ['index.html', 'docs/index.html', 'docs/sim', 'docs/shop', 'sim/engine/tnc_core.wasm', 'docs/sitemap.xml', 'docs/kit/*.js', 'artifacts', 'examples/showcase/manifest.json'];
/** runs `work`, then puts back the generated files it changed */
export async function restoring(work, cwd = ROOT) {
  const git = (...a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout || '', changed = () => git('diff', '--name-only', '--', ...GENERATED).split('\n').filter(Boolean);
  const before = new Set(changed());
  try { return await work(); } finally { const mine = changed().filter((f) => !before.has(f)); if (mine.length) git('checkout', '--', ...mine); }
}

export const run = (t) => all(t, { ...process.env, PW_CHROMIUM: chrome() || '' });
function all(t, env) {
  for (const [id, name, cmd, args] of JOBS) {
    if (!t.want(id)) continue;
    const samples = []; let bad = '';
    for (let i = 0; i < t.runs; i++) { const a = performance.now(), r = spawnSync(cmd, args, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 1 << 28 }); samples.push(performance.now() - a); if (r.status !== 0) bad = `exit ${r.status}: ${(/^✖ .*$/m.exec(r.stdout) || [(r.stderr || r.stdout || '').trim().split('\n').pop()])[0].slice(0, 160)}`; }
    t.add({ id, name, unit: 'ms', group: 'dev', samples, info: bad ? { failed: bad } : undefined });
    if (bad) t.note(`${name} did not pass (${bad}); its time is still what it took`);
    t.tick();
  }
}
