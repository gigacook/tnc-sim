#!/usr/bin/env node
/* The kit's static pages in docs/ (P3 1a): help, terms, privacy, AI policy, sales, certificate scheme, verify and the
 * local account page, and the learning pages (a page for each material of the force table, each Klartext word and cycle the
 * engine runs, the calculators), each in Swedish (root) and English (en/), plus 404.html, sitemap.xml and robots.txt, and
 * docs/kit/ (brand.css, controls.css, account.js, verify.js, calc.js, help.js). Sources: web/src/kit-tnc/ (tnc's wiring) on web/src/kit/ (the kit).
 *   node scripts/build-kit-pages.mjs [outDir]       (default docs/; scripts/build-site.mjs runs it)
 * esbuild (a root devDependency) bundles the TypeScript, so any Node 20+ runs this. */
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFacts } from './learn-facts.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] ? resolve(process.cwd(), process.argv[2]) : join(ROOT, 'docs');
const SRC = join(ROOT, 'web', 'src', 'kit-tnc');

// the page builder, bundled for Node into one module and imported from a data URL
const node = await build({ entryPoints: [join(SRC, 'pages.ts')], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error' });
const { buildPages } = await import('data:text/javascript;base64,' + Buffer.from(node.outputFiles[0].text).toString('base64'));
const sales = JSON.parse(readFileSync(join(ROOT, 'web', 'src', 'kit', 'sales', 'sales.json'), 'utf8'));
const files = buildPages(sales, new Date().toISOString().slice(0, 10), collectFacts());
// the news page leads with the version this repo is at (package.json, the one version source)
const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const news = files.find((f) => f.path === 'en/news/index.html');
if (!news || !news.text.includes(`<b>${version}</b>`) || !files.some((f) => f.path === `en/news/version-${version.replace(/\./g, '-')}/index.html`)) throw new Error(`web/src/kit-tnc/news.ts: the newest entry is not version ${version} (package.json)`);
for (const f of files) {
  const p = join(OUT, ...f.path.split('/'));
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, f.text);
}

// the scripts the pages load, and the design library they are styled by
mkdirSync(join(OUT, 'kit'), { recursive: true });
await build({ entryPoints: { account: join(SRC, 'account-entry.ts'), verify: join(SRC, 'verify-entry.ts'), calc: join(SRC, 'calc-entry.ts'), help: join(SRC, 'help-entry.ts') }, bundle: true, format: 'esm',
  platform: 'browser', target: 'es2022', minify: true, outdir: join(OUT, 'kit'), logLevel: 'error' });
copyFileSync(join(SRC, 'brand.css'), join(OUT, 'kit', 'brand.css'));
copyFileSync(join(ROOT, 'web', 'src', 'controls.css'), join(OUT, 'kit', 'controls.css')); // the "?", the tiles and the tabs: one file for every surface
console.log(`kit pages: ${files.length} files and kit/ (brand.css, controls.css, account.js, verify.js, calc.js, help.js) in ${OUT}`);

