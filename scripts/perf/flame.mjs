// A .cpuprofile as numbers (where the time went, by function and by module) and as a flame graph: one self-contained HTML
// page, no library. Also a command:  node scripts/perf/flame.mjs <file.cpuprofile> [out.html]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { esc, page } from './page.mjs';

/** profile -> {root, total, idle} with times in ms; only profile.part when it has one (browser.mjs cpuProfile) */
export function tree(profile) {
  const by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) up.set(c, n.id);
  const T = [profile.startTime]; for (const d of profile.timeDeltas) T.push(T[T.length - 1] + d);
  T.shift();
  const name = (id) => by.get(id).callFrame.functionName;
  const [from, to] = profile.part || [0, Infinity];
  const root = { fn: 'all', module: '', self: 0, total: 0, kids: new Map() };
  let idle = 0;
  for (let i = 0; i < profile.samples.length; i++) {
    const ms = (Math.min(T[i + 1] ?? profile.endTime, to) - Math.max(T[i], from)) / 1000, fn = name(profile.samples[i]);
    if (!(ms > 0)) continue;
    if (fn === '(idle)') { idle += ms; continue; }
    const path = []; for (let id = profile.samples[i]; id != null; id = up.get(id)) { const c = by.get(id).callFrame; if (c.functionName !== '(root)' && c.module !== 'probe') path.push(c); }
    let n = root; n.total += ms;
    for (const c of path.reverse()) {
      const fn = c.functionName || '(anonymous)', module = /^\(/.test(c.functionName) ? 'browser' : c.module || 'browser', k = fn + '|' + module + '|' + (c.line ?? '');
      if (!n.kids.has(k)) n.kids.set(k, { fn, module, line: c.line, self: 0, total: 0, kids: new Map() });
      n = n.kids.get(k); n.total += ms;
    }
    n.self += ms;
  }
  return { root, total: root.total, idle };
}

/** the functions with the most time of their own, the functions with the most time under them, and the time per module */
export function hot(t, n = 12) {
  const self = new Map(), total = new Map(), modules = new Map();
  const add = (m, k, x, ms) => { if (!m.has(k)) m.set(k, { fn: x.fn, module: x.module, line: x.line, ms: 0 }); m.get(k).ms += ms; };
  (function walk(x, above) {
    const k = x.fn + '|' + x.module + '|' + (x.line ?? '');
    if (x !== t.root) { add(self, k, x, x.self); if (!above.has(k)) add(total, k, x, x.total); modules.set(x.module, (modules.get(x.module) || 0) + x.self); }
    const next = new Set(above).add(k); for (const c of x.kids.values()) walk(c, next);
  })(t.root, new Set());
  const top = (m) => [...m.values()].sort((a, b) => b.ms - a.ms).slice(0, n).map((x) => ({ ...x, ms: +x.ms.toFixed(2) }));
  return { total: +t.total.toFixed(1), self: top(self), under: top(new Map([...total].filter(([, x]) => x.module !== 'browser'))), modules: [...modules].sort((a, b) => b[1] - a[1]).map(([module, ms]) => ({ module, ms: +ms.toFixed(1) })) };
}

const kind = (m) => (m === 'tnc_core.wasm' ? 'e' : m === 'browser' || m === 'page' ? 'n' : m.startsWith('sim/') ? 's' : 'v');
const KINDS = { s: 'simulator (sim\\)', e: 'engine (WebAssembly)', v: 'libraries (three.js and others)', n: 'browser (WebGL calls, garbage collection)' };
export const where = (x) => (x.module === 'browser' ? '' : x.module + (x.line ? ':' + x.line : ''));

/** the page; `per` divides the times (for a graph over many frames: per frame) */
export function flameHtml(profile, { title, note = '', per = 1, unit = 'ms' }) {
  const t = tree(profile), h = hot(t), W = t.total || 1, rows = [];
  let depth = 0;
  (function lay(x, at, d) {
    if (x !== t.root) { if ((x.total / W) < 0.0008) return; rows.push({ x, at, d }); depth = Math.max(depth, d); }
    let p = at; for (const c of [...x.kids.values()].sort((a, b) => b.total - a.total)) { lay(c, p, x === t.root ? 0 : d + 1); p += c.total; }
  })(t.root, 0, 0);
  const f = (ms) => (ms / per).toFixed(ms / per < 10 ? 2 : 1) + ' ' + unit;
  const bars = rows.map(({ x, at, d }) => `<button type="button" class="b ${kind(x.module)}" data-a="${(at / W * 100).toFixed(4)}" data-w="${(x.total / W * 100).toFixed(4)}" data-d="${d}" tabindex="-1" style="left:${(at / W * 100).toFixed(3)}%;width:${(x.total / W * 100).toFixed(3)}%;top:${d * 20}px" data-t="${esc(x.fn)} · ${esc(where(x) || 'browser')} · ${f(x.total)} (${(x.total / W * 100).toFixed(1)} %), itself ${f(x.self)}">${esc(x.fn)}</button>`).join('');
  const table = (l, what) => `<table><caption>${what}</caption><thead><tr><th>Function</th><th>File</th><th class="r">Time</th><th class="r">Share</th></tr></thead><tbody>${l.map((x) => `<tr><td class="m">${esc(x.fn)}</td><td class="m">${esc(where(x) || 'browser')}</td><td class="r">${f(x.ms)}</td><td class="r">${(x.ms / W * 100).toFixed(1)} %</td></tr>`).join('')}</tbody></table>`;
  return page(title, `<p class="facts">${esc(note)}</p>
<p class="facts">${f(t.total)} of work on the main thread${t.idle ? ', ' + f(t.idle) + ' idle left out' : ''}. A bar is a function, as wide as its time; what it calls hangs under it. Click or press Enter on a bar to widen it, Escape to go back, arrow keys to move.</p>
<ul class="legend">${Object.entries(KINDS).map(([k, l]) => `<li><i class="b ${k}"></i>${l}</li>`).join('')}</ul>
<p class="tip" id="tip" role="status">&nbsp;</p>
<div class="flame" id="flame" role="group" aria-label="Flame graph" style="height:${(depth + 1) * 20 + 4}px">${bars}</div>
${table(h.self, 'Most time of its own')}${table(h.under, 'Most time including what it calls')}
<table><caption>By module</caption><thead><tr><th>Module</th><th class="r">Time</th><th class="r">Share</th></tr></thead><tbody>${h.modules.map((m) => `<tr><td class="m">${esc(m.module)}</td><td class="r">${f(m.ms)}</td><td class="r">${(m.ms / W * 100).toFixed(1)} %</td></tr>`).join('')}</tbody></table>`, FLAME_CSS, FLAME_JS);
}
const FLAME_CSS = `.flame{position:relative;overflow:hidden;border-top:1px solid var(--gc-line);margin:0 0 32px}
.b{position:absolute;height:19px;padding:0 4px;border:0;border-right:1px solid var(--gc-canvas);font:11px/19px var(--gc-font-mono);text-align:left;white-space:nowrap;overflow:hidden;color:var(--gc-ink);cursor:pointer}
.b.s{background:color-mix(in oklab,var(--gc-accent) 38%,var(--gc-canvas))}.b.e{background:var(--gc-accent-fill);color:var(--gc-on-accent)}
.b.v{background:color-mix(in oklab,var(--gc-accent) 20%,var(--gc-canvas))}.b.n{background:var(--gc-fill)}
.b:hover,.b:focus-visible{outline:2px solid var(--gc-focus);outline-offset:-2px;z-index:1}
.legend i.b{position:static;display:inline-block;width:14px;height:14px;padding:0;margin-right:6px;vertical-align:-2px}
.tip{font:13px/20px var(--gc-font-mono);min-height:20px;margin:8px 0;position:sticky;top:0;background:var(--gc-canvas);z-index:2}`;
const FLAME_JS = `const F=document.getElementById('flame'),B=[...F.children],tip=document.getElementById('tip');let z=[0,100];
const show=()=>{B.forEach(b=>{const a=+b.dataset.a,w=+b.dataset.w,l=(a-z[0])/z[1]*100,r=w/z[1]*100;const c=Math.max(0,l),e=Math.min(100,l+r);b.hidden=e-c<=.02;b.style.left=c+'%';b.style.width=(e-c)+'%';});};
const say=b=>{tip.textContent=b.dataset.t;};
F.addEventListener('mouseover',e=>{const b=e.target.closest('.b');if(b)say(b);});F.addEventListener('focusin',e=>say(e.target));
F.addEventListener('click',e=>{const b=e.target.closest('.b');if(b){z=[+b.dataset.a,+b.dataset.w];show();b.focus();}});
F.addEventListener('keydown',e=>{const b=e.target;if(e.key==='Escape'){z=[0,100];show();return;}
const V=B.filter(x=>!x.hidden),d=+b.dataset.d,a=+b.dataset.a,w=+b.dataset.w;let n=null;
if(e.key==='ArrowDown')n=V.find(x=>+x.dataset.d===d+1&&+x.dataset.a>=a-1e-6&&+x.dataset.a<a+w);
if(e.key==='ArrowUp')n=V.filter(x=>+x.dataset.d===d-1&&+x.dataset.a<=a+1e-6).pop();
if(e.key==='ArrowRight')n=V.filter(x=>+x.dataset.d===d&&+x.dataset.a>a).sort((p,q)=>p.dataset.a-q.dataset.a)[0];
if(e.key==='ArrowLeft')n=V.filter(x=>+x.dataset.d===d&&+x.dataset.a<a).sort((p,q)=>q.dataset.a-p.dataset.a)[0];
if(n){e.preventDefault();n.focus();}});if(B[0])B[0].tabIndex=0;`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , src, out = src.replace(/\.cpuprofile$/, '') + '.html'] = process.argv;
  writeFileSync(out, flameHtml(JSON.parse(readFileSync(src, 'utf8')), { title: src.split(/[\\/]/).pop() }));
  console.log(out);
}
