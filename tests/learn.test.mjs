/* The learning pages and the Swedish kit pages (step D8):
 *   - every program shown on a Klartext page is fed to the engine (sim/engine.js, the Rust core as WebAssembly) and runs with no
 *     error; a word's page also ends where it says it ends; the page text is exactly what the engine ran
 *   - a material page holds the force table's numbers and nothing else: the table's source verbatim, "unknown" where it has none
 *   - the Swedish sales page carries the same numbers and sources as the English one
 *   - the certificate page has one h1 in both languages and claims nothing it is not
 *   - docs/ is what the generator writes (nothing in it was edited by hand)
 *   node --test tests/learn.test.mjs        (after: node scripts/build-kit-pages.mjs) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFacts } from '../scripts/learn-facts.mjs';
import { CYCLE_TEXT, WORDS, wordProgram } from '../web/src/kit-tnc/learn-words.ts';
import { SALES_SV } from '../web/src/kit-tnc/sv.ts';
import { checkSales } from '../web/src/kit/sales/sales.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const require = createRequire(import.meta.url);
const { TNC } = require('../sim/engine.js');
const facts = collectFacts();
const read = (rel) => readFileSync(join(DOCS, rel), 'utf8');
const unesc = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const textOf = (h) => unesc(h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
const LANGS = [['sv', ''], ['en', 'en/']];

test('every Klartext example on every page runs on the engine', () => {
  let seen = 0;
  for (const [lang, pre] of LANGS) {
    const dir = join(DOCS, pre, 'klartext');
    const slugs = readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory());
    assert.equal(slugs.length, WORDS.length + facts.cycles.length, `${lang}: one page per word and per cycle`);
    for (const slug of slugs) {
      const html = read(`${pre}klartext/${slug}/index.html`);
      const ex = [...html.matchAll(/<pre class="gc-code" data-example="([^"]+)"><code>([\s\S]*?)<\/code><\/pre>/g)];
      assert.equal(ex.length, 1, `${lang}/${slug}: exactly one example`);
      const [, id, code] = ex[0];
      assert.equal(id, slug);
      const program = unesc(code);
      const r = TNC.run(program);
      assert.deepEqual(r.errors, [], `${lang}/${slug}: the engine reports an error`);
      assert.ok(r.moves.length > 0, `${lang}/${slug}: the program moves the tool`);
      const w = WORDS.find((x) => x.id === slug);
      if (w) {
        assert.equal(program, wordProgram(w), `${slug}: the page shows what the data holds`);
        if (w.expect) {
          const last = r.moves[r.moves.length - 1].to;
          for (const k of ['x', 'y', 'z']) if (w.expect[k] !== undefined) assert.ok(Math.abs(last[k] - w.expect[k]) < 1e-6, `${slug}: ends at ${k} ${w.expect[k]}, got ${last[k]}`);
        }
      } else {
        const c = facts.cycles.find((x) => `cycle-${x.num}` === slug);
        assert.ok(c, `${slug}: a cycle of the engine's dialog list`);
        assert.equal(program, c.program);
        assert.ok(c.focus.every((line) => program.includes(line)), `${slug}: the cycle's own blocks are in the program`);
      }
      seen++;
    }
  }
  assert.equal(seen, 2 * (WORDS.length + facts.cycles.length));
});

test('the words cover what the engine\'s parser knows, and every cycle has its sentence in both languages', () => {
  const need = ['L', 'LP', 'CC', 'C', 'CP', 'CR', 'CT', 'CTP', 'RND', 'CHF', 'APPR', 'DEP', 'LBL / CALL LBL', 'CYCL CALL', 'STOP', 'TOOL DEF', 'TOOL CALL', 'BLK FORM', 'BEGIN PGM / END PGM', 'Q parameters'];
  for (const n of need) assert.ok(WORDS.some((w) => w.name === n), `a page for ${n}`);
  for (const n of ['FN 0 to FN 5', 'FN 6, 7, 8 and 13', 'FN 9 to FN 12', 'FN 14']) assert.ok(WORDS.some((w) => w.name === n), `a page for ${n}`);
  // the cycles are the engine's own list (sim/dialogs.js), plus 3 and 5 which the engine runs
  const nums = facts.cycles.map((c) => c.num);
  for (const n of [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 32, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 220, 221, 230, 231, 247, 262, 263, 264, 265, 267]) assert.ok(nums.includes(n), `cycle ${n}`);
  for (const c of facts.cycles) { const t = CYCLE_TEXT[c.num]; assert.ok(t && t[0] && t[1], `cycle ${c.num}: an English and a Swedish sentence`); }
  for (const w of WORDS) for (const l of ['en', 'sv']) assert.ok(w[l].lead && w[l].parts.length, `${w.id} ${l}`);
});

test('a material page holds the force table\'s numbers and nothing else', () => {
  const table = JSON.parse(readFileSync(join(ROOT, 'server', 'crates', 'tnc-core', 'src', 'kienzle.json'), 'utf8'));
  assert.equal(facts.materials.length, table.rows.length);
  for (const row of table.rows) for (const [lang, pre] of LANGS) {
    const html = read(`${pre}material/${row.id}/index.html`);
    const t = textOf(html);
    assert.ok(t.includes(row.source), `${row.id} ${lang}: the source, as the table gives it`);
    assert.ok(t.includes(String(row.kc11)), `${row.id} ${lang}: kc1.1 ${row.kc11}`);
    if (row.mc === null) {
      assert.ok(/unknown|okänt/.test(t), `${row.id} ${lang}: unknown where the table has no mc`);
      assert.ok(!/kc = \d/.test(t), `${row.id} ${lang}: no force worked from a missing mc`);
    } else {
      const mc = lang === 'sv' ? String(row.mc).replace('.', ',') : String(row.mc);
      assert.ok(t.includes(mc.length === 1 ? mc : mc), `${row.id} ${lang}: mc ${mc}`);
    }
    assert.ok(!/m\/min/.test(t), `${row.id} ${lang}: no cutting speed invented`);
    if (row.check) assert.ok(t.includes(row.check.source), `${row.id} ${lang}: the second source, as the table gives it`);
    const disagree = row.check && (row.kc11 < row.check.lo || row.kc11 > row.check.hi);
    assert.equal(/disagree|oeniga/.test(t), !!disagree, `${row.id} ${lang}: says the sources disagree exactly when the table's do`);
  }
});

test('the Swedish sales page carries the same numbers and the same sources as the English one', () => {
  const en = JSON.parse(readFileSync(join(ROOT, 'web', 'src', 'kit', 'sales', 'sales.json'), 'utf8'));
  assert.deepEqual(checkSales(SALES_SV), []);
  const norm = (v) => v.replace(/[\s ,]/g, '');
  const nums = (d) => [
    ...d.products.tnc.facts.flatMap((f) => f.nums), ...d.products.tnc.free.nums, ...d.products.tnc.paid.nums,
    ...d.prices.flatMap((r) => [...r.price.nums, ...r.for.nums]),
  ].map((n) => `${norm(n.v)}:${n.src}`);
  assert.deepEqual(nums(SALES_SV), nums(en));
  assert.equal(SALES_SV.products.tnc.roles.length, en.products.tnc.roles.length);
  assert.deepEqual(SALES_SV.prices.map((r) => r.plan), en.prices.map((r) => r.plan));
  for (const id of Object.keys(SALES_SV.sources)) assert.equal(SALES_SV.sources[id].href, en.sources[id].href, `source ${id} links the same place`);
  // on the page: every number is followed by its source link, in both languages
  for (const [lang, pre] of LANGS) {
    const html = read(`${pre}sales/index.html`);
    const slots = [...html.matchAll(/<span class="gc-sales__num" data-num>[^<]*<\/span><a class="gc-sales__src" data-src href="[^"]+"/g)];
    assert.ok(slots.length >= 10, `${lang}: ${slots.length} sourced numbers`);
  }
});

test('the kit pages that were English only are in Swedish now', () => {
  const english = ['Who it is for', 'Why now', 'Plans compared', 'What is tested', 'Pass rule', 'How long it holds', 'What it is not', 'Check a certificate', 'Certificate code', 'Not open yet', 'Included', 'Saves in your account', 'finns bara på engelska'];
  for (const p of ['sales', 'cert', 'verify']) {
    const t = textOf(read(`${p}/index.html`));
    for (const w of english) assert.ok(!t.includes(w), `/${p}/ (sv) still says "${w}"`);
  }
  assert.ok(textOf(read('sales/index.html')).includes('Vem det är för'));
  assert.ok(textOf(read('cert/index.html')).includes('Vad som prövas'));
  assert.ok(textOf(read('cert/index.html')).includes('Inte öppet än'));
  assert.ok(textOf(read('en/cert/index.html')).includes('Not open yet'));
  assert.ok(read('verify/index.html').includes('<html lang="sv"'));
});

test('the certificate page: one h1, the same numbers, no claim it cannot make', () => {
  for (const [lang, pre] of LANGS) {
    const html = read(`${pre}cert/index.html`);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${lang}: one h1`);
    const t = textOf(html);
    assert.ok(!/accredited|ackrediter|\bISO\b|partner/i.test(t.replace(/TNC 426\/430/g, '')), `${lang}: no accreditation, ISO or partner claim`);
    assert.ok(/4 (of|av) 5/.test(t) && /16 (of|av) 20/.test(t), `${lang}: the pass rule, 4 of 5 seeds and 16 of 20 questions`);
    assert.ok(/3 (years|år)/.test(t), `${lang}: valid three years`);
  }
  assert.equal((read('en/ai-policy/index.html').match(/<h1\b/g) ?? []).length, 1);
});

test('docs/ is exactly what the generator writes', () => {
  const out = mkdtempSync(join(tmpdir(), 'tnc-kit-'));
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-kit-pages.mjs'), out], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const walk = (d, o = []) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p, o) : o.push(p); } return o; };
  let n = 0;
  for (const f of walk(out)) {
    const rel = relative(out, f);
    const a = readFileSync(f, 'utf8').replace(/\r\n/g, '\n').replace(/<lastmod>[^<]*<\/lastmod>/g, '');
    const b = readFileSync(join(DOCS, rel), 'utf8').replace(/\r\n/g, '\n').replace(/<lastmod>[^<]*<\/lastmod>/g, '');
    assert.equal(b, a, `${rel} differs from what the generator writes`);
    n++;
  }
  assert.ok(n > 190);
});
