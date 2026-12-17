// Frozen-file hash test (P3 part 0a). These files belong to the owner and no lane edits them:
// new text gets new keys in new files. A one-letter change anywhere below turns this test red.
// Hashes are taken over LF line endings, so a Windows checkout (core.autocrlf=true) and CI agree.
// Record source: gigacook ai\logs\2026-12-17\tnc-frozen.jsonl (commit cad5661).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const FROZEN = [
  { path: 'web/src/play/strings.ts', sha256: '2a34536dcd2f5b68e75a87632b7bfd72b750f17a89abf235beae3f2c7641700b' },
  { path: 'web/src/play/secrets.ts', sha256: '5ec555a8c4a6d77d042bc7c0ad9c6c96e6ced2d7443e39b3f7a0a5054cc34209' },
  { path: 'site/pack.json', sha256: '8133fbae4312014037ae2ac0f621246faaa81ba4501e57cb2cc0e7cdcf5e4ebb' },
  { path: 'web/src/play/pack/README.md', sha256: '0fbc59542eb707420739a2014c9ea8280dd262192479131187c2cbeca0293a3c' },
  { path: 'web/src/play/pack/loader.ts', sha256: '6cbe60fd21ee9133285100ed4325f1bdf1d1bc317cc16f14902799a702809405' },
  // only the card labels: from <div class="doors"> up to and including </div>\n</main>
  { path: 'site/index.html', sha256: '010aee7ceccbf184aeef833f9b9ca4b9a297dec485d331f5f698fc3bcca9758c', slice: ['<div class="doors">', '</div>\n</main>'] },
  { path: 'tests/goals/g3-memos.mjs', sha256: '37de5fa1d91b6810bafaf0ea92c7b731ba068fbc1dcd39e7a0e3eb60f3a7fa0b' },
];
// The whole pack folder is frozen: adding or removing a file there fails too.
const PACK_DIR = 'web/src/play/pack';
const PACK_FILES = ['README.md', 'loader.ts'];

const lf = (s) => s.replace(/\r\n/g, '\n');
let bad = 0;
const fail = (msg) => { bad++; console.log(`FAIL ${msg}`); };

for (const f of FROZEN) {
  let text;
  try { text = lf(readFileSync(join(root, f.path), 'utf8')); } catch { fail(`${f.path}: missing`); continue; }
  if (f.slice) {
    const a = text.indexOf(f.slice[0]);
    const b = a < 0 ? -1 : text.indexOf(f.slice[1], a);
    if (a < 0 || b < 0) { fail(`${f.path}: frozen block not found`); continue; }
    text = text.slice(a, b + f.slice[1].length);
  }
  const got = createHash('sha256').update(text, 'utf8').digest('hex');
  if (got === f.sha256) console.log(`ok   ${f.path}`);
  else fail(`${f.path}: hash ${got.slice(0, 12)} != frozen ${f.sha256.slice(0, 12)}`);
}

const files = readdirSync(join(root, PACK_DIR)).sort();
if (JSON.stringify(files) === JSON.stringify(PACK_FILES)) console.log(`ok   ${PACK_DIR}/ holds exactly ${PACK_FILES.join(', ')}`);
else fail(`${PACK_DIR}/ holds [${files.join(', ')}], frozen [${PACK_FILES.join(', ')}]`);

console.log(bad ? `frozen: ${bad} FAILED (these files are the owner's; restore them, put new text in new files)` : `frozen: all ${FROZEN.length + 1} checks pass`);
process.exit(bad ? 1 : 0);
