// What a developer waits for: the page build and the test files that need no cargo and no browser suite. (The parity freeze,
// the browser suite and cargo are left out on purpose: minutes long, and run once per batch of work.)
import { spawnSync } from 'node:child_process';
import { chrome, ROOT } from './browser.mjs';

const PY = process.platform === 'win32' ? 'python' : 'python3';
const JOBS = [['dev.build', 'python build.py', PY, ['build.py']],
  ...['manual', 'post', 'part', 'polar', 'showcase', 'bridge', 'chips', 'coolant', 'i18n', 'jobs'].map((n) => ['dev.test.' + n, `node tests/${n}.js`, process.execPath, [`tests/${n}.js`]]),
  ['dev.test.frozen', 'node tests/frozen.mjs', process.execPath, ['tests/frozen.mjs']], ['dev.test.ai-loop', 'node tests/ai/loop.js', process.execPath, ['tests/ai/loop.js']],
  ['dev.test.learn', 'node --test calc, learn', process.execPath, ['--test', 'tests/calc.test.mjs', 'tests/learn.test.mjs']], ['dev.test.play', 'node --test tests/play', process.execPath, ['--test', 'tests/play/index.ts']]];
export const list = () => JOBS.map(([id, name]) => ({ id, name }));

/* some of these write tracked files (the built page, the showcase report): what was unchanged before is put back afterwards */
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }).stdout;
const changed = () => git('diff', '--name-only').split('\n').filter(Boolean);

export function run(t) {
  const before = new Set(changed()), env = { ...process.env, PW_CHROMIUM: chrome() || '' };
  try { all(t, env); } finally { const mine = changed().filter((f) => !before.has(f)); if (mine.length) git('checkout', '--', ...mine); }
}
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
