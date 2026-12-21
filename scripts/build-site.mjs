#!/usr/bin/env node
/* The GitHub Pages site in docs/ (served from main at https://gigacook.github.io/tnc-sim/):
 *
 *   docs/index.html   the entry choice (source: site/index.html; the design library is inlined by tools/sync-brand.mjs)
 *   docs/sim/         the single-file simulator (python build.py writes it)
 *   docs/shop/        the Play edition, the live shop, built for the path /tnc-sim/shop/
 *   docs/shop/play/pack/pack.json   the father-and-son scene (source: site/pack.json)
 *   docs/{help,terms,privacy,ai-policy,sales,cert,verify,account}/, docs/en/..., docs/kit/, 404.html, sitemap.xml,
 *   robots.txt   the kit's pages (scripts/build-kit-pages.mjs)
 *
 *   python build.py && node scripts/build-site.mjs        (needs npm ci and npm --prefix web ci)
 * The shop is built with TNC_ADMIN=0: vite.config.ts turns that into the literal __TNC_ADMIN__ = false, so the admin
 * page, its route and its links are left out of the public build (the server and Business builds keep them).
 * TNC_SITE_BASE changes the path the site is served under (default /tnc-sim/).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const SITE_BASE = process.env.TNC_SITE_BASE || '/tnc-sim/';

if (!existsSync(join(DOCS, 'sim', 'index.html'))) {
  console.error('docs/sim/index.html missing: run python build.py first');
  process.exit(1);
}

// the live shop: the Play edition under <base>shop/
const r = spawnSync('npm --prefix web run build:play', { cwd: ROOT, stdio: 'inherit', shell: true, env: { ...process.env, TNC_BASE: `${SITE_BASE}shop/`, VITE_TNC_NO_SERVER: '1', TNC_ADMIN: '0' } });
if (r.status !== 0) process.exit(r.status ?? 1);
const shop = join(DOCS, 'shop');
rmSync(shop, { recursive: true, force: true });
cpSync(join(ROOT, 'dist', 'play'), shop, { recursive: true });
mkdirSync(join(shop, 'play', 'pack'), { recursive: true });
copyFileSync(join(ROOT, 'site', 'pack.json'), join(shop, 'play', 'pack', 'pack.json'));

// the front door
copyFileSync(join(ROOT, 'site', 'index.html'), join(DOCS, 'index.html'));

// the kit's pages: footer bar targets, sales, certificate, verify, the local account
const k = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-kit-pages.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (k.status !== 0) process.exit(k.status ?? 1);
console.log(`site: docs/index.html (entry), docs/sim/ (simulator), docs/shop/ (live shop for ${SITE_BASE}shop/)`);
