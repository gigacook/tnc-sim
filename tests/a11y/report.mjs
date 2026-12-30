/* The result: one cell per surface and check, one finding per fault (the same fault on forty surfaces is one finding with forty places). */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { COLUMNS } from './checks.mjs';
import { ROOT } from './env.mjs';

const out = process.argv.indexOf('--out');
export const OUT = out < 0 ? join(ROOT, 'artifacts', 'a11y') : resolve(process.argv[out + 1]);
/** the look a page was in, in words */
export const look = (V) => [V.browser, V.view ?? 'desktop', V.lang, V.env, V.skin && V.skin !== 'auto' && 'TNC ' + V.skin, V.scheme === 'light' && 'light', V.forced && 'high contrast', V.motion === 'full' && 'full motion', V.tier === 'free' && 'free plan'].filter(Boolean).join(' · ');
/** the same control in the next row, tab or block is the same fault */
const shape = (t) => t.replace(/ >> nth=\d+/g, '').replace(/\[(data-[\w-]+|name)="[^"]*"\]/g, '[$1]').replace(/\d+/g, 'N');

export class Report {
  constructor() { this.cells = new Map(); this.findings = new Map(); this.counts = {}; this.shots = 0; this.waived = []; for (const d of ['shots', 'tree']) rmSync(join(OUT, d), { recursive: true, force: true }); mkdirSync(join(OUT, 'shots'), { recursive: true }); }
  cell(id, check) { const k = `${id}|${check}`; if (!this.cells.has(k)) this.cells.set(k, { runs: 0, failed: 0, skipped: [] }); return this.cells.get(k); }
  count(what, n) { this.counts[what] = (this.counts[what] ?? 0) + n; }
  save(name, data) { const f = join(OUT, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); return f; }
  skip(S, V, check, why) { this.cell(S.id, check).skipped.push(`${look(V)}: ${why}`); }

  /** one check ran on one surface in one look: rows are its faults, none means passed */
  async rows(page, S, V, check, rows) {
    const c = this.cell(S.id, check); c.runs++; if (rows.length) c.failed++;
    for (const r of rows) {
      const key = [S.app, check, r.rule, r.key ?? shape(r.target)].join('|');
      let f = this.findings.get(key);
      if (!f) {
        f = { key, app: S.app, check, rule: r.rule, wcag: r.wcag, impact: r.impact, msg: r.msg, target: r.target, html: r.html, first: { surface: S.id, title: S.title, look: look(V) }, surfaces: new Set(), looks: new Set(), targets: new Set(), messages: new Set(), shot: null };
        this.findings.set(key, f);
        f.shot = await this.shoot(page, r.target, `${check}-${r.rule}`);
      }
      f.surfaces.add(S.id); f.looks.add(look(V)); if (f.targets.size < 12) f.targets.add(r.target); if (f.messages.size < 40) f.messages.add(r.msg);
    }
  }
  /** the page with the element in a frame */
  async shoot(page, target, name) {
    if (!page || page.isClosed()) return null;
    const file = join(OUT, 'shots', `${String(++this.shots).padStart(3, '0')}-${name.replace(/[^\w-]+/g, '_')}.png`);
    try {
      const box = await page.evaluate((t) => { try { const [s, n] = t.split(' >> nth='), e = document.querySelectorAll(s)[+n || 0]; if (!e) return null; const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return null; const m = document.createElement('div'); m.id = '__a11y_mark'; m.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #f0f;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 4}px;height:${r.height + 4}px`; document.body.appendChild(m); return true; } catch { return null; } }, target);
      await page.screenshot({ path: file, animations: 'allow', timeout: 8000 });
      if (box) await page.evaluate(() => document.getElementById('__a11y_mark')?.remove());
      return file;
    } catch { return null; }
  }

  /** the map as text: a line per surface, a column per check. ok = passed everywhere, a number = faults seen in that many runs, skip, · = does not apply, MISSING = nobody ran it */
  map(surfaces, applies) {
    const heads = COLUMNS.map(([c]) => c), w = Math.max(...surfaces.map((s) => s.id.length)) + 1, lines = [`${'surface'.padEnd(w)} ${heads.map((h) => h.slice(0, 9).padStart(9)).join(' ')}`];
    this.missing = [];
    for (const s of surfaces) lines.push(`${s.id.padEnd(w)} ${heads.map((h) => { const c = this.cells.get(`${s.id}|${h}`); let v = '·';
      if (c?.runs) v = c.failed ? `${c.failed}/${c.runs}` : 'ok'; else if (c?.skipped.length) v = 'skip'; else if (applies(s, h)) { v = 'MISSING'; this.missing.push(`${s.id} x ${h}`); } return v.padStart(9); }).join(' ')}`);
    return lines.join('\n');
  }
  result(meta, surfaces) {
    const cells = [...this.cells.values()], findings = [...this.findings.values()].map((f) => ({ ...f, surfaces: [...f.surfaces], looks: [...f.looks], targets: [...f.targets], messages: [...f.messages] })).sort((a, b) => b.surfaces.length - a.surfaces.length);
    const runs = cells.reduce((n, c) => n + c.runs, 0), failed = cells.reduce((n, c) => n + c.failed, 0);
    return { ...meta, counts: { surfaces: surfaces.length, checks: runs, passed: runs - failed, failed, skipped: cells.reduce((n, c) => n + c.skipped.length, 0), findings: findings.length, missing: this.missing.length, ...this.counts }, missing: this.missing,
      cells: Object.fromEntries(this.cells), findings };
  }
}
