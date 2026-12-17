/* The facts the learning pages are built from, read from the repo's own sources and nothing else:
 *   materials  server/crates/tnc-core/src/kienzle.json  (the force table: kc1.1, mc, a source on every row; mc null = the source gives none)
 *   presets    sim/materials.js                          (which simulator material uses which row)
 *   cycles     sim/dialogs.js                            (the cycles the simulator programs and runs: name, group, the Q parameters and the
 *                                                         manual's example values), each with one example program built from them
 * The same function feeds scripts/build-kit-pages.mjs (the pages) and tests/learn.test.mjs (the examples run on the engine). */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/** A whole program around the lines in focus: the same frame for every example, so each page shows what the engine ran. */
export function frame(name, body, tool = 'L+0 R+3') {
  return ['BEGIN PGM ' + name + ' MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-40', 'BLK FORM 0.2 X+100 Y+100 Z+0', 'TOOL DEF 1 ' + tool, 'TOOL CALL 1 Z S3000', ...body, 'END PGM ' + name + ' MM'].join('\n');
}

const defaults = (D, n) => { const s = D.cycleSpec(n); const v = {}; s.steps.forEach((t) => { v[t.k] = t.dflt; }); return { s, v, text: s.build(v) }; };

// the SL pocket of the simulator's manual tests: a 60 x 40 rectangle, contour label 1
const SL_CONTOUR = ['LBL 1', 'L X+20 Y+20 RR', 'L Y+60', 'L X+80', 'L Y+20', 'L X+20', 'LBL 0'];
const SL_FRAME = (pre, focus) => frame('SL', ['L X+0 Y+0 Z+50 R0 FMAX M3', ...pre, ...focus, 'CYCL CALL M3', 'L Z+50 R0 FMAX M2', ...SL_CONTOUR], 'L+0 R+5');

export function collectFacts() {
  const D = require(join(ROOT, 'sim', 'dialogs.js'));
  const M = require(join(ROOT, 'sim', 'materials.js'));
  const table = JSON.parse(readFileSync(join(ROOT, 'server', 'crates', 'tnc-core', 'src', 'kienzle.json'), 'utf8'));
  const presetLabel = Object.fromEntries(M.presets.map((p) => [p.id, p.label]));
  const materials = table.rows.map((r) => ({
    id: r.id, label: r.label, iso: r.iso, kc11: r.kc11, mc: r.mc, source: r.source, check: r.check,
    presets: r.presets.map((id) => ({ id, label: presetLabel[id] })),
  }));
  const sources = table.sources;

  const cycles = [];
  const groupName = Object.fromEntries(D.GROUPS.map((g) => [g[0], g[1].replace(/\n/g, ' ')]));
  const add = (num, name, group, params, program, focus) => cycles.push({ num, name, group, groupName: groupName[group] || group, params, program, focus });
  const qParams = (s, v) => s.steps.filter((t) => /^q\d+$/.test(t.k)).map((t) => ({ q: Number(t.k.slice(1)), label: t.ask.replace(/^Q\d+\s+/, '').replace(/\s*\?$/, ''), value: String(t.dflt) }));
  const slOnly = new Set([14, 20, 21, 22, 23, 24, 25]);
  const dl = (g) => D.cycleList(g);
  for (const g of D.GROUPS) for (const c of dl(g[0])) {
    const { s, v, text } = defaults(D, c.num);
    const name = c.name.replace(/\n/g, ' ');
    const params = qParams(s, v);
    if (slOnly.has(c.num)) {
      const sl = (n) => defaults(D, n).text.split('\n');
      const pre = [...sl(14), ...sl(20)];
      const focus = c.num === 14 || c.num === 20 ? sl(22) : c.num === 21 ? sl(21) : sl(c.num);
      // 14 and 20 stand in the program with the rough-out that uses them; 21 to 25 stand on 14 and 20
      add(c.num, name, g[0], params, SL_FRAME(pre, focus), text.split('\n'));
      continue;
    }
    let body;
    if (c.num === 220 || c.num === 221) body = [...defaults(D, 200).text.split('\n'), ...text.split('\n'), 'L X+50 Y+50 R0 FMAX M99'];
    else if ([7, 8, 10, 11, 19, 9, 32, 247].includes(c.num)) body = [...text.split('\n'), 'L X+50 Y+50 R0 FMAX'];
    else body = [...text.split('\n'), 'L X+50 Y+50 R0 FMAX M99'];
    add(c.num, name, g[0], params, frame('C' + c.num, ['L Z+50 R0 FMAX M3', ...body]), text.split('\n'));
  }
  // cycles 3 and 5: the engine runs them (manual p. 264-271); the dialogs do not list them
  add(3, 'SLOT MILLING', 'POCKET', [], frame('C3', ['L Z+50 R0 FMAX M3', 'CYCL DEF 3.0 SLOT MILLING', 'CYCL DEF 3.1 SET UP 2', 'CYCL DEF 3.2 DEPTH -15', 'CYCL DEF 3.3 PLNGNG 5 F80', 'CYCL DEF 3.4 X50', 'CYCL DEF 3.5 Y15', 'CYCL DEF 3.6 F120', 'L X+16 Y+25 R0 FMAX M3', 'L Z+2 M99'], 'L+0 R+7.5'),
    ['CYCL DEF 3.0 SLOT MILLING', 'CYCL DEF 3.1 SET UP 2', 'CYCL DEF 3.2 DEPTH -15', 'CYCL DEF 3.3 PLNGNG 5 F80', 'CYCL DEF 3.4 X50', 'CYCL DEF 3.5 Y15', 'CYCL DEF 3.6 F120']);
  add(5, 'CIRCULAR POCKET', 'POCKET', [], frame('C5', ['L Z+50 R0 FMAX M3', 'CYCL DEF 5.0 CIRCULAR POCKET', 'CYCL DEF 5.1 SET UP 2', 'CYCL DEF 5.2 DEPTH -12', 'CYCL DEF 5.3 PLNGNG 6 F80', 'CYCL DEF 5.4 RADIUS 35', 'CYCL DEF 5.5 F100 DR+', 'L X+60 Y+50 FMAX M3', 'L Z+2 FMAX M99']),
    ['CYCL DEF 5.0 CIRCULAR POCKET', 'CYCL DEF 5.1 SET UP 2', 'CYCL DEF 5.2 DEPTH -12', 'CYCL DEF 5.3 PLNGNG 6 F80', 'CYCL DEF 5.4 RADIUS 35', 'CYCL DEF 5.5 F100 DR+']);
  cycles.sort((a, b) => a.num - b.num);
  return { materials, sources, cycles };
}
