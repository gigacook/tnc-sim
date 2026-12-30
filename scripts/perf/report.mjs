// report.html of one run: the work list (over budget, longest first), then everything by kind, each item with a bar, its
// spread, its history over all saved runs, where its time goes and its flame graph. One file, opens by double-click.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT } from './browser.mjs';
import { where } from './flame.mjs';
import { esc, page } from './page.mjs';

const GROUPS = [
  ['load', 'The load', 'Opening the offline page, from the click on the file. Cold: a new browser every time.'],
  ['run', 'From NC START to PROGRAM END', 'At 1x to 50x: the time lost against the machine\'s own clock. At MAX: the whole wait.'],
  ['web', 'The web app and the kit\'s pages', 'Served from this PC by the built server, a new browser session each time.'],
  ['dev', 'Building and testing', 'What a developer waits for.'],
  ['op', 'Every operation that changes something', 'From the key or the click to the end of the frame that shows the last change.'],
  ['steady', 'Every frame', 'The page\'s own work for one frame.'],
  ['engine', 'The engine alone', 'Rust as WebAssembly in node: run, expand and check one program.'],
  ['size', 'Bytes', 'What has to be loaded.'],
];
const MODES = { 'gpu-cpu4': ['The same with a four times slower processor', 'A slow laptop: Chrome holds the page\'s scripts back, the graphics card stays as fast as it is.'],
  soft: ['The same in software WebGL', 'What CI and the browser tests have. A frame takes some 200 ms whatever the page does, so these numbers say nothing about a user; they are here to compare with CI. No budgets.'] };
const n = (v) => (v == null ? '' : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en').replace(/,/g, ' ') : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));

const goes = (it) => (it.hot ? it.hot.under.filter((x) => x.module.startsWith('sim/') || x.module === 'tnc_core.wasm').slice(0, 3).concat(it.hot.self.slice(0, 2)).map((x) => `${esc(x.fn)} <span class="q">${esc(where(x) || 'browser')} ${n(x.ms)} ms</span>`).join('<br>') : it.code ? `<span class="q">${esc(it.code)}</span>` : '');
const state = (it) => (it.budget == null ? '' : it.over ? `<span class="over"><span aria-hidden="true">▲</span> over, ${n(it.median / it.budget)} times</span>` : '<span class="ok"><span aria-hidden="true">✓</span> within</span>');
function row(it, i, top) {
  const pc = (v) => (Math.max(0, Math.min(1, v / top)) * 100).toFixed(2), tip = `${n(it.median)} ${it.unit}; 10 to 90 %: ${n(it.p10)} to ${n(it.p90)}; ${it.n} runs`;
  return `<tr data-k="${esc(it.key)}"${it.over ? ' data-over' : ''}><td class="r q">${i + 1}</td><th scope="row"><button type="button" class="more" aria-expanded="false">${esc(it.name)}</button><span class="id">${esc(it.id)}</span></th>
<td class="bar" title="${esc(tip)}"><span class="track"><i class="fill" style="width:${pc(it.median)}%"></i><i class="spread" style="left:${pc(it.p10)}%;width:${(pc(it.p90) - pc(it.p10)).toFixed(2)}%"></i>${it.budget != null && it.budget <= top ? `<i class="limit" style="left:${pc(it.budget)}%"></i>` : ''}</span></td>
<td class="r"><b>${n(it.median)}</b> ${it.unit}</td><td class="r q">${n(it.p10)} – ${n(it.p90)}</td><td class="r q">${it.budget == null ? '' : n(it.budget)}</td><td>${state(it)}</td><td>${it.flame ? `<a href="${encodeURIComponent(it.flame)}">flame<span class="sr"> graph of ${esc(it.name)}</span></a>` : ''}</td></tr>`;
}
const HEAD = '<thead><tr><th class="r">#</th><th>Item</th><th class="bar">Median, spread, budget</th><th class="r">Median</th><th class="r">10 – 90 %</th><th class="r">Budget</th><th>Verdict</th><th></th></tr></thead>';
const ranked = (l) => { const s = [...l].sort((a, b) => b.median - a.median), top = Math.max(...s.map((x) => Math.max(x.p90, 0)), 1e-9); return `<table class="items">${HEAD}<tbody>${s.map((it, i) => row(it, i, top)).join('')}</tbody></table>`; };
const kb = (b) => n(b / 1024);
const modules = (it) => { const m = it.info.modules, top = m[0].gzip > 0 ? Math.max(...m.map((x) => x.gzip)) : 1;
  return `<table><caption>${esc(it.name)}: what is in it${it.info.note ? ' (' + esc(it.info.note) + ')' : ''}</caption><thead><tr><th>Part</th><th>Needed for</th><th class="bar">gzip</th><th class="r">Raw KB</th><th class="r">gzip KB</th><th class="r">brotli KB</th></tr></thead><tbody>${m.map((x) => `<tr><td class="m">${esc(x.name)}${x.label && x.label !== x.name ? `<span class="id">${esc(x.label)}</span>` : ''}</td><td>${esc(x.needed)}</td><td class="bar"><span class="track"><i class="fill" style="width:${(x.gzip / top * 100).toFixed(2)}%"></i></span></td><td class="r">${kb(x.raw)}</td><td class="r">${kb(x.gzip)}</td><td class="r">${kb(x.brotli)}</td></tr>`).join('')}</tbody></table>`; };

export function writeReport(dir, r) {
  const file = join(OUT, 'history.jsonl'), runs = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [], hist = {};
  for (const it of r.items) hist[it.key] = runs.filter((h) => h.items[it.key] && h.stamp <= r.stamp).slice(-60).map((h) => [h.label, h.commit, h.date.slice(0, 16).replace('T', ' '), ...h.items[it.key].slice(0, 3)]);
  const main = r.items.filter((x) => !MODES[x.mode]), over = main.filter((x) => x.over && x.unit === 'ms'), more = main.filter((x) => x.over && x.unit !== 'ms');
  const first = Object.keys(MODES).find((m) => r.items.some((x) => x.mode === m)), body = [];
  body.push(`<p class="facts">${esc(r.date.slice(0, 16).replace('T', ' '))} UTC · commit ${esc(r.commit)} on ${esc(r.branch)}${r.changed ? ` with ${r.changed} changed files` : ''} · ${r.runs} runs per item · took ${n(r.minutes)} min<br>${esc(r.machine.cpu)}, ${r.machine.threads} threads, ${esc(r.machine.memory)} · Chrome ${esc(r.machine.chrome || '-')} · node ${esc(r.machine.node)}${Object.entries(r.machine.graphics).map(([k, v]) => `<br>${k}: ${esc(v)}`).join('')}<br>the PC was this busy with other programs: ${Object.entries({ start: r.busy[0], ...r.crowd, end: r.busy.at(-1) }).map(([k, v]) => `${esc(k)} ${v} %`).join(', ')} · calibration ${r.calibration} ms</p>`);
  if (r.notes.length) body.push(`<h2>To know before reading</h2><ul>${r.notes.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`);
  body.push(`<div class="find"><label>Find <input id="q" type="search" placeholder="op.seek, load, dialog"></label><label><input id="ov" type="checkbox"> only what is over budget</label><span id="cnt" role="status"></span></div>`);
  if (over.length) { const s = over.sort((a, b) => b.median - a.median);
    body.push(`<section><h2 id="work">Work list: over budget, longest first</h2><p>${over.length} of ${main.filter((x) => x.budget != null && x.unit === 'ms').length} judged times. The last column is the profiler's: the simulator's own functions first, then what costs most by itself.</p>
<table><thead><tr><th class="r">#</th><th>Item</th><th class="r">Median</th><th class="r">Budget</th><th class="r">Times over</th><th>Where the time goes</th></tr></thead><tbody>${s.map((it, i) => `<tr><td class="r q">${i + 1}</td><th scope="row">${it.flame ? `<a href="${encodeURIComponent(it.flame)}">${esc(it.name)}</a>` : esc(it.name)}<span class="id">${esc(it.id)}</span></th><td class="r"><b>${n(it.median)}</b> ms</td><td class="r q">${n(it.budget)}</td><td class="r">${n(it.median / it.budget)}</td><td class="m">${goes(it)}</td></tr>`).join('')}</tbody></table></section>`); }
  if (more.length) body.push(`<p>Over budget in bytes: ${more.map((x) => `${esc(x.name)} ${n(x.median)} ${x.unit} (budget ${n(x.budget)})`).join('; ')}.</p>`);
  if (r.flames.length) body.push(`<h2>Flame graphs</h2><ul class="flames">${r.flames.map((f) => `<li><a href="${encodeURIComponent(f.file)}">${esc(f.name)}</a> <span class="q">${esc(f.file.replace(/\.html$/, ''))}</span></li>`).join('')}</ul><p class="q">The .cpuprofile files beside them open in Chrome DevTools (Performance, load profile) and in speedscope; the .trace.json.gz files in ui.perfetto.dev.</p>`);
  for (const [g, title, what] of GROUPS) { const l = main.filter((x) => x.group === g); if (!l.length) continue;
    body.push(`<section><h2>${title}</h2><p>${esc(what)}</p>`);
    for (const u of [...new Set(l.map((x) => x.unit))]) body.push(ranked(l.filter((x) => x.unit === u)));
    for (const it of l) if (it.info && it.info.modules) body.push(modules(it));
    const c = l.find((x) => x.info && x.info.slowest); if (c) body.push(`<table><caption>The 20 slowest programs of the corpus sample (${c.info['programs measured']} of ${c.info.of} measured, ${c.info['programs per second']} programs per second)</caption><thead><tr><th>Program</th><th class="r">Blocks</th><th class="r">Segments</th><th class="r">ms</th></tr></thead><tbody>${c.info.slowest.map((x) => `<tr><td class="m">${esc(x.file)}</td><td class="r">${x.blocks}</td><td class="r">${x.segs}</td><td class="r">${n(x.ms)}</td></tr>`).join('')}</tbody></table>`);
    body.push('</section>'); }
  for (const [m, [title, what]] of Object.entries(MODES)) { const l = r.items.filter((x) => x.mode === m); if (l.length) body.push(`<section${m === first ? ' id="other"' : ''}><h2>${title}</h2><p>${esc(what)}</p>${[...new Set(l.map((x) => x.unit))].map((u) => ranked(l.filter((x) => x.unit === u))).join('')}</section>`); }
  const data = Object.fromEntries(r.items.map((it) => [it.key, { u: it.unit, b: it.budget, w: it.why, c: it.code, s: it.samples, sub: it.sub && Object.fromEntries(Object.entries(it.sub).map(([k, v]) => [k, [v.median, v.min, v.max]])), i: it.info && Object.fromEntries(Object.entries(it.info).filter(([, v]) => typeof v !== 'object')), h: it.hot && it.hot.self.slice(0, 8).map((x) => [x.fn, where(x) || 'browser', x.ms]), t: it.hot && it.hot.under.slice(0, 8).map((x) => [x.fn, where(x), x.ms]), r: hist[it.key] }]));
  writeFileSync(join(dir, 'report.html'), page(`Speed of the simulator: ${r.label}`, body.join('\n'), CSS, `const D=${JSON.stringify(data).replace(/</g, '\\u003c')};${JS}`));
}

const CSS = `.items th[scope=row]{font-weight:400;color:var(--gc-ink);font-size:15px;border-bottom-color:var(--gc-line-subtle);min-width:240px}.items td,.items th{vertical-align:middle}
.more{all:unset;cursor:pointer}.more::before{content:'+';display:inline-block;width:16px;color:var(--gc-muted);font-family:var(--gc-font-mono)}.more[aria-expanded=true]::before{content:'−'}.more:hover{text-decoration:underline}.more:focus-visible{outline:2px solid var(--gc-focus);outline-offset:2px}
.id{display:block;font:12px/16px var(--gc-font-mono);color:var(--gc-muted);overflow-wrap:anywhere}.items .id{padding-left:16px}th[scope=row]{font-weight:400;color:var(--gc-ink);font-size:15px;border-bottom-color:var(--gc-line-subtle)}
.q{color:var(--gc-muted)}.bar{width:260px}.track{display:block;position:relative;height:14px;min-width:120px}.track i{position:absolute}
.fill{left:0;top:3px;height:8px;min-width:1px;background:var(--gc-accent);border-radius:0 4px 4px 0}.spread{top:6px;height:2px;min-width:1px;background:var(--gc-ink)}.spread::before,.spread::after{content:'';position:absolute;top:-3px;width:1px;height:8px;background:var(--gc-ink)}.spread::after{right:0}
.limit{top:0;width:0;height:14px;border-left:2px dashed var(--gc-muted)}.over{color:var(--gc-danger);white-space:nowrap}.ok{color:var(--gc-muted);white-space:nowrap}
.find{position:sticky;top:0;z-index:3;display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;background:var(--gc-canvas);padding:12px 0;margin-top:24px;border-bottom:1px solid var(--gc-line)}.find input[type=search]{font:inherit;color:inherit;background:var(--gc-surface);border:1px solid var(--gc-line-strong);border-radius:6px;padding:6px 10px;width:260px;max-width:100%}
.flames{columns:2;padding-left:18px}@media(max-width:800px){.flames{columns:1}.items .bar,.items td:nth-child(5){display:none}}
.det{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:8px 32px;padding:8px 0 24px 16px}.det{contain:inline-size}.det>div{overflow-x:auto}@media(max-width:800px){.det{grid-template-columns:minmax(0,1fr);padding-left:0}}.det p{margin:0 0 8px}.det table{margin:0 0 16px;font-size:13px}.det svg{width:100%;height:auto;overflow:visible}
.ax{stroke:var(--gc-line);stroke-width:1}.ln{fill:none;stroke:var(--gc-accent);stroke-width:2}.pt{fill:var(--gc-accent);stroke:var(--gc-canvas);stroke-width:2}.wh{stroke:var(--gc-accent);stroke-width:1}.bd{stroke:var(--gc-muted);stroke-width:1;stroke-dasharray:4 4}.tx{font:11px var(--gc-font-mono);fill:var(--gc-muted)}
section{overflow-x:auto;position:relative}`;
const JS = `const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),N=v=>v==null?'':Math.abs(v)>=100?Math.round(v).toLocaleString('en').replace(/,/g,' '):Math.abs(v)>=10?v.toFixed(1):v.toFixed(2);
const T=(c,h,r)=>r&&r.length?'<table><caption>'+c+'</caption><thead><tr>'+h.map((x,i)=>'<th'+(i?' class="r"':'')+'>'+x+'</th>').join('')+'</tr></thead><tbody>'+r.map(l=>'<tr>'+l.map((x,i)=>'<td class="'+(i?'r':'m')+'">'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'';
function chart(d){const r=d.r,W=640,H=180,L=52,R=12,B=24,A=10;if(!r.length)return'';const top=Math.max(...r.map(x=>x[5]),d.b!=null&&d.b<4*Math.max(...r.map(x=>x[5]))?d.b:0)*1.1||1,X=i=>L+(r.length===1?.5:i/(r.length-1))*(W-L-R),Y=v=>H-B-Math.max(0,v)/top*(H-B-A);
return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+r.length+' saved runs; the table below has the numbers">'+[0,.5,1].map(f=>{const v=top/1.1*f;return '<line class="ax" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="tx" text-anchor="end" x="'+(L-6)+'" y="'+(Y(v)+4)+'">'+(v?N(v):0)+'</text>'}).join('')
+(d.b!=null&&d.b<=top?'<line class="bd" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(d.b)+'" y2="'+Y(d.b)+'"/><text class="tx" text-anchor="end" x="'+(W-R)+'" y="'+(Y(d.b)-4)+'">budget '+N(d.b)+'</text>':'')
+'<polyline class="ln" points="'+r.map((x,i)=>X(i)+','+Y(x[3])).join(' ')+'"/>'+r.map((x,i)=>'<g><title>'+E(x[0]+', '+x[2]+', '+x[1]+': '+N(x[3])+' '+d.u+' ('+N(x[4])+' to '+N(x[5])+')')+'</title><line class="wh" x1="'+X(i)+'" x2="'+X(i)+'" y1="'+Y(x[4])+'" y2="'+Y(x[5])+'"/><circle class="pt" r="5" cx="'+X(i)+'" cy="'+Y(x[3])+'"/><rect x="'+(X(i)-12)+'" y="0" width="24" height="'+(H-B)+'" fill="transparent"/></g>').join('')
+'<text class="tx" x="'+X(0)+'" y="'+(H-6)+'"'+(r.length===1?' text-anchor="middle"':'')+'>'+E(r[0][0])+'</text>'+(r.length>1?'<text class="tx" text-anchor="end" x="'+X(r.length-1)+'" y="'+(H-6)+'">'+E(r[r.length-1][0])+'</text>':'')+'</svg>';}
function detail(d){return '<div class="det"><div>'+chart(d)+T('All saved runs',['Run','Date (UTC)','Commit','Median '+d.u,'10 – 90 %'],d.r.map(x=>[E(x[0]),x[2],x[1],N(x[3]),N(x[4])+' – '+N(x[5])]).reverse())+'</div><div>'+(d.w?'<p>Budget '+N(d.b)+' '+d.u+': '+E(d.w)+'</p>':'')+(d.c?'<p class="m">'+E(d.c)+'</p>':'')+'<p class="q">Samples: '+d.s.map(N).join(', ')+'</p>'
+T('Inside it, ms',['Part','Median','Least – most'],d.sub&&Object.entries(d.sub).map(([k,v])=>[E(k),N(v[0]),N(v[1])+' – '+N(v[2])]))+T('Also seen',['What','Value'],d.i&&Object.entries(d.i).map(([k,v])=>[E(k),typeof v==='number'?N(v):E(v)]))+T('Most time including what it calls',['Function','ms'],d.t&&d.t.map(x=>[E(x[0])+' <span class="q">'+E(x[1])+'</span>',N(x[2])]))+T('Most time of its own',['Function','ms'],d.h&&d.h.map(x=>[E(x[0])+' <span class="q">'+E(x[1])+'</span>',N(x[2])]))+'</div></div>';}
document.addEventListener('click',e=>{const b=e.target.closest('.more');if(!b)return;const tr=b.closest('tr'),on=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',!on);if(on){tr.nextElementSibling.remove();return;}
const x=document.createElement('tr');x.className='x';x.innerHTML='<td colspan="8">'+detail(D[tr.dataset.k])+'</td>';tr.after(x);});
const q=document.getElementById('q'),ov=document.getElementById('ov'),cnt=document.getElementById('cnt'),R=[...document.querySelectorAll('.items tr[data-k]')];
function find(){const s=q.value.trim().toLowerCase();let c=0;document.querySelectorAll('.items tr.x').forEach(x=>{x.previousElementSibling.querySelector('.more').setAttribute('aria-expanded','false');x.remove();});R.forEach(r=>{const y=(!s||r.textContent.toLowerCase().includes(s))&&(!ov.checked||'over' in r.dataset);r.hidden=!y;if(y)c++;});
document.querySelectorAll('.items').forEach(t=>{t.hidden=!t.querySelector('tr[data-k]:not([hidden])');});cnt.textContent=s||ov.checked?c+' items':'';}
q.addEventListener('input',find);ov.addEventListener('change',find);`;

/* node scripts/perf/report.mjs <folder of a run>: write its report again */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const dir = process.argv[2]; writeReport(dir, JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))); console.log(join(dir, 'report.html')); }
