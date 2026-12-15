// Copy the gigacook design library into site/index.html (the entry page), between the <style id="gc-brand"> markers,
// unchanged apart from line endings (LF): tokens.css and names.css whole, and from components.css the site-footer slice
// the library marks for copying (gc-footer:css:start to gc-footer:css:end). The entry page carries the library inline,
// so docs/ needs no separate tokens.css; the page's own CSS below it uses only --gc-* tokens.
//   node tools/sync-brand.mjs           write the copy (then node scripts/build-site.mjs, or copy site/index.html to docs/)
//   node tools/sync-brand.mjs --check   exit 1 when the inlined copy differs from the library
// Library folder: GC_BRAND, else %USERPROFILE%\gigacook\core\brand\unified.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lib = process.env.GC_BRAND || join(homedir(), "gigacook", "core", "brand", "unified");
const FILES = ["tokens.css", "names.css", "components.css"];
const OPEN = '<style id="gc-brand">', CLOSE = "</style>";
const lf = s => s.replace(/\r\n/g, "\n");
const SLICE = { "components.css": ["/* gc-footer:css:start", "/* gc-footer:css:end */"] };

if (!FILES.every(f => existsSync(join(lib, f)))) {
  console.log(`design library not found at ${lib} (set GC_BRAND)`);
  process.exit(2);
}
function part(f) {
  const text = lf(readFileSync(join(lib, f), "utf8"));
  if (!SLICE[f]) return text;
  const [from, to] = SLICE[f], i = text.indexOf(from), j = text.indexOf(to, i);
  if (i < 0 || j < 0) { console.log(`${f}: markers ${from} ... ${to} not found`); process.exit(2); }
  return text.slice(i, j + to.length) + "\n";
}
const body = FILES.map(f => `/* ==== ${f}${SLICE[f] ? " (site-footer slice)" : ""} from gigacook core brand/unified ==== */\n${part(f)}`).join("\n");
const page = join(root, "site", "index.html");
const html = readFileSync(page, "utf8");
const a = html.indexOf(OPEN);
if (a < 0) { console.log(`no ${OPEN} block in site/index.html`); process.exit(2); }
const b = html.indexOf(CLOSE, a);
const want = `\n${body}\n`;
if (process.argv.includes("--check")) {
  const same = lf(html.slice(a + OPEN.length, b)) === want;
  console.log(same ? "inlined design library is up to date" : "inlined design library is out of date: run node tools/sync-brand.mjs");
  process.exit(same ? 0 : 1);
}
writeFileSync(page, html.slice(0, a + OPEN.length) + want + html.slice(b));
console.log(`inlined ${FILES.join(", ")} from ${lib} into site/index.html`);
