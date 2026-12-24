/* The real tnc-server for a test or a screenshot tool: its own temporary data folder, a free port on 127.0.0.1, up when
   startServer() returns, gone (process, provider, folder) after stop().
     const s = await startServer({ mock: true, env: { TNC_ALLOW_SIGNUP: 'true' } });   s.base s.data s.mock s.log() s.stop()
   mock: the OpenRouter stand-in of tests/ai/server-mock-provider.mjs (no network, no real key, no credit).
   env (or a function of the port) adds to or replaces the defaults below; data: a folder the caller made (removed by stop() all the same).
   The binary: TNC_SERVER_BIN, else $CARGO_TARGET_DIR/debug, else server/target/debug. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMock } from './ai/server-mock-provider.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MODEL = 'mock/fast-one-v2';

/** the built server, or null */
export function serverBin() {
  const exe = join('debug', process.platform === 'win32' ? 'tnc-server.exe' : 'tnc-server');
  return [process.env.TNC_SERVER_BIN, process.env.CARGO_TARGET_DIR && join(process.env.CARGO_TARGET_DIR, exe), join(ROOT, 'server', 'target', exe)]
    .find((p) => p && existsSync(p)) ?? null;
}

/** a port from the machine's port catalog; 0 (the OS picks) where the catalog is not installed */
export function catalogPort() {
  const script = join(homedir(), 'gigacook', 'core', 'infra', 'scripts', 'catalog.mjs');
  if (!existsSync(script)) return 0;
  try {
    const n = Number(execFileSync(process.execPath, [script, '--free', 'dev'], { encoding: 'utf8' }).trim());
    return Number.isInteger(n) && n > 1023 ? n : 0;
  } catch {
    return 0;
  }
}
const osPort = () => new Promise((ok, bad) => {
  const s = createServer().once('error', bad);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

export async function startServer({ mock: withMock = false, port = 0, env = {}, data = mkdtempSync(join(tmpdir(), 'tnc-test-')) } = {}) {
  const bin = serverBin();
  if (!bin) throw new Error('tnc-server is not built: cargo build --manifest-path server/Cargo.toml -p tnc-server (or set TNC_SERVER_BIN)');
  const mock = withMock ? await startMock(catalogPort()) : null;
  port ||= catalogPort() || (await osPort());
  const base = `http://127.0.0.1:${port}`, inherited = { ...process.env };
  delete inherited.OPENROUTER_API_KEY;
  const proc = spawn(bin, ['serve'], { cwd: data, stdio: ['ignore', 'pipe', 'pipe'], env: { ...inherited, TNC_BIND: `127.0.0.1:${port}`, TNC_DATA_DIR: data,
    TNC_WEB_DIR: join(data, 'no-web'), TNC_SIM_FILE: join(data, 'no-sim.html'), ...(mock && { TNC_OPENROUTER_BASE: mock.url, TNC_AI_DEFAULT_MODEL: MODEL,
      TNC_AI_MODELS: '', TNC_AI_MAX_TOKENS: '0', TNC_AI_MONTHLY_BUDGET_USD: '5' }), ...(typeof env === 'function' ? env(port) : env) } });
  let log = '';
  for (const out of [proc.stdout, proc.stderr]) out.on('data', (d) => { log += d; });
  const gone = new Promise((r) => proc.once('exit', r));
  const stop = async () => {
    proc.kill();
    await gone;
    await mock?.close();
    try { rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* Windows may still hold the database: the temp folder is left */ }
  };
  for (const end = Date.now() + 20000; !(await fetch(`${base}/api/health`).then((r) => r.ok, () => false));) {
    if (Date.now() > end || proc.exitCode !== null) { await stop(); throw new Error('tnc-server did not answer /api/health: ' + log.slice(-800)); }
    await new Promise((r) => setTimeout(r, 25));
  }
  return { base, port, data, mock, log: () => log, stop };
}
