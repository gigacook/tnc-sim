// Shared by the goal tests of 2026-12-14: docs/ served the way GitHub Pages serves it, under /tnc-sim/.
// Loopback only; the port comes from the machine's port catalog when there is one (tests/e2e/lib.mjs does the same).
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DOCS = join(ROOT, 'docs');
export const PREFIX = '/tnc-sim';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.md': 'text/markdown' };

function port() {
  const cat = join(homedir(), 'gigacook', 'core', 'infra', 'scripts', 'catalog.mjs');
  if (existsSync(cat)) { const r = spawnSync(process.execPath, [cat, '--free', 'dev'], { encoding: 'utf8' }); const n = Number((r.stdout || '').trim()); if (r.status === 0 && n > 1023) return n; }
  return 0;
}

/** Serve docs/ at /tnc-sim/ like Pages: files, a folder's index.html, a folder without the slash redirected, else 404.html. */
export async function servePages() {
  const log = [];
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent((req.url || '/').split('?')[0]);
    const done = (status) => log.push({ path, status });
    if (!path.startsWith(PREFIX + '/') && path !== PREFIX) { done(404); res.writeHead(404).end('not found'); return; }
    let file = normalize(join(DOCS, path.slice(PREFIX.length)));
    if (!file.startsWith(DOCS)) { done(403); res.writeHead(403).end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) {
      if (!path.endsWith('/')) { done(301); res.writeHead(301, { Location: path + '/' }).end(); return; }
      file = join(file, 'index.html');
    }
    if (!existsSync(file)) {
      const nf = join(DOCS, '404.html');
      done(404);
      if (existsSync(nf)) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); createReadStream(nf).pipe(res); } else res.writeHead(404).end('not found');
      return;
    }
    done(200);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(port(), '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}${PREFIX}/`;
  return { url, log, close: () => new Promise((r) => server.close(r)) };
}
export { sep };
