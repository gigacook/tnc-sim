/* ============================================================
   TNC 426 / 430 SIMULATOR — UI
   Loads after: THREE, OrbitControls, engine.js (TNC, TNC_SIM, TNC_STOCK), programs.js,
   lessons.js, and when present: tools3d.js, callouts.js, flow.js,
   fx.js, m430/*, ai.js, JSZip.  Optional modules degrade gracefully.
   ============================================================ */
(function(){
'use strict';

/* ================= basics ================= */
const $=id=>document.getElementById(id);
const T=k=>window.TNC_I18N?TNC_I18N.t(k):k;           // shell text (i18n.js SHELL)
const TR=m=>window.TNC_I18N?TNC_I18N.tr(m):m;         // UPPERCASE control text (i18n.js TR)
/* the plan tier (tier.js): free = the old machine (real time), paid = fast forward and jump */
const TIER=window.TNC_TIER||{get:()=>'paid',paid:()=>true,speedOk:()=>true,on:null};
/* text written here in English, shown in the interface language (i18n.js TX); v fills {name} places */
const X=(m,v)=>window.TNC_I18N?TNC_I18N.x(m,v):(v?m.replace(/\{(\w+)\}/g,(a,k)=>v[k]==null?a:String(v[k])):m);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SET=window.TNC_SETTINGS||null;                    // presentation settings (settings.js, "tnc.settings.v1")
const LANG=()=>window.TNC_I18N?TNC_I18N.lang:'en';
const LOCALES=(SET&&SET.LOCALES)||{en:{html:'en',name:'English',comma:false}};
let REDUCED=SET?SET.reducedMotion():matchMedia('(prefers-reduced-motion: reduce)').matches;   // follows Settings › Motion

const toastEl=$('toast');
function say(msg){ toastEl.textContent=window.TNC_I18N?TNC_I18N.toast(msg):msg; toastEl.classList.add('on');   // toasts are written in English and translated here
  clearTimeout(say._t); say._t=setTimeout(()=>toastEl.classList.remove('on'),Math.max(5000,toastEl.textContent.split(/\s+/).length*400)); }   // long enough to read; the next one takes its place

/* prose from lessons: **bold**, `code`, blank-line paragraphs, "- " bullets */
function md(text){
  const inl=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  return String(text||'').trim().split(/\n\s*\n/).map(par=>{
    const out=[]; let ul=[];
    par.split('\n').forEach(l=>{
      if(/^\s*- /.test(l)) ul.push('<li>'+inl(l.replace(/^\s*- /,''))+'</li>');
      else { if(ul.length){ out.push('<ul>'+ul.join('')+'</ul>'); ul=[]; } if(l.trim()) out.push('<p>'+inl(l)+'</p>'); }
    });
    if(ul.length) out.push('<ul>'+ul.join('')+'</ul>');
    return out.join('');
  }).join('');
}

/* Every download goes to TNC-SIMULATOR/<AI-GEN|USER-GEN|SETTINGS|TOOL-TABLES>/. Browsers that can write
   into a folder (Chrome, Edge) do it after the Downloads folder is picked once; others (Firefox) get the
   folder as a name prefix: TNC-SIMULATOR_AI-GEN_PART.H */
const DL_ROOT='TNC-SIMULATOR'; let dlDir=null;
async function dlDirGet(ask){
  if(dlDir) return dlDir;
  try{ const h=window.idbKeyval&&await idbKeyval.get('tnc.dldir'); if(h){ let st=await h.queryPermission({mode:'readwrite'}); if(st!=='granted'&&ask) st=await h.requestPermission({mode:'readwrite'}); if(st==='granted') dlDir=h; } }catch(e){}
  return dlDir;
}
async function pickDlDir(){
  if(!window.showDirectoryPicker){ say('THIS BROWSER CANNOT WRITE INTO A FOLDER — FILES GO TO DOWNLOADS NAMED '+DL_ROOT+'_…'); return false; }
  try{ dlDir=await showDirectoryPicker({id:'tnc-downloads',mode:'readwrite',startIn:'downloads'}); if(window.idbKeyval) await idbKeyval.set('tnc.dldir',dlDir); say('SAVING INTO '+dlDir.name+'/'+DL_ROOT); return true; }catch(e){ return false; }
}
function download(name, blob, kind){
  kind=kind||'USER-GEN';
  (async()=>{ const d=await dlDirGet(true);
    if(d){ try{ const root=await d.getDirectoryHandle(DL_ROOT,{create:true}), sub=await root.getDirectoryHandle(kind,{create:true});
      const fh=await sub.getFileHandle(name,{create:true}), w=await fh.createWritable(); await w.write(blob); await w.close(); say('SAVED '+DL_ROOT+'/'+kind+'/'+name); return; }catch(e){} }
    dlPlain(DL_ROOT+'_'+kind+'_'+name, blob); })();
}
function dlPlain(name, blob){
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}

/* ================= storage: programs & projects in localStorage, prefs in a cookie ================= */
const LS_KEY='tnc426.v1';
const local={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } },
              set:(k,v)=>{ try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } },
              del:k=>{ try{ localStorage.removeItem(k); }catch(e){} } };
const sess ={ get:k=>{ try{ return sessionStorage.getItem(k); }catch(e){ return null; } },
              set:(k,v)=>{ try{ sessionStorage.setItem(k,v); }catch(e){} },
              del:k=>{ try{ sessionStorage.removeItem(k); }catch(e){} } };

const PREF='tnc426_prefs';
function readPrefs(){
  try{ const m=document.cookie.match(/(?:^|;\s*)tnc426_prefs=([^;]*)/); return m?JSON.parse(decodeURIComponent(m[1])):{}; }
  catch(e){ return {}; }
}
function writePrefs(){
  try{
    const v=encodeURIComponent(JSON.stringify({speed:S.speed, ovr:S.ovr, view:S.view, mode:S.mode, fx:S.fx,
      cool:S.fxCool, fire:S.fxFire, labels:S.labels, sound:S.sound, machine:S.machine, flow:S.flowView, focus:S.focusView, side:S.sideTab, ref:S.ref}));
    const path=location.pathname.replace(/[^/]*$/,'')||'/';
    document.cookie=`${PREF}=${v}; Max-Age=31536000; Path=${path}; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`;
  }catch(e){}
  if(PROF) persist();
}
const prefsNow=()=>({speed:S.speed, ovr:S.ovr, view:S.view, mode:S.mode, fx:S.fx, cool:S.fxCool, fire:S.fxFire, labels:S.labels, sound:S.sound, machine:S.machine, flow:S.flowView, focus:S.focusView, side:S.sideTab, ref:S.ref});

/* per-edition preferences: "tnc.edition.<edition>.v1" (docs/BUILD_STATE.md). Other fields in it are kept as they are. */
const ED_LS='tnc.edition.'+((SET&&SET.edition)||'core')+'.v1';
function edPref(){ try{ const o=JSON.parse(local.get(ED_LS)||'{}'); return o&&typeof o==='object'&&!Array.isArray(o)?o:{}; }catch{ return {}; } }
function edSet(k,v){ const o=edPref(); o[k]=v; local.set(ED_LS,JSON.stringify(o)); }

/* ================= machines ================= */
/* showcase programs: window.TNC_SHOWCASE = {manifest, sources:{FILE.H:text}}. An entry may name its machines
   ("machines":["430"] or "machine":"430"); without one it is offered on both. */
const SHOWCASE=(()=>{ const sc=window.TNC_SHOWCASE; if(!sc||!sc.sources) return {list:[],by:{}};
  const man=Array.isArray(sc.manifest)?sc.manifest:((sc.manifest&&(sc.manifest.programs||sc.manifest.items))||[]), list=[], by={};
  const upper=n=>String(n).split(/[\\/]/).pop().toUpperCase().replace(/\.[HI]$/,'')+'.H';
  Object.keys(sc.sources).sort().forEach(f=>{ const e=man.find(m=>m&&upper(m.file||m.name||m.id||'')===upper(f))||{};
    const ms=[].concat(e.machines||e.machine||[]).map(String).filter(m=>m==='426'||m==='430');
    const it={name:upper(f),text:String(sc.sources[f]).replace(/\r/g,'').trim(),machines:ms.length?ms:['426','430'],entry:e}; list.push(it); by[it.name]=it; });
  return {list,by}; })();
const showcaseFor=id=>{ const o={}; SHOWCASE.list.forEach(it=>{ if(it.machines.includes(id)) o[it.name]=it.text; }); return o; };
const MACHINES={
  '426':{ id:'426', label:'TNC 426', axes:['X','Y','Z'], tools:TNC.TOOLS,
    run:t=>TNC.run(t,{tools:mtools('426'),holder:holderOpt('426'),programs:S.pgms['426'],blockSkip:skipOn()}), expand:r=>TNC_SIM.expand(r),
    analyse:(r,ex)=>TNC_SIM.analyse(r,ex,TNC_SIM.grid(r.stock,ex.segs)),
    programs:Object.assign({},window.TNC_PROGRAMS||{},showcaseFor('426')), lessons:window.TNC_LESSONS||null }
};
/* TNC 430: the operator's machine parameters live in machines.js (shared with the server's engine). */
const MACHINE_430=(window.TNC_MACHINE_CONFIGS||{})['430']||{};
MACHINES['430']={ id:'430', label:'TNC 430', axes:['X','Y','Z','B','A'], tools:TNC.TOOLS, machine:MACHINE_430,
  run:t=>TNC.run(t,{tools:mtools('430'),machine:MACHINE_430,holder:holderOpt('430'),programs:S.pgms['430'],blockSkip:skipOn()}), expand:r=>TNC_SIM.expand(r),
  analyse:(r,ex)=>TNC_SIM.analyse(r,ex,TNC_SIM.grid(r.stock,ex.segs)),
  programs:Object.assign({},window.TNC_PROGRAMS||{},showcaseFor('430')), lessons:window.TNC_LESSONS||null };
Object.keys(window.TNC_MACHINES||{}).forEach(k=>{ MACHINES[k]=window.TNC_MACHINES[k]; });
const M=()=>MACHINES[S.machine];

/* ================= state ================= */
const P=readPrefs();
const S={
  machine: MACHINES[edPref().machine]?edPref().machine:(MACHINES[P.machine]?P.machine:'426'),   // the edition's own choice first (a file:// page has no cookie)
  pgms:{}, orig:{}, cur:{}, tools:{}, meta:{}, mset:{}, projects:[], active:null, pgm:null, text:'',
  res:null, ex:{segs:[],total:0}, segs:[], total:0, events:[], evIdx:0,
  t:0, stampT:0, running:false,
  speed:[1,4,16,64,0].includes(P.speed)?P.speed:4, ovr:clamp(+P.ovr||100,0,150),
  mode:['edit','test','single','full'].includes(P.mode)?P.mode:'test',
  view:['3D','TOP','FRONT','SIDE'].includes(P.view)?P.view:'3D',
  cursor:0, editing:false, raw:false, mgt:false, mgtSel:0, flowView:!!P.flow,
  fx:P.fx!==undefined?!!P.fx:!REDUCED, fxCool:P.cool!==undefined?!!P.cool:!REDUCED, fxFire:!!P.fire,
  labels:P.labels!==undefined?!!P.labels:true, sound:SET?!!SET.get('sound'):(P.sound!==undefined?!!P.sound:true),
  /* focusView = the inspector (right pane) is closed: the default layout. F or the Inspector control opens it; the choice is kept. */
  cmpRef:null, pos:null, seg:null, shake:0, lesson:null, focus:null, focusView:typeof edPref().inspector==='boolean'?!edPref().inspector:(P.focus!==undefined?!!P.focus:true), lock:null, cam:null, cutting:false, sideTab:P.side||'diag', ref:P.ref||'keys', pickPath:null, execB:-1, wiz:null, pick:null, tt:false
};
const TEMP='LESSON.H';
const pg=()=>{ if(!S.pgms[S.machine]) S.pgms[S.machine]={}; return S.pgms[S.machine]; };

/* ---------- the operator profile (profile.js): IndexedDB, autosaved, exported by hand ---------- */
const PSTORE=window.TNC_PROFILE||{ load:()=>Promise.resolve(null), save:()=>Promise.resolve(false), wipe:()=>Promise.resolve(),
  blank:n=>({v:2,name:n||'',created:new Date().toISOString(),prefs:{},machines:{},projects:[],active:null}), legacy:()=>null };
let PROF=null;
/* the machine's tool table: built-ins, overridden / extended by the operator's own TOOL.T */
/* TOOL HOLDER LENGTH: the gauge length used for every tool with L = 0 (length measured on the machine) */
const mset=id=>(S.mset[id||S.machine]=S.mset[id||S.machine]||{holderLen:150,holderType:'ISO50'});
function holderOpt(id){ const m=mset(id); if(window.TNC_TOOLS3D&&TNC_TOOLS3D.setHolder) TNC_TOOLS3D.setHolder(m.holderType);
  return { stack:r=>window.TNC_TOOLS3D&&TNC_TOOLS3D.holderStack?TNC_TOOLS3D.holderStack(r):(m.holderType==='SK40'?70:100) }; }
function mtools(id){ id=id||S.machine; const base=(MACHINES[id]&&MACHINES[id].tools)||[], mine=S.tools[id]||[];
  const by={}; base.forEach(t=>{ by[t.t]=Object.assign({},t); }); mine.forEach(t=>{ by[t.t]=Object.assign({},t,{mine:true}); });
  return Object.values(by).sort((a,b)=>a.t-b.t); }

function loadStore(){
  const j=PROF||PSTORE.blank('');
  for(const id in MACHINES){
    const mm=(j.machines&&j.machines[id])||{};
    S.orig[id]=Object.assign({}, MACHINES[id].programs||{});
    S.pgms[id]=Object.assign({}, S.orig[id], mm.pgms||{});
    S.tools[id]=Array.isArray(mm.tools)?mm.tools:[];
    S.cur[id]=mm.cur||null;
    S.meta[id]=mm.meta||{};
    S.mset[id]=Object.assign({holderLen:150,holderType:'ISO50'},mm.settings||{});
  }
  S.projects=Array.isArray(j.projects)?j.projects:[];
  S.active=S.projects.some(p=>p.id===j.active)?j.active:((S.projects[0]||{}).id||null);
  const last=S.cur[S.machine];
  S.pgm=(last&&pg()[last]!=null)?last:(Object.keys(pg())[0]||null);
  if(!S.pgm){ S.pgm='NEW.H'; pg()[S.pgm]='BEGIN PGM NEW MM\nEND PGM NEW MM'; }
  S.text=pg()[S.pgm];
}
function profileNow(){
  if(S.pgm!==TEMP) S.cur[S.machine]=S.pgm;
  const machines={};
  for(const id in S.pgms){ const pg_={};          // only what differs from the built-ins, so fixes to them still arrive
    for(const n in S.pgms[id]) if(n!==TEMP && S.pgms[id][n]!==S.orig[id][n]) pg_[n]=S.pgms[id][n];
    machines[id]={pgms:pg_, cur:S.cur[id]||null, tools:S.tools[id]||[], meta:S.meta[id]||{}, settings:S.mset[id]||{}}; }
  return Object.assign({}, PROF||PSTORE.blank(''), {v:2, machines, projects:S.projects, active:S.active, prefs:prefsNow()});
}
let persistT=0;
function persist(){
  if(!PROF) return;
  clearTimeout(persistT);
  persistT=setTimeout(()=>{ PROF=profileNow(); PSTORE.save(PROF).then(r=>{ profChip(r); }); renderUserPrograms(); },300);
}
// save now, not in 300 ms: resolves with the store's answer (false = not stored), so a draft is cleared only after this
function persistNow(){
  if(!PROF) return Promise.resolve(false);
  clearTimeout(persistT); PROF=profileNow(); renderUserPrograms();
  return PSTORE.save(PROF).then(r=>{ profChip(r); return r; });
}

/* ================= undo / redo (per program) ================= */
const UNDO={}, REDO={};
const ukey=()=>S.machine+':'+S.pgm;
function snapshot(){ const k=ukey(); if(!UNDO[k]) UNDO[k]=[]; UNDO[k].push({text:S.text,cursor:S.cursor});
  if(UNDO[k].length>200) UNDO[k].shift(); REDO[k]=[]; }
function setText(t){ S.text=t; pg()[S.pgm]=t; raw.value=t; touchMeta(S.pgm); compile(); persist(); emit('text',{name:S.pgm,machine:S.machine,text:t}); }
function touchMeta(n,created){ if(!n||n===TEMP) return; if(!S.meta[S.machine]) S.meta[S.machine]={}; const mm=S.meta[S.machine], now=new Date().toISOString();
  if(!mm[n]) mm[n]={c:now,m:now,v:0}; const e=mm[n]; if(created){ e.c=now; e.v=0; } e.m=now; e.v++; }
function edit(t, cur, msg){
  if(t===S.text) return;
  snapshot(); setText(t);
  S.cursor=clamp(cur==null?S.cursor:cur,0,Math.max(0,S.res.blocks.length-1)); markRows(true);
  if(msg) say(msg);
}
function undo(){ const k=ukey(), u=UNDO[k];
  if(!u||!u.length){ say('NOTHING TO UNDO'); return; }
  if(!REDO[k]) REDO[k]=[]; REDO[k].push({text:S.text,cursor:S.cursor});
  const s=u.pop(); setText(s.text); S.cursor=clamp(s.cursor,0,S.res.blocks.length-1); markRows(true);
  say('UNDO · '+u.length+' LEFT'); }
function redo(){ const k=ukey(), r=REDO[k];
  if(!r||!r.length){ say('NOTHING TO REDO'); return; }
  if(!UNDO[k]) UNDO[k]=[]; UNDO[k].push({text:S.text,cursor:S.cursor});
  const s=r.pop(); setText(s.text); S.cursor=clamp(s.cursor,0,S.res.blocks.length-1); markRows(true);
  say('REDO · '+r.length+' LEFT'); }

/* ================= compile ================= */
const DEFAULT_STOCK={x0:0,y0:0,z0:-20,x1:100,y1:80,z1:0};
function compile(){
  const m=M(); let res;
  try{ res=m.run(S.text); }
  catch(e){ res={blocks:[],moves:[],stock:null,stats:{},errors:[{block:0,msg:'INTERNAL: '+e.message}]}; }
  const st=res.stock;
  if(!st||!(st.x1>st.x0)||!(st.y1>st.y0)||!(st.z1>st.z0)) res.stock=Object.assign({},DEFAULT_STOCK);
  S.res=res;
  try{ S.ex=m.expand(res); }catch(e){ S.ex={segs:[],total:0}; }
  S.segs=S.ex.segs; S.total=S.ex.total;
  try{ S.events=checksOf(m,res); }catch{ S.events=[]; }
  S.evIdx=0; S.t=0; S.stampT=0; S.running=false; S.stepTo=null; S.handAt=null; S.execB=-1; S.k=0; S.at=S.since=-1; hideAlarm();
  S.cursor=clamp(S.cursor,0,Math.max(0,res.blocks.length-1));
  buildScene(); if(FXO) FXO.clear();
  $('pgm-path').textContent='TNC:\\'+S.pgm;
  countIndex(res); renderList(); renderChecks(); renderKV(); renderCompare(); if(S.mgt) renderMgt(); flowUpdate(); traceFor(S.cursor);
  scrub.value=0; setState(S.mode==='edit'?'EDITING':'READY');
}
const nOf=i=>{ const b=S.res&&S.res.blocks[i]; return b&&b.n!=null?b.n:'--'; };
/* a run setting changed (vice, block skip): the program anew; in a run mode back to its start, as RESET does */
function recompile(){ if(!S.res) return; compile(); if(S.mode!=='edit') reset(); }

/* ---- the vice (settings.js `vice`). Its jaws are a guess (V1: on Y, 160 x 25 mm, 6 mm grip), so they may never stop a correct
   program: AUTO draws and checks the vice only while the program's own path stays clear of it. A path through the jaws cannot be
   held that way (a contour milled all round): the part goes on the fixture plate, the vice checks are dropped and one note says so.
   TNC_STOCK.VICE.on is what the checks and the drawing read. */
function viceMode(){ const v=SET?SET.get('vice'):'auto', J=window.TNC_JOBS_UI?.current?.(), job=J&&TNC_JOBS.byId(J.job);
  return v==='auto'&&job&&S.pgm===job.programName+'.H'?'on':v; }        // a job is judged with its part in the vice (jobs.js): the run on screen stops where the verdict does
function checksOf(m,res){
  const look=on=>{ if(window.TNC_STOCK) TNC_STOCK.VICE.on=on; return (m.analyse(res,S.ex)||[]).slice().sort((a,b)=>a.t-b.t||a.seg-b.seg); };
  S.viceAs=viceMode(); const ev=look(S.viceAs!=='off'), hit=S.viceAs==='auto'&&ev.find(e=>/^VICE_/.test(e.code));
  if(!hit) return ev;
  const free=look(false), at=free.findIndex(e=>e.t>hit.t);
  free.splice(at<0?free.length:at,0,Object.assign({},hit,{code:'VICE_AUTO',sev:'info',msg:'NOTE: THE TOOL PATH RUNS THROUGH THE VICE — PART SHOWN ON THE FIXTURE PLATE, NO VICE CHECK'}));
  return free;
}
/* ---- optional block skip (manual 280 476-xx, 11.6, p. 415; settings.js `skip`): ON = the blocks marked "/" are left out ---- */
function skipOn(){ return !!SET?.get('skip'); }

/* ================= three.js scene ================= */
const canvas=$('gl'), gfxEl=$('gfx');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x0b0b0d);   // applyEnv() sets it from the environment
const FOV=40, camera=new THREE.PerspectiveCamera(FOV,1,1,6000); camera.up.set(0,0,1);
const controls=new THREE.OrbitControls(camera,renderer.domElement);
controls.enableDamping=!REDUCED; controls.dampingFactor=.09;
const LK=(+THREE.REVISION>=155)?Math.PI:1;       // r155+: physical light units; x PI keeps the r128 brightness
const hemiL=new THREE.HemisphereLight(0x9fc4ff,0x0a0f18,.6*LK); scene.add(hemiL);
const keyL=new THREE.DirectionalLight(0xffffff,1.35*LK); keyL.position.set(180,-140,260); scene.add(keyL);
const fillL=new THREE.DirectionalLight(0x6fa8ff,.5*LK); fillL.position.set(-200,160,120); scene.add(fillL);

/* ================= plugin bus: optional modules (materials.js, look.js, …) wire in here, never by editing ui.js =================
   A plugin does:  (window.TNC_UI_PLUGINS=window.TNC_UI_PLUGINS||[]).push(ui=>{ ui.on('scene',…) });
   Events: scene {partRoot,stock,gStock,gSkirt,gFloor,rig,callouts} · tool {t,entry,group,cutter,holder} · tick dt,{running,cutting,pos,seg}
           crash ev · resize {w,h} · program {name,machine}.   ui.render=(scene,camera)=>… replaces the default render call. */
const BUS={};
const emit=(ev,...a)=>{ if(ev!=='tick') wake(); (BUS[ev]||[]).forEach(fn=>{ try{ fn(...a); }catch(e){ console.warn('plugin '+ev,e); } }); };
const UIAPI={ THREE, scene, camera, renderer, controls, lights:{key:keyL,fill:fillL},
  on:(ev,fn)=>{ if(!BUS[ev]) BUS[ev]=[]; BUS[ev].push(fn); }, render:null,
  get state(){ if(!ticking) wake(); return S; }, surfaceAt:(x,y)=>surfaceAt(x,y), say:m=>say(m),
  get program(){ return {name:S.pgm, machine:S.machine, text:S.text}; },
  open:(name,text,o)=>openExternal(name,text,o||{}),
  addProgram:(name,text)=>addPgm(name,text),            // a new program under a free name, opened: what New program does (aigen.js Load)
  /* AI "Change current" (aigen.js Load): the named program gets the new text as ONE undo step, Ctrl+Z gives the original back.
     A program that is gone meanwhile is not recreated over anything: the text opens as a new program instead. */
  changeProgram:(name,text)=>{ if(pg()[name]==null) return addPgm(name,text);
    if(S.editing) endEdit(false); if(S.pgm!==name) openPgm(name); if(S.mode!=='edit') setMode('edit');
    edit(text,0,'AI CHANGED '+name+' — CTRL+Z UNDOES IT'); return name; },
  /* bridge v2 (bridge.js): everything goes through the simulator's own controls */
  exec:cmd=>({start:ncStart,stop:stop,step:stepBlock,reset:reset,play:()=>{ reset(); start(); }}[cmd]||(()=>{}))(),   // play (jobs): from the top, in any mode
  modal:id=>id?openModal(id):closeModal(),               // a module's own dialog (jobs/jobs-ui.js): same focus, Esc and inert rules
  lock:(on,reason)=>setLock(on,reason), cameraPreset:v=>camPreset(v), setMachine:id=>setMachine(id),
  tools:{ get:()=>mtools().map(t=>({t:t.t,name:t.name,l:t.l,r:t.r})), set:list=>setTools(list) },
  machines:()=>Object.keys(MACHINES),                    // zones.js: tool limits are kept per machine
  inspect:panel=>inspPanel(panel),
  runState:()=>runState(), get lang(){ return LANG(); },
  get picture(){ return made; },                          // 0 nothing yet, 1 asked for, 2 the first picture is shown, 3 everything is prepared (tests wait for it before they time the run)
  /* the cutting-force zones (zones.js): the 3-axis height field is there to measure the cut on (5-axis profiles keep their
     own material model), and a stall or a snapped tool stops the machine with the plain reason */
  hasHeightField:()=>!!HM,
  halt:(kind,text)=>{ const snap=kind==='snap'; S.running=false; setState(snap?'TOOL BROKEN · FEED HOLD':'SPINDLE STALLED · FEED HOLD');
    showAlarm(snap?'crash':'warn',snap?'TOOL BROKEN':'SPINDLE STALLED',text); beep(snap?'crash':'warn');
    if(snap){ S.shake=REDUCED?0:1; if(FXO&&S.pos) try{ FXO.crash(toWorld(S.pos)); }catch(e){} } } };
window.TNC_UI=UIAPI;
/* restored.js (docs/FEATURE_MAP.md): a program written as a numbered listing into TNC-SIMULATOR/<kind>; the AI result's copy in AI-GEN */
UIAPI.saveListing=(name,kind)=>{ const t=pg()[name]; if(t==null) return false; download(name,new Blob([listing(t)],{type:'text/plain'}),kind); return true; };

let world=null, partRoot=null, toolRoot=null, rig=null, stockH=null;
let gStock=null, gSkirt=null, gFloor=null, gPaths=[], gTool=null, toolCutter=null, toolHolder=null, curToolT=null;
let HM=null, NX=0, NY=0, DX=0, DY=0, ST=null, hmDirty=false, CO=null, gGrid=null;

/* three.js throws a shader program away with the last material that uses it, and the next frame then links the same one again
   (100 ms for a rebuilt scene). Counted as used once more, a program stays: there are only a few dozen different ones. */
const kept=new WeakSet();
function keepPrograms(){ (renderer.info.programs||[]).forEach(p=>{ if(!kept.has(p)){ kept.add(p); p.usedTimes++; } }); }
function disposeTree(o){ if(!o) return; keepPrograms(); o.parent&&o.parent.remove(o);
  o.traverse(c=>{ c.geometry&&c.geometry.dispose();
    const ms=Array.isArray(c.material)?c.material:(c.material?[c.material]:[]); ms.forEach(m=>{ m.map&&m.map.dispose(); m.dispose(); }); }); }

function buildScene(){
  if(CO){ CO.dispose(); CO=null; }
  if(stockH){ try{ stockH.dispose(); }catch(e){} stockH=null; }
  disposeTree(world); rig=null; gTool=null; curToolT=null; gGrid=null;
  world=new THREE.Group(); scene.add(world);
  const m=M(); ST=S.res.stock;
  const w=ST.x1-ST.x0, h=ST.y1-ST.y0;

  if(m.kinematics && m.stock){                       // 5-axis profile: machine rig + its own material model
    rig=m.kinematics.build(THREE); world.add(rig.group);
    partRoot=rig.partMount; toolRoot=rig.toolMount;
    stockH=m.stock.create(THREE,S.res); partRoot.add(stockH.mesh);
  } else {                                           // 3-axis: part fixed, height field
    partRoot=new THREE.Group(); toolRoot=new THREE.Group(); world.add(partRoot); world.add(toolRoot);
    buildHeightField();
    gGrid=makeGrid(); partRoot.add(gGrid);
  }
  /* datum axes at the blank's min corner, top face */
  const L=Math.max(w,h)*0.22, ax=new THREE.Group();
  [[[L,0,0],0xff6b5e],[[0,L,0],0x7ddc7d],[[0,0,L],0x6fa8ff]].forEach(([v,c])=>{
    ax.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(...v)]),
      new THREE.LineBasicMaterial({color:c}))); });
  ax.position.set(ST.x0,ST.y0,ST.z1+.2); partRoot.add(ax);

  /* toolpath, revealed progressively with drawRange */
  const dash=Math.max(w,h)*.02;                        // rapid dashed, feed solid, as the legend says: never by colour alone
  gPaths=[[true,new THREE.LineDashedMaterial({color:0xffb03a,dashSize:dash,gapSize:dash*.6,transparent:true,opacity:.8})],
    [false,new THREE.LineBasicMaterial({color:0x6fdcff,transparent:true,opacity:.8})]].map(([rapid,mat])=>{
    const n=S.segs.length, till=new Uint32Array(n+1);   // how many of its moves are among the first i of the program
    S.segs.forEach((s,i)=>{ till[i+1]=till[i]+((s.kind==='rapid')===rapid?1:0); });
    const pp=new Float32Array(till[n]*6), g=new THREE.BufferGeometry();
    S.segs.forEach((s,i)=>{ if(till[i+1]>till[i]) pp.set([s.a.x,s.a.y,s.a.z,s.b.x,s.b.y,s.b.z],till[i]*6); });
    g.setAttribute('position',new THREE.BufferAttribute(pp,3)); g.setDrawRange(0,0);
    const l=new THREE.LineSegments(g,mat); if(rapid) l.computeLineDistances(); partRoot.add(l); return {g,till}; });

  buildTrace();
  setTool(firstTool());
  if(window.TNC_CALLOUTS){
    try{ CO=TNC_CALLOUTS.create(THREE,scene,camera,renderer); calloutsFor(); CO.setVisible(S.labels); }catch(e){ CO=null; }
  }
  fitView();
  emit('scene',{partRoot,stock:ST,gStock,gSkirt,gFloor,rig,callouts:CO});
}
function firstTool(){ const s=S.segs.find(s=>s.tool); return s?s.tool:0; }
function toolEntry(t){ return mtools().find(x=>x.t===t)||null; }
const curR=()=>{ const e=toolEntry(curToolT); return e?+e.r:0; };

/* ---------- tool: real geometry from tools3d.js when available ---------- */
function setTool(t){
  if(t===curToolT && gTool) return;
  if(gTool){ keepPrograms(); if(window.TNC_TOOLS3D&&TNC_TOOLS3D.dispose) TNC_TOOLS3D.dispose(gTool); disposeTree(gTool); }
  if(window.TNC_TOOLS3D&&TNC_TOOLS3D.setHolder) TNC_TOOLS3D.setHolder(mset().holderType);
  const A=window.TNC_TOOLS3D&&TNC_TOOLS3D.holderStack?TNC_TOOLS3D.holderStack():100;
  curToolT=t; const e0=toolEntry(t), e=e0&&!(e0.l>0)?Object.assign({},e0,{l:A+Math.max(30,e0.r*7)}):e0;   // L=0: holder A + a typical stick-out, drawn only
  if(window.TNC_TOOLS3D&&TNC_TOOLS3D.setHolder) TNC_TOOLS3D.setHolder(mset().holderType);
  if(window.TNC_TOOLS3D){
    try{ const b=TNC_TOOLS3D.build(THREE,e); gTool=b.group; toolCutter=b.cutter; toolHolder=b.holder; }
    catch(err){ gTool=null; }
  }
  if(!gTool){                                        // fallback: plain cutter + collet
    gTool=new THREE.Group(); const r=e?e.r:3, cone=TNC_SIM.isCone(t);
    const mat=new THREE.MeshStandardMaterial({color:0xd8dee8,metalness:.9,roughness:.22});
    toolCutter=new THREE.Group();
    if(cone){ const c=new THREE.Mesh(new THREE.ConeGeometry(r,r,24),new THREE.MeshStandardMaterial({color:0xc9a54a,metalness:.8,roughness:.3}));
      c.rotation.x=-Math.PI/2; c.position.z=r/2; toolCutter.add(c);
      const sh=new THREE.Mesh(new THREE.CylinderGeometry(r*.6,r*.6,30,20),mat); sh.rotation.x=Math.PI/2; sh.position.z=r+15; toolCutter.add(sh); }
    else { const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,Math.max(12,r*3),20),new THREE.MeshStandardMaterial({color:0x2f3742,metalness:.75,roughness:.4}));
      c.rotation.x=Math.PI/2; c.position.z=Math.max(12,r*3)/2; toolCutter.add(c);
      const sh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,30,20),mat); sh.rotation.x=Math.PI/2; sh.position.z=Math.max(12,r*3)+15; toolCutter.add(sh); }
    toolHolder=new THREE.Mesh(new THREE.CylinderGeometry(Math.max(r*1.6,14),Math.max(r*1.6,14)*1.1,40,28),
      new THREE.MeshStandardMaterial({color:0x6b7686,metalness:.7,roughness:.35}));
    toolHolder.rotation.x=Math.PI/2; toolHolder.position.z=(e?e.l:60)+20;
    gTool.add(toolCutter); gTool.add(toolHolder);
  }
  toolRoot.add(gTool);
  if(CO) calloutsFor();
  emit('tool',{t,entry:e,group:gTool,cutter:toolCutter,holder:toolHolder});
}
function calloutsFor(){
  if(!CO) return;
  const e=toolEntry(curToolT), st=ST;
  const alloy='AlMg4.5Mn';
  /* the holder's label points at its nose, so it goes when the holder is out of the picture */
  const nose=()=>{ toolHolder.updateWorldMatrix(true,true); const b=new THREE.Box3().setFromObject(toolHolder); return b.isEmpty()?[0,0,0]:toolHolder.worldToLocal(new THREE.Vector3((b.min.x+b.max.x)/2,(b.min.y+b.max.y)/2,b.min.z)).toArray(); };
  try{
    CO.remove('tool'); CO.remove('holder'); CO.remove('part');
    if(e&&toolCutter) CO.add('tool',toolCutter,`T${e.t} ${e.name} Ø${(e.r*2).toFixed(e.r*2%1?1:0)}`,{anchor:[0,0,Math.min(8,e.l*.1)],offset:[70,-50],color:'#6fdcff'});
    const hk=mset().holderType==='SK40'?'SK40':'ISO 50';
    if(e&&toolHolder) CO.add('holder',toolHolder,/FACEMILL/.test(e.name)?hk+' SHELL-MILL ARBOR':(/PROBE/.test(e.name)?'TS 640 PROBE BODY':(window.TNC_TOOLS3D&&TNC_TOOLS3D.holderLabel?TNC_TOOLS3D.holderLabel():hk+' · ER COLLET CHUCK')),{anchor:nose(),offset:[80,-20],color:'#a596ff'});
    const mesh=stockH?stockH.mesh:gStock;
    if(mesh) CO.add('part',mesh,`${X('BLANK')} ${fmt(st.x1-st.x0)}×${fmt(st.y1-st.y0)}×${fmt(st.z1-st.z0)} ${alloy}`,{anchor:[st.x1,st.y0,st.z1],offset:[40,40],color:'#63e6b0'});
  }catch(err){}
}
/* the blank on screen (canvas px) while it is small there: the labels then keep off it. null: it fills the view, they may lie on it */
function partRect(){
  const w=gfxEl.clientWidth, h=gfxEl.clientHeight, r={x0:1e9,y0:1e9,x1:-1e9,y1:-1e9};
  for(const x of [ST.x0,ST.x1]) for(const y of [ST.y0,ST.y1]) for(const z of [ST.z0,ST.z1]){ const q=toWorld({x,y,z}).project(camera); if(q.z>1||q.z<-1) return null;
    const u=(q.x+1)/2*w, v=(1-q.y)/2*h; r.x0=Math.min(r.x0,u); r.x1=Math.max(r.x1,u); r.y0=Math.min(r.y0,v); r.y1=Math.max(r.y1,v); }
  return r.x1-r.x0<w/2&&r.y1-r.y0<h/2?r:null;
}
const fmt=v=>(Math.round(v*100)/100).toString();

/* ---------- height field: the material model is the engine's TNC_STOCK (the same code the checks use) ---------- */
let GR=null;
function buildHeightField(){
  const st=ST, w=st.x1-st.x0, h=st.y1-st.y0;
  GR=TNC_STOCK.grid(st,S.segs); const g=GR; NX=g.NX; NY=g.NY; DX=g.DX; DY=g.DY;
  HM=TNC_STOCK.field(st,g);
  const pos=new Float32Array(NX*NY*3), col=new Float32Array(NX*NY*3), idx=[];
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){ const k=(j*NX+i)*3; pos[k]=st.x0+i*DX; pos[k+1]=st.y0+j*DY; pos[k+2]=st.z1; }
  for(let j=0;j<NY-1;j++)for(let i=0;i<NX-1;i++){ const a=j*NX+i,b=a+1,c=a+NX,d=c+1; idx.push(a,b,d,a,d,c); }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3)); geo.setAttribute('color',new THREE.BufferAttribute(col,3)); geo.setIndex(idx);
  gStock=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,metalness:.55,roughness:.52,side:THREE.DoubleSide}));
  partRoot.add(gStock);
  gSkirt=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({color:0x6b7686,metalness:.6,roughness:.5,side:THREE.DoubleSide}));
  partRoot.add(gSkirt);
  gFloor=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({color:0x4a535f,metalness:.5,roughness:.6,side:THREE.DoubleSide}));
  gFloor.position.set((st.x0+st.x1)/2,(st.y0+st.y1)/2,st.z0); partRoot.add(gFloor);
  /* vice jaws, when the part is held in them (checksOf decides) */
  const vm=new THREE.MeshStandardMaterial({color:0x3d4a5c,metalness:.35,roughness:.75});
  TNC_STOCK.vice(st).forEach(b=>{ const j=new THREE.Mesh(new THREE.BoxGeometry(b.x1-b.x0,b.y1-b.y0,b.z1-b.z0),vm);
    j.position.set((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2); partRoot.add(j); });
  paintHM();
}
function cutSeg(s,u0,u1){
  if(s.kind!=='feed'||!s.spindle||s.probe) return;    // no removal with the spindle stopped (a crash, shown as such) or while probing
  const len=s.len*(u1-u0); if(len<=0) return;
  const step=Math.max(0.3,Math.min(s.toolR*0.45,2)), n=Math.max(1,Math.ceil(len/step));
  for(let i=0;i<=n;i++){ const u=u0+(u1-u0)*(i/n);          // eps 0: the view removes every sliver; a tilted tool cuts along its axis
    if(TNC_STOCK.stamp(HM,ST,GR,s,{x:s.a.x+(s.b.x-s.a.x)*u, y:s.a.y+(s.b.y-s.a.y)*u, z:s.a.z+(s.b.z-s.a.z)*u},TNC_STOCK.axis(s,u),0)) hmDirty=true; }
}
/* the surface normals straight from the heights: what computeVertexNormals() gives for this grid (the two triangles of every
   cell, weighed by their area), without walking the index */
function hmNormals(){
  const geo=gStock.geometry; if(!geo.attributes.normal) geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(NX*NY*3),3));
  const nA=geo.attributes.normal, n=nA.array, H=HM, W=NX, I=NX-1, J=NY-1, c=DX*DY;
  for(let j=0;j<=J;j++) for(let i=0;i<=I;i++){ const k=j*W+i; let x,y,z;
    if(i>0&&i<I&&j>0&&j<J){ const w=H[k-1], e=H[k+1], s=H[k-W], o=H[k+W], sw=H[k-W-1], ne=H[k+W+1];
      x=2*(w-e)+o-ne+sw-s; y=2*(s-o)+e-ne+sw-w; z=6; }
    else { const h=H[k]; x=y=z=0;
      if(i<I&&j<J){ x+=h-H[k+1]+H[k+W]-H[k+W+1]; y+=H[k+1]-H[k+W+1]+h-H[k+W]; z+=2; }
      if(i>0&&j<J){ x+=H[k-1]-h; y+=h-H[k+W]; z++; }
      if(i<I&&j>0){ x+=h-H[k+1]; y+=H[k-W]-h; z++; }
      if(i>0&&j>0){ x+=H[k-W-1]-H[k-W]+H[k-1]-h; y+=H[k-W]-h+H[k-W-1]-H[k-1]; z+=2; } }
    x*=DY; y*=DX; z*=c; const l=1/Math.sqrt(x*x+y*y+z*z), m=k*3; n[m]=x*l; n[m+1]=y*l; n[m+2]=z*l; }
  nA.needsUpdate=true;
}
/* the four side walls, from the surface's edge down to the blank's bottom: flat, so each wall has one normal (turned round where
   the edge lies below the bottom) */
function paintSkirt(){
  const st=ST, geo=gSkirt.geometry;
  if(!geo.attributes.position) for(const k of ['position','normal']) geo.setAttribute(k,new THREE.BufferAttribute(new Float32Array((NX+NY-2)*36),3));
  const pA=geo.attributes.position, nA=geo.attributes.normal, q=pA.array, n=nA.array, z0=st.z0; let o=0;
  const tri=(x1,y1,a,x2,y2,b,x3,y3,c,nx,ny,s)=>{ q[o]=x1; q[o+1]=y1; q[o+2]=a; q[o+3]=x2; q[o+4]=y2; q[o+5]=b; q[o+6]=x3; q[o+7]=y3; q[o+8]=c;
    for(let k=0;k<9;k+=3){ n[o+k]=nx*s; n[o+k+1]=ny*s; n[o+k+2]=0; } o+=9; };
  const push=(x1,y1,z1,x2,y2,z2,nx,ny)=>{ tri(x1,y1,z1,x2,y2,z2,x2,y2,z0,nx,ny,Math.sign(z2-z0)); tri(x1,y1,z1,x2,y2,z0,x1,y1,z0,nx,ny,Math.sign(z1-z0)); };
  for(let i=0;i<NX-1;i++){ push(st.x0+i*DX,st.y0,HM[i],st.x0+(i+1)*DX,st.y0,HM[i+1],0,1);
    push(st.x0+(i+1)*DX,st.y1,HM[(NY-1)*NX+i+1],st.x0+i*DX,st.y1,HM[(NY-1)*NX+i],0,-1); }
  for(let j=0;j<NY-1;j++){ push(st.x1,st.y0+j*DY,HM[j*NX+NX-1],st.x1,st.y0+(j+1)*DY,HM[(j+1)*NX+NX-1],-1,0);
    push(st.x0,st.y0+(j+1)*DY,HM[(j+1)*NX],st.x0,st.y0+j*DY,HM[j*NX],1,0); }
  pA.needsUpdate=true; nA.needsUpdate=true;
}
function paintHM(){
  if(!gStock) return;
  const p=gStock.geometry.attributes.position, c=gStock.geometry.attributes.color, st=ST, span=Math.max(1e-6,st.z1-st.z0);
  for(let k=0;k<NX*NY;k++){ const z=HM[k]; p.array[k*3+2]=z; const cut=(st.z1-z)/span;
    if(cut<1e-4){ c.array[k*3]=.42; c.array[k*3+1]=.46; c.array[k*3+2]=.52; }
    else { c.array[k*3]=.20+cut*.10; c.array[k*3+1]=.55+cut*.20; c.array[k*3+2]=.72+cut*.22; } }
  p.needsUpdate=true; c.needsUpdate=true; hmNormals(); paintSkirt();
  hmDirty=false;
}
function surfaceAt(x,y){
  if(!HM||!ST) return ST?ST.z1:0;
  if(x<ST.x0||x>ST.x1||y<ST.y0||y>ST.y1) return ST.z0-0.5;
  return HM[Math.round((y-ST.y0)/DY)*NX+Math.round((x-ST.x0)/DX)];
}
function removedNow(){
  if(stockH&&stockH.removedVolume) try{ return stockH.removedVolume(); }catch(e){}
  if(!HM) return 0; let v=0; for(let k=0;k<NX*NY;k++) v+=ST.z1-HM[k]; return v*DX*DY;
}

/* ---------- live trace: the cursor block's path with a beaming comet ---------- */
let gTrace=null, gComet=null, trace=null;
const glowTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  const g=x.createRadialGradient(32,32,0,32,32,32); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.25,'rgba(200,245,255,.9)');
  g.addColorStop(.6,'rgba(111,220,255,.25)'); g.addColorStop(1,'rgba(111,220,255,0)'); x.fillStyle=g; x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c); })();
function buildTrace(){
  gTrace=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthTest:false}));
  gTrace.renderOrder=5; partRoot.add(gTrace);
  const N=14, g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3));
  g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(N*3),3));
  gComet=new THREE.Points(g,new THREE.PointsMaterial({size:14,sizeAttenuation:false,map:glowTex,vertexColors:true,
    transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending}));
  gComet.renderOrder=6; gComet.frustumCulled=false; partRoot.add(gComet);
  gTrace.visible=gComet.visible=false;
}
function traceFor(bi){
  trace=null; if(!gTrace) return;
  /* only one occurrence of the block (a block inside CALL LBL … REP runs many times): the next one after the machine */
  let segs=[], all=[]; S.segs.forEach((s,i)=>{ if(s.block===bi) all.push(i); });
  if(all.length){ let st=all.findIndex(i=>S.segs[i].t0>=S.t-1e-6); if(st<0) st=0; let i=all[st];
    while(i<S.segs.length&&S.segs[i].block===bi){ segs.push(S.segs[i]); i++; } }
  if(!segs.some(s=>s.len>0)){ gTrace.visible=gComet.visible=false; return; }      // nothing travels: no move, or only A and B turn
  const p=new Float32Array(segs.length*6); let L=0; const cum=[0];
  segs.forEach((s,i)=>{ p.set([s.a.x,s.a.y,s.a.z,s.b.x,s.b.y,s.b.z],i*6); L+=s.len; cum.push(L); });
  gTrace.geometry.setAttribute('position',new THREE.BufferAttribute(p,3)); gTrace.geometry.computeBoundingSphere();
  trace={segs,cum,L,u:0,loops:0,period:clamp(L/60,0.9,3.2)};
  gTrace.visible=gComet.visible=true;
}
function tracePoint(d){
  const tr=trace; d=((d%tr.L)+tr.L)%tr.L;
  let i=0; while(i<tr.segs.length-1&&tr.cum[i+1]<d) i++;
  const s=tr.segs[i], u=(d-tr.cum[i])/Math.max(1e-9,s.len);
  return [s.a.x+(s.b.x-s.a.x)*u, s.a.y+(s.b.y-s.a.y)*u, s.a.z+(s.b.z-s.a.z)*u];
}
function traceTick(dt){
  if(!trace||!gComet) return;
  const show=!S.running && !REDUCED && !S.lesson?.hideTrace && trace.loops<2;       // two passes, then it stands still
  gTrace.visible=!S.running; gComet.visible=show; if(!show){ gTrace.material.opacity=.35; return; }
  trace.u+=dt/trace.period; if(trace.u>=1){ trace.u-=1; trace.loops++; }
  const head=trace.u*trace.L, pos=gComet.geometry.attributes.position, col=gComet.geometry.attributes.color, N=pos.count;
  const tail=Math.min(trace.L*0.35, 22);
  for(let k=0;k<N;k++){ const d=Math.max(0,head-tail*(k/(N-1))); const q=tracePoint(d);
    pos.array[k*3]=q[0]; pos.array[k*3+1]=q[1]; pos.array[k*3+2]=q[2];
    const f=Math.pow(1-k/(N-1),1.6); col.array[k*3]=f; col.array[k*3+1]=f; col.array[k*3+2]=f; }
  pos.needsUpdate=col.needsUpdate=true;
  gTrace.material.opacity=.55+.4*Math.sin(performance.now()/260)**2;
}

/* ---------- views ---------- */
function fitView(){ setView(S.view); }
function setView(v){ wake(); S.cam=null; S.view=v; fitCamera(); viewLabel(); writePrefs(); }
/* the view by its keys: only while the view itself has the focus (TAB to it), never after a click on it (keepsKey), so the control's own
   keys stay whole. Arrows turn and tilt, + - and PAGE UP / DOWN zoom, SHIFT + arrows move the picture, HOME fits it again. */
const CAMKEY={ArrowLeft:['turn',-1,0],ArrowRight:['turn',1,0],ArrowUp:['turn',0,-1],ArrowDown:['turn',0,1],'+':['in'],'=':['in'],PageUp:['in'],'-':['out'],_:['out'],PageDown:['out'],Home:['fit']};
function camMove(what,x=0,y=0){ wake();
  if(what==='fit'){ fitView(); announce(T('cam.fit')); return; }
  const d=camera.position.clone().sub(controls.target), up=camera.up;
  if(what==='pan'){ const s=d.length()*.08, right=new THREE.Vector3().setFromMatrixColumn(camera.matrix,0), top=new THREE.Vector3().setFromMatrixColumn(camera.matrix,1);
    right.multiplyScalar(x*s).add(top.multiplyScalar(-y*s)); camera.position.add(right); controls.target.add(right); }
  else { if(what==='turn'){ if(x) d.applyAxisAngle(up,x*Math.PI/12);
      if(y){ const at=d.angleTo(up), to=clamp(at+y*Math.PI/18,.02,Math.PI-.02); d.applyAxisAngle(new THREE.Vector3().setFromMatrixColumn(camera.matrix,0).normalize(),to-at); } }
    else d.multiplyScalar(clamp(d.length()*(what==='in'?.8:1.25),2,20000)/d.length());
    camera.position.copy(controls.target).add(d); }
  controls.update(); viewFitted=false; announce(T('cam.'+what)); }
canvas.addEventListener('keydown',e=>{ const k=capKey(e), c=CAMKEY[k]; if(!c||e.ctrlKey||e.metaKey||e.altKey||!keepsKey(canvas,k)) return;
  e.preventDefault(); if(e.shiftKey&&c[0]==='turn') camMove('pan',c[1],c[2]); else camMove(...c); });
$('b-zin').onclick=()=>camMove('in'); $('b-zout').onclick=()=>camMove('out');
/* camera presets (bridge tnc:camera): orbit = the 3-D view, plan = from above, part = the blank alone from the far corner,
   tool = close on the cutter, pov = from the spindle down the tool. tool and pov follow the tool while the run moves it. */
const CAMS=['orbit','pov','tool','part','plan'];
let camAt=null;
function toolWorld(){ const p=S.pos||{x:0,y:0,z:0}; return toWorld(p); }
function camPreset(v){
  if(!CAMS.includes(v)||!ST) return false; wake();
  if(v==='orbit'){ setView('3D'); return true; }
  if(v==='plan'){ setView('TOP'); return true; }
  lens(FOV);
  const st=ST, span=Math.max(st.x1-st.x0,st.y1-st.y0,40);
  if(v==='part'){ S.cam='part'; const c=new THREE.Vector3((st.x0+st.x1)/2,(st.y0+st.y1)/2,st.z1);
    camera.position.copy(c).add(new THREE.Vector3(-.8,-1,.75).normalize().multiplyScalar(span*1.7)); controls.target.copy(c); }
  else { renderDro(0); const t=toolWorld(), e=toolEntry(curToolT), r=e?e.r:3, L=e&&e.l>0?e.l:80; S.cam=v; camAt=t.clone();
    if(v==='tool'){ const d=Math.max(45,r*14); camera.position.copy(t).add(new THREE.Vector3(.9,-1,.55).normalize().multiplyScalar(d)); controls.target.copy(t).add(new THREE.Vector3(0,0,r)); }
    else { camera.position.copy(t).add(new THREE.Vector3(r*2.5+14,-(r*2.5+14),L*.9+20)); controls.target.copy(t); } }
  camera.lookAt(controls.target); viewFitted=false; viewLabel(); return true;
}
function camFollow(){ if(S.cam!=='tool'&&S.cam!=='pov') return; const t=toolWorld(); if(!camAt){ camAt=t.clone(); return; }
  const d=t.clone().sub(camAt); if(d.lengthSq()<1e-12) return; camera.position.add(d); controls.target.add(d); camAt.copy(t); }
/* the blank's corners and the tool's (holder included) bounding box, world coordinates. h: only the tool's lowest h mm, body by
   body (a slim cutter under a wide holder is slim) */
const boxCorners=b=>[0,1,2,3,4,5,6,7].map(i=>new THREE.Vector3(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z));
function framePoints(h){
  const hid=toolHolder&&holderAs()==='hide'?toolHolder:null, up=hid&&hid.parent; if(hid) up.remove(hid);      // a holder that is not drawn takes no room
  try{ return framePts(h); } finally { if(hid) up.add(hid); } }
function framePts(h){
  const st=ST, blank=boxCorners(new THREE.Box3(new THREE.Vector3(st.x0,st.y0,st.z0),new THREE.Vector3(st.x1,st.y1,st.z1)));
  const all=new THREE.Box3(); if(toolRoot){ toolRoot.updateMatrixWorld(true); all.setFromObject(toolRoot); }
  let tool=all.isEmpty()?[]:[all];
  if(h!=null&&tool.length){ const top=all.min.z+h; tool=[];
    toolRoot.traverse(o=>{ if(!o.isMesh) return; const b=new THREE.Box3().setFromObject(o); if(!b.isEmpty()&&b.min.z<top){ b.max.z=Math.min(b.max.z,top); tool.push(b); } }); }
  return {blank, tool:tool.flatMap(boxCorners), reach:tool.flatMap(b=>pathReach(b).flatMap(boxCorners)), high:all.isEmpty()?0:all.max.z-all.min.z};
}
/* the tool (holder included) carried to the four outermost points of the cutting moves, so the fitted view keeps the tool
   in sight for the whole run, also where it feeds beyond the blank (a contour around a 2 m part, an approach from outside).
   Feed moves only, their height held to the blank's: rapids to a change position or a high clearance do not shrink the part. */
function pathReach(tool){
  const st=ST, segs=S.segs||[], ext={x0:null,x1:null,y0:null,y1:null};
  for(const s of segs){ if(s.kind==='rapid') continue;
    for(const p of [s.a,s.b]){ if(!p||!isFinite(p.x)||!isFinite(p.y)) continue;
      if(!ext.x0||p.x<ext.x0.x) ext.x0=p; if(!ext.x1||p.x>ext.x1.x) ext.x1=p;
      if(!ext.y0||p.y<ext.y0.y) ext.y0=p; if(!ext.y1||p.y>ext.y1.y) ext.y1=p; } }
  const at=S.pos||{x:0,y:0,z:0}, out=[];
  for(const p of [ext.x0,ext.x1,ext.y0,ext.y1]){ if(!p) continue;
    const z=clamp(isFinite(p.z)?p.z:st.z1,st.z0,st.z1), d=toWorld({x:p.x,y:p.y,z}).sub(toWorld(at));
    out.push(tool.clone().translate(d)); }
  return out;
}
/* the part of the 3-D view not covered by its text overlays (top lines, coordinate box), in px from the canvas edges */
function freeInsets(){ const g=gfxEl.getBoundingClientRect(), m=8;
  const r=id=>{ const e=$(id); if(!e||!e.offsetParent||!e.textContent) return null; const b=e.getBoundingClientRect(); return {l:b.left-g.left,r:g.right-b.right,t:b.top-g.top,b:g.bottom-b.bottom,w:b.width,h:b.height}; };
  const L=r('ovl-l'), Rt=r('ovl-r'), D=r('dro');
  const top=Math.max(L?L.t+L.h:0,Rt?Rt.t+Rt.h:0), bot=D?D.b+D.h:0;
  // two ways round the text: bands above and below it (narrow views), or margins left and right of it (wide, short views)
  return {w:g.width,h:g.height,cands:[{top:top+m,bot:bot+m,left:m,right:m},
    {top:m,bot:m,left:Math.max(L?L.l+L.w:0,D?D.l+D.w:0)+m,right:(Rt?Rt.r+Rt.w:0)+m}]}; }
/* default / reset view: the view's direction, then the closest camera (and a sideways shift of the pivot) that keeps the
   whole blank and the tool inside the part of the canvas the text overlays leave free, whatever its aspect ratio.
   A tool much bigger than the part (315 mm in an ISO 50 holder over a 28 mm blank) would leave the part a dot: the camera backs off
   at most FIT_BACK times as far as the blank and the cutter's tip need, and as much of the tool as that allows is in the view;
   the rest of it, the holder first, runs out at the top. From above that camera would stand beside the tool or inside its holder:
   there it goes far above the tool and looks through a longer lens (fov), which is also closer to the control's flat plan view. */
const FIT_BACK=2.5;
let viewFitted=false;
function lens(fov){ if(camera.fov===fov) return; camera.fov=fov; camera.updateProjectionMatrix(); if(FXO) try{ FXO.resize(gfxEl.clientHeight,fov,renderer.getPixelRatio()); }catch{} }
function fitCamera(fov){
  if(!ST) return;
  lens(fov||FOV);
  const st=ST, cx=(st.x0+st.x1)/2, cy=(st.y0+st.y1)/2, cz=(st.z0+st.z1)/2;
  const D0={'3D':[.95,-1.05,.85],'TOP':[0,-0.0005,1],'FRONT':[0,-1,.026],'SIDE':[1,0,.026]}[S.view]||[1,-1,1];
  const dir=new THREE.Vector3(...D0).normalize(), c=new THREE.Vector3(cx,cy,cz);
  renderDro(0);                                         // puts the tool where the run stands (now=0: no DRO repaint)
  camera.position.copy(c).add(dir); camera.lookAt(c); camera.updateMatrixWorld();
  const e=camera.matrixWorld.elements, rt=new THREE.Vector3(e[0],e[1],e[2]), up=new THREE.Vector3(e[4],e[5],e[6]);
  const f=freeInsets(), tv=Math.tan(camera.fov*Math.PI/360), th=tv*(f.w/Math.max(1,f.h));
  let pts=[];
  // shift s along an axis fits at distance D when max(p-(D-z)·t·hi) <= min(p-(D-z)·t·lo); wider as D grows -> bisect
  const span=(D,k,t,lo,hi)=>{ let a=-Infinity,b=Infinity; for(const p of pts){ const r=(D-p[2])*t; a=Math.max(a,p[k]-r*hi); b=Math.min(b,p[k]-r*lo); } return [a,b]; };
  const ok=([a,b])=>a<=b, d0=Math.max(st.x1-st.x0,st.y1-st.y0,40);
  const fit=P=>{ let best=null; pts=P.map(p=>{ const q=p.clone().sub(c); return [q.dot(rt),q.dot(up),q.dot(dir)]; });
    for(const q of f.cands){
      const xl=-1+2*q.left/f.w, xr=1-2*q.right/f.w, yt=1-2*q.top/f.h, yb=-1+2*q.bot/f.h;
      if(!(xr-xl>0.4&&yt-yb>0.4)) continue;             // not laid out yet, or no room this way
      const fits=D=>pts.every(p=>D-p[2]>camera.near*2)&&ok(span(D,0,th,xl,xr))&&ok(span(D,1,tv,yb,yt));
      let lo=0, hi=d0; for(let i=0;i<40&&!fits(hi);i++) hi*=2; for(let i=0;i<40;i++){ const m=(lo+hi)/2; if(fits(m)) hi=m; else lo=m; }
      if(!best||hi<best.D) best={D:hi,q,xl,xr,yt,yb,pts};
    }
    return best; };
  const part=(h,here)=>{ const p=framePoints(h); return p.blank.concat(p.reach,here||!p.reach.length?p.tool:[]); };   // here: the tool where it stands now, too
  let best=fit(part(null,true));
  if(best){ const tip=Math.max(10,(curR()||3)*4), far=fit(part(tip)).D*FIT_BACK;
    if(best.D>far){ const above=framePoints().high*6; if(S.view==='TOP'&&!fov&&far<above) return fitCamera(Math.atan(tv*far/above)*360/Math.PI);
      const here=fit(part(tip,true)).D<=far;   // the tool parked far off the part: the part, not the tool
      let lo=tip, hi=framePoints().high; for(let i=0;i<14;i++){ const m=(lo+hi)/2; if(fit(part(m,here)).D<=far) lo=m; else hi=m; }
      best=fit(part(lo,here)); }
    pts=best.pts; }                                     // the ones of the chosen fit, for the shift below
  const mid=([a,b])=>isFinite(a)&&isFinite(b)?(a+b)/2:0;
  const D=best?best.D:d0*2.5;                           // canvas not laid out yet: a safe distance; resize() refits
  const tgt=best?c.clone().addScaledVector(rt,mid(span(D,0,th,best.xl,best.xr))).addScaledVector(up,mid(span(D,1,tv,best.yb,best.yt))):c;
  camera.position.copy(tgt).addScaledVector(dir,D); controls.target.copy(tgt); camera.lookAt(tgt);
  sceneR=pts.reduce((m,p)=>Math.max(m,Math.hypot(p[0],p[1],p[2])),0)+c.distanceTo(tgt); fitClip();
  S.labelPad={top:f.cands[0].top-8,bot:f.cands[0].bot-8}; if(CO) try{ CO.setPad(S.labelPad.top,S.labelPad.bot); }catch{}
  viewFitted=true;
}
controls.addEventListener('start',()=>{ viewFitted=false; });   // the operator moved the view: a resize keeps it
/* far clipping plane from the scene, not a fixed 6 m: a 2 m blank seen from a phone's distance, or zoomed out, stayed cut
   off at 6000 mm (blank and tool gone past the plane). The radius around the view's pivot that holds the blank, the tool
   and its path; the far plane reaches past it from wherever the camera is. Runs every frame (orbit, zoom, presets). */
var sceneR=0;                                            // var: fitCamera may run before this line has run
function fitClip(){ if(!(sceneR>0)) return;
  const need=camera.position.distanceTo(controls.target)+sceneR*1.5+200;
  if(need>camera.far||need<camera.far*0.5&&camera.far>6000){ camera.far=Math.max(6000,need*1.25); camera.updateProjectionMatrix(); } }
/* test hook (read-only): where the blank, the tool and the visible 3-D view are, in client px */
UIAPI.framing=()=>{ const g=gfxEl.getBoundingClientRect(), fp=framePoints(), dock=isPhone()?$('dock').getBoundingClientRect().top:innerHeight;
  const rect=P=>{ if(!P.length) return null; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    P.forEach(p=>{ const v=p.clone().project(camera), x=g.left+(v.x+1)/2*g.width, y=g.top+(1-v.y)/2*g.height;
      x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }); return {x0,y0,x1,y1}; };
  return {view:{x0:Math.max(0,g.left),y0:Math.max(0,g.top),x1:Math.min(innerWidth,g.right),y1:Math.min(dock,g.bottom)},
    blank:rect(fp.blank),tool:rect(fp.tool),fitted:viewFitted}; };
function viewLabel(){ $('gfx-rt').textContent=S.cam?T('cam.'+S.cam):(S.view==='3D'?T('gfx.3d'):T('gfx.plan')+' '+S.view); }

/* ================= effects (fx.js) ================= */
let FXO=null;
if(window.TNC_FX){
  try{ FXO=TNC_FX.create(THREE,scene,{}); FXO.surfaceAt=(x,y)=>surfaceAt(x,y); }catch(e){ FXO=null; }
}
/* chips, sparks, coolant and smoke never hide the cut: a view under 600 px wide draws a small part of them */
UIAPI.density=()=>gfxEl.clientWidth<600?.08:1;
function fxApply(){ if(FXO) FXO.set({density:UIAPI.density(),chips:S.fx,sparks:S.fx,coolant:S.fxCool,smoke:S.fxFire,fire:S.fxFire}); }
function toWorld(p){ const v=new THREE.Vector3(p.x,p.y,p.z); if(partRoot&&rig) partRoot.localToWorld(v); return v; }

/* ================= sound ================= */
let AC=null;
function beep(kind){
  if(!S.sound) return;
  try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    const o=AC.createOscillator(), g=AC.createGain(), t=AC.currentTime; o.connect(g); g.connect(AC.destination);
    if(kind==='crash'){ o.type='square'; [880,660,880,660].forEach((f,i)=>{ o.frequency.setValueAtTime(f,t+i*.17); });
      g.gain.setValueAtTime(.07,t); g.gain.exponentialRampToValueAtTime(.0001,t+.75); o.start(t); o.stop(t+.76); }
    else { o.type='sine'; o.frequency.setValueAtTime(kind==='warn'?990:1320,t);
      g.gain.setValueAtTime(.045,t); g.gain.exponentialRampToValueAtTime(.0001,t+.2); o.start(t); o.stop(t+.21); }
  }catch(e){}
}

/* ================= transport ================= */
const scrub=$('scrub');
function segAt(t){ let lo=0,hi=S.segs.length-1,r=-1;
  while(lo<=hi){ const m=(lo+hi)>>1; if(S.segs[m].t1<t) lo=m+1; else { r=m; hi=m-1; } }
  return r<0?S.segs.length-1:r; }
function applyCuts(toT){
  if(stockH){ try{ stockH.cutTo(S.ex,toT); }catch(e){} S.stampT=toT; return; }
  if(toT<=S.stampT) return;
  for(const s of S.segs){ if(s.t1<=S.stampT||s.t0>=toT) continue;
    cutSeg(s,Math.max(0,(S.stampT-s.t0)/(s.t1-s.t0)),Math.min(1,(toT-s.t0)/(s.t1-s.t0))); }
  S.stampT=toT;
}
function rewind(toT){
  if(stockH){ try{ stockH.reset(); }catch(e){} S.stampT=0; applyCuts(toT); return; }
  HM.fill(ST.z1); S.stampT=0; hmDirty=true; applyCuts(toT);
}
/* the machine at t has this finding behind it. One that lies exactly on t counts when its move ended there, not when the
   next move only begins there: that one belongs to the next block. */
const passed=(e,t)=>t>0&&(e.t<t-1e-9||(e.t<=t+1e-9&&!(e.seg>segAt(t))));
/* fire=true: a playing machine — a crash stops it where it happens, with its block highlighted; returns that crash */
function seek(t, fire){ wake();
  t=clamp(t,0,S.total); let hit=null;
  if(fire){
    while(!hit&&S.evIdx<S.events.length&&passed(S.events[S.evIdx],t)){ const ev=S.events[S.evIdx++]; raise(ev); if(ev.sev==='crash') hit=ev; }
    if(hit) t=hit.t;
  } else { const i=S.events.findIndex(e=>!passed(e,t)); S.evIdx=i<0?S.events.length:i; }
  if(t<S.stampT-1e-9) rewind(t); else applyCuts(t);
  S.t=t; scrub.value=S.total>0?Math.round(t/S.total*1000):0; scrubText();
  if(hit){ S.running=false; S.stepTo=null; syncExec(hit.seg); setState('CRASH · FEED HOLD'); }
  return hit;
}
/* the highlight on the block the machine is in. While it runs only a new block moves it (you may read elsewhere in the listing
   meanwhile); i = that move, now: the run stopped there or was put there. */
function syncExec(i){
  if(!S.segs.length) return;
  const sg=S.segs[i==null?segAt(S.t):i], b=sg.block; if(S.at!==sg.seq){ const p=segFromSeq(sg.seq)-1; S.since=p<0?-1:S.segs[p].seq; } S.k=S.at=sg.seq;
  if(b!==S.execB||i!=null){ S.execB=b; if(!S.editing) S.cursor=b; markRows(); flowHighlight(); }
}
/* the run position moved by hand (slider, arrow keys): the highlight goes with it, except in PRG EDIT, where it is the edit position */
function scrubTo(t){ S.running=false; S.stepTo=null; seek(t,false); if(S.mode==='edit') return;
  if(S.t>0) syncExec(segAt(S.t)); else selectStep(0); placed(); }
function placed(){ hideAlarm('crash'); setState(S.t>0?'FEED HOLD':'READY'); }
/* ---- single block by NC block, in execution order (res.exec from the interpreter; moves carry seq) ----
   The highlighted block is the one that runs next. The machine stands where it is just before it.
   S.k = the step that runs next, or the one a run is in; S.at = the last step that has taken effect; S.since = the step before
   the part just done (one block, or the blocks since the last move while it runs): what changed after it is new. */
const EX=()=>(S.res&&S.res.exec)||[];
/* every move carries the step it belongs to (seq), in rising order: the engine's promise, and what this search needs */
function segFromSeq(k){ let lo=0,hi=S.segs.length; while(lo<hi){ const m=(lo+hi)>>1; if(S.segs[m].seq<k) lo=m+1; else hi=m; } return lo; }
function startT(k){ const i=segFromSeq(k); return i<S.segs.length?S.segs[i].t0:S.total; }
function highlightStep(k){                               // step k is the next to run: its block highlighted (past the end: the last line)
  const E=EX(); S.k=k; S.at=k-1; S.since=k-2; S.cursor=k<E.length?E[k]:Math.max(0,S.res.blocks.length-1); S.execB=S.cursor; markRows(true); flowHighlight(); traceFor(S.cursor); }
function selectStep(k){                                  // machine to just before step k, highlight its block
  const E=EX(); if(!E.length) return; k=clamp(k,0,E.length); S.running=false; seek(startT(k),false); highlightStep(k);
}
function stepFor(block){                                 // the next time this block runs (after the current step), else its first time
  const E=EX(), k=E.indexOf(block,S.k||0); return k<0?E.indexOf(block):k;
}
/* RESET, from any state: time 0, the whole blank, the tool and the display at the start, nothing pending, block 0 */
function reset(){ S.running=false; S.stepTo=null; S.handAt=null; S.shake=0; hideAlarm(); if(FXO) FXO.clear(); if(S.viceAs!==viceMode()) compile(); selectStep(0); setState('READY'); }
/* interlock (bridge tnc:lock, the Play edition): while locked NC START is refused and the reason is shown. Not part of the interpreter. */
function setLock(on,reason){ S.lock=on?{reason:String(reason||'').slice(0,160)}:null; if(S.lock&&S.running) stop();
  const el=$('sb-lock'), txt=S.lock?T('lock.title')+' · '+(S.lock.reason||T('lock.default')):'';
  if(el){ el.hidden=!S.lock; el.textContent=txt; } $('b-start').setAttribute('aria-disabled',S.lock?'true':'false');
  if(!S.lock) hideAlarm('warn'); return !!S.lock; }
/* Settings, tool change by hand: the change is done on Play's walk (hand.js). Not in TEST RUN (no spindle moves
   there) and not in the Play edition (its workshop is the hand change). S.inSpindle: the tool that is physically in. */
function handNeeded(){ return !!SET&&SET.get('hand')&&S.mode!=='test'&&!!window.TNC_HAND&&((SET&&SET.edition)||'core')!=='play'; }
function toolChanges(){ if(S._tcFor===S.segs) return S._tc; const out=[], E=EX(), B=S.res.blocks; let prev=0;    // k: the step of its TOOL CALL
  for(const sg of S.segs){ if(sg.tool&&sg.tool!==prev){ let k=sg.seq; while(k>0&&B[E[k]].kind!=='TOOLCALL') k--; out.push({t:sg.t0,tool:sg.tool,k}); prev=sg.tool; } }
  S._tcFor=S.segs; S._tc=out; return out; }
function handGate(from,to){ if(!handNeeded()) return null;
  for(const c of toolChanges()){ if(c.t<from-1e-9) continue; if(c.t>to+1e-9||S.stepTo&&c.k>S.stepTo.k) break; if(c.tool!==S.inSpindle) return c; }
  return null; }
function handHold(c){ S.running=false; S.handAt=c; setState(T('hand.state'));
  TNC_HAND.open({tool:c.tool,from:S.inSpindle,machine:S.machine,label:M().label,tools:mtools()},()=>{
    S.inSpindle=c.tool; S.handAt=null; say(T('hand.done')); hideAlarm();
    if(locked()) return; S.running=true; setState(S.stepTo?'SINGLE BLOCK':(S.mode==='single'?'SINGLE BLOCK':'RUNNING')); if(S.speed===0) runMax(); }); }
function locked(){ if(!S.lock) return false; showAlarm('warn',T('lock.title'),S.lock.reason||T('lock.default'),6000); beep('warn'); return true; }
function start(){
  if(locked()) return;
  if(S.viceAs!==viceMode()) compile();                   // the job that held the part in the vice was left
  if(!S.segs.length){ say('NO MOVES TO RUN'); return; }
  if(S.handAt&&handNeeded()){ handHold(S.handAt); return; }   // the tool change by hand is not done yet
  S.stepTo=null;
  if(S.t>=S.total-1e-6){ seek(0,false); if(FXO) FXO.clear(); }
  hideAlarm('crash'); S.running=true; setState(S.mode==='single'?'SINGLE BLOCK':'RUNNING');
  if(S.speed===0) runMax();
}
function stop(){ if(S.running){ S.running=false; setState('FEED HOLD'); } }
/* NC START does what the operating mode says: SINGLE-BLOCK = the next block, TEST / FULL-RUN = run, PROGRAM = nothing */
function ncStart(){ if(S.mode==='single') stepBlock(); else if(S.mode==='edit') say('PROGRAM MODE — NC START WORKS IN 2 TEST, 3 SINGLE-BLOCK, 4 FULL-RUN'); else start(); }
function runMax(){ const st=S.stepTo, end=st?st.t:S.total, tc=handGate(S.t,end); if(seek(tc?tc.t:end,true)) return; if(tc) handHold(tc); else if(st) stepDone(st.k); else programEnd('PROGRAM END'); }
function programEnd(msg){ S.running=false; syncExec(segAt(S.t)); S.stepTo=null; S.k=EX().length; S.at=S.k-1; setState(msg); }
function stepBlock(){                                   // NC START in SINGLE-BLOCK: exactly the highlighted block, then the next one is highlighted
  if(locked()) return;
  const E=EX(); if(!E.length) return;
  let k=S.k||0;
  if(TIER.paid()&&k<E.length&&E[k]!==S.cursor){ const k2=stepFor(S.cursor); if(k2>=0){ k=k2; selectStep(k); } }   // another block was picked: from just before it. Free: no jump to a block
  if(k>=E.length){ setState('PROGRAM END'); return; }
  hideAlarm('crash');                                    // stopped by a crash in this block: NC START runs the rest of it
  if(!TIER.paid()||handGate(S.t,startT(k+1))){           // free: the block runs at real time (tick); a tool change by hand is in it
    if(S.handAt&&handNeeded()){ handHold(S.handAt); return; }
    stepRun(k); if(S.speed===0) runMax(); return; }
  S.running=false; if(!seek(startT(k+1),true)) stepDone(k);   // runs step k (a crash stops it where it happens)
}
function stepRun(k){ S.stepTo={t:startT(k+1),k}; S.at=k; S.since=k-1; S.running=true; setState('SINGLE BLOCK'); }   // to the end of step k at the running speed
function stepDone(k){ S.stepTo=null; S.running=false; highlightStep(k+1); const was=setState.last; setState(S.k>=EX().length?'PROGRAM END':'SINGLE BLOCK');
  announce(stepNews(k)+(was===setState.last?'':' · '+TR(setState.last))); }
/* the run position in words, for a screen reader: while the program runs it stands still, or a focused slider would be read all the time */
function scrubText(){ if(S.running) return; const s=S.segs.length?S.segs[segAt(S.t)]:null, t=fmtT(S.t)+' / '+fmtT(S.total)+(s?' · '+T('chk.block')+' '+nOf(s.block):'');
  if(scrub.getAttribute('aria-valuetext')!==t) scrub.setAttribute('aria-valuetext',t); }
function setState(s){ wake(); $('run-state').textContent=TR(s); const sb=$('sb-state'); if(sb) sb.textContent=TR(s); if(s!==setState.last){ setState.last=s; hdrStat(); announce(TR(s)); } }
/* what the web app is told about the run (bridge tnc:state) */
function runState(){ const s=S.seg, e=toolEntry(curToolT), p=S.pos, u=s?clamp((S.t-s.t0)/Math.max(1e-9,s.t1-s.t0),0,1):0;
  const ax=k=>s&&s.a&&s.a[k]!=null?s.a[k]+((s.b[k]||0)-s.a[k])*u:0, sp=s?(s.spindle||0):0;
  return {running:!!S.running, cutting:!!S.cutting, mode:S.mode, machine:S.machine, tool:e?{t:e.t,r:+e.r,l:+e.l}:null,
    pos:p?{x:+p.x.toFixed(4),y:+p.y.toFixed(4),z:+p.z.toFixed(4),a:+ax('a').toFixed(4),b:+ax('b').toFixed(4)}:null,
    spindle:{on:sp!==0,rpm:s&&s.sRpm!=null?+s.sRpm:Math.abs(sp)}, coolant:!!(s&&s.coolant),
    progress:S.total>0?+clamp(S.t/S.total,0,1).toFixed(4):0, errors:(S.res&&S.res.errors?S.res.errors.length:0)+S.events.filter(x=>x.sev==='crash').length,
    done:S.total>0&&S.t>=S.total-1e-6, locked:!!S.lock, tier:TIER.get()}; }

/* ================= alarms ================= */
const alarmEl=$('alarm'); let alarmT=0;
function raise(ev){
  const at=ev.at?` · T${ev.tool} X${ev.at.x.toFixed(2)} Y${ev.at.y.toFixed(2)} Z${ev.at.z.toFixed(2)}`:'';
  if(ev.sev==='crash'){
    showAlarm('crash','CRASH',`BLOCK ${nOf(ev.block)} · ${TR(ev.msg.replace(/^CRASH:\s*/,'CRASH: ')).replace(/^[^:]{3,12}:\s*/,'')}${at}`);
    S.shake=REDUCED?0:1; beep('crash');
    if(FXO&&ev.at) try{ FXO.crash(toWorld(ev.at)); }catch(e){}
    emit('crash',ev);
  } else if(ev.sev==='warn'){
    showAlarm('warn','WARNING',`BLOCK ${nOf(ev.block)} · ${TR(ev.msg).replace(/^[^:]{3,12}:\s*/,'')}`,6000); beep('warn');
  } else say(ev.msg);
}
function showAlarm(kind,title,text,ms){
  alarmEl.className='alarm '+kind; alarmEl.hidden=false;
  alarmEl.innerHTML=`<b>${esc(TR(title))}</b><span>${esc(text)}</span><button type="button" aria-label="CE">CE</button>`;
  alarmEl.querySelector('button').onclick=()=>hideAlarm();
  clearTimeout(alarmT); if(ms) alarmT=setTimeout(()=>hideAlarm(kind),ms);
  if(isPhone()&&paneNow()!=='gfx') say(title+' · '+text);
}
function hideAlarm(kind){ if(kind&&!alarmEl.classList.contains(kind)) return; alarmEl.hidden=true; }

/* ================= program listing ================= */
const plist=$('plist'), crt=$('crt'), raw=$('raw');
const HL=[
  [/(^|\s)(BEGIN PGM|END PGM|BLK FORM|TOOL CALL|CYCL DEF|CYCL CALL|CALL LBL|LBL|STOP|FN \d+:)/g,'$1<i class="t-key">$2</i>'],
  [/\b(F ?MAX|F ?AUTO)\b/g,'<i class="t-f">$1</i>'],[/\b(F\d+(?:[.,]\d+)?|FQ\d+)\b/g,'<i class="t-f">$1</i>'],
  [/\b(M\d+)\b/g,'<i class="t-m">$1</i>'],[/\b(Q\d+)\b/g,'<i class="t-q">$1</i>'],
  [/\b(I?[XYZABC]|I?P[RA]|R|S)([+-]?\d+(?:[.,]\d+)?)/g,'$1<i class="t-num">$2</i>']
];
/* a block as the screen shows it; the stored text is never changed (dialogs.js show) */
const shown=t=>DLG?DLG.show(t,SET?SET.decimalComma():false):t;   // the resolved decimal-character setting (MP 7280)
function hl(s){ const ci=s.indexOf(';'); let code=ci>=0?s.slice(0,ci):s; const cm=ci>=0?s.slice(ci):'';
  code=esc(code); for(const [re,rp] of HL) code=code.replace(re,rp);
  return code+(cm?'<i class="t-cm">'+esc(cm)+'</i>':''); }
const REPX=/(REP\s*)(?:\d+|Q\d+|<i class="t-q">Q\d+<\/i>)(\s*\/\s*\d+)?/i;       // the count in CALL LBL n REP x/y, as text or coloured
const blockHTML=i=>{ const h=hl(shown(S.res.blocks[i].raw||'')), r=REPS.get(i); return r&&r.now!=null?h.replace(REPX,`$1<b class="rep">${r.n}/${r.now}</b>`):h; };
let evBlocks={};
function renderList(){
  evBlocks={}; S.events.forEach(e=>{ if(e.sev==='crash'||e.sev==='warn') evBlocks[e.block]=evBlocks[e.block]==='crash'?'crash':e.sev; });
  const B=S.res.blocks||[], ran=skipOn()?new Set(EX()):null, slash=b=>!!b.args?.skip&&b.kind!=='TOOLDEF'; let head=false;   // block skip ON: the blocks left out; a cycle's lines go with its first one
  leftOut=new Set(); if(ran) B.forEach((b,i)=>{ const left=!ran.has(i)&&(slash(b)||(!!b.indent&&head)); if(!b.indent) head=left; if(left) leftOut.add(i); });
  if(B.length>LONG) renderPieces(B); else { pieces=null; plist.innerHTML=B.map(rowHTML).join(''); }
  markRows(true);
}
let leftOut=new Set();
function rowHTML(b,i){
  const c=['blk'], left=leftOut.has(i); if(left) c.push('leftout'); if(b.indent) c.push('ind'); if(b.error||evBlocks[i]==='crash') c.push('err'); else if(evBlocks[i]==='warn') c.push('warn');
  return `<div class="${c.join(' ')}" data-i="${i}"><span class="bn">${b.indent||b.n==null?'':b.n}</span><span class="bt">${blockHTML(i)}${left?`<span class="sr-only"> ${esc(T('skip.left'))}</span>`:''}</span></div>`;
}
/* a long program (a CAM system writes 20,000 blocks): the listing is cut into pieces of ROWS blocks and only those in sight hold rows.
   Each other piece is one box of the same height with its blocks as plain text: the browser neither lays it out nor paints it, but
   its own search (Ctrl+F) and a screen reader still find the text, and the rows are there as soon as it comes near. */
const LONG=600, ROWS=100, NEAR=600; let pieces=null, rowH=23.5;
const pieceText=p=>S.res.blocks.slice(p.from,p.from+ROWS).map(b=>(b.indent||b.n==null?'':b.n)+' '+shown(b.raw||'')).join('\n');
const pieceHTML=p=>S.res.blocks.slice(p.from,p.from+ROWS).map((b,j)=>rowHTML(b,p.from+j)).join('');
function renderPieces(B){
  if(!pieces){ pieces=[]; plist.textContent=''; }
  while(pieces.length*ROWS>=B.length+ROWS) pieces.pop().el.remove();
  while(pieces.length*ROWS<B.length){ const el=document.createElement('div'); plist.append(el); pieces.push({el,from:pieces.length*ROWS,on:false,h:0,n:0,text:null,html:''}); }
  for(const p of pieces){ const n=Math.min(ROWS,B.length-p.from); if(n!==p.n){ p.n=n; p.h=0; } if(p.on) pieceOn(p); else pieceOff(p); }
}
function pieceOn(p){ const h=pieceHTML(p); if(p.on&&h===p.html) return; p.on=true; p.html=h; p.el.style.cssText=''; p.el.innerHTML=h;
  const add=(i,cls)=>{ if(i>=p.from&&i<p.from+ROWS) p.el.children[i-p.from]?.classList.add(cls); };
  add(lastCur,'cur'); if(lastCur>=p.from&&lastCur<p.from+ROWS) p.el.children[lastCur-p.from]?.setAttribute('aria-current','true'); if(execOn) add(lastExec,'exec'); if(S.focus?.length) focusRows(p.el); }
function pieceOff(p){ const t=pieceText(p); if(p.on){ p.h=p.el.offsetHeight||p.h; p.on=false; } else if(t===p.text) return;
  p.text=t; const h=p.h||p.n*rowH; p.el.style.cssText=`height:${h}px;content-visibility:auto;contain-intrinsic-size:auto ${h}px;overflow:hidden;white-space:pre;line-height:${h/p.n}px`; p.el.textContent=t; }
/* the row of block i; showRow: also when its piece is out of sight */
function rowAt(i){ if(!pieces) return plist.children[i]; const p=pieces[Math.floor(i/ROWS)]; return p?.on?p.el.children[i-p.from]:undefined; }
function showRow(i){ const p=pieces&&pieces[Math.floor(i/ROWS)]; if(p&&!p.on) pieceOn(p); return rowAt(i); }
/* rows for what is in sight (on a phone the page scrolls, else the listing) and a little more, plain text for what is far away */
function fillView(){
  if(!pieces||!plist.offsetParent) return;
  const r=plist.querySelector('.blk')?.getBoundingClientRect().height; if(r&&!isPhone()) rowH=r;
  const box=isPhone()?{top:0,bottom:innerHeight}:crt.getBoundingClientRect(), at=k=>pieces[k].el.getBoundingClientRect();
  let a=0, b=pieces.length-1; while(a<b){ const m=(a+b)>>1; if(at(m).bottom<box.top-NEAR) a=m+1; else b=m; }
  let z=a; while(z<pieces.length-1&&at(z).bottom<box.bottom+NEAR) z++;
  pieces.forEach((p,k)=>{ if(k>=a&&k<=z){ if(!p.on) pieceOn(p); } else if(p.on&&(k<a-2||k>z+2)&&k!==Math.floor(S.cursor/ROWS)) pieceOff(p); });
}
addEventListener('scroll',fillView,{capture:true,passive:true});
new ResizeObserver(fillView).observe(plist);
let lastCur=-1, lastExec=-1, execOn=false;
let focused=false;                                       // a lesson points at blocks: their rows are marked
function focusRows(box){ const f=new Set(S.focus||[]); focused=f.size>0;
  for(const el of box.querySelectorAll('.blk')){ const b=S.res.blocks[+el.dataset.i]; el.classList.toggle('focus',focused&&f.has(b.n)&&!b.indent); } }
function markRows(scroll){
  const set=(i,cls,on)=>{ rowAt(i)?.classList.toggle(cls,on); };
  if(lastCur>=0){ set(lastCur,'cur',false); rowAt(lastCur)?.removeAttribute('aria-current'); } if(lastExec>=0) set(lastExec,'exec',false);
  execOn=S.execB!==S.cursor&&S.running; set(S.cursor,'cur',true); rowAt(S.cursor)?.setAttribute('aria-current','true'); if(execOn) set(S.execB,'exec',true);
  lastCur=S.cursor; lastExec=S.execB;
  if(S.focus?.length||focused) focusRows(plist);
  if(scroll!==false){ const el=showRow(S.cursor); if(el){ const r=el.offsetTop, h=crt.clientHeight;
    if(isPhone()){ if(paneNow()==='pgm') el.scrollIntoView({block:'nearest'}); }
    else if(r<crt.scrollTop+12||r>crt.scrollTop+h-30) crt.scrollTop=r-h/2; }
    fillView(); }
  if(!S.running) traceFor(S.cursor);
  if(S.flowView) flowHighlight();
}
/* TEST / SINGLE-BLOCK / FULL-RUN: moving the block cursor moves the machine to the end of that block */
function followCursor(){                                // run modes: selecting a block puts the machine just before it
  if(S.mode==='edit'||S.running||!TIER.paid()) return;   // free: the cursor moves, the machine stays where it is
  const k=stepFor(S.cursor); if(k>=0){ selectStep(k); placed(); }
}
function moveCursor(i){ S.cursor=clamp(i,0,Math.max(0,S.res.blocks.length-1)); markRows(); }
/* the keys move a highlight, not the focus: the block they reach is said once they rest (announce waits), with what is wrong in it */
function cursorNews(){ const i=S.cursor, b=S.res.blocks[i]; if(!b) return; const er=(S.res.errors||[]).find(e=>e.block===i)||S.events.find(e=>e.block===i&&e.sev==='crash');
  announce((b.n!=null&&!b.indent?b.n+' ':'')+shown(b.raw||'')+(leftOut.has(i)?' '+T('skip.left'):'')+(er?' · '+TR(er.msg):'')); }
plist.addEventListener('click',e=>{ const d=e.target.closest('.blk'); if(!d) return;
  moveCursor(+d.dataset.i); followCursor(); });
plist.addEventListener('dblclick',e=>{ if(e.target.closest('.blk')) beginEdit(); });

/* ================= side panels ================= */
function fmtT(s){ const m=Math.floor(s/60); return (m<10?'0':'')+m+':'+(s%60<10?'0':'')+(s%60).toFixed(1); }
function renderKV(){
  const st=S.res.stats||{}, s=S.seg;
  const rows=[['kv.elapsed',fmtT(S.t)+' / '+fmtT(S.total)],['kv.blocks',(S.res.blocks.filter(b=>b.n!=null&&!b.indent).pop()||{n:0}).n+1],
    ['kv.moves',S.segs.length],['kv.feed',(st.pathFeed||0).toFixed(0)+' mm'],['kv.rapid',(st.pathRapid||0).toFixed(0)+' mm'],
    ['kv.minz',(st.minZ!=null?(+st.minZ).toFixed(3):'--')+' mm'],['kv.removed',(removedNow()/1000).toFixed(1)+' cm³'],
    ['kv.cycle',s&&s.cycle?s.cycle:'—'],['kv.ovr',S.ovr+' %'],['kv.machine',M().label]];
  // runs every 250 ms: rewrite only changed text, never the nodes (a swipe that starts on a <dt> must keep its target)
  const kv=$('runkv');
  if(kv.children.length!==rows.length*2) kv.innerHTML='<dt></dt><dd></dd>'.repeat(rows.length);
  rows.forEach(([k,v],i)=>{ const d=kv.children[i*2], e=d.nextElementSibling; k=T(k); v=String(v);
    if(d.textContent!==k) d.textContent=k; if(e.textContent!==v) e.textContent=v; });
}
function renderChecks(){
  const errs=S.res.errors||[], ev=S.events;
  const items=[...errs.map(e=>({cls:'',t:null,block:e.block,msg:e.msg})),
               ...ev.map(e=>({cls:e.sev==='crash'?'':e.sev,t:e.t,seg:e.seg,block:e.block,msg:e.msg}))];
  const nCrash=ev.filter(e=>e.sev==='crash').length, nWarn=ev.filter(e=>e.sev==='warn').length;
  $('errc').textContent=errs.length+nCrash+nWarn?`${errs.length} ${T('chk.err')} · ${nCrash} ${T('chk.crash')} · ${nWarn} ${T('chk.warn')}`:T('chk.clear');
  checksBadge(errs.length,nCrash,nWarn);
  $('elist').innerHTML=items.length?items.map((x,i)=>`<button type="button" class="${x.cls}" data-k="${i}">${T('chk.block')} ${nOf(x.block)} &nbsp;${esc(TR(x.msg))}</button>`).join('')
    :`<div class="ok">${T('chk.ok')}</div>`;
  $('elist').onclick=e=>{ const d=e.target.closest('[data-k]'); if(!d) return; const x=items[+d.dataset.k];
    if(x.t!=null&&TIER.paid()) scrubTo(Math.max(0,x.t-1e-3)); moveCursor(x.block); if(x.seg!=null&&TIER.paid()) S.k=S.segs[x.seg].seq; };
}
const CMPF=[['cycleTime','kv.cycletime'],['pathFeed','kv.feed'],['pathRapid','kv.rapid'],['moveCount','kv.moves'],['minZ','kv.minz'],['removedVolume','kv.removed']];
function statsNow(){ return Object.assign({},S.res.stats||{},{removedVolume:removedNow()}); }
function renderCompare(){
  const b=statsNow(), a=S.cmpRef?S.cmpRef.stats:null;
  $('cmp-t').textContent=S.cmpRef?'A: '+S.cmpRef.name:T('cmp.none');
  const f=v=>v==null||isNaN(v)?'--':(Math.abs(v)>=100?(+v).toFixed(0):(+v).toFixed(2));
  let h=`<span class="h">${T('cmp.metric')}</span><span class="h">${T('cmp.aref')}</span><span class="h">${T('cmp.bnow')}</span><span class="h">Δ</span>`;
  for(const [k,l] of CMPF){ const bv=b[k], av=a?a[k]:null; let d='--',dc='eq';
    if(a&&av!=null&&bv!=null){ const dv=bv-av; d=(dv>0?'+':'')+f(dv); dc=Math.abs(dv)<1e-6?'eq':(k==='removedVolume'?(dv>0?'dn':'up'):(dv>0?'up':'dn')); }
    h+=`<span class="l">${T(l)}</span><span class="v">${f(av)}</span><span class="v">${f(bv)}</span><span class="d ${dc}">${d}</span>`; }
  if(h!==renderCompare.last){ renderCompare.last=h; $('cmp').innerHTML=h; }   // redrawn with the run figures: only when a value changed
}
$('b-snap').onclick=()=>{ scrubTo(S.total);
  S.cmpRef={stats:statsNow(),text:S.text,pgm:S.pgm,machine:S.machine,name:S.pgm+' @'+new Date().toTimeString().slice(0,5)};
  renderCompare(); say('RUN A KEPT — CHANGE THE PROGRAM, RUN, COMPARE'); };
$('b-restore').onclick=()=>{ if(!S.cmpRef){ say('NO RUN A KEPT YET'); return; }
  if(S.cmpRef.machine!==S.machine) setMachine(S.cmpRef.machine);
  if(pg()[S.cmpRef.pgm]==null) pg()[S.cmpRef.pgm]=S.cmpRef.text; openPgm(S.cmpRef.pgm); say('PROGRAM OF RUN A OPEN: '+S.cmpRef.pgm); };

let droT=0;
function renderDro(now){
  const i=S.segs.length?segAt(S.t):-1; let x=0,y=0,z=0,f=0,sp=0,tl=0,s=null,u=0;
  if(i>=0){ s=S.segs[i]; u=clamp((S.t-s.t0)/Math.max(1e-9,s.t1-s.t0),0,1);
    x=s.a.x+(s.b.x-s.a.x)*u; y=s.a.y+(s.b.y-s.a.y)*u; z=s.a.z+(s.b.z-s.a.z)*u;
    f=Math.round(s.f*(S.ovr/100)); sp=s.spindle||0; tl=s.tool||0; }
  S.seg=s; S.pos={x,y,z};
  if(s&&s.tool!==curToolT) setTool(s.tool);
  if(rig&&M().kinematics.poseAt){ try{ rig.set(M().kinematics.poseAt(S.ex,S.t)); }catch(e){} }
  else if(gTool){ gTool.position.set(x,y,z);
    if(s&&s.a&&s.a.a!=null){ const A=s.a.a+((s.b.a||0)-s.a.a)*u, B=s.a.b+((s.b.b||0)-s.a.b)*u;   // tool direction = Ry(B)·Rx(A)·(0,0,-1); the head (head3d.js) hangs on this pose
      gTool.rotation.set(A*Math.PI/180,B*Math.PI/180,0,'YXZ'); }
    else gTool.rotation.set(0,0,0); }
  if(now-droT<66) return; droT=now;
  const extra=(M().axes||[]).filter(a=>/[ABC]/.test(a)).map(a=>{ const k=a.toLowerCase(); let v=0;
    if(s&&s.a&&s.a[k]!=null) v=s.a[k]+((s.b[k]||0)-s.a[k])*u; return ['s',a,(+v).toFixed(3)]; });
  const R=[['x','X',x.toFixed(3)],['y','Y',y.toFixed(3)],['z','Z',z.toFixed(3)],...extra,
           ['s','S',(s&&s.sRpm!=null?s.sRpm:Math.abs(sp))+(sp<0?' M4':sp>0?' M3':' M5')],['f','F',s&&s.kind==='rapid'?'FMAX':f],['t','T',String(tl)]];
  const cell=([c,a,v])=>`<div class="drow ${c}"><span class="ax">${a}</span><span class="val">${v}</span></div>`;
  $('dro').innerHTML=R.slice(0,-3).map(cell).join('')+`<div class="tech">${R.slice(-3).map(cell).join('')}</div>`;
  renderCounts();
}

/* ================= Q parameters and program section repeats, where the run stands =================
   Q line: the control shows one Q parameter at a time (Q key, number, ENT: its value in the dialog line; manual 280 476-xx, 10.7,
   p. 366). A line with all of them is this simulator's own aid, not a TNC screen. Like the control's status displays it is there in
   every operating mode except PROGRAMMING AND EDITING (1.4, p. 10). Values to 4 decimals, as Q values have (p. 356).
   Shown: of the Qs the TNC fills in itself (Q100 to Q122, 10.10, p. 386) always the tool's own, with their names: radius Q108 (R + DR),
   axis Q109, length Q114; the others when the program reads them. Then each Q the program uses. "--": nothing assigned yet in this run.
   Repeats: "The number behind the slash after REP indicates the number of repetitions remaining to be run" (9.3, p. 344). REP1
   (placeholder, the manual does not say when it changes): the jump back counts it down, so 5/4 stands during the first repeat and
   5/0 during the last one, then the program goes on. The engine gives the count at each arrival (res.reps). */
const TOOLQ=[108,109,114], AXIS={0:'X',1:'Y',2:'Z',6:'U',7:'V',8:'W'};            // Q109: the table on p. 386, -1 = no tool axis
let QS=[], REPS=new Map(), countsAt='';
const lastAt=(K,k)=>{ let lo=0,hi=K.length; while(lo<hi){ const m=(lo+hi)>>1; if(K[m]<=k) lo=m+1; else hi=m; } return lo-1; };   // the last entry of the rising list K that is not after k
function countIndex(res){
  const E=res.exec||[], by=new Map(), used=new Set(); let w=0;
  for(const [k,q,v] of res.qlog||[]){ let e=by.get(q); if(!e){ e={q,k:[],v:[]}; by.set(q,e); } const r=Math.round(v*1e4)/1e4+0; e.k.push(k); e.v.push(r); }
  for(const b of res.blocks){ if(/^(BEGIN|END|CALLPGM)$/.test(b.kind)) continue;      // names, not parameters
    let c=String(b.raw||'').split(';')[0]; if(b.indent) c=c.replace(/^\s*Q\d+\s*=/i,'');   // a cycle's own input line, Q201=...: only what it reads
    for(const m of c.matchAll(/(^|[^A-EG-Z0-9_])Q(\d+)/gi)) used.add(+m[2]); }
  const own=[...new Set([...by.keys(),...used])].filter(q=>!TOOLQ.includes(q)&&(q<100||q>122||used.has(q))).sort((a,b)=>a-b);
  QS=[...TOOLQ,...own].map(q=>by.get(q)||{q,k:[],v:[]});
  for(const e of QS){ e.w=2; for(const v of e.v) e.w=Math.max(e.w,String(v).length); if(!TOOLQ.includes(e.q)) w=Math.max(w,String(e.q).length+e.w); }
  const L=$('qlist'); L.style.setProperty('--qw',(w+3)+'ch');                          // widths for the whole run: a value never moves its neighbours
  L.innerHTML=QS.map(e=>`<div><dt>Q${e.q}</dt>${TOOLQ.includes(e.q)?`<dd style="min-width:${e.w}ch"></dd><dd class="qn"></dd>`:'<dd></dd>'}</div>`).join(''); $('qscroll').scrollTop=0; qFit();
  REPS=new Map();
  for(const [k,b,left,n] of res.reps||[]){ let r=REPS.get(b); if(!r){ r={n,k:[],left:[],now:null}; REPS.set(b,r); }
    if(r.left[r.left.length-1]===0){ let j=r.k[r.k.length-1]+1; while(j<k&&E[j]>b) j++; if(j<k){ r.k.push(j); r.left.push(null); } }   // an outer loop went back above it: a new round
    r.k.push(k); r.left.push(left); }
  countsAt='';
}
function repNow(r){ const i=S.mode==='edit'?-1:lastAt(r.k,S.k); return i<0||r.left[i]==null?null:Math.max(0,r.left[i]-(S.k>r.k[i]?1:0)); }
const qText=v=>{ const t=String(v); return SET?.decimalComma()?t.replace('.',','):t; };
const justSet=(e,i)=>i>=0&&e.k[i]>S.since&&e.k[i]>=0;       // assigned by the block just done
function renderCounts(){
  const sig=[S.at,S.since,S.k,S.mode==='edit',SET?.decimalComma(),LANG()].join(); if(sig===countsAt) return; countsAt=sig;
  const L=$('qlist').children, box=$('qscroll'); let first=null;
  QS.forEach((e,n)=>{ const i=lastAt(e.k,S.at), on=justSet(e,i), d=L[n];
    const h=(i<0?`<span aria-hidden="true">--</span><span class="sr-only">${esc(T('q.unset'))}</span>`:esc(qText(e.v[i])))+(on?`<span class="sr-only"> ${esc(T('q.new'))}</span>`:'');
    if(d.children[1].innerHTML!==h) d.children[1].innerHTML=h;
    if(d.children[2]){ const name=esc(T('q.'+e.q))+(e.q===109?` <span>${AXIS[e.v[i]]||''}</span>`:''); if(d.children[2].innerHTML!==name) d.children[2].innerHTML=name; }
    d.classList.toggle('new',on); if(on&&!first) first=d; });
  if(first&&!S.running){ const a=first.offsetTop, b=a+first.offsetHeight; if(a<box.scrollTop) box.scrollTop=a; else if(b>box.scrollTop+box.clientHeight) box.scrollTop=b-box.clientHeight; }
  REPS.forEach((r,b)=>{ const v=repNow(r); if(v===r.now) return; r.now=v; const el=rowAt(b)?.querySelector('.bt'); if(el){ el.innerHTML=blockHTML(b); if(pieces) pieces[Math.floor(b/ROWS)].html=''; } });
}
function qFit(){ const b=$('qscroll'); if(b.scrollHeight>b.clientHeight+1) b.tabIndex=0; else b.removeAttribute('tabindex'); }   // more Qs than fit: a keyboard can scroll them
new ResizeObserver(()=>{ qFit(); requestAnimationFrame(measure); }).observe($('qbar'));   // measure() gives the view the height that is left; not inside this observer, the view has one too
$('qscroll').addEventListener('keydown',e=>{ if(!onlyClicked($('qscroll'))&&/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) e.stopPropagation(); });   // scrolls the list, does not move the block cursor
/* the block that ran as step k, with its count, and what it assigned: said once per NC START in SINGLE-BLOCK */
// the cutter turns while the spindle is on and the run is under way: a value of the state, not of the last drawn frame (the page draws only on change)
const turningNow=()=>!!S.seg?.spindle&&(S.running||S.t>0&&S.t<S.total-1e-6);
Object.defineProperty(S,'turning',{get:turningNow,enumerable:true,configurable:true});
function stepNews(k){ const b=S.res.blocks[EX()[k]]; if(!b) return '';   // the program was replaced while the step ran
  const r=REPS.get(EX()[k]), t=String(b.raw||''), code=t.split(';')[0].trim()||t, out=[];
  out.push((b.n!=null?b.n+' ':'')+(r?shown(code).replace(REPX,`$1${r.n}/${repNow(r)}`):shown(code)));
  for(const e of QS){ const i=lastAt(e.k,k); if(i>=0&&e.k[i]===k) out.push(`Q${e.q} = ${qText(e.v[i])}`); } return out.slice(0,6).join(' · '); }

/* ================= soft keys ================= */
const sks=$('sks');
const SK={
  /* EDIT: the path-function keys, the program keys (CYCL DEF, TOOL CALL …) and the editing keys — three rows */
  edit:  [['L','w:L'],['CC','w:CC'],['C','w:C'],['CR','w:CR'],['CT','w:CT'],['P\nPOLAR','polar'],['RND','w:RND'],['CHF','w:CHF'],
          ['APPR\nDEP','apprdep'],['TOOL\nDEF','w:TOOLDEF'],['TOOL\nCALL','w:TOOLCALL'],['CYCL\nDEF','cycldef'],['CYCL\nCALL','w:CYCLCALL'],['LBL\nSET','w:LBLSET'],['LBL\nCALL','w:LBLCALL'],['Q','w:Q'],
          ['EDIT','ed'],['INSERT','ins'],['DELETE','del'],['UNDO','undo'],['REDO','redo'],['TOOL\nLIST','tt'],['RAW\nTEXT','rawt'],['CHECK','chk']],
  test:  [['START','start'],['START\nSINGLE','step'],['STOP','stop'],['RESET','reset'],['3-D\nVIEW','v3'],['PLAN\nVIEW','vt'],['FRONT','vf'],['SIDE','vs'],['BLOCK SKIP','skip']],
  single:[['NC START\nNEXT BLOCK','step'],['NC\nSTOP','stop'],['RESET','reset'],['OVR\n−','ovrd'],['OVR\n+','ovru'],['3-D\nVIEW','v3'],['TOOL\nLIST','tt'],['PROGRAMS','mgt'],['BLOCK SKIP','skip']],
  full:  [['NC\nSTART','start'],['NC\nSTOP','stop'],['RESET','reset'],['OVR\n−','ovrd'],['OVR\n+','ovru'],['3-D\nVIEW','v3'],['TOOL\nLIST','tt'],['PROGRAMS','mgt'],['BLOCK SKIP','skip']],
  tt:    [['ADD\nMISSING','ttmiss'],['IMPORT\nTOOL.T','load'],['EXPORT\nTOOL.T','ttexp'],['',''],['',''],['',''],['',''],['END','ttend']],
  mgt:   [['NEW','new'],['OPEN','open'],['LOAD\nFROM PC','load'],['SAVE\n.H','save'],['RESTORE\nORIGINAL','restore'],['DELETE','mdel'],['ADD TO\nPROJECT','padd'],['END','end']]
};
/* a block open on the block line: DIALOG turns a path block (L LP CC C CP CR CT CTP RND CHF) back into its questions */
function lineSK(){ const b=S.res.blocks[S.cursor], d=DLG&&b&&!S.insertPending&&DLG.parseBlock(b.raw);
  return [d?['DIALOG','redlg']:['',''],['',''],['',''],['',''],['',''],['',''],['ENT','edok'],['ESC','edesc']]; }
function skRows(){ if(S.wiz) return wizSK(); if(S.editing) return lineSK(); if(S.pick) return S.pick; if(S.mgt) return SK.mgt; if(S.tt) return SK.tt; return SK[S.mode]||SK.test; }
/* soft keys: the same look and the same behaviour everywhere; NC START green, NC STOP red; a path row when nested */
const SKKEY={ed:'E',ins:'I',del:'DEL',undo:'CTRL Z',redo:'CTRL Y',rawt:'TAB',tt:'T',mgt:'M',focus:'F',flow:'V',start:'SPACE',stop:'ESC',reset:'R',
  v3:'G',vt:'G',vf:'G',vs:'G',ovrd:'−',ovru:'+',skip:'/',cycldef:'Y','w:TOOLCALL':'W',apprdep:'A','w:Q':'Q',load:'CTRL O',save:'CTRL S',new:'N',mdel:'DEL',restore:'R',end:'ESC',
  ttend:'ESC',pickend:'END',wend:'END',wcancel:'ESC',wskip:'⇧ ENTER',wok:'ENTER',wsign:'− / +',wact:'#',wce:'DELETE',redlg:'F2',edok:'ENTER',edesc:'ESC',wtext:'F2'};
const oneKey=()=>!SET||SET.get('keys');                         // shortcuts of one character: Settings › General switches them off (WCAG 2.1.4)
function skKey(a){ const k=skCap(a); return oneKey()||S.wiz?k:k==='SPACE / S'?'SPACE':k.length===1?'':k; }
function skCap(a){ if(a==='step') return S.mode==='single'?'SPACE / S':'S'; if(a.startsWith('wa:')) return 'XYZ'.includes(a.slice(3))?'':a.slice(3); return SKKEY[a]||''; }
function skClass(a){ const on=(a==='polar'&&S.polarArm)||(a==='rawt'&&S.raw)||(a==='flow'&&S.flowView)||(a==='tt'&&S.tt)||(a==='mgt'&&S.mgt)||(a==='skip'&&skipOn()), wide=a==='skip'?' wide':'';
  return wide+((a==='start'||(a==='step'&&S.mode==='single'))?' go':(a==='stop'?' stop':(on?' on':''))); }
/* the P key (426/430 keyboard: P = polar coordinates, manual 6.5): armed, the path keys show and open their polar form */
const POLAR_OF={'w:L':'LP','w:C':'CP','w:CT':'CTP'};
function renderSK(){ const tr=window.TNC_I18N?(x=>TNC_I18N.tr(x)):(x=>x);
  sks.innerHTML=skRows().map(([l,a])=>{ if(S.polarArm&&POLAR_OF[a]) l=POLAR_OF[a]; else if(S.polarArm&&a==='apprdep') l='APPR P\nDEP P'; const k=skKey(a), st=a==='polar'?S.polarArm:a==='skip'?skipOn():null; return `<button class="sk${skClass(a)}" data-a="${esc(a)}"${st!=null?` aria-pressed="${!!st}"`:''}${l==='.'||a==='wsign'?` aria-label="${esc(T(l==='.'?'sk.point':'sk.sign'))}"`:''}>${esc(tr(l.replace(/\n/g,' '))===l.replace(/\n/g,' ')?l:tr(l.replace(/\n/g,' '))).replace(/\n/g,'<br>')}${a==='skip'?`<span class="onoff" aria-hidden="true">${esc(T(st?'skip.on':'skip.off'))}</span>`:''}${k?`<small class="kh">${esc(k)}</small>`:''}</button>`; }).join('');
  pageSK(); renderPath(); }
function renderPath(){
  const el=$('skpath'); if(!el) return; let path=null, back='';
  const own=new Set(['PROGRAM','PROGRAMS','TOOL LIST']), word=x=>own.has(x)?esc(X(x)):/^[A-Z]+\.T$/.test(x)||typeof x!=='string'?esc(String(x)):`<span lang="en">${esc(x)}</span>`;   // our words in the chosen language; the control's names are English
  if(S.wiz){ path=['PROGRAM',S.wiz.spec.title,[X('QUESTION')+' '+(S.wiz.i+1)+' / '+S.wiz.spec.steps.length]]; back='DEL (ESC) = ABORT · END = FINISH'; }
  else if(S.editing){ path=['PROGRAM',[T('chk.block')+' '+nOf(S.cursor)]]; back='ENT = STORE · ESC = CANCEL'; }
  else if(S.pick){ path=(S.pickPath||['PROGRAM']); back='ESC = ONE LEVEL UP'; }
  else if(S.mgt){ path=['PROGRAMS']; back='ESC / M = BACK TO THE PROGRAM'; }
  else if(S.tt){ path=['TOOL LIST','TOOL.T']; back='ESC / T / END = BACK'; }
  el.hidden=!path; if(path) el.innerHTML=path.map((x,i)=>i===path.length-1?`<b>${word(x)}</b>`:word(x)).join(' › ')+`<span class="back">${esc(X(back))}</span>`;
}
sks.addEventListener('click',e=>{ const b=e.target.closest('.sk'); if(b&&b.dataset.a) act(b.dataset.a); if(S.wiz||S.editing) dlgIn.focus(); });
function act(a){
  if(a.startsWith('w:')){ const k=a.slice(2), arm=S.polarArm; S.polarArm=false;
    if(arm&&DLG){ if(POLAR_OF[a]){ startWiz(DLG.PATH[POLAR_OF[a]]); return; }
      if(k==='APPR'||k==='DEP'){ startWiz(DLG.PATH[k+'P']); return; }
      say(k==='CC'?'P: THE POLE CC IS ENTERED IN CARTESIAN COORDINATES ONLY':'P: NO POLAR FORM OF '+((DLG.PATH[k]||{}).title||k)); }
    startWiz(DLG&&DLG.PATH[k]); return; }
  if(a.startsWith('cg:')){ const L=DLG.cycleList(a.slice(3));
    const G=(DLG.GROUPS.find(g=>g[0]===a.slice(3))||['',''])[1].replace(/\n/g,' ');
    S.pickPath=['PROGRAM','CYCL DEF',G];
    S.pick=L.map(c=>[c.num+'\n'+c.name.split(' ').slice(0,2).join(' '),'cy:'+c.num]).concat([['BACK','cycldef'],['END','pickend']]); renderSK(); return; }
  if(a.startsWith('cy:')){ S.pick=null; startWiz(DLG.cycleSpec(+a.slice(3))); return; }
  if(a.startsWith('wv:')){ wizAccept(a.slice(3)); return; }
  if(a.startsWith('wa:')){ ckAxis(a.slice(3)); return; }
  if(a.startsWith('wd:')){ ckDigit(a.slice(3)); return; }
  switch(a){
    case 'cycldef': if(!DLG) return; if(S.mode!=='edit') setMode('edit'); S.pickPath=['PROGRAM','CYCL DEF']; S.pick=DLG.GROUPS.map(g=>[g[1],'cg:'+g[0]]).concat([['END','pickend']]); renderSK(); break;
    case 'apprdep': if(S.mode!=='edit') setMode('edit'); S.pickPath=['PROGRAM','APPR / DEP']; S.pick=[['APPR','w:APPR'],['DEP','w:DEP'],['',''],['',''],['',''],['',''],['',''],['END','pickend']]; renderSK(); break;
    case 'pickend': S.pick=null; S.polarArm=false; renderSK(); break;
    case 'polar': if(S.mode!=='edit') setMode('edit'); S.polarArm=!S.polarArm; renderSK(); break;
    case 'wskip': wizAccept('',true); break; case 'wend': wizEnd(); break; case 'wcancel': wizCancel(); break; case 'wok': wizAccept(dlgIn.value); break;
    case 'wi': ckInc(); break; case 'wp': ckPolar(); break; case 'wq': ckQ(); break; case 'wsign': ckSign(); break; case 'wact': ckActual(); break; case 'wce': ckCE(); break;
    case 'ttmiss': addMissingTools(); break;
    case 'ttexp': if(window.TNC_PROFILE) download('TOOL_TNC'+S.machine+'.T',new Blob([TNC_PROFILE.toolT(mtools())],{type:'text/plain'}),'TOOL-TABLES'); break;
    case 'ttend': closeTT(); break;
    case 'redlg': reopenBlock(); break; case 'edok': endEdit(true); break; case 'edesc': endEdit(false); break; case 'wtext': wizToText(); break;
    case 'start': start(); break; case 'stop': stop(); break; case 'step': stepBlock(); break;
    case 'reset': reset(); break; case 'rs': reset(); start(); break;
    case 'v3': setView('3D'); break; case 'vt': setView('TOP'); break; case 'vf': setView('FRONT'); break; case 'vs': setView('SIDE'); break;
    case 'ovrd': S.ovr=Math.max(0,S.ovr-10); renderKV(); writePrefs(); say('FEED OVERRIDE '+S.ovr+'%'); break;
    case 'ovru': S.ovr=Math.min(150,S.ovr+10); renderKV(); writePrefs(); say('FEED OVERRIDE '+S.ovr+'%'); break;
    case 'ed': beginEdit(); break; case 'ins': insertBlock(); break; case 'del': deleteBlock(); break; case 'cp': copyBlock(); break;
    case 'undo': undo(); break; case 'redo': redo(); break; case 'rawt': toggleRaw(); break;
    case 'chk': compile(); say(S.res.errors.length?`CHECK: ${S.res.errors.length} ERROR(S)`:(S.events.some(e=>e.sev==='crash')?'CHECK: WILL CRASH — SEE CHECKS':'PROGRAM CHECKED OK')); break;
    case 'skip': toggleSkip(); break;
    case 'tt': S.tt?closeTT():openTT(); break; case 'flow': toggleFlow(); break; case 'mgt': openMgt(); break;
    case 'new': closeMgt(); openNew(); break; case 'open': openPgm(mgtNames()[S.mgtSel]); break;
    case 'load': loadFromDisk(); break; case 'save': saveH(); break;
    case 'restore': restoreOriginal(mgtNames()[S.mgtSel]); break; case 'mdel': deletePgm(mgtNames()[S.mgtSel]); break;
    case 'padd': addToProject(mgtNames()[S.mgtSel]); break; case 'end': closeMgt(); break;
  }
}

/* ================= block editing — the dialog line ================= */
const dlgIn=$('dlg-in'), dlgPr=$('dlg-pr'), dlgHint=$('dlg-hint');
/* text in an element; the control's own dialogue is English in every language and says so, for a voice that reads it */
function put(el,s,control){ el.textContent=s; if(control) el.lang='en'; else el.removeAttribute('lang'); }
/* the block line with nothing open: which keys work here (none of them while shortcuts of one character are off) */
function dlgIdle(){ put(dlgPr,T('chk.block')); put(dlgHint,oneKey()?T('dlg.hint'):''); }
const lines=()=>S.text.split('\n');
function srcLine(bi){ return clamp(bi,0,lines().length-1); }     // one source line per block, blank lines included
/* E / ENTER / double click on a block. A polar block (LP, CP, CTP) opens in its dialog, question by question with the
   present values; every other block opens as text on the block line, as before (DIALOG there does the same for L, C …). */
function beginEdit(asText){
  const b=S.res.blocks[S.cursor]; if(!b) return;
  if(asText!==true&&DLG&&!S.insertPending){ const d=DLG.parseBlock(b.raw); if(d&&DLG.isPolar(DLG.PATH[d.id])){ reopenBlock(d); return; } }
  S.editing=true; S.running=false; dlgIn.disabled=false; dlgIn.value=b.raw||'';
  put(dlgPr,T('chk.block')+' '+(b.n==null?'':b.n)); put(dlgHint,T('dlg.edit'));
  dlgIn.focus(); dlgIn.select(); ghostUpdate(); renderSK();
  setTimeout(()=>{ if(S.editing&&document.activeElement!==dlgIn){ dlgIn.focus(); ghostUpdate(); } },0);   // after a dialog closes
}
/* the block under the cursor back in its programming dialog (dialogs.js parseBlock / reopenSpec); storing it replaces the block */
function reopenBlock(d){
  const at=S.cursor, b=S.res.blocks[at]; if(!b||!DLG) return; d=d||DLG.parseBlock(b.raw);
  if(!d){ say('THIS BLOCK HAS NO DIALOG — EDIT IT AS TEXT'); return; }
  if(S.editing){ S.insertPending=false; S.editing=false; dlgIn.value=''; ghostShow(''); }
  startWiz(DLG.reopenSpec(d.id,d.v),at);
}

/* ================= ghost autosuggest in the block line (like zsh): low-contrast rest of a block, TAB takes it =================
   Empty line: the next thing the program still needs. Typing: your own program's lines first (newest first), then common blocks. */
const SUGG=['BLK FORM 0.1 Z X+0 Y+0 Z-20','BLK FORM 0.2 X+100 Y+100 Z+0','TOOL CALL 1 Z S2000','TOOL DEF 1 L+0 R+3','L Z+50 R0 FMAX M3','L X+0 Y+0 R0 FMAX',
  'L Z+2 R0 FMAX','L Z-2 R0 F150','L X+50 Y+0 RL F300','L X+0 Y+0 R0 F300','L Z+100 R0 FMAX M5','CC X+50 Y+50','C X+50 Y+50 DR+','CR X+50 Y+50 R+20 DR-',
  'CT X+50 Y+50','CP IPA+360 IZ-2 DR+','LP PR+20 PA+0 R0 F300','RND R5','CHF 5','APPR LCT X+0 Y+0 R5 RL F300','DEP LCT X-20 Y-20 R5 F1000',
  'CYCL DEF 200 DRILLING','CYCL CALL','M99','M30','M3','M5','M8','M9','LBL 1','LBL 0','CALL LBL 1','CALL LBL 1 REP 3/3','FN 0: Q1 = +0','Q1 = Q1 + 1','STOP'];
function nextNeeded(){
  const T=S.text.toUpperCase(), ls=lines(), prev=(ls[srcLine(S.cursor)-1]||'').toUpperCase();
  if(!/BLK\s+FORM\s+0\.1/.test(T)) return 'BLK FORM 0.1 Z X+0 Y+0 Z-20';
  if(!/BLK\s+FORM\s+0\.2/.test(T)) return 'BLK FORM 0.2 X+100 Y+100 Z+0';
  if(!/TOOL\s+CALL/.test(T)) return 'TOOL CALL '+((mtools()[3]||mtools()[0]||{t:1}).t)+' Z S2000';
  if(/TOOL\s+CALL/.test(prev)) return 'L Z+50 R0 FMAX M3';
  if(/CYCL\s+DEF|^\s*Q2\d\d\s*=/.test(prev)) return 'L X+0 Y+0 R0 FMAX M99';
  return '';
}
function suggestFor(typed){
  const t=typed.replace(/^\s+/,'').toUpperCase();
  if(!t) return nextNeeded();
  const own=lines().map(l=>l.replace(/^\s*\d+\s+/,'').replace(/\s*;.*$/,'').trim()).filter(Boolean).reverse();
  for(const c of own.concat(SUGG)){ const C=c.toUpperCase(); if(C.startsWith(t)&&C.length>t.length&&!/^(BEGIN|END)\s+PGM/.test(C)) return c; }
  return '';
}
let ghostEl=null;
function ghostEnsure(){
  if(ghostEl) return ghostEl;
  const wrap=document.createElement('span'); wrap.className='dlgwrap'; dlgIn.parentNode.insertBefore(wrap,dlgIn); wrap.appendChild(dlgIn);
  ghostEl=document.createElement('span'); ghostEl.className='ghost'; ghostEl.setAttribute('aria-hidden','true'); wrap.appendChild(ghostEl);
  return ghostEl;
}
function ghostShow(rest,typed){
  const g=ghostEnsure(); if(!rest){ g.innerHTML=''; g.dataset.full=''; return; }
  const cs=getComputedStyle(dlgIn); ['font','letterSpacing','paddingLeft','paddingTop','paddingRight','paddingBottom','borderLeftWidth','borderTopWidth'].forEach(k=>{ g.style[k]=cs[k]; });
  g.innerHTML=`<span class="gt">${esc(typed)}</span><span class="gs">${esc(rest)}</span>`;
}
function ghostUpdate(){
  if(!S.editing){ ghostShow(''); return; }
  const v=dlgIn.value, sug=suggestFor(v);
  if(!sug||dlgIn.selectionStart!==v.length&&v.length){ ghostShow(''); ghostEnsure().dataset.full=''; return; }
  const rest=v.trim()?sug.slice(v.replace(/^\s+/,'').length):sug;
  ghostShow(rest,v); ghostEl.dataset.full=sug;
}
function ghostAccept(){ const full=ghostEl&&ghostEl.dataset.full; if(!full) return false; dlgIn.value=full; dlgIn.setSelectionRange(full.length,full.length); ghostUpdate(); return true; }
dlgIn.addEventListener('input',ghostUpdate);
dlgIn.addEventListener('click',ghostUpdate);
function endEdit(accept){
  if(!S.editing) return;
  const val=dlgIn.value, pend=S.insertPending; S.insertPending=false; S.editing=false; dlgIn.disabled=true; dlgIn.value=''; ghostShow('');
  if(pend&&(!accept||!val.trim())){ const ls=lines(), i=srcLine(S.cursor); if(!(ls[i]||'').trim()){ ls.splice(i,1); setText(ls.join('\n')); moveCursor(i-1); } accept=false; }
  dlgIdle();
  if(accept){ const ls=lines(), i=srcLine(S.cursor), ind=(ls[i].match(/^\s*/)||[''])[0];
    ls[i]=(S.res.blocks[S.cursor]&&S.res.blocks[S.cursor].indent?ind:'')+val.trim(); edit(ls.join('\n'),S.cursor,'BLOCK '+nOf(S.cursor)+' STORED'); }
  document.activeElement&&document.activeElement.blur(); renderSK();
}
function insertBlock(){ const ls=lines(); let i=srcLine(S.cursor); if(/^\s*(\d+\s+)?END\s+PGM/i.test(ls[i]||'')) i--;
  ls.splice(i+1,0,''); edit(ls.join('\n'),i+1); S.insertPending=true; beginEdit(); }
function deleteBlock(){ const ls=lines(); if(ls.length<=1) return; const i=srcLine(S.cursor), n=nOf(S.cursor);
  ls.splice(i,1); edit(ls.join('\n'),S.cursor,'BLOCK '+n+' DELETED — CTRL+Z TO UNDO'); }
function copyBlock(){ const ls=lines(), i=srcLine(S.cursor); ls.splice(i+1,0,ls[i]); edit(ls.join('\n'),S.cursor+1,'BLOCK COPIED'); }
dlgIn.addEventListener('keydown',e=>{ if(/^[so]$/.test(cmdKey(e))) return;   // CTRL+S, CTRL+O: the handler of the whole page
  if(S.wiz){ if(wizKey(e)) e.preventDefault(); e.stopPropagation(); return; }
  if(S.editing&&((e.key==='Tab'&&!e.shiftKey)||(e.key==='ArrowRight'&&dlgIn.selectionStart===dlgIn.value.length))&&ghostEl&&ghostEl.dataset.full){ e.preventDefault(); ghostAccept(); e.stopPropagation(); return; }
  if(S.editing&&e.key==='F2'){ e.preventDefault(); e.stopPropagation(); reopenBlock(); return; }
  if(e.key==='Enter'){ e.preventDefault(); endEdit(true); }
  else if(e.key==='Escape'){ e.preventDefault(); endEdit(false); } e.stopPropagation(); });
function toggleRaw(){
  S.raw=!S.raw; raw.hidden=!S.raw; crt.hidden=S.raw;
  renderSK(); if(S.raw){ raw.value=S.text; raw.focus(); say('RAW TEXT — TAB TO RETURN'); }
  else { if(raw.value!==S.text) edit(raw.value,S.cursor,'PROGRAM RE-COMPILED'); try{ crt.focus({preventScroll:true}); }catch{} }   // focus stays in the program, TAB goes on from there
}
raw.addEventListener('keydown',e=>{ if(e.key==='Tab'){ e.preventDefault(); e.stopPropagation(); toggleRaw(); } });

/* ================= programs: open / new / delete / restore / save / load ================= */
function uniqueName(base){
  base=(base||'PGM').toUpperCase().replace(/\.H$/,'').replace(/[^A-Z0-9_]/g,'_').slice(0,16)||'PGM';
  let n=base+'.H', k=2; while(pg()[n]!=null){ n=base.slice(0,13)+'_'+k+'.H'; k++; } return n;
}
function openPgm(name){
  if(!name||pg()[name]==null) return;
  if(S.editing) endEdit(false);
  if(S.lesson&&name!==TEMP) endLesson(true);
  S.pgm=name; S.text=pg()[name]; raw.value=S.text; S.cursor=0; closeMgt(); compile(); persist();
  say('PGM '+name+' SELECTED');
  emit('program',{name,machine:S.machine});
}
/* a program handed in from outside (bridge.js: the web app's library). Same name = replaced, not renamed. */
function openExternal(name,text,{machine,tools}={}){
  if(machine&&MACHINES[machine]&&machine!==S.machine) setMachine(machine);
  if(Array.isArray(tools)){ S.tools[S.machine]=tools; }
  const n=String(name||'PGM').toUpperCase().replace(/\.[HI]$/,'').replace(/[^A-Z0-9_]/g,'_').slice(0,16)+'.H';
  if(pg()[n]==null){ pg()[n]=text; touchMeta(n,true); } else pg()[n]=text;
  delete UNDO[S.machine+':'+n]; delete REDO[S.machine+':'+n];
  openPgm(n); return n;
}
function addPgm(name,text,{open=true,project=true}={}){
  const n=uniqueName(name); pg()[n]=text; touchMeta(n,true);
  if(project&&S.active){ const p=S.projects.find(p=>p.id===S.active); if(p&&!p.pgms.some(r=>r.m===S.machine&&r.name===n)) p.pgms.push({m:S.machine,name:n}); }
  persist(); renderProjects(); if(open) openPgm(n); return n;
}
function deletePgm(name){
  if(!name) return;
  if(S.orig[S.machine][name]!=null){ say('BUILT-IN PROGRAM — USE RESTORE ORIGINAL INSTEAD'); return; }
  if(!confirm(X('Delete {n}? This cannot be undone.',{n:name}))) return;
  delete pg()[name]; if(S.meta[S.machine]) delete S.meta[S.machine][name]; S.projects.forEach(p=>{ p.pgms=p.pgms.filter(r=>!(r.m===S.machine&&r.name===name)); });
  if(S.pgm===name){ S.pgm=Object.keys(pg())[0]; S.text=pg()[S.pgm]; compile(); }
  S.mgtSel=Math.min(S.mgtSel,mgtNames().length-1); persist(); renderMgt(); renderProjects(); say(name+' DELETED');
}
function restoreOriginal(name){
  const o=S.orig[S.machine][name]; if(o==null){ say('NOT A BUILT-IN PROGRAM'); return; }
  if(pg()[name]===o){ say(name+' IS ALREADY ORIGINAL'); return; }
  if(S.pgm===name) edit(o,0,name+' RESTORED — CTRL+Z TO UNDO'); else { pg()[name]=o; persist(); say(name+' RESTORED'); }
  if(S.mgt) renderMgt();
}
function listing(text){                                  // numbered TNC listing, one block per line
  const m=M(); let r; try{ r=m.run(text); }catch(e){ return text; }
  return r.blocks.filter(b=>b.kind!=='BLANK').map(b=>b.indent?'  '+b.raw:b.n+' '+b.raw).join('\r\n')+'\r\n';
}
function saveH(){
  if(S.editing) endEdit(true);
  if(S.raw&&raw.value!==S.text) edit(raw.value);
  const name=S.pgm===TEMP?uniqueName('LESSON'):S.pgm;
  download(name,new Blob([listing(S.text)],{type:'text/plain'})); say('SAVED '+name);
}
let fileIn=null;
function loadFromDisk(){
  if(!fileIn){ fileIn=document.createElement('input'); fileIn.type='file'; fileIn.multiple=true; fileIn.accept='.h,.H,.i,.I,.txt,.nc,.zip,.t,.T,.json';
    fileIn.hidden=true; document.body.appendChild(fileIn); fileIn.onchange=()=>{ importFiles([...fileIn.files]); fileIn.value=''; }; }
  fileIn.click();
}
const cleanPgm=t=>String(t).replace(/\r/g,'').split('\n').map(l=>l.replace(/\s*~\s*$/,'')).join('\n').trim();
/* .H / .I programs, a project or profile .zip, a TOOL.T or a profile .json — all land here */
async function importFiles(files){
  if(!files.length) return;
  let last=null, n=0, renamed=0; const texts=[];
  for(const f of files){
    let res;
    try{ res=window.TNC_PROFILE?await TNC_PROFILE.readFile(f):{kind:'programs',files:[{name:f.name,text:await f.text(),machine:null}]}; }
    catch(e){ say('CANNOT READ '+f.name+': '+(e.message||e)); continue; }
    if(res.kind==='profile'){ openProfile(); profImportAsk(res.profile,f.name); return; }
    if(res.kind==='tools'){ mergeTools(res.tools); say('TOOL TABLE '+f.name+' — '+res.tools.length+' TOOLS LOADED'); continue; }
    if(res.kind!=='programs'){ say('UNKNOWN FILE '+f.name); continue; }
    for(const pf of res.files){
      const keep=S.machine; if(pf.machine&&MACHINES[pf.machine]) S.machine=pf.machine;
      const want=uniqueName(pf.name.replace(/\.[^.]+$/,'')), exact=pf.name.toUpperCase().replace(/\.[^.]+$/,'').replace(/[^A-Z0-9_]/g,'_').slice(0,16)+'.H';
      if(want!==exact) renamed++;
      const nm=addPgm(pf.name.replace(/\.[^.]+$/,''),cleanPgm(pf.text),{open:false}); texts.push(pf.text);
      if(S.machine===keep) last=nm; S.machine=keep; n++;
    }
  }
  const added=toolsFor(texts);                     // a program from another control brings its tools along
  if(last) openPgm(last);
  if(n) say(n+' PROGRAM(S) LOADED'+(renamed?' · '+renamed+' RENAMED (NAME TAKEN)':'')+(added?' · '+added+' TOOL(S) ADDED TO YOUR TABLE — CHECK RADII':''));
  if(S.mgt) renderMgt();
}
const colPgm=document.querySelector('.col-pgm');
colPgm.addEventListener('dragover',e=>{ e.preventDefault(); });
colPgm.addEventListener('drop',e=>{ e.preventDefault(); importFiles([...(e.dataTransfer.files||[])]); });
$('b-save').onclick=saveH;

/* ================= PGM MGT ================= */
const mgtEl=$('mgt');
const mgtNames=()=>Object.keys(pg()).filter(n=>n!==TEMP);
function openMgt(){ if(S.tt) closeTT(); if(S.wiz) wizCancel(); if(S.editing) endEdit(false); if(S.raw) toggleRaw(); S.running=false; S.mgt=true;
  S.mgtSel=Math.max(0,mgtNames().indexOf(S.pgm)); plist.hidden=true; $('flow').hidden=true; mgtEl.hidden=false;
  renderMgt(); renderSK(); $('pgm-path').textContent='TNC:\\  PROGRAMS'; setState('PROGRAMS'); showPane('pgm'); }
function closeMgt(){ if(!S.mgt) return; S.mgt=false; mgtEl.hidden=true; plist.hidden=S.flowView&&!!FLOW; $('flow').hidden=!(S.flowView&&FLOW);
  renderSK(); $('pgm-path').textContent='TNC:\\'+S.pgm; setState('READY'); }
function renderMgt(){
  const names=mgtNames();
  mgtEl.innerHTML=`<div class="mhd"><span class="lh">${esc(X('FILE NAME'))}${TNC_PARTS.help('mgt.marks','mgt.d')}</span><span style="text-align:right">BYTES</span><span>STATUS</span><span>PROJECT</span></div>`+
    names.map((n,i)=>{ const t=pg()[n], o=S.orig[S.machine][n];
      const st=(n===S.pgm?'S':' ')+(o==null?'+':(t!==o?'*':' '));
      const pj=S.projects.filter(p=>p.pgms.some(r=>r.m===S.machine&&r.name===n)).map(p=>p.name).join(', ')||'—';
      return `<div class="mrow${i===S.mgtSel?' sel':''}"${i===S.mgtSel?' aria-current="true"':''} data-i="${i}"><span>${esc(n)}</span><span class="by">${t.length}</span><span class="st">${st}</span><span class="pj">${esc(pj)}</span></div>`; }).join('')+
    `<div class="mft">TNC:\\ · ${M().label} · ${names.length} ${esc(X('FILES'))}<div class="khint">${esc(X('S SELECTED · * MODIFIED · + YOURS'))}<br>`+
    `${esc(X('↑ ↓ SELECT · ENT OPEN · N NEW · L LOAD FROM PC · R RESTORE ORIGINAL · DEL DELETE · ESC BACK'))}<br>`+
    `${esc(X('DROP .H FILES ANYWHERE ON THIS PANEL TO LOAD THEM'))}</div></div>`;
  const sel=mgtEl.querySelector('.mrow.sel'); if(sel) sel.scrollIntoView({block:'nearest'});
}
mgtEl.addEventListener('click',e=>{ const r=e.target.closest('.mrow'); if(!r) return;
  const i=+r.dataset.i; if(i===S.mgtSel) openPgm(mgtNames()[i]); else { S.mgtSel=i; renderMgt(); } });
function mgtKey(e){
  const n=mgtNames().length, k=e.key;
  if(k==='ArrowUp'||k==='ArrowDown'){ e.preventDefault(); S.mgtSel=(S.mgtSel+(k==='ArrowUp'?n-1:1))%n; renderMgt(); announce(mgtNames()[S.mgtSel]+' · '+(S.mgtSel+1)+' / '+n); }
  else if(k==='Enter'){ e.preventDefault(); openPgm(mgtNames()[S.mgtSel]); }
  else if(k==='Escape'||k==='m'||k==='M'){ e.preventDefault(); closeMgt(); }
  else if(k==='n'||k==='N'){ e.preventDefault(); closeMgt(); openNew(); }
  else if(k==='l'||k==='L'){ e.preventDefault(); loadFromDisk(); }
  else if(k==='r'||k==='R'){ e.preventDefault(); restoreOriginal(mgtNames()[S.mgtSel]); }
  else if(k==='Delete'||k==='Backspace'||k==='d'||k==='D'){ e.preventDefault(); deletePgm(mgtNames()[S.mgtSel]); }
}
$('b-mgt').onclick=()=>S.mgt?closeMgt():openMgt();

/* ================= projects ================= */
function renderProjects(){
  const act=S.projects.find(p=>p.id===S.active);
  $('proj-t').textContent=S.projects.length+(act?' · '+act.name:'');
  $('proj').innerHTML=S.projects.length?S.projects.map(p=>`<div class="prow${p.id===S.active?' on':''}">
      <input type="radio" name="proj" value="${p.id}"${p.id===S.active?' checked':''} aria-label="Make ${esc(p.name)} active">
      <span class="nm" data-tip="${esc(p.name)}">${esc(p.name)}</span><span class="ct">${p.pgms.length} PGM</span>
      <span><button data-zip="${p.id}" data-tip="${esc(X('Download as .zip'))}">ZIP</button> <button data-del="${p.id}" data-tip="${esc(X('Delete project'))}" aria-label="${esc(X('Delete project'))}">×</button></span></div>`).join('')
    :`<p class="note">${esc(X('No projects yet. Create one and every program you make lands in it.'))}</p>`;
}
$('proj').addEventListener('change',e=>{ if(e.target.name==='proj'){ S.active=e.target.value; persist(); renderProjects(); } });
$('proj').addEventListener('click',e=>{
  const z=e.target.closest('[data-zip]'), d=e.target.closest('[data-del]');
  if(z) zipProject(z.dataset.zip);
  if(d){ const p=S.projects.find(p=>p.id===d.dataset.del); if(p&&confirm(X('Delete project "{n}"? Its programs stay on the control.',{n:p.name}))){
    S.projects=S.projects.filter(x=>x!==p); if(S.active===p.id) S.active=(S.projects[0]||{}).id||null; persist(); renderProjects(); if(S.mgt) renderMgt(); } }
});
$('b-proj-new').onclick=()=>{ const inp=$('proj-name'), name=inp.value.trim()||('PROJECT '+(S.projects.length+1));
  const p={id:Date.now().toString(36),name:name.slice(0,40),created:new Date().toISOString(),pgms:[]};
  S.projects.push(p); S.active=p.id; inp.value=''; GCDraft.clear(inp); persist(); renderProjects(); say('PROJECT "'+p.name+'" ACTIVE'); };
$('proj-name').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); $('b-proj-new').click(); } });
$('b-proj-add').onclick=()=>addToProject(S.pgm);
function addToProject(name){
  const p=S.projects.find(p=>p.id===S.active); if(!p){ say('CREATE A PROJECT FIRST'); return; }
  if(!name||name===TEMP){ say('NOTHING TO ADD'); return; }
  if(p.pgms.some(r=>r.m===S.machine&&r.name===name)){ say(name+' IS ALREADY IN '+p.name); return; }
  p.pgms.push({m:S.machine,name}); persist(); renderProjects(); if(S.mgt) renderMgt(); say(name+' ADDED TO '+p.name);
}
function zipProject(id){
  const p=S.projects.find(p=>p.id===id); if(!p) return;
  if(!window.JSZip){ say('ZIP LIBRARY MISSING FROM THIS BUILD'); return; }
  const z=new JSZip(), keep=S.machine, names=[];
  p.pgms.forEach(r=>{ const t=(S.pgms[r.m]||{})[r.name]; if(t==null) return;
    const prev=S.machine; S.machine=r.m; const lst=listing(t); S.machine=prev;
    z.file((r.m!=='426'?'TNC'+r.m+'/':'')+r.name,lst); names.push(r.name+'  ('+(MACHINES[r.m]||{}).label+')'); });
  S.machine=keep;
  z.file('README.txt',[p.name,'Exported '+new Date().toISOString().slice(0,16).replace('T',' ')+' from the TNC 426 Simulator','',
    'Programs:',...names.map(n=>'  '+n),'','Numbered TNC listing format, CRLF line ends.',
    'Simulator output only - prove out any program on the real machine the usual way.','',
    '(c) 2026 TNC 426 Simulator contributors'].join('\r\n'));
  z.generateAsync({type:'blob'}).then(b=>{ download(p.name.replace(/[^\w.-]+/g,'_')+'.zip',b); say('PROJECT ZIP SAVED — '+names.length+' PROGRAM(S)'); });
}

/* ================= flow view (flow.js) ================= */
let FLOW=null;
function flowUpdate(){ if(FLOW&&S.flowView&&S.res) try{ FLOW.update(S.res,S.ex); flowHighlight(); }catch(e){} }
function flowHighlight(){ if(FLOW&&S.flowView) try{ FLOW.highlight(S.running?S.execB:S.cursor); }catch(e){} }
function toggleFlow(){
  if(!window.TNC_FLOW){ say('FLOW VIEW IS NOT IN THIS BUILD YET'); return; }
  if(!FLOW){ try{ FLOW=TNC_FLOW.create($('flow'),{}); FLOW.onSelect=i=>{ moveCursor(i); if(S.mode!=='edit'){ followCursor(); return; } const s=S.segs.find(x=>x.block===i); if(s&&TIER.paid()) seek(s.t0+1e-6,false); }; }
    catch(e){ say('FLOW VIEW FAILED TO START'); return; } }
  S.flowView=!S.flowView; if(S.mgt) closeMgt();
  plist.hidden=S.flowView; $('flow').hidden=!S.flowView; $('b-view').setAttribute('aria-pressed',S.flowView); pathDraw();
  if(S.flowView) flowUpdate(); writePrefs(); showPane('pgm'); renderSK();
}
$('b-view').onclick=toggleFlow;
if(!window.TNC_FLOW) $('b-view').hidden=$('b-path').hidden=true;
/* the current block as a small drawing over the listing (docs/UI-STANDARD.md, rule 10): the same drawing as in the flow view.
   Settings > View and effects: 'auto' = where there is room (700 px of height), 'show', 'hide'; the button over the listing and J switch it */
let pathSig='';
function pathOn(){ const v=SET?SET.get('path'):'auto'; return v==='show'||(v==='auto'&&innerHeight>=700); }
function pathDraw(force){ if(!window.TNC_FLOW||!S.res) return; const on=pathOn(), box=$('pathbox'), show=on&&!S.flowView&&!S.mgt&&!S.tt&&!S.raw&&!S.wiz;
  $('b-path').setAttribute('aria-pressed',String(on)); if(box.hidden===show) box.hidden=!show; if(!show){ pathSig=''; return; }
  const i=S.running?S.execB:S.cursor, b=S.res.blocks[i], sig=i+'|'+LANG()+'|'+REDUCED; if(!b||(!force&&sig===pathSig)) return; pathSig=sig;
  /* a block that moves nothing: the whole program's path instead (up to 1500 moves), so the drawing is never empty */
  const own=S.segs.filter(x=>x.block===i), all=!own.length&&S.segs.length<=1500, segs=all?S.segs:own, d=$('path-d'); d.textContent='';
  if(segs.length){ const v=TNC_FLOW.pathSVG(S.ex,all?[...new Set(segs.map(x=>x.block))]:[i],{width:Math.max(110,Math.min(220,d.clientWidth||150)),height:94,reducedMotion:REDUCED||S.running}); v.setAttribute('role','img'); v.setAttribute('aria-label',all?T('path.all'):T('path.alt').replace('{n}',b.n??i)); d.appendChild(v); }
  const len=segs.reduce((a,x)=>a+Math.hypot(x.b.x-x.a.x,x.b.y-x.a.y,x.b.z-x.a.z),0), t=segs.reduce((a,x)=>a+x.t1-x.t0,0);
  $('path-t').innerHTML=`<b>${esc(shown(String(b.raw||'').trim().slice(0,60)))}</b><span class="sub">${all?esc(T('path.none'))+'. '+esc(T('path.all'))+': ':''}${segs.length?esc(shown(len.toFixed(1))+' mm · '+shown(t.toFixed(1))+' s'):esc(T('path.none'))}</span>`; }
function pathToggle(){ const on=!pathOn(); if(SET) SET.set('path',on?'show':'hide'); say(T('set.path')+': '+T(on?'holder.show':'holder.hide')); }
$('b-path').onclick=pathToggle;

/* ================= lessons: the coach ================= */
const coach=$('coach');
{ const tp=document.querySelector('.tp'), sc=tp&&tp.querySelector('.scrub'); if(tp) tp.insertBefore(coach,sc?sc.nextSibling:tp.firstChild); }   // the lesson text replaces the run controls, never the 3-D view
function lessonsOf(){ return M().lessons||window.TNC_LESSONS||null; }
function stepsFor(kind,L){
  if(kind==='learn') return L.steps.map(s=>({say:s.say,program:s.program,focus:s.focus,run:s.run}));
  return [
    {say:`**${L.title}**\n\n${L.blurb}\n\nPress **Next**: it runs, and you watch.`,program:L.broken,focus:null,run:false},
    {say:L.story+(L.silentNote?'\n\n'+L.silentNote:''),program:null,focus:null,run:true},
    {say:'**Why it happened**\n\n'+L.why,program:null,focus:null,run:false},
    {say:'**The fix** — loaded and running now.',program:L.fix,focus:null,run:true},
    {say:'**The rule**\n\n'+L.rule,program:null,focus:null,run:false}];
}
function startLesson(kind,idx){
  const Ls=lessonsOf(); if(!Ls) return; const L=(kind==='learn'?Ls.learn:Ls.breakit)[idx]; if(!L) return;
  closeModal(); if(S.mgt) closeMgt();
  S.lesson={kind,idx,L,steps:stepsFor(kind,L),i:0,prev:S.lesson?S.lesson.prev:S.pgm};
  coach.hidden=false; document.querySelector('.tp').classList.add('lesson'); $('coach-k').textContent=T(kind==='learn'?'coach.learn':'coach.break');
  $('coach-t').textContent=L.title;
  coachStep(0); showPane('gfx');
}
function coachStep(i){
  const Ls=S.lesson; if(!Ls) return; i=clamp(i,0,Ls.steps.length-1); Ls.i=i; const st=Ls.steps[i];
  if(st.program){ pg()[TEMP]=st.program; S.pgm=TEMP; S.text=st.program; raw.value=S.text; S.cursor=0; compile(); }
  S.focus=st.focus||null;
  if(S.focus&&S.focus.length){ const bi=S.res.blocks.findIndex(b=>b.n===S.focus[0]&&!b.indent); if(bi>=0) S.cursor=bi; }
  markRows();
  $('coach-bd').innerHTML=md(st.say); $('coach-bd').scrollTop=0;
  $('coach-pg').textContent=(i+1)+' / '+Ls.steps.length;
  $('coach-back').disabled=i===0; $('coach-next').textContent=T(i===Ls.steps.length-1?'coach.finish':'coach.next');
  if(st.run){ reset(); if(S.speed===0) setSpeed(16,true); start(); } else if(st.program){ reset(); }
}
function endLesson(silent){
  if(!S.lesson) return; const prev=S.lesson.prev; S.lesson=null; S.focus=null; coach.hidden=true; document.querySelector('.tp').classList.remove('lesson');
  delete pg()[TEMP]; if(!silent){ S.pgm=pg()[prev]!=null?prev:Object.keys(pg())[0]; S.text=pg()[S.pgm]; raw.value=S.text; S.cursor=0; compile(); }
}
$('coach-x').onclick=()=>endLesson(false);
$('coach-back').onclick=()=>coachStep(S.lesson.i-1);
$('coach-next').onclick=()=>{ if(S.lesson.i>=S.lesson.steps.length-1){ lessonDone(S.lesson.kind,S.lesson.idx,S.lesson.L); endLesson(false); say('LESSON DONE'); } else coachStep(S.lesson.i+1); };
const LESSON_LS='tnc.lessons.v1';
function lessonsDone(){ try{ const o=JSON.parse(local.get(LESSON_LS)||'{}'); return o&&typeof o==='object'?o:{}; }catch{ return {}; } }
const lessonKey=(kind,idx,L)=>kind+':'+((L&&L.id)||idx);
function lessonDone(kind,idx,L){ const o=lessonsDone(); o[lessonKey(kind,idx,L)]=1; local.set(LESSON_LS,JSON.stringify(o)); }

/* ================= modals ================= */
let openModalEl=null;
let modalReturn=null, lastReturn=null;
function openModal(id){ const ev=window.event, by=ev?.type==='click'&&ev.target.closest?.('button');   // Safari gives a clicked button no focus: the event names the opener
  const inside=by&&by.closest('.modal'), back=openModalEl||inside?modalReturn||lastReturn:by||document.activeElement; closeModal(true); closeDrawer(true); tipHide(); TNC_PARTS.close();   // from one dialog into the next: the way back stays the first one's
  const m=$(id); m.hidden=false; openModalEl=m; modalReturn=back; S.running=false; setInert(true);
  const f=m.querySelector('[data-close]'); f&&f.focus(); }
function closeModal(keep){ if(!openModalEl) return; openModalEl.hidden=true; openModalEl=null; setInert(false);
  if(keep) return; const r=modalReturn; lastReturn=r; modalReturn=null; restoreFocus(r); }
/* background of a modal: not clickable, not focusable, not read */
function setInert(on){ ['.app','#scrim'].forEach(q=>{ const el=document.querySelector(q); if(el) el.inert=on; }); }
function restoreFocus(el){ if(!el||el===document.body) return;
  const ok=el.isConnected&&(el.checkVisibility?el.checkVisibility({visibilityProperty:true}):el.offsetParent!==null)&&!el.closest('[inert]');
  const t=ok?el:(isPhone()&&$('b-menu').offsetParent?$('b-menu'):null), c=clicked.has(t); if(t) try{ t.focus({preventScroll:true}); if(c) clicked.add(t); }catch(e){} }
/* Tab stays inside an open modal (WAI-ARIA dialog pattern) */
document.addEventListener('keydown',e=>{ if(e.key!=='Tab'||!openModalEl) return;
  const card=openModalEl.querySelector('.mcard')||openModalEl;
  const f=[...card.querySelectorAll('button,[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!f.length) return; const first=f[0], lastF=f[f.length-1];
  if(!card.contains(document.activeElement)){ e.preventDefault(); first.focus(); }
  else if(e.shiftKey&&document.activeElement===first){ e.preventDefault(); lastF.focus(); }
  else if(!e.shiftKey&&document.activeElement===lastF){ e.preventDefault(); first.focus(); } },true);
document.querySelectorAll('.modal').forEach(m=>{
  m.addEventListener('click',e=>{ if(e.target===m||e.target.closest('[data-close]')) closeModal(); });
});

/* ---------- HELP ---------- */
let helpTab='learn';
function openHelp(tab){ helpTab=tab||helpTab; openModal('m-help'); renderHelp(); }
$('help-tabs').addEventListener('click',e=>{ const b=e.target.closest('[data-tab]'); if(b){ helpTab=b.dataset.tab; renderHelp(); } });
function renderHelp(){
  TNC_PARTS.tabs($('help-tabs'),$('help-body'),helpTab);
  const Ls=lessonsOf(), body=$('help-body'); body.onclick=null;
  $('help-q').innerHTML={learn:()=>TNC_PARTS.help('help.learn','help.learn.lead'),break:()=>TNC_PARTS.help('help.break','help.break.lead')}[helpTab]?.()||'';
  if(helpTab==='ai'){ body.innerHTML=`<div class="prose"><p>${esc(T('help.ai.body'))}</p></div><div class="actrow"><button class="cbtn pri" type="button" id="help-ai-go">${esc(T('help.ai.go'))}</button></div>`; $('help-ai-go').onclick=()=>openNew('ai'); return; }   // AI lives in New program › AI (aigen.js); the key is on the server
  if(helpTab==='keys'){ body.innerHTML='<div class="klist">'+KEYS.map(([k,d])=>`<div><kbd>${esc(X(k))}</kbd><span>${esc(X(d))}</span></div>`).join('')+'</div>'; return; }
  { const HX=window.TNC_HELP_TABS&&window.TNC_HELP_TABS[helpTab]; if(HX){ HX(body,UIAPI); return; } }   // a tab a module added (jobs/jobs-ui.js)
  if(!Ls){ body.innerHTML=`<div class="prose"><p>${esc(T('help.none'))}</p></div>`; return; }
  if(helpTab==='learn'||helpTab==='break'){
    const learn=helpTab==='learn', list=learn?Ls.learn:Ls.breakit, kind=learn?'learn':'breakit', done=lessonsDone();
    body.innerHTML=`<div class="lgrid">${list.map((L,i)=>`<button type="button" class="lcard ${learn?'learn':'break'}" data-i="${i}"><span class="n">${esc(T(learn?'help.lesson':'help.pitfall'))} ${i+1}</span><span class="t" lang="en">${esc(L.title)}</span>${done[lessonKey(kind,i,L)]?`<span class="dn">✓ ${esc(T('help.done'))}</span>`:''}<span class="b" lang="en">${esc(L.blurb||'')}</span></button>`).join('')}</div>`;
    body.onclick=e=>{ const c=e.target.closest('.lcard'); if(c) startLesson(kind,+c.dataset.i); };
    return;
  }
  body.innerHTML='<div class="prose help-manual" lang="en">'+(Ls.manual||[]).map(sec=>`<details><summary>${esc(sec.title)}</summary>${md(sec.body)}`+
    (sec.rows&&sec.rows.length?`<div class="tblw"><table><thead><tr>${sec.rows[0].map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
      sec.rows.slice(1).map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'')+(sec.keys?`<div class="actrow"><button class="cbtn" type="button" data-keys-go lang="${(LOCALES[LANG()]||{html:'en'}).html}">${esc(T('help.keys.go'))}</button></div>`:'')+'</details>').join('')+'</div>';
  body.onclick=e=>{ if(e.target.closest('[data-keys-go]')) openHelp('keys'); };
}
$('b-help').onclick=()=>openHelp();
$('help-setup').onclick=()=>{ closeModal(true); setupOpen(0); };

/* ---------- NEW PROGRAM ---------- */
/* NEW PROGRAM: one dialog, two tabs. Manual = the name, then block by block; AI = describe the part: that view is aigen.js, mounted into #new-ai. */
function openNew(which){ openModal('m-new'); newGo(which||'scratch'); }
function newGo(w,byKey){
  w=w==='ai'?'ai':'scratch';
  [...$('new-tabs').children].forEach(b=>{ b.setAttribute('aria-selected',b.dataset.go===w); });
  $('new-scratch').hidden=w!=='scratch'; $('new-ai').hidden=w!=='ai';
  if(w==='scratch'&&!byKey) $('ns-name').focus();   // the AI view (aigen.js) takes the focus itself when its panel is shown; a tab chosen with the arrows keeps it
}
$('new-tabs').addEventListener('click',e=>{ const g=e.target.closest('[data-go]'); if(g) newGo(g.dataset.go,!e.detail); });
$('ns-go').onclick=()=>{
  const name=($('ns-name').value.trim()||'MY_PART').toUpperCase().replace(/[^A-Z0-9_]/g,'_').slice(0,16);
  const txt=[`BEGIN PGM ${name} MM`,`END PGM ${name} MM`].join('\n');     // what the control creates: nothing else
  GCDraft.clear($('ns-name')); closeModal(); addPgm(name,txt); setMode('edit'); moveCursor(0); showPane('pgm'); insertBlock();
  say('NEW PROGRAM — TYPE A BLOCK · TAB TAKES THE GREY SUGGESTION · ENT STORES · I INSERTS THE NEXT');
};

/* ---------- DEV ---------- */
let devTab='features';
const DEVTXT={features:()=>window.TNC_DEVLOG,history:()=>window.TNC_HISTORY};
function renderDev(){ TNC_PARTS.tabs($('dev-tabs'),$('dev-body'),devTab);
  $('dev-doc').innerHTML=TNC_PARTS.docHTML((DEVTXT[devTab]&&DEVTXT[devTab]())||'Not written yet.'); $('dev-doc').parentElement.scrollTop=0; }
$('dev-tabs').addEventListener('click',e=>{ const b=e.target.closest('[data-tab]'); if(b){ devTab=b.dataset.tab; renderDev(); } });
function openDev(){ openModal('m-dev'); renderDev(); }

/* ================= PROFILE: name, autosave, export / import, tool table ================= */
function profChip(saved){
  const b=$('b-prof'); if(!b) return;
  b.textContent=(PROF&&PROF.name)?PROF.name:T('prof.who');
  const t=PSTORE.lastSaved; b.setAttribute('data-tip',(PROF&&PROF.name?PROF.name+' · ':'')+(t?X('autosaved {t}',{t:t.toLocaleTimeString()}):X('not saved yet'))+(saved===false?' · '+X('STORAGE BLOCKED — EXPORT TO KEEP YOUR WORK'):''));
  b.classList.toggle('warn',saved===false);
  if(openModalEl===$('m-prof')) { const st=$('prof-saved'); if(st) st.textContent=t?X('Autosaved {t} — in this browser',{t:t.toLocaleTimeString()}):X('Not saved yet'); }
}
function openProfile(){ openModal('m-prof'); renderProfile(); }
function profCounts(){ let pg_=0; for(const id in S.pgms) for(const n in S.pgms[id]) if(n!==TEMP&&S.pgms[id][n]!==S.orig[id][n]) pg_++;
  return {programs:pg_, projects:S.projects.length, tools:Object.values(S.tools).reduce((a,t)=>a+(t||[]).length,0)}; }
function renderProfile(){
  const c=profCounts(), t=PSTORE.lastSaved;
  $('prof-body').innerHTML=`<div class="prose">${PROF&&PROF.name?'':`<h3>${esc(X('Welcome. What\'s your name?'))}</h3><p>${esc(X('Everything you make — programs, projects, tools, settings — is kept under your name in this browser and saved automatically. Export it to move it to another computer.'))}</p>`}</div>
<div class="fgrid" style="max-width:760px">
 <label class="fld wide"><span>${esc(X('YOUR NAME'))}</span><input id="prof-name" data-autosave-exempt="saved to the profile on every keystroke" maxlength="40" autocomplete="name" spellcheck="false" value="${esc(PROF&&PROF.name||'')}" placeholder="${esc(X('your name'))}"></label>
</div>
<p class="note" id="prof-saved" style="margin:8px 0 0">${esc(t?X('Autosaved {t} — in this browser',{t:t.toLocaleTimeString()}):X('Not saved yet'))}</p>
<p class="note" style="margin:4px 0 0">${esc(X('{p} program(s) of yours · {j} project(s) · {t} tool(s) of yours · machines: {m}',{p:c.programs,j:c.projects,t:c.tools,m:Object.values(MACHINES).map(m=>m.label).join(', ')}))}</p>

<div class="actrow"><button class="cbtn" id="prof-dldir">${esc(X('Downloads folder…'))}</button><span class="note" id="prof-dlnote">${esc(X(window.showDirectoryPicker?'Pick your Downloads folder once: files go to TNC-SIMULATOR/AI-GEN, USER-GEN, SETTINGS, TOOL-TABLES.':'This browser saves to Downloads as TNC-SIMULATOR_AI-GEN_… (Chrome/Edge can write the folders).'))}</span></div>
<div class="actrow"><button class="cbtn pri" id="prof-export">${esc(X('Export profile (.zip)'))}</button><button class="cbtn" id="prof-import">${esc(X('Import…'))}</button>
 <button class="cbtn" id="prof-new">${esc(X('Start a new profile…'))}</button></div>
<div id="prof-ask"></div>
<p class="note" style="margin-top:14px">${esc(X('The tool list (TOOL.T) is under Tools, next to Save .H, or key T.'))}</p>`;
  const nm=$('prof-name');
  nm.addEventListener('input',()=>{ PROF.name=nm.value.trim().slice(0,40); profChip(); persist(); });
  nm.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); nm.blur(); } });
  $('prof-export').onclick=exportProfile;
  $('prof-dldir').onclick=pickDlDir;
  $('prof-import').onclick=loadFromDisk;
  $('prof-new').onclick=newProfile;
  if(!(PROF&&PROF.name)) setTimeout(()=>nm.focus(),30);
}
function toolTableHTML(){
  return `<div class="tblw"><table class="ttab"><thead><tr><th>T</th><th>${esc(X('NAME'))}</th><th>L</th><th>R</th><th><span class="sr-only">${esc(X('Remove your entry'))}</span></th></tr></thead><tbody>${
  mtools().map(x=>`<tr data-t="${x.t}"${x.mine?' class="mine"':''}${x.t===curToolT?' data-cur="1"':''}><td>${x.t}${x.mine?' *':''}</td><td><input data-k="name" data-autosave="tool-${S.machine}-${x.t}-name" data-autosave-commit value="${esc(x.name)}" maxlength="16" aria-label="T${x.t} ${esc(X('name'))}"></td>
   <td><input data-k="l" data-autosave="tool-${S.machine}-${x.t}-l" data-autosave-commit inputmode="decimal" value="${(+x.l).toFixed(3)}" aria-label="T${x.t} ${esc(X('length'))}"></td><td><input data-k="r" data-autosave="tool-${S.machine}-${x.t}-r" data-autosave-commit inputmode="decimal" value="${(+x.r).toFixed(3)}" aria-label="T${x.t} ${esc(X('radius'))}"></td>
   <td>${x.mine?`<button data-del="${x.t}" data-tip="${esc(X('Remove your entry'))}" aria-label="${esc(X('Remove your entry'))} T${x.t}">×</button>`:''}</td></tr>`).join('')}</tbody></table></div>
<div class="actrow"><label class="fld" style="flex-direction:row;align-items:center;gap:6px"><span>T</span><input data-tt="new" data-autosave="new-tool" inputmode="numeric" style="width:70px" aria-label="${esc(X('New tool number'))}"></label>
 <button class="cbtn" data-tt="add">${esc(X('Add tool'))}</button><button class="cbtn" data-tt="missing">${esc(X('Add tools this program calls'))}</button>
 <button class="cbtn" data-tt="import">${esc(X('Import TOOL.T'))}</button><button class="cbtn" data-tt="export">${esc(X('Export TOOL.T'))}</button></div>`;
}
function wireToolTable(root,rerender){
  root.querySelectorAll('[data-tt]').forEach(b=>{ const k=b.dataset.tt; if(k==='new') return; b.onclick=()=>{
    if(k==='add'){ const t=parseInt(root.querySelector('[data-tt=new]').value,10); if(!(t>=0&&t<=32767)){ say('TOOL NUMBER 0–32767'); return; } mergeTools([{t,name:'T'+t,l:0,r:3}],true); GCDraft.clear(root.querySelector('[data-tt=new]')); }
    else if(k==='missing') addMissingTools();
    else if(k==='import') loadFromDisk();
    else if(k==='export'&&window.TNC_PROFILE) download('TOOL_TNC'+S.machine+'.T',new Blob([TNC_PROFILE.toolT(mtools())],{type:'text/plain'}),'TOOL-TABLES'); }; });
  const tb=root.querySelector('.ttab'); if(!tb) return;
  tb.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.matches('input')) e.target.blur(); });
  tb.addEventListener('change',e=>{ const inp=e.target.closest('input'); if(!inp) return; const tr=inp.closest('tr'), t=+tr.dataset.t;
    const cur=mtools().find(x=>x.t===t); if(!cur){ GCDraft.clear(inp); return; } const v=inp.dataset.k==='name'?inp.value.trim().toUpperCase().slice(0,16)||('T'+t):parseFloat(String(inp.value).replace(',','.'));
    if(inp.dataset.k!=='name'&&!isFinite(v)){ GCDraft.clear(inp); say('NOT A NUMBER'); rerender(); return; }
    if(inp.dataset.k==='r'&&v<0){ GCDraft.clear(inp); say('RADIUS MUST BE ≥ 0'); rerender(); return; }
    // the draft goes only once the profile is stored: a reload before that restores it and commits it again
    const key=inp.getAttribute('data-autosave'); const e2={t,name:cur.name,l:+cur.l,r:+cur.r}; e2[inp.dataset.k]=v; mergeTools([e2],true);
    persistNow().then(r=>{ if(r) GCDraft.clear(document.querySelector('.ttab [data-autosave="'+key+'"]')||inp); }); });
  tb.addEventListener('click',e=>{ const d=e.target.closest('[data-del]'); if(!d) return; const t=+d.dataset.del;
    S.tools[S.machine]=(S.tools[S.machine]||[]).filter(x=>x.t!==t); persist(); curToolT=null; compile(); rerender(); say('T'+t+' REMOVED FROM YOUR TABLE'); });
}
function mergeTools(list,quiet){
  if(!S.tools[S.machine]) S.tools[S.machine]=[]; const mine=S.tools[S.machine];
  list.forEach(n=>{ const i=mine.findIndex(x=>x.t===n.t); const e={t:n.t,name:String(n.name||'T'+n.t).toUpperCase().slice(0,16),l:+n.l||0,r:+n.r||0}; if(i>=0) mine[i]=e; else mine.push(e); });
  persist(); curToolT=null; compile(); if(openModalEl===$('m-prof')) renderProfile(); if(S.tt) renderTT(); if(!quiet) say(list.length+' TOOL(S) IN YOUR TABLE');
}
/* uploaded programs: every TOOL CALL number missing from the table gets an entry (radius from ";T5 D=+8" or TOOL DEF, else R3) */
function toolsFor(texts){
  const have=new Set(mtools().map(t=>t.t)), add={};
  texts.forEach(t=>{ const hint={}, def=new Set();
    t.split(/\r?\n/).forEach(l=>{ let m=/;\s*T(\d+)\s+D=\s*([+-]?\d+\.?\d*)/i.exec(l); if(m) hint[+m[1]]=Math.abs(parseFloat(m[2]))/2;
      m=/TOOL\s+DEF\s+(\d+)\s+L/i.exec(l); if(m) def.add(+m[1]); });
    t.split(/\r?\n/).forEach(l=>{ const m=/TOOL\s+CALL\s+(\d+)/i.exec(l); if(!m) return; const n=+m[1];
      if(n&&!have.has(n)&&!def.has(n)&&!add[n]) add[n]={t:n,name:'T'+n+(hint[n]!=null?'_D'+(hint[n]*2):''),l:0,r:hint[n]!=null?hint[n]:3}; }); });
  const list=Object.values(add); if(list.length) mergeTools(list,true); return list.length;
}
/* tools called by the program but missing from the table: radius from a CAM comment (";T5 D=+8") when there is one */
function addMissingTools(){
  const miss=[...new Set((S.res.errors||[]).map(e=>(/^TOOL (\d+) NOT DEFINED/.exec(e.msg)||[])[1]).filter(Boolean).map(Number))];
  if(!miss.length){ say('EVERY TOOL THIS PROGRAM CALLS IS IN THE TABLE'); return; }
  const hint={}; S.text.split('\n').forEach(l=>{ const m=/;\s*T(\d+)\s+D=\s*([+-]?\d+\.?\d*)/i.exec(l); if(m) hint[+m[1]]=Math.abs(parseFloat(m[2]))/2; });
  mergeTools(miss.map(t=>({t,name:'T'+t+(hint[t]!=null?'_D'+(hint[t]*2):''),l:0,r:hint[t]!=null?hint[t]:3})),true);
  say(miss.length+' TOOL(S) ADDED'+(miss.some(t=>hint[t]==null)?' — CHECK THE RADII, SOME ARE GUESSES (R3)':' — RADII FROM THE PROGRAM COMMENTS'));
}
function exportProfile(){
  if(!window.TNC_PROFILE){ say('PROFILE MODULE MISSING FROM THIS BUILD'); return; }
  PROF=profileNow();
  const lst=(m,t)=>{ const keep=S.machine; S.machine=MACHINES[m]?m:keep; const r=listing(t); S.machine=keep; return r; };
  TNC_PROFILE.exportZip(PROF,lst).then(r=>{ download(r.name,r.blob,'SETTINGS'); say('PROFILE EXPORTED — '+r.count+' PROGRAM(S)'); }).catch(e=>say(String(e.message||e)));
}
function profImportAsk(inc,fname){
  const box=$('prof-ask'); if(!box) return;
  const n=Object.values(inc.machines||{}).reduce((a,m)=>a+Object.keys(m.pgms||{}).length,0);
  box.innerHTML=`<div class="warnbox" style="margin-top:12px"><b>${esc(fname)}</b> — ${esc(X('profile “{n}”, {p} program(s), {j} project(s).',{n:inc.name||X('unnamed'),p:n,j:(inc.projects||[]).length}))}<br>
   ${esc(X('Merge adds its programs, projects and tools to yours (name clashes get _IMP). Replace throws yours away — export first if unsure.'))}
   <div class="actrow"><button class="cbtn pri" id="imp-merge">${esc(X('Merge into mine'))}</button><button class="cbtn" id="imp-replace">${esc(X('Replace mine'))}</button><button class="cbtn" id="imp-cancel">${esc(X('Cancel'))}</button></div></div>`;
  $('imp-cancel').onclick=()=>{ box.innerHTML=''; };
  $('imp-merge').onclick=async()=>{ const m=TNC_PROFILE.merge(profileNow(),inc); m.profile.name=(PROF&&PROF.name)||inc.name||''; await finishImport(m.profile,'MERGED'+(m.renamed?' · '+m.renamed+' RENAMED':'')); };
  $('imp-replace').onclick=async()=>{ if(!confirm(X('Replace your whole profile with {n}? Your current programs will be gone.',{n:inc.name||X('this one')}))) return; await finishImport(inc,'REPLACED'); };
}
async function finishImport(prof,msg){
  clearTimeout(persistT); PROF=prof; await PSTORE.save(PROF); sess.set('tnc.flash','PROFILE '+msg);
  location.reload();                                  // a clean start on the imported state
}
async function newProfile(){
  if(!confirm(X('Start a new, empty profile? Your programs, projects and tools in this browser will be deleted.\n\nPress Cancel and use “Export profile” first if you want to keep them.'))) return;
  clearTimeout(persistT); await PSTORE.wipe(); try{ localStorage.removeItem(LS_KEY); }catch(e){}
  PROF=PSTORE.blank(''); await PSTORE.save(PROF); sess.set('tnc.askname','1'); location.reload();   // the new profile asks for its name once
}
if($('b-prof')) $('b-prof').onclick=openProfile;


/* ================= programming dialogs (dialogs.js): one question per step, soft keys for the choices ================= */
const DLG=window.TNC_DIALOGS||null;
/* at = the block this dialog rewrites (a stored block opened again); without it the finished block is inserted after the cursor */
function startWiz(spec,at){
  if(!spec) return;
  if(S.mode!=='edit') setMode('edit');
  if(S.editing) endEdit(false); if(S.raw) toggleRaw(); if(S.mgt) closeMgt(); if(S.tt) closeTT();
  S.pick=null; S.polarArm=false; S.running=false; S.wiz={spec, i:0, v:{}, at:at==null?null:at};
  dlgIn.disabled=false; wizShow();
}
function wizStep(){ return S.wiz.spec.steps[S.wiz.i]; }
function wizShow(){
  const st=wizStep(), d=st.dflt!=null&&st.dflt!==''?st.dflt:null;
  put(dlgPr,st.ask,true);
  put(dlgHint,S.wiz.spec.title+' · '+(S.wiz.i+1)+'/'+S.wiz.spec.steps.length+' · ENT '+(d!=null?'= '+d:(st.opt||st.type==='feed'||st.type==='m'?'= NONE':''))
    +(padStep(st)?' · '+(st.type==='coords'?'X 10 Y 20 · ':'')+'I INCR.'+(st.type==='coords'?' · P POLAR':''):'')+' · ⇧ENT NO ENT · END · ESC DEL',true);
  dlgIn.value=''; dlgIn.placeholder=d!=null?shown(String(d)):''; renderSK(); wizPreview(); dlgIn.focus();
}
/* the block as far as it is answered, in its screen form; a polar dialog says so */
function wizPreview(){ const el=$('dlg-prev'); if(!el) return; if(!S.wiz){ el.hidden=true; el.textContent=''; return; }
  const w=S.wiz, vv=Object.assign({},w.v); w.spec.steps.forEach((st,i)=>{ if(i>=w.i&&vv[st.k]==null&&st.dflt!=null&&w.at!=null) vv[st.k]=st.dflt; });
  el.hidden=false; el.innerHTML=(DLG.isPolar(w.spec)?`<span class="sys" id="dlg-sys">${esc(T('sys.polar'))}</span>`:'')+`<span class="blkp" id="dlg-blk">${esc(shown(DLG.preview(w.spec,vv)))}</span>`; }
function wizSK(){
  const st=wizStep(), tail=[['NO\nENT','wskip'],['ENT','wok'],['END','wend'],['DEL','wcancel']];   // manual 4.5 p. 67: NO ENT ignores, END ends, DEL aborts
  let k=[];
  if(st.type==='choice') k=st.opts.map(o=>[o,'wv:'+o]);
  else if(padStep(st)) k=wizPad(st);
  else if(st.type==='feed') k=[['F MAX','wv:FMAX'],['F AUTO','wv:FAUTO']];
  else if(st.type==='tool') k=mtools().slice(0,13).map(t=>['T'+t.t+'\n'+String(t.name).slice(0,10),'wv:'+t.t]);
  if(S.wiz.at!=null&&!padStep(st)) k=k.concat([['TEXT','wtext']]);          // a stored block: back to the block line
  return k.concat(tail);
}
function wizToText(){ if(!S.wiz||S.wiz.at==null) return; const at=S.wiz.at; wizDone(); S.cursor=at; markRows(); beginEdit(true); }
/* one answer: checked and normalised by TNC_DIALOGS.answer (dialogs.js; decimal comma or point, tested in tests/polar.js) */
function wizAccept(raw,skip){
  if(!S.wiz) return;
  const st=wizStep(), r=DLG.answer(st,raw,{skip:!!skip,axes:M().axes||['X','Y','Z']});
  if(r.err){ say(r.err); if(r.entry) dlgIn.focus(); else dlgIn.select(); return; }
  S.wiz.v[st.k]=r.v; S.wiz.i++;
  if(S.wiz.i>=S.wiz.spec.steps.length) wizFinish(); else wizShow();
}
/* ---- the coordinate keypad (TNC 426/430 keyboard, manual inside front cover: "Coordinate axes and numbers"):
   axis keys X Y Z IV V, 0-9, decimal point, -/+, P polar, I incremental, Q parameter, actual-position capture,
   NO ENT, ENT, END, CE, DEL. Every key works on the word being entered = the last word on the line.
   The PC keyboard does the same: axis letters, I, P, + -, # = actual position, DELETE = CE, SHIFT+ENTER = NO ENT.
   NOT verified against a control (key images only in the manual): I and -/+ toggle the word being entered,
   I after a word that has its value starts the next word (X 1 0 I Y 5 = X+10 IY+5, as typing x10iy5);
   CE pressed twice also drops the axis; "actual position" = the simulated tool position (DRO).
   PR / PA questions take bare (-90, I-90) and whole words (PA-90, IPA+60). ---- */
const padStep=st=>!!st&&(st.type==='coords'||!!st.pol);
function wizPad(st){
  const C=st.type==='coords', ax=M().axes||['X','Y','Z'], roman=['IV','V'];
  const axk=C?ax.slice(0,5).map((a,i)=>[i<3?a:roman[i-3]+'\n'+a,'wa:'+a]):[];   // 430: IV = B, V = A (machine axis order, machines.js)
  while(axk.length<5) axk.push(['','']);
  return axk.concat([['I','wi'],C?['P','wp']:['',''],['Q','wq']],
    '12345678'.split('').map(d=>[d,'wd:'+d]),
    [['9','wd:9'],['0','wd:0'],['.','wd:.'],['−/+','wsign'],C?['ACTUAL\nPOSITION','wact']:['',''],['CE','wce'],['',''],['','']]);
}
/* the word logic is TNC_DIALOGS.PAD (dialogs.js, tested in tests/manual.js); these put its result on the line */
function cwSet(line){ dlgIn.value=line; dlgIn.focus(); const L=dlgIn.value.length; dlgIn.setSelectionRange(L,L); }
function ckAxis(a){ if(S.wiz) cwSet(DLG.PAD.axis(dlgIn.value,a)); }
function ckDigit(d){ if(S.wiz) cwSet(DLG.PAD.digit(dlgIn.value,d)); }
function ckSign(force){ if(S.wiz) cwSet(DLG.PAD.sign(dlgIn.value,force)); }
function ckInc(){ if(S.wiz) cwSet(DLG.PAD.inc(dlgIn.value,wizStep().type==='coords')); }
function ckQ(){ if(S.wiz) cwSet(DLG.PAD.q(dlgIn.value)); }
function ckCE(){ if(S.wiz) cwSet(DLG.PAD.ce(dlgIn.value)); }
function ckPolar(){ if(!S.wiz) return; const sp=S.wiz.spec, t=sp.polar&&DLG&&DLG.PATH[sp.polar];
  if(wizStep().type!=='coords') return;
  if(!t){ say(sp.key==='CC'?'P: THE POLE CC IS ENTERED IN CARTESIAN COORDINATES ONLY':'P: NO POLAR FORM OF '+sp.title); return; }
  const no=sp.polarIf&&sp.polarIf(S.wiz.v); if(no){ say(no); return; }
  S.wiz={spec:t, i:S.wiz.i, v:S.wiz.v, at:null}; wizShow();              // answers so far are kept (APPR/DEP: the form)
  say('POLAR COORDINATES — '+(S.wiz.v.form?t.key.split(' ')[0]+' P'+S.wiz.v.form:t.title)); }
/* the simulator's "actual position" = the tool position at the current point of the run (the DRO) */
function actPos(){ const p=S.pos||{x:0,y:0,z:0}, s=S.seg, o={X:p.x,Y:p.y,Z:p.z}, u=s?clamp((S.t-s.t0)/Math.max(1e-9,s.t1-s.t0),0,1):0;
  (M().axes||[]).filter(a=>/[ABC]/.test(a)).forEach(a=>{ const k=a.toLowerCase(); o[a]=s&&s.a&&s.a[k]!=null?s.a[k]+((s.b[k]||0)-s.a[k])*u:0; });
  return o; }
const fmtPos=n=>(n<-5e-4?'-':'+')+(+Math.abs(n).toFixed(3));
function ckActual(){ if(!S.wiz||wizStep().type!=='coords') return; const c=DLG.PAD.word(dlgIn.value), P=actPos();
  if(c.a&&!c.n){ cwSet(c.head+c.a+fmtPos(P[c.a])); say('ACTUAL POSITION '+c.a+fmtPos(P[c.a])); return; }   // the selected axis
  const have=new Set((c.v.toUpperCase().match(/I?[XYZABC]/g)||[]).map(x=>x.slice(-1)));                        // no axis selected: the missing ones
  const add=(S.wiz.spec.key==='CC'?['X','Y']:['X','Y','Z']).filter(a=>!have.has(a)).map(a=>a+fmtPos(P[a]));
  if(!add.length) return; cwSet((c.v.trim()?c.v.trim()+' ':'')+add.join(' ')); say('ACTUAL POSITION '+add.join(' ')); }
function wizKey(e){
  if(!S.wiz||e.ctrlKey||e.metaKey||e.altKey) return false;
  const k=e.key;
  if(k==='Enter'){ if(e.shiftKey) wizAccept('',true); else wizAccept(dlgIn.value); return true; }
  if(k==='Escape'){ wizCancel(); return true; }
  if(k==='End'){ wizEnd(); return true; }
  if(k==='F2'&&S.wiz.at!=null){ wizToText(); return true; }
  const st=wizStep(); if(!padStep(st)) return false;
  if(k==='Delete'){ ckCE(); return true; }
  if(k==='#'&&st.type==='coords'){ ckActual(); return true; }
  const L=dlgIn.value.length; if(dlgIn.selectionStart!==L||dlgIn.selectionEnd!==L||k.length!==1) return false;   // caret inside the line: plain text editing
  if(k.toUpperCase()==='P'&&st.type==='coords'){ ckPolar(); return true; }
  const nl=DLG.PAD.type(dlgIn.value,k,st.type==='coords',M().axes||['X','Y','Z']);   // axis letters, I, + - (dialogs.js PAD)
  if(nl==null) return false; cwSet(nl); return true;
}
function wizEnd(){
  if(!S.wiz) return;
  if(dlgIn.value.trim()){ const i0=S.wiz.i; wizAccept(dlgIn.value); if(!S.wiz||S.wiz.i===i0) return; }   // END takes the entry on the line first — NOT VERIFIED: p. 67 says only "end the dialog immediately" (CONTINUE OPEN K1)
  while(S.wiz&&S.wiz.i<S.wiz.spec.steps.length){
    const st=wizStep(), d=st.dflt!=null&&st.dflt!==''?st.dflt:null;
    if(d==null&&!(st.opt||st.type==='feed'||st.type==='m'||st.type==='choice')){ wizShow(); say('ENTRY REQUIRED — '+st.ask); return; }
    S.wiz.v[st.k]=d!=null?d:(st.type==='choice'?st.opts[0]:''); S.wiz.i++;
  }
  if(S.wiz) wizFinish();
}
function wizDone(){ S.wiz=null; dlgIn.value=''; dlgIn.placeholder=''; dlgIn.disabled=true; dlgIdle(); wizPreview(); renderSK(); }
function wizCancel(){ if(!S.wiz) return; wizDone(); say('DIALOG CANCELLED'); }
function wizFinish(){
  const txt=S.wiz.spec.build(S.wiz.v), add=txt.split('\n'), ls=lines(), at=S.wiz.at;
  if(at!=null){                                                                       // a stored block opened again: it is replaced, its indent kept
    const j=srcLine(at), ind=S.res.blocks[at]&&S.res.blocks[at].indent?(ls[j].match(/^\s*/)||[''])[0]:'';
    ls[j]=ind+add[0]; wizDone(); edit(ls.join('\n'),at,'BLOCK '+nOf(at)+' STORED — '+shown(add[0])); markRows(true); return; }
  let i=srcLine(S.cursor); if(/^\s*(\d+\s+)?END\s+PGM/i.test(ls[i]||'')) i--;                 // never after END PGM
  ls.splice(i+1,0,...add); wizDone();
  edit(ls.join('\n'),Math.min(i+1,Math.max(0,S.res.blocks.length)),'BLOCK STORED — '+add[0]);
  markRows(true);
}

/* ================= tool table in the machine view (T) ================= */
function openTT(){ if(S.wiz) wizCancel(); if(S.editing) endEdit(false); if(S.mgt) closeMgt(); S.tt=true;
  plist.hidden=true; $('flow').hidden=true; mgtEl.hidden=false; renderTT(); renderSK(); $('pgm-path').textContent='TNC:\\TOOL.T'; showPane('pgm'); }
function renderTT(){ const ms=mset(); mgtEl.innerHTML=`<div class="ttview"><div class="mhd khint" style="display:block">${esc(X('TOOL LIST'))} · ${esc(M().label)} · TNC:\\TOOL.T · ${esc(X('* = YOURS · ENT STORES A VALUE · T / END CLOSES'))}</div>
  <div class="tthold"><span class="hd"><label for="tt-ht">${esc(T('tt.holder'))}</label><span class="grow"></span><span>L, R</span>${TNC_PARTS.help('tt.fields','tt.l.d')}</span>
  <select id="tt-ht"><option value="ISO50">ISO 50 (SK50) ER32 · A = 100 mm</option><option value="SK40">SK40 ER32 · A = 70 mm</option></select></div>
  ${toolTableHTML()}</div>`;
  const ht=$('tt-ht'); ht.value=ms.holderType;
  ht.addEventListener('change',()=>{ ms.holderType=ht.value; persist(); curToolT=null; compile(); say('HOLDER '+ht.options[ht.selectedIndex].text); });
  wireToolTable(mgtEl,renderTT); const cur=mgtEl.querySelector('tr[data-cur]'); if(cur){ cur.style.outline='2px solid var(--cyan)'; cur.scrollIntoView({block:'nearest'}); } }
function closeTT(){ if(!S.tt) return; S.tt=false; mgtEl.hidden=true; plist.hidden=S.flowView&&!!FLOW; $('flow').hidden=!(S.flowView&&FLOW); renderSK(); $('pgm-path').textContent='TNC:\\'+S.pgm; }

/* ================= inspector: the right pane, closed in the default layout =================
   S.focusView = closed. The Inspector control, its close button and F toggle it; what it shows (tab, reference page,
   scroll, the stored comparison) stays as it was while it is closed. Phones: it is the Status workspace, always there. */
function toggleFocus(quiet){ S.focusView=!S.focusView; inspSync(); edSet('inspector',!S.focusView);
  writePrefs(); renderSK(); requestAnimationFrame(()=>{ resize(); requestAnimationFrame(resize); });
  if(quiet!==true) say(T(S.focusView?'insp.closed':'insp.opened')); }
function inspSync(){ document.body.classList.toggle('focus',S.focusView); $('b-insp').setAttribute('aria-pressed',String(!S.focusView)); }
function inspOpen(tab){ if(S.focusView&&!isPhone()) toggleFocus(true); if(isPhone()) showPane('side'); if(tab) setSideTab(tab); }
function inspPanel(panel){ const tab={compare:'diag',diag:'diag',ref:'ref',progs:'progs'}[panel]; if(!tab) return false; inspOpen(tab);
  if(panel==='compare'){ const c=$('cmp-box'); c.open=true; c.scrollIntoView({block:'nearest'}); } return true; }
$('z-open').onclick=()=>openSettings('mach','z-kw');
$('b-insp').onclick=()=>toggleFocus();
$('insp-x').onclick=()=>{ if(!S.focusView) toggleFocus(); $('b-insp').focus(); };
$('sb-chk').onclick=()=>{ inspOpen('diag'); const el=$('elist'); if(el) el.scrollIntoView({block:'nearest'}); };


/* ================= right pane: DIAGNOSTICS · REFERENCE · <name>'s PROGRAMS ================= */
function setSideTab(t){ S.sideTab=t; [...$('stabs').children].forEach(b=>{ b.setAttribute('aria-selected',b.dataset.tab===t); });
  ['diag','ref','progs'].forEach(k=>{ const el=$('sp-'+k); if(el) el.hidden=k!==t; }); if(t==='ref') renderRef(); if(t==='progs') renderUserPrograms(); writePrefs(); }
$('stabs').addEventListener('click',e=>{ const b=e.target.closest('[data-tab]'); if(b) setSideTab(b.dataset.tab); });
/* what is only here: the cycles to program from, this machine's tools and limits. The manual and the keys have one home: Help */
const REFS=['cycles','tools','machine'];
$('ref-pick').addEventListener('click',e=>{ const b=e.target.closest('[data-ref]'); if(!b) return; S.ref=b.dataset.ref; renderRef(); writePrefs(); $('ref-pick').querySelector(`[data-ref="${S.ref}"]`).focus(); });
$('ref-man').onclick=()=>openHelp('manual'); $('ref-keys').onclick=()=>openHelp('keys');
function renderRef(){
  const v=REFS.includes(S.ref)?S.ref:'cycles', b=$('ref-body');
  $('ref-pick').innerHTML=TNC_PARTS.tiles('ref',REFS.map(k=>[k,T('ref.'+k)]),v,T('tab.ref'),{attr:'data-ref',group:'data-group="ref"',long:false});
  if(v==='cycles'&&DLG) b.innerHTML='<table>'+
    DLG.GROUPS.map((g,gi)=>`<tr><th colspan="2">${esc(g[1].replace(/\n/g,' '))}${gi?'':TNC_PARTS.help('ref.cycles','ref.cycles.d')}</th></tr>`+DLG.cycleList(g[0]).map(c=>`<tr class="cyc" data-cy="${c.num}"><td>${c.num}</td><td><button type="button" class="rowbtn"><span class="sr-only">${c.num} </span>${esc(c.name)}</button></td></tr>`).join('')).join('')+'</table>';
  else if(v==='tools') b.innerHTML='<table><tr><th>T</th><th>'+esc(X('NAME'))+'</th><th>R</th><th>L'+TNC_PARTS.help('ref.tools','ref.tools.d')+'</th></tr>'+
    mtools().map(t=>`<tr${t.t===curToolT?' class="now"':''}><td>${t.t}${t.mine?' *':''}</td><td>${esc(t.name)}</td><td>${(+t.r).toFixed(3)}</td><td>${(+t.l).toFixed(2)}</td></tr>`).join('')+'</table>';
  else if(v==='machine'){ const mc=M().machine; b.innerHTML=mc?`<table>
    <tr><td>${esc(X('Axes'))}</td><td>${esc(M().axes.join(' '))}</td></tr>`+Object.entries(mc.limits).map(([a,l])=>`<tr><td>${esc(X('Limit'))} ${a}</td><td>${l[0]} … ${l[1]}${'AB'.includes(a)?'°':' mm'}</td></tr>`).join('')+
    `<tr><td>${esc(X('Spindle max'))}</td><td>${mc.sMax} rpm (MP 3515)</td></tr><tr><td>${esc(X('Feed max'))}</td><td>${mc.fMax} mm/min (MP 1020)</td></tr>
     <tr><td>${esc(X('Rapid'))} X Y Z</td><td>${mc.rapid.x} / ${mc.rapid.y} / ${mc.rapid.z} mm/min</td></tr><tr><td>${esc(X('Rapid'))} A B</td><td>${mc.rapid.a} / ${mc.rapid.b} °/min</td></tr>
     <tr><td>${esc(X('Acceleration'))}</td><td>${mc.accel} m/s² (MP 1060)</td></tr><tr><td>${esc(X('Arc end tolerance'))}</td><td>${mc.arcTol} mm (MP 7431)</td></tr>
     <tr><td>${esc(X('Pocket overlap'))}</td><td>${mc.pocketK} × R (MP 7430)</td></tr><tr><td>${esc(X('Head'))}</td><td>${esc(X('B carries A · A− → Y− · B− → X+ · pivots ≈ {n} mm',{n:mc.head.pivotA}))}</td></tr>
     <tr><td>${esc(X('Cycle'))} 19</td><td>${esc(X('positions A/B itself'))} (MP 7500 bit 2)</td></tr></table>`
    :'<p>'+esc(X('Generic TNC 426: no machine limits. Settings › Machine and tools has the TNC 430 with the limits of a real machine.'))+'</p>'; }
  b.onclick=e=>{ const c=e.target.closest('[data-cy]'); if(c) act('cy:'+c.dataset.cy); };
}
const fmtD=iso=>{ if(!iso) return '—'; const d=new Date(iso); return d.toLocaleDateString(undefined,{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}); };
function renderUserPrograms(){
  const who=(PROF&&PROF.name)?PROF.name:'My', rows=[];
  for(const id in S.pgms) for(const n in S.pgms[id]){ if(n===TEMP) continue; const mine=S.orig[id][n]==null||S.pgms[id][n]!==S.orig[id][n]; if(!mine) continue;
    const m=(S.meta[id]||{})[n]||{}; rows.push({id,n,m}); }
  rows.sort((a,b)=>String(b.m.m||'').localeCompare(String(a.m.m||'')));
  const lbl=who==='My'?T('progs.my'):T('progs.of').replace('{name}',who), tab=$('tab-progs'); if(tab) tab.textContent=lbl;
  $('up-t').textContent=lbl; $('up-n').textContent=rows.length;
  $('uplist').innerHTML=rows.length?'<table><tr><th>PROGRAM</th><th>MACHINE</th><th>CREATED</th><th>EDITED</th><th>V</th></tr>'+
    rows.map(r=>`<tr class="pg${r.id===S.machine&&r.n===S.pgm?' cur':''}" data-m="${r.id}" data-n="${esc(r.n)}"><td><button type="button" class="rowbtn">${esc(r.n)}</button></td><td>${esc((MACHINES[r.id]||{}).label||r.id)}</td><td>${fmtD(r.m.c)}</td><td>${fmtD(r.m.m)}</td><td>${r.m.v||'—'}</td></tr>`).join('')+'</table>'
    :`<p class="note" style="padding:0 12px 10px">${T('progs.none')}</p>`;
  const pn=$('proj-t'); if(pn) pn.textContent=S.projects.length;
}
$('uplist').addEventListener('click',e=>{ const r=e.target.closest('tr.pg'); if(!r) return; if(r.dataset.m!==S.machine) setMachine(r.dataset.m); openPgm(r.dataset.n); renderUserPrograms(); });
if($('b-tools')) $('b-tools').onclick=()=>act('tt');


$('b-new').onclick=()=>openNew();

/* ================= machine selector ================= */
function setMachine(id){
  if(!MACHINES[id]||id===S.machine) return;
  if(S.lesson) endLesson(true);
  if(S.pgm!==TEMP) S.cur[S.machine]=S.pgm;
  S.machine=id; S.pgm=(S.cur[id]&&pg()[S.cur[id]]!=null)?S.cur[id]:Object.keys(pg())[0];
  if(!S.pgm){ S.pgm='NEW.H'; pg()[S.pgm]='BEGIN PGM NEW MM\nEND PGM NEW MM'; }
  S.text=pg()[S.pgm]; raw.value=S.text; S.cursor=0; curToolT=null; compile(); persist(); writePrefs();
  edSet('machine',id); machSync(); say(M().label+' SELECTED');
}
function machSync(){ document.querySelector('.ttl').textContent=M().label;
  $('b-mach').innerHTML=`<span class="mk">${esc(T('set.machine'))}: </span>${esc(M().label)}`; renderSettings(); skinApply(); }
$('b-mach').onclick=()=>openSettings('mach');
$('b-mach').hidden=Object.keys(MACHINES).length<2;
$('dlinks').addEventListener('click',e=>{ const b=e.target.closest('[data-set-tab]'); if(b) openSettings(b.dataset.setTab); });

/* ================= modes, toggles, keyboard ================= */
/* the four modes are one radio group: aria-checked on the chosen one, roving tabindex (only it is in the Tab order) */
function modeSync(m){ [...document.querySelectorAll('.mode')].forEach(b=>{ const on=b.dataset.m===m; b.setAttribute('aria-checked',String(on)); b.tabIndex=on?0:-1; }); }
function setMode(m){ if(m!=='edit'){ if(S.wiz) wizCancel(); S.pick=null; } S.mode=m; document.body.dataset.mode=m;
  const tps=$('tp-state'); if(tps) tps.textContent=T('tp.'+m); modeSync(m);
  if(!S.mgt) renderSK(); if(m==='edit'){ S.running=false; S.stepTo=null; setState('EDITING'); }
  else if(!S.running) setState('READY');
  else if(m==='single'){ if(!S.stepTo) stepRun(S.k); }                 // SINGLE-BLOCK during a run: it stops at the end of the current block (manual p. 409)
  else { S.stepTo=null; setState('RUNNING'); }
  writePrefs(); }
$('modes').addEventListener('click',e=>{ const b=e.target.closest('.mode'); if(b) setMode(b.dataset.m); });
function speedSync(){ [...$('spd').children].forEach(b=>{ const on=+b.dataset.s===S.speed; b.dataset.on=on?'1':'0'; b.setAttribute('aria-pressed',String(on)); }); }
function setSpeed(v,quiet){ if(!TIER.speedOk(v)){ if(!quiet) tierRefuse(); v=1; quiet=true; } S.speed=v; speedSync(); writePrefs();
  if(v===0&&S.running) runMax(); if(!quiet) say(v?'SPEED '+v+'×':'MAX — RUNS TO THE END OR THE FIRST CRASH'); }
$('spd').addEventListener('click',e=>{ const b=e.target.closest('button'); if(b) setSpeed(+b.dataset.s); });
function syncToggles(){ for(const [id,k] of [['b-fx','fx'],['b-cool','fxCool'],['b-fire','fxFire'],['b-labels','labels']]) TNC_PARTS.setSwitch($(id),S[k]); fxApply(); if(CO) CO.setVisible(S.labels); writePrefs(); }
function tog(k,label){ S[k]=!S[k]; syncToggles(); say(label+(S[k]?' ON':' OFF')); }
$('b-fx').onclick=()=>tog('fx','CHIPS & SPARKS'); $('b-cool').onclick=()=>tog('fxCool','COOLANT');
$('b-fire').onclick=()=>tog('fxFire','SMOKE & FIRE'); $('b-labels').onclick=()=>tog('labels','LABELS');
/* BLOCK SKIP, soft key and "/" (Shift+7 on a Swedish keyboard, or the numeric keypad's divide): in the modes that run a program */
function toggleSkip(){ if(S.mode==='edit'){ say('PROGRAM MODE — BLOCK SKIP WORKS IN 2 TEST, 3 SINGLE-BLOCK, 4 FULL-RUN'); return; } if(SET) SET.set('skip',!skipOn()); }
function skipSync(){ const el=$('sb-skip'); if(el) el.innerHTML=`${esc(T('skip.name'))}: <b>${esc(T(skipOn()?'skip.on':'skip.off'))}</b>`; }
if(!window.TNC_FX){ ['b-fx','b-cool','b-fire'].forEach(id=>{ $(id).parentElement.hidden=true; }); }
if(!window.TNC_CALLOUTS) $('b-labels').parentElement.hidden=true;
$('b-start').onclick=ncStart; $('b-stop').onclick=stop; $('b-reset').onclick=reset;      // run · pause (feed hold) · stop (reset to the start)
scrub.addEventListener('input',()=>{ if(!TIER.paid()){ scrub.value=S.total>0?Math.round(S.t/S.total*1000):0; tierRefuse(); return; }
  scrubTo(+scrub.value/1000*S.total); });
/* ---- the plan tier (tier.js, P3 part 2): free = the old machine. The locked controls stay in view with one plain line. ---- */
function tierRefuse(){ showAlarm('warn',T('tier.free'),T('tier.speed'),6000); say(T('tier.speed')); }
function tierSync(){ const free=!TIER.paid();
  [...$('spd').children].forEach(b=>{ const lock=!TIER.speedOk(+b.dataset.s); if(lock){ b.setAttribute('aria-disabled','true'); b.title=T('tier.speed'); } else { b.removeAttribute('aria-disabled'); b.removeAttribute('title'); } });
  TNC_PARTS.relabel(); $('plan-now').textContent=T(free?'plan.free':'plan.paid');       // the lines of the plan: behind the "?" of the speed buttons and in Settings › Plan
  if(free) scrub.setAttribute('aria-disabled','true'); else scrub.removeAttribute('aria-disabled');
  document.documentElement.dataset.tier=TIER.get();
  if(!TIER.speedOk(S.speed)) setSpeed(1,true); }
if(TIER.on) TIER.on(tierSync);

const KEYS=[['↑ ↓','Block cursor'],['← →','Scrub the run (Shift ×5)'],['ENTER','Step one block · edit in EDIT mode'],['ESC','Stop · cancel · close'],
  ['SPACE','NC START (what the mode does) / NC STOP'],['S · R','Single block · reset'],['E I D C','Edit · insert · delete · copy'],['CTRL+Z','Undo  (CTRL+SHIFT+Z / CTRL+Y redo)'],
  ['CTRL+S','Save as .H'],['CTRL+O','Load .H from your computer'],['TAB','Raw text editor (when no control has the focus; otherwise TAB moves the focus)'],['M','Programs'],['N','New program (manual or AI)'],['H','Help, lessons, manual'],
  [',','Settings'],['F2','A path block as its dialog (while editing a block) · back to text'],
  ['V','Flowchart view'],['J','Path drawing over the listing: on / off'],['G','3D / TOP / FRONT / SIDE'],['3-D VIEW','TAB to the view, then: arrows turn · SHIFT + arrows move · + − zoom · HOME fits'],['1 – 4','Operating mode'],['F1 – F4','Operating mode'],['5 – 9','Speed 1× 4× 16× 50× MAX (paid; free runs at 1×, real time)'],['T','Tool table'],['F','Inspector: open / close the right pane'],['PRG EDIT','Y CYCL DEF · W TOOL CALL · A APPR/DEP · Q Q-parameter · soft keys for L CC C CR CT P RND CHF, TOOL DEF, LBL'],
  ['COORDINATES ?','X Y Z (B A) axis · I incremental · P polar · Q parameter · + − sign · # actual position · DELETE = CE · ENTER = ENT · ⇧ENTER = NO ENT · END · ESC = DEL'],['+ / −','Feed override'],['/','Block skip ON / OFF: leave out the blocks marked / (TEST, SINGLE-BLOCK, FULL-RUN)'],
  ['P K B','Chips · coolant · smoke & fire'],['L','Labels'],['O','Tool holder: shown · hidden · outline (always)'],['N (in a lesson)','Next lesson step'],['HOME/END','First / last block'],['PGUP/PGDN','Page']];

/* ---- who gets a key: decided here, for the whole page ----
   Text entry (a text field, an open list, the raw text, the block line) keeps every key.
   A control reached with the KEYBOARD (TAB, a screen reader, a script) keeps the keys it works with: SPACE / ENTER on a
   button, the arrows on a slider or a list. A control that was only CLICKED keeps none: the browser leaves the focus on it, and SPACE
   would press RESET again and an arrow would change the operating mode. Every other key is a shortcut, wherever the focus is. */
const clicked=new WeakSet(); let ptrDown=false, lastFocus=null, touched=false;
/* touched: the operator has done something on this page. Until then TAB is the browser's and goes to the first control ("Skip to the program") */
addEventListener('pointerdown',()=>{ touched=true; },true);
addEventListener('keydown',e=>{ if(!/^(Tab|Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) touched=true; },true);
addEventListener('pointerdown',e=>{ ptrDown=true; const c=e.target.closest?.('button,input,select,textarea,summary,a[href],[tabindex]'); if(c) clicked.add(c); },true);
for(const ev of ['pointerup','pointercancel','keydown']) addEventListener(ev,()=>{ ptrDown=false; },true);
addEventListener('click',e=>{ if(e.detail&&document.activeElement) clicked.add(document.activeElement); });   // a click that redrew its own button (radio groups)
addEventListener('focusout',()=>{ if(document.hasFocus()) lastFocus=null; },true);
addEventListener('focusin',e=>{ if(!ptrDown&&e.target!==lastFocus) clicked.delete(e.target); lastFocus=e.target; },true);   // the same control again = the window came back to the front
/* in a dialog (and in the first-run setup) the focused control always keeps its keys */
function onlyClicked(el){ return clicked.has(el)&&!openModalEl&&!drawerOpen()&&!$('setup').contains(el); }
function listOpen(el){ try{ return el.matches('select:open'); }catch{ return false; } }          // a browser without :open: a list counts as closed
function typesText(el){ return el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!/^(range|checkbox|radio|button|submit|reset|image|color|file)$/.test(el.type))||listOpen(el); }
function keepsKey(el,k){ if(onlyClicked(el)) return false;
  const press=k==='Enter'||k===' ', move=/^(Arrow|Page)|^(Home|End)$/.test(k);
  if(el===canvas) return k in CAMKEY;
  if(el.matches('select')) return press||move||k==='F4';
  if(el.matches('input[type=range]')) return move;
  if(el.matches('input[type=radio]')) return k===' '||/^Arrow/.test(k);
  if(el.matches('input[type=checkbox]')) return k===' ';
  return press&&el.matches('button,a[href],summary,input,[role=button]'); }        // tabs and radio groups take their arrows in their own handlers
/* The key by its cap, not by its place: + - , / # sit elsewhere on a Swedish or Serbian keyboard, and Y and Z change places on a Serbian one.
   A layout that types no Latin letters (Serbian Cyrillic) gives the letter printed next to its own: с = S, з = Z, ѕ = Y. */
function capKey(e){ const k=e.key||'', c=/^Key([A-Z])$/.exec(e.code||'');
  if(!c||k.length!==1||!/\p{L}/u.test(k)||/\p{Script=Latin}/u.test(k)) return k;
  return /ѕ/i.test(k)?'y':(/з/i.test(k)&&c[1]==='Y')?'z':c[1].toLowerCase(); }
const cmdKey=e=>(e.ctrlKey||e.metaKey)&&!e.altKey?capKey(e).toLowerCase():'';                  // AltGr reports CTRL+ALT on Windows: never a command
/* a key handed in by the page around the simulator (bridge.js tnc:key) types nothing by itself */
function typeKey(e,k){ if(e.isTrusted||k.length!==1||e.ctrlKey||e.metaKey||e.altKey) return;
  dlgIn.setRangeText(k,dlgIn.selectionStart,dlgIn.selectionEnd,'end'); ghostUpdate(); }

const VIEWS=['3D','TOP','FRONT','SIDE'];
addEventListener('keydown',e=>{
  const k=capKey(e), cmd=cmdKey(e), t=e.target.closest&&!e.target.closest('[hidden]')?e.target:document.body;   // a field of a closed dialog has the focus until the next frame
  if(openModalEl){ if(k==='Escape'){ e.preventDefault(); closeModal(); } return; }
  if(drawerOpen()){ if(k==='Escape'){ e.preventDefault(); closeDrawer(); } return; }
  if(!$('setup').hidden&&k==='Escape'){ e.preventDefault(); setupClose(); return; }
  if(cmd==='s'||cmd==='o'){ e.preventDefault(); if(S.editing) endEdit(true); if(S.raw) toggleRaw(); cmd==='s'?saveH():loadFromDisk(); return; }   // what is typed goes along
  const own=(typesText(t)&&t!==dlgIn)||keepsKey(t,k), esc=k==='Escape'&&!listOpen(t);
  if(S.tt&&!S.pick&&(esc||(k==='End'&&!own))){ e.preventDefault(); if(mgtEl.contains(t)) t.blur(); closeTT(); return; }   // as its END key: a value on the way is stored
  if(own){ if(esc){ if(t.tagName==='INPUT') t.blur(); stop(); } return; }      // ESC leaves the field and is NC STOP everywhere
  if((S.wiz||S.editing)&&k==='Tab'&&t!==document.body&&t!==dlgIn) return;    // from a soft key of the question TAB goes on, as everywhere
  if(S.wiz){ dlgIn.focus(); if(wizKey(e)) e.preventDefault(); else typeKey(e,k); return; }
  if(S.pick&&k==='End'){ e.preventDefault(); act('pickend'); return; }
  if(S.pick&&k==='Escape'){ e.preventDefault(); if(S.pickPath&&S.pickPath.length>2&&S.pickPath[1]==='CYCL DEF') act('cycldef'); else { S.pick=null; renderSK(); } return; }
  if(S.editing){                                                  // editing a block: keys belong to the block line
    if(k==='Tab'){ e.preventDefault(); dlgIn.focus(); ghostAccept(); } else if(k==='Enter'){ e.preventDefault(); endEdit(true); } else if(k==='Escape'){ e.preventDefault(); endEdit(false); } else { dlgIn.focus(); typeKey(e,k); } return; }
  const covered=S.mgt||S.tt||S.raw;                               // the listing is not on screen: the keys that edit it or move its cursor wait
  if(cmd==='y'||cmd==='z'){ e.preventDefault(); if(!covered) cmd==='y'||e.shiftKey?redo():undo(); return; }
  if(e.ctrlKey||e.metaKey||e.altKey) return;                      // leave browser shortcuts alone
  if(!oneKey()&&(k==='Tab'||(k.length===1&&k!==' '))) return;     // switched off: letters, digits and signs do nothing, TAB only moves the focus
  if(e.repeat&&!/^(Arrow|Page|Tab$|F\d)|^[-+=_]$/.test(k)){ e.preventDefault(); return; }   // a key held down is one press: SPACE would start and stop in turn
  if(S.mgt){ mgtKey({key:k,preventDefault:()=>e.preventDefault()}); if(e.defaultPrevented) return; }
  if(covered&&(/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Delete|[eidcywaq])$/i.test(k)||(k==='Enter'&&S.mode==='edit'))) return;
  if(k.length===1) e.preventDefault();                            // a shortcut types nothing: the w of W (TOOL CALL) landed in the first question
  const nb=(S.res.blocks||[]).length;
  if(/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(k)) setTimeout(cursorNews);   // after the move and what it says itself
  switch(k){
    case 'ArrowUp': e.preventDefault(); moveCursor(S.cursor-1); followCursor(); break;
    case 'ArrowDown': e.preventDefault(); moveCursor(S.cursor+1); followCursor(); break;
    case 'ArrowLeft': e.preventDefault(); if(!TIER.paid()){ tierRefuse(); break; } scrubTo(S.t-(e.shiftKey?5:1)); break;
    case 'ArrowRight': e.preventDefault(); if(!TIER.paid()){ tierRefuse(); break; } scrubTo(S.t+(e.shiftKey?5:1)); break;
    case 'Enter': e.preventDefault(); if(S.mode==='edit') beginEdit(); else stepBlock(); break;
    case 'Escape': e.preventDefault(); if(!S.running&&!alarmEl.hidden) hideAlarm(); else stop(); break;   // NC STOP first, the message after
    case ' ': e.preventDefault(); S.running?stop():ncStart(); break;
    case 'Home': e.preventDefault(); moveCursor(0); break;
    case 'End': e.preventDefault(); moveCursor(nb-1); break;
    case 'PageUp': e.preventDefault(); moveCursor(S.cursor-12); break;
    case 'PageDown': e.preventDefault(); moveCursor(S.cursor+12); break;
    case 'Tab': if(e.shiftKey||!touched||(t!==document.body&&t!==document.documentElement&&!(t===crt&&onlyClicked(crt)))) break;   // a focused control: TAB moves the focus (keyboard access, no trap)
      e.preventDefault(); toggleRaw(); break;
    case 'Delete': e.preventDefault(); deleteBlock(); break;
    case '+': act('ovru'); break;
    case '-': act('ovrd'); break;
    case '=': if(e.code==='Equal') act('ovru'); break;            // the + key without SHIFT (English layout)
    case '_': if(e.code==='Minus') act('ovrd'); break;
    case '/': e.preventDefault(); act('skip'); break;
    default:{
      const K=k.toLowerCase();
      if(/^[1-4]$/.test(k)) setMode(['edit','test','single','full'][+k-1]);
      else if(/^[5-9]$/.test(k)) setSpeed([1,4,16,50,0][+k-5]);
      else if(/^F[1-4]$/.test(k)){ e.preventDefault(); setMode(['edit','test','single','full'][+k[1]-1]); }
      else if(K==='t') act('tt'); else if(K==='f') toggleFocus(); else if(k===','&&e.code!=='NumpadDecimal') openSettings();
      else if(K==='n'&&!S.lesson){ e.preventDefault(); openNew(); }
      else if(S.mode==='edit'&&K==='y') act('cycldef'); else if(S.mode==='edit'&&K==='w') act('w:TOOLCALL');
      else if(S.mode==='edit'&&K==='a') act('apprdep'); else if(S.mode==='edit'&&K==='q') act('w:Q');
      else if(K==='s') stepBlock(); else if(K==='r') reset();
      else if(K==='e'){ e.preventDefault(); beginEdit(); } else if(K==='i'){ e.preventDefault(); insertBlock(); }
      else if(K==='d'){ e.preventDefault(); deleteBlock(); } else if(K==='c'){ e.preventDefault(); copyBlock(); }
      else if(K==='m'){ e.preventDefault(); openMgt(); } else if(K==='h'){ e.preventDefault(); openHelp(); }
      else if(K==='v'){ toggleFlow(); } else if(K==='j'){ if(window.TNC_FLOW) pathToggle(); } else if(K==='g'){ setView(VIEWS[(VIEWS.indexOf(S.view)+1)%4]); }
      else if(K==='p') $('b-fx').click(); else if(K==='k') $('b-cool').click(); else if(K==='b') $('b-fire').click();
      else if(K==='l') $('b-labels').click(); else if(K==='n'&&S.lesson) $('coach-next').click();
      else if(K==='o'&&SET&&window.TNC_HOLDERVIEW){ const v=TNC_HOLDERVIEW.next(SET.get('holder')); SET.set('holder',v); say(T('set.holder')+': '+T('holder.'+v)); }
    }
  }
});

/* ================= phones: workspaces, drawer, dock, swipes =================
 * At ≤ 900 px the three columns become three workspaces (Program · Graphics · Status) in the page's
 * own vertical scroll, picked by the tab bar or a horizontal swipe. The soft keys (and the block line
 * in PRG EDIT) move into a dock fixed at the bottom so NC START / STOP / RESET are reachable from every
 * workspace; rows of more than 8 keys page like the control's soft-key row switch. The header keeps the
 * modes, the program, the run state and the check count; DEV, + NEW, LESSONS, AI, HELP, FOCUS and the
 * profile go into a drawer (MENU). Nodes are moved, never copied: one id, one handler, one state.
 * Wide screens are untouched. */
/* var + lookups, not const: these run from functions that may fire before this point of the file has executed */
var PHONE=matchMedia('(max-width:900px)');
function isPhone(){ return matchMedia('(max-width:900px)').matches; }
var mainEl=document.querySelector('.main');
function paneNow(){ return document.querySelector('.main').dataset.pane||'gfx'; }
var PANES=['pgm','gfx','side'], paneScroll={};
function paneTabs(){ return [...$('mtabs').querySelectorAll('[role=tab]')]; }
let paneCur=0;                                         // the block that was highlighted when the listing was last in sight
function showPane(p,how){ how=how||{}; if(!isPhone()||!PANES.includes(p)) return;
  const was=paneNow(); if(was!==p) paneScroll[was]=scrollY; if(was==='pgm') paneCur=S.cursor;
  mainEl.dataset.pane=p;
  paneTabs().forEach(b=>{ const on=b.dataset.pane===p; b.setAttribute('aria-selected',on); b.tabIndex=on?0:-1; });
  if(was!==p) scrollTo(0,paneScroll[p]||0);
  if(p==='pgm'&&was!==p&&S.cursor!==paneCur) showRow(S.cursor)?.scrollIntoView({block:'nearest'});   // the run went on meanwhile
  if(how.focus) $('mt-'+p).focus();
  requestAnimationFrame(resize); }
$('mtabs').addEventListener('click',e=>{ const b=e.target.closest('[role=tab]'); if(b) showPane(b.dataset.pane); });
/* Program → Graphics → Status: the neighbour in a direction, or null at the ends */
function paneStep(d){ const i=PANES.indexOf(paneNow())+d; return PANES[i]||null; }

/* tab lists (workspaces, status, help, DEV): arrow keys / Home / End move and select (WAI-ARIA tabs, automatic activation) */
document.addEventListener('keydown',e=>{ const list=e.target.closest&&e.target.closest('[role=tablist]'); if(!list||onlyClicked(e.target)||e.altKey||e.ctrlKey||e.metaKey) return;
  const tabs=[...list.querySelectorAll('[role=tab]')].filter(t=>t.offsetParent!==null), i=tabs.indexOf(e.target); if(i<0) return;
  const j=(list.getAttribute('aria-orientation')==='vertical'?{ArrowDown:i+1,ArrowUp:i-1,Home:0,End:tabs.length-1}:{ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1})[e.key]; if(j==null) return;
  e.preventDefault(); e.stopPropagation(); const t=tabs[(j+tabs.length)%tabs.length]; t.focus(); t.click(); });
/* roving tabindex: only the selected tab is in the Tab order */
function rove(list){ const tabs=[...list.querySelectorAll('[role=tab]')]; if(!tabs.some(t=>t.getAttribute('aria-selected')==='true')) return;
  tabs.forEach(t=>{ t.tabIndex=t.getAttribute('aria-selected')==='true'?0:-1; }); }
document.querySelectorAll('[role=tablist]').forEach(l=>{ rove(l); new MutationObserver(()=>rove(l)).observe(l,{subtree:true,attributes:true,attributeFilter:['aria-selected']}); });

/* header: program · state, and the check count as a button that opens the checks */
function hdrStat(){ const el=$('hdr-stat'); if(!el) return; const st=TR(setState.last||''), t=S.pgm+'|'+st; if(el.dataset.t===t) return; el.dataset.t=t;
  el.innerHTML=`<b>${esc(S.pgm)}</b><span>${esc(st)}</span>`; }
var lastChecks=null;
function checksBadge(nErr,nCrash,nWarn){
  const bad=nErr+nCrash, n=bad+nWarn, tt=x=>window.TNC_I18N?TNC_I18N.t(x):x;
  const txt=n?(bad?bad+' '+tt(bad===1?'chk.error':'chk.errors'):'')+(bad&&nWarn?' · ':'')+(nWarn?nWarn+' '+tt(nWarn===1?'chk.warning':'chk.warnings'):''):tt('chk.clear');
  const he=$('hdr-err'); he.className='hdr-m hdr-err'+(bad?' bad':nWarn?' warn':'');
  $('hdr-err-t').textContent=n?(bad?'⚠ '+bad:'! '+nWarn):'✓'; he.setAttribute('aria-label',tt('panel.checks')+': '+txt);
  const bd=$('mt-badge'); bd.hidden=!n; bd.className='tbadge'+(bad?'':' warn'); bd.textContent=n?String(n):''; bd.setAttribute('aria-label',txt);
  const sc=$('sb-chk'); sc.className='sb-chk '+(bad?'bad':nWarn?'warn':'ok'); sc.textContent=tt('panel.checks')+': '+txt;
  const key=nErr+'/'+nCrash+'/'+nWarn; if(lastChecks!==null&&key!==lastChecks) announce(tt('panel.checks')+': '+txt); lastChecks=key; }
$('hdr-err').onclick=()=>$('sb-chk').click();

/* polite announcements: state changes and check counts only — never coordinates, frames or scrubbing */
function announce(msg){ const el=$('sr-live'); if(!el||!msg) return; clearTimeout(announce._t);
  announce._t=setTimeout(()=>{ el.textContent=''; requestAnimationFrame(()=>{ el.textContent=msg; }); },350); }

/* soft keys on phones: 8 at a time (2 × 4), ◀ ▶ switch the row; a wide key (BLOCK SKIP) stays under every row */
var skPage=0, skSig='';
const skKeys=()=>[...$('sks').children].filter(k=>{ if(k.classList.contains('wide')) return false; const gap=!k.dataset.a&&isPhone(); if(!k.dataset.a) k.hidden=gap; return !gap; });   // the control's empty places: only where the row is a row of 8
function pageSK(){ const keys=skKeys(), pager=$('skpager'), rows=Math.ceil(keys.length/8);
  const sig=keys.map(k=>k.dataset.a).join('|'); if(sig!==skSig){ skSig=sig; skPage=0; }
  if(!isPhone()||rows<2){ keys.forEach(k=>{ k.hidden=false; }); pager.hidden=true; if(isPhone()) skSpans(keys); return; }
  skPage=Math.min(skPage,rows-1); keys.forEach((k,i)=>{ k.hidden=Math.floor(i/8)!==skPage; }); skSpans(keys.filter(k=>!k.hidden));
  pager.hidden=false; $('sk-page').textContent=(window.TNC_I18N?TNC_I18N.t('sk.row'):'Row')+' '+(skPage+1)+' / '+rows; }
/* the rows on a phone are always full: 5 keys are 3 + 2, never 4 and one left over. The grid has 24 columns with 8 keys in a row
   (a phone on its side), else 12 with 4 */
function skSpans(ks){ const n=ks.length, wide=getComputedStyle(sks).gridTemplateColumns.split(' ').length>12, rows=wide||n<=4?1:2, cols=wide?24:12; let i=0;
  for(let row=0;row<rows;row++){ const m=row?n-i:Math.ceil(n/rows); for(let c=0;c<m;c++,i++) ks[i].style.setProperty('--w',Math.floor(cols*(c+1)/m)-Math.floor(cols*c/m)); } }
$('sk-prev').onclick=()=>{ const rows=Math.ceil(skKeys().length/8); skPage=(skPage-1+rows)%rows; pageSK(); };
$('sk-next').onclick=()=>{ const rows=Math.ceil(skKeys().length/8); skPage=(skPage+1)%rows; pageSK(); };

/* the drawer (phones): a modal dialog — focus inside, the rest inert, Esc / scrim / swipe right close it */
var hmore=$('hmore'), scrim=$('scrim');
function drawerOpen(){ return $('hmore').classList.contains('open'); }
function openDrawer(){ if(!isPhone()||drawerOpen()) return;
  hmore.setAttribute('role','dialog'); hmore.setAttribute('aria-modal','true'); hmore.classList.add('open'); scrim.hidden=false;
  $('b-menu').setAttribute('aria-expanded','true'); drawerInert(true); $('hmore-x').focus(); }
function closeDrawer(quiet){ if(!drawerOpen()) return; const hmore=$('hmore'), scrim=$('scrim'); hmore.classList.remove('open'); scrim.hidden=true; drawerInert(false);
  $('b-menu').setAttribute('aria-expanded','false'); if(!quiet) $('b-menu').focus(); }
function drawerInert(on){ [document.querySelector('.main'),$('mtabs'),$('dock'),...[...document.querySelector('.bar').children].filter(c=>c!==hmore)].forEach(el=>{ if(el) el.inert=on; }); }
$('b-menu').onclick=openDrawer; $('hmore-x').onclick=()=>closeDrawer(); scrim.onclick=()=>closeDrawer();
hmore.addEventListener('keydown',e=>{ if(!drawerOpen()) return;
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); closeDrawer(); return; }
  if(e.key!=='Tab') return; const f=[...hmore.querySelectorAll('button')].filter(b=>!b.hidden&&b.offsetParent!==null); if(!f.length) return;
  if(e.shiftKey&&document.activeElement===f[0]){ e.preventDefault(); f[f.length-1].focus(); }
  else if(!e.shiftKey&&document.activeElement===f[f.length-1]){ e.preventDefault(); f[0].focus(); } });
/* drawer buttons that open a dialog or start something close the drawer first (menus stay on top of it) */
['b-new','b-help','b-prof','b-gear','b-exit'].forEach(id=>{ const b=$(id); if(b) b.addEventListener('click',()=>closeDrawer(true),true); });

/* swipes: left / right on a workspace switches workspace; right on the drawer closes it.
 * Passive listeners only (vertical scroll and pinch zoom are never blocked). Ignored when the touch
 * starts on the 3-D view, a slider, a text field, the soft keys or anything that scrolls sideways,
 * when two fingers are down, while zoomed in, or when text is selected. A swipe only ever navigates. */
function swipeable(el,root){
  for(let n=el;n&&n!==root;n=n.parentElement){
    if(n.matches('canvas,input,textarea,select,[contenteditable],.sks,.skpager,.dlg,.dlgprev,.tp,.ghost')) return false;
    if(n.scrollWidth>n.clientWidth+2){ const ox=getComputedStyle(n).overflowX; if(ox==='auto'||ox==='scroll') return false; } }
  return true; }
function onSwipe(root,fn){ let s0=null;
  root.addEventListener('touchstart',e=>{ s0=null; if(e.touches.length!==1||!isPhone()) return;
    if(window.visualViewport&&visualViewport.scale>1.05) return; if(!swipeable(e.target,root)) return;
    const t=e.touches[0]; s0={x:t.clientX,y:t.clientY,t:performance.now(),dead:false}; },{passive:true});
  root.addEventListener('touchmove',e=>{ if(!s0) return; if(e.touches.length!==1){ s0=null; return; }
    const t=e.touches[0], dx=t.clientX-s0.x, dy=t.clientY-s0.y; if(Math.abs(dy)>30&&Math.abs(dy)>Math.abs(dx)) s0.dead=true; },{passive:true});
  root.addEventListener('touchcancel',()=>{ s0=null; },{passive:true});
  root.addEventListener('touchend',e=>{ if(!s0||s0.dead) { s0=null; return; } const t=e.changedTouches[0], dx=t.clientX-s0.x, dy=t.clientY-s0.y, dt=performance.now()-s0.t; s0=null;
    const sel=getSelection&&getSelection(); if(sel&&!sel.isCollapsed&&String(sel).trim()) return;
    if(Math.abs(dx)>=Math.max(64,innerWidth*.18)&&Math.abs(dx)>Math.abs(dy)*2&&dt<2500) fn(dx<0?1:-1); },{passive:true}); }
onSwipe(mainEl,d=>{ if(drawerOpen()||openModalEl) return; const p=paneStep(d); if(p) showPane(p); });
onSwipe(hmore,d=>{ if(d<0) closeDrawer(); });

/* layout follows the breakpoint: dock in or out, ARIA roles on the workspaces, canvas size */
const pgmCol=document.querySelector('.col-pgm'), dlgEl=document.querySelector('.col-pgm .dlg');
function layout(){ const phone=isPhone(), dock=$('dock'), act=document.activeElement;
  const parts=[dlgEl,$('dlg-prev'),$('skpath'),sks,$('skpager')];
  if(phone&&parts[0].parentElement!==dock) parts.forEach(n=>{ dock.appendChild(n); });
  if(!phone&&parts[0].parentElement===dock) parts.forEach(n=>{ pgmCol.appendChild(n); });
  const gear=$('b-gear'), gh=phone?$('gear-row'):$('sbar');                 // the settings gear: bottom bar, or the bottom of the drawer on phones
  if(gear.parentElement!==gh) gh.insertBefore(gear,gh.firstChild);
  const pm=$('b-mgt'), ph=phone?document.querySelector('.col-pgm .ch'):document.querySelector('.bar');   // program access: in the top bar, or in the Program workspace on phones
  if(pm.parentElement!==ph){ ph.insertBefore(pm,phone?$('b-tools'):$('hmore')); pm.className=phone?'chb':'hbtn'; }
  const bar=document.querySelector('.bar'), md=$('modes'), low=matchMedia('(max-width:600px)').matches;       // narrow phones draw the modes on the second row: TAB goes there last
  if(low?bar.lastElementChild!==md:md.nextElementSibling!==$('hdr-stat')) bar.insertBefore(md,low?null:$('hdr-stat'));
  $('set-tabs').setAttribute('aria-orientation',phone?'horizontal':'vertical');
  if(act&&act!==document.activeElement&&act.isConnected) try{ act.focus({preventScroll:true}); }catch(e){}
  PANES.forEach(p=>{ const sec=$('ws-'+p); if(phone){ sec.setAttribute('role','tabpanel'); sec.setAttribute('aria-labelledby','mt-'+p); sec.removeAttribute('aria-label'); }
    else { if(p==='side') sec.setAttribute('role','complementary'); else sec.removeAttribute('role'); sec.removeAttribute('aria-labelledby'); sec.setAttribute('aria-label',T({pgm:'panel.program',gfx:'panel.testgfx',side:'btn.insp'}[p])); } });
  if(phone){ hmore.removeAttribute('aria-labelledby'); hmore.setAttribute('aria-labelledby','hmore-t'); showPane(paneNow()); }
  else { closeDrawer(true); hmore.removeAttribute('role'); hmore.removeAttribute('aria-modal'); hmore.removeAttribute('aria-labelledby'); }
  pageSK(); measure(); requestAnimationFrame(resize); }
/* CSS sizes: dock height, tab-bar height, the Q line, and how much of the screen the software keyboard covers */
function measure(){ const r=document.documentElement.style, d=$('dock'), tb=$('mtabs');
  r.setProperty('--dock-h',(isPhone()?d.offsetHeight:0)+'px'); r.setProperty('--tabs-h',(isPhone()?tb.offsetHeight:0)+'px');
  r.setProperty('--q-h',$('qbar').offsetHeight+'px'); r.setProperty('--bar-h2',(isPhone()?document.querySelector('.bar').offsetHeight:0)+'px');
  if(!$('setup').hidden) r.setProperty('--setup-h',$('setup').offsetHeight+'px');
  const vv=window.visualViewport; if(vv){ r.setProperty('--vvh',vv.height+'px'); r.setProperty('--vvt',vv.offsetTop+'px');
    r.setProperty('--kb',Math.max(0,Math.round(innerHeight-vv.height-vv.offsetTop))+'px'); } }
new ResizeObserver(measure).observe($('dock'));
if(window.visualViewport){ visualViewport.addEventListener('resize',measure); visualViewport.addEventListener('scroll',measure); }
PHONE.addEventListener('change',layout); matchMedia('(max-width:600px)').addEventListener('change',layout);
/* a field that gets focus inside a dialog or the dock stays above the software keyboard */
document.addEventListener('focusin',e=>{ if(!isPhone()) return; const t=e.target; if(!t.matches||!t.matches('input,textarea,select')) return;
  if(t.closest('.modal,.dock')) setTimeout(()=>{ measure(); if(t.closest('.modal')) t.scrollIntoView({block:'nearest'}); },300); });
layout();

/* ================= tooltips: on hover, on keyboard focus and on a tap (data-tip; the shortcut comes from data-key) ================= */
const tipEl=$('tip'); let tipT=0, tipFor=null;
function tipHide(){ clearTimeout(tipT); tipFor=null; if(tipEl) tipEl.hidden=true; }
function tipShow(el){ const t=el.getAttribute('data-tip'); if(!t||!el.isConnected) return; tipFor=el;
  const c=el.getAttribute('data-key')||'', k=(SET&&!SET.get('tips'))||(c.length===1&&!oneKey())?'':c;
  tipEl.innerHTML=esc(t)+(k?`<kbd>${esc(k)}</kbd>`:''); tipEl.hidden=false;
  const r=el.getBoundingClientRect(), w=tipEl.offsetWidth, h=tipEl.offsetHeight; let y=r.bottom+6; if(y+h>innerHeight-6) y=r.top-h-6;
  tipEl.style.left=clamp(r.left+r.width/2-w/2,6,Math.max(6,innerWidth-w-6))+'px'; tipEl.style.top=Math.max(6,y)+'px'; }
document.addEventListener('pointerover',e=>{ if(e.pointerType==='touch') return; const el=e.target.closest&&e.target.closest('[data-tip]'); if(el===tipFor) return;
  tipHide(); if(el) tipT=setTimeout(()=>tipShow(el),350); });
document.addEventListener('focusin',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(el&&el.matches(':focus-visible')) tipShow(el); });
document.addEventListener('focusout',tipHide);
document.addEventListener('pointerdown',e=>{ const el=e.pointerType==='touch'&&e.target.closest&&e.target.closest('[data-tip]'); tipHide();
  if(el){ tipShow(el); tipT=setTimeout(tipHide,1600); } },true);
addEventListener('keydown',e=>{ if(e.key==='Escape') tipHide(); },true);
addEventListener('scroll',tipHide,true);
function keysApply(){ const one=oneKey(); document.documentElement.setAttribute('data-onekey',one?'on':'off');
  document.querySelectorAll('[data-key]').forEach(el=>{ const k=el.dataset.key; if(one||k.length>1) el.setAttribute('aria-keyshortcuts',k.replace(/^CTRL /,'Control+').replace(/^SPACE$/,'Space').replace(/^ESC$/,'Escape')); else el.removeAttribute('aria-keyshortcuts'); }); }

/* ================= settings (settings.js): applied here; the panel behind the gear =================
   Presentation only: language, controller skin, environment, graphics quality, motion, sound, hints. Nothing here reaches the interpreter. */
function envColors(){ const cs=getComputedStyle(document.documentElement), c=k=>{ const col=new THREE.Color(); try{ col.setStyle(cs.getPropertyValue(k).trim()||'#000'); }catch{} return col; };
  return {bg:c('--scene-bg'),grid:c('--scene-grid'),grid2:c('--scene-grid-2'),tint:c('--scene-tint'),ink:c('--gc-ink')}; }
function envApply(){ const h=document.documentElement; h.setAttribute('data-env',SET?SET.get('env'):'cold-steel');
  const ec=envColors(); scene.background=ec.bg.clone();
  hemiL.color.copy(ec.ink).lerp(ec.tint,.3); hemiL.groundColor.copy(ec.bg); fillL.color.copy(ec.ink).lerp(ec.tint,.55);
  if(gGrid&&gGrid.parent&&ST){ const par=gGrid.parent; par.remove(gGrid); gGrid.geometry.dispose(); gGrid.material.dispose(); gGrid=makeGrid(); par.add(gGrid); }
  emit('env',{name:h.getAttribute('data-env'),colors:ec}); }
function makeGrid(){ const st=ST, ec=envColors(), g=new THREE.GridHelper(Math.max(st.x1-st.x0,st.y1-st.y0)*2,20,ec.grid,ec.grid2);
  g.rotation.x=Math.PI/2; g.position.set((st.x0+st.x1)/2,(st.y0+st.y1)/2,st.z0-0.3); return g; }
function qualityApply(){ const q=SET?SET.get('quality'):'high', dpr=window.devicePixelRatio||1;
  renderer.setPixelRatio(q==='low'?1:Math.min(dpr,q==='medium'?1.5:2));
  if(window.TNC_LOOK) try{ TNC_LOOK.set({fxaa:q!=='low'}); }catch{}
  document.documentElement.setAttribute('data-quality',q); resize(); }
function motionApply(){ if(SET) REDUCED=SET.reducedMotion(); document.documentElement.setAttribute('data-motion',REDUCED?'reduced':'full'); controls.enableDamping=!REDUCED; if(REDUCED) S.shake=0; }
try{ matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',motionApply); }catch{}
function skinApply(){ document.documentElement.setAttribute('data-skin',SET?SET.skinFor(S.machine):(S.machine==='430'?'430':'426')); requestAnimationFrame(resize); }
function tipsApply(){ document.documentElement.setAttribute('data-tips',SET&&!SET.get('tips')?'off':'on'); }
function settingsApply(){ motionApply(); tipsApply(); keysApply(); envApply(); qualityApply(); skinApply(); }
/* what the web app is told (bridge tnc:settings) and may set (tnc:present): the effective values */
function presentNow(){ return {lang:LANG(), skin:SET?SET.skinFor(S.machine):'426', env:SET?SET.get('env'):'cold-steel', quality:SET?SET.get('quality'):'high',
  motion:REDUCED?'reduced':'full', sound:!!S.sound}; }
UIAPI.settings=presentNow;
UIAPI.present=o=>SET?SET.set(o,{silent:true}):[];
if(SET) SET.on((keys,o)=>{
  if(keys.includes('lang')){ if(window.TNC_I18N) TNC_I18N.set(SET.get('lang')); langSync(); }
  else if(keys.includes('decimal')){ if(S.res) renderList(); if(S.wiz){ const d=wizStep().dflt; dlgIn.placeholder=d!=null&&d!==''?shown(String(d)):''; wizPreview(); } }
  if(keys.includes('env')) envApply();
  if(keys.includes('quality')) qualityApply();
  if(keys.includes('motion')) motionApply();
  if(keys.includes('skin')) skinApply();
  if(keys.includes('sound')){ S.sound=!!SET.get('sound'); writePrefs(); }
  if(keys.includes('tips')) tipsApply();
  if(keys.includes('keys')){ keysApply(); renderSK(); if(!S.wiz&&!S.editing) dlgIdle(); }
  if(keys.includes('path')) pathDraw(true);
  if(keys.includes('hand')&&!SET.get('hand')) S.handAt=null;
  if(keys.includes('vice')) recompile();
  if(keys.includes('skip')){ const key=()=>sks.querySelector('[data-a=skip]'), had=document.activeElement===key(), msg=T('skip.name')+': '+T(skipOn()?'skip.on':'skip.off');
    recompile(); renderSK(); if(had&&key()) key().focus(); skipSync(); say(msg); announce(msg); }
  renderSettings();
  if(!$('setup').hidden) setupRender();
  if(keys.some(k=>k!=='setup'&&k!=='tips')) emit('settings',presentNow(),o||{});
});
/* everything written by script follows a language change */
function langSync(){
  tierSync(); skipSync();
  document.documentElement.lang=(LOCALES[LANG()]||{html:LANG()}).html; renderSK(); if(S.res){ renderList(); renderChecks(); renderKV(); renderCompare(); } viewLabel();
  const st=TR(setState.last||''); $('run-state').textContent=st; $('sb-state').textContent=st; $('hdr-stat').dataset.t=''; hdrStat();
  $('tp-state').textContent=T('tp.'+S.mode); $('sb-hint').textContent=T('sb.hint'); lockText(); profChip(); renderUserPrograms(); if(S.sideTab==='ref') renderRef();
  if(S.lesson){ $('coach-k').textContent=T(S.lesson.kind==='learn'?'coach.learn':'coach.break'); $('coach-next').textContent=T(S.lesson.i===S.lesson.steps.length-1?'coach.finish':'coach.next'); }
  else $('coach-next').textContent=T('coach.next');
  if(!S.wiz&&!S.editing) dlgIdle(); if(S.wiz) wizPreview(); calloutsFor();
  if(openModalEl===$('m-help')) renderHelp(); if(openModalEl===$('m-prof')) renderProfile();
  renderProjects(); if(S.tt) renderTT(); if(S.mgt) renderMgt(); renderSettings(); if(openModalEl===$('m-dev')) renderDev();
  layout();
}
function lockText(){ const el=$('sb-lock'); if(el) el.textContent=S.lock?T('lock.title')+' · '+(S.lock.reason||T('lock.default')):''; }
/* the tool table handed in from outside (bridge tnc:tools:set): checked, then stored like the operator's own TOOL.T */
function setTools(list){
  if(!Array.isArray(list)||list.length>999) return false;
  const out=[]; for(const t of list){ if(!t||typeof t!=='object') return false; const n=+t.t, l=+t.l, r=+t.r;
    if(!Number.isInteger(n)||n<0||n>32767||!Number.isFinite(l)||!Number.isFinite(r)||r<0) return false;
    out.push({t:n,name:String(t.name==null?'TOOL_'+n:t.name).slice(0,32),l,r}); }
  S.tools[S.machine]=out; curToolT=null; compile(); persist(); if(S.tt) renderTT(); return true;
}

let setTab='general';
/* field: a control on that page to go to (the machine data from Diagnostics) */
function openSettings(tab,field){ if(tab) setTab=tab; openModal('m-set'); renderSettings(); $('set-body').scrollTop=0; const f=field&&$(field); if(f) f.focus(); }
$('b-gear').onclick=()=>openSettings();
$('set-tabs').addEventListener('click',e=>{ const b=e.target.closest('[data-tab]'); if(b){ setTab=b.dataset.tab; renderSettings(); $('set-body').scrollTop=0; } });
const PT=TNC_PARTS, sbtn=(id,l)=>`<button class="cbtn" type="button" id="${id}">${esc(T(l))}</button>`;
/* one choice of settings.js: its label with a "?" (what it does, what the default is), then the tiles */
const pick=(key,name,opts)=>{ const d=opts.find(o=>o[0]===SET.DEF[key]);
  return PT.row(name,name+'.d',PT.tiles(key,opts,SET.get(key),T(name)),{extra:d?T('set.default').replace('{v}',d[1]):''}); };
const sw=(key,name)=>PT.switchRow({set:key,name,help:name+'.d',on:SET.get(key),extra:T('set.default').replace('{v}',T(SET.DEF[key]?'opt.on':'opt.off'))});
const choices=(key,pre,pics)=>SET.ENUM[key].map((v,i)=>[v,T(pre+v),pics&&pics[i]]);
const LANGS=Object.keys(LOCALES).map(k=>[k,LOCALES[k].name]);
function diagText(){ const gl=renderer.getContext(), st=S.res&&S.res.stats||{}, t=PSTORE.lastSaved;
  return ['edition    '+((SET&&SET.edition)||'core'), 'embedded   '+((window.TNC_BRIDGE||{}).embedded?'yes':'no')+' · server '+(window.TNC_BACKEND?'yes':'no'),
    'engine     tnc-core WebAssembly · '+(window.TNC_ENGINE&&TNC_ENGINE.ready()?'loaded':'not loaded'),
    'three.js   r'+THREE.REVISION+' · WebGL2 '+(typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext?'yes':'no')+' · pixel ratio '+renderer.getPixelRatio(),
    'viewport   '+innerWidth+' x '+innerHeight+' · reduced motion '+(REDUCED?'yes':'no'),
    'machine    '+M().label+' · '+S.pgm+' · '+(S.res?S.res.blocks.length:0)+' blocks · '+S.segs.length+' moves · '+(S.res&&S.res.errors?S.res.errors.length:0)+' errors',
    'run        '+(setState.last||'')+' · t '+S.t.toFixed(1)+' / '+S.total.toFixed(1)+' s · feed path '+(+st.pathFeed||0).toFixed(0)+' mm',
    'settings   '+JSON.stringify(SET?SET.all():{}), 'profile    '+(t?'autosaved '+t.toLocaleTimeString():'not saved yet')].join('\n'); }
/* every page is drawn, one is shown: a page's own part (.dyn) here, a module's controls stay in their places */
const setShown={}; let sendKeep=false;
/* send in (send.js): a new tab on GitHub with the form filled in; a program too long for an address is saved as a file to attach */
function sendIn(what){ const o={text:S.text,keep:sendKeep,control:M().label,tools:mtools(),cfg:(window.TNC_MACHINE_CONFIGS||{})[S.machine]}, r=TNC_SEND[what](o);
  if(r.file){ download('program.txt',new Blob([r.file],{type:'text/plain'})); say(T('send.saved')); }
  window.open(r.url,'_blank','noopener'); }
function renderSettings(){
  if(!SET) return; const body=$('set-body');
  TNC_PARTS.tabs($('set-tabs'),body,setTab);
  const MS=Object.values(MACHINES).map(m=>[m.id,m.label]);
  const H={
    general:()=>pick('lang','set.lang',LANGS)+pick('decimal','set.decimal',[['auto',T('dec.auto'),'',(LOCALES[LANG()]||{}).comma?'X+1,5':'X+1.5'],['comma',T('dec.comma'),'','X+1,5'],['point',T('dec.point'),'','X+1.5']])+
      pick('motion','set.motion',choices('motion','motion.'))+sw('sound','set.sound')+`<div class="khint-row">${sw('tips','set.tips')}${sw('keys','set.keys')}</div>`+
      PT.row('set.profile','set.profile.d',sbtn('set-prof','set.open'),{cls:'lr'}),
    look:()=>pick('skin','set.skin',choices('skin','skin.',[S.machine==='430'?'s430':'s426','s426','s430']))+pick('env','set.env',choices('env','env.',['ecs','ewn','ebk']))+pick('quality','set.quality',choices('quality','q.')),
    view:()=>pick('holder','set.holder',choices('holder','holder.'))+pick('path','set.path',[['auto',T('vice.auto')],['show',T('holder.show')],['hide',T('holder.hide')]]),
    mach:()=>PT.row('set.machine','set.machine.d',PT.tiles('machine',MS,S.machine,T('set.machine'),{attr:'data-m',group:'id="mach-seg"'}))+pick('vice','btn.vice',choices('vice','vice.'))+sw('hand','set.hand')+
      PT.row('set.ttab','set.ttab.d',sbtn('set-tt','set.open'),{cls:'lr'})+
      `<h3 class="sech">${esc(T('send.h'))} ${PT.help('send.h','send.h.d')}</h3><p class="note" id="send-note">${esc(T('send.warn'))}</p>`+
      PT.switchRow({id:'send-keep',name:'send.keep',help:'send.keep.d',on:sendKeep})+`<div class="actrow">${sbtn('send-pgm','send.pgm')}${sbtn('send-mach','send.mach')}</div>`,
    adv:()=>PT.row('set.dev','set.dev.d',sbtn('set-dev','set.open'),{cls:'lr'})+PT.row('set.reset','set.reset.d',sbtn('set-reset','set.reset.go'),{cls:'lr'})+
      `<h3 class="sech">${esc(T('set.diag'))}</h3><pre class="diag" id="set-diag" tabindex="0">${esc(diagText())}</pre>${sbtn('set-copy','set.copy')}`,
    about:()=>`<div class="prose"><h3>TNC 426 / 430 Simulator</h3><p class="mono">NC SW 280 476-17 (SIM)</p>
    <p><a id="about-gh" href="https://github.com/gigacook" target="_blank" rel="noopener noreferrer">${esc(T('about.gh'))}</a></p>
    <p id="about-notice">${esc(T('about.notice'))}</p><p>${esc(T('about.edu'))}</p><p>${esc(T('about.lic'))}</p></div>` };
  const open=openModalEl===$('m-set');
  body.querySelectorAll('.spg').forEach(pg_=>{ const k=pg_.dataset.page; pg_.hidden=k!==setTab;
    if(k==='adv'&&!(open&&k===setTab)) return;                                    // the diagnostics text: only when it is looked at
    const h=H[k](); if(setShown[k]!==h){ setShown[k]=h; const act=document.activeElement, at=pg_.contains(act)&&(act.dataset.switch?`[data-switch="${act.dataset.switch}"]`:act.dataset.m?`[data-m="${act.dataset.m}"]`:null);
      pg_.querySelector('.dyn').innerHTML=h; if(at) pg_.querySelector(at)?.focus(); } });
 }
$('set-body').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return;
  if(b.dataset.switch){ SET.set(b.dataset.switch,!SET.get(b.dataset.switch)); return; }
  if(b.dataset.m){ setMachine(b.dataset.m); return; }
  if(setPick($('set-body'),e)) return;
  const go={'send-keep':()=>{ sendKeep=!sendKeep; PT.setSwitch(b,sendKeep); },'send-pgm':()=>sendIn('program'),'send-mach':()=>sendIn('machine'),'set-prof':openProfile,'set-dev':openDev,'set-tt':()=>{ closeModal(); openTT(); },
    'set-reset':()=>{ local.del(LESSON_LS); SET.set('setup',0); say(T('set.reset.done')); },
    'set-copy':()=>{ const t=diagText(); (navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>say(T('set.copied')),()=>{ const r=document.createRange(); r.selectNodeContents($('set-diag')); const s=getSelection(); s.removeAllRanges(); s.addRange(r); }); }}[b.id];
  if(go) go(); });
/* a choice in a radio group of the settings panel or the setup card: set it, then put the focus back on the chosen option */
function setPick(root,e){ const b=e.target.closest('[data-v]'), g=b&&b.closest('[data-set]'); if(!g||!SET) return false;
  const key=g.dataset.set, raw=b.dataset.v; SET.set(key,raw);   // the listener above redraws the panel
  const again=root.querySelector(`[data-set="${key}"] [data-v="${raw}"]`); if(again) again.focus(); return true; }
/* radio groups: arrow keys move and choose (WAI-ARIA radio group) */
document.addEventListener('keydown',e=>{ const g=e.target.closest&&e.target.closest('[role=radiogroup]'); if(!g||onlyClicked(e.target)||e.altKey||e.ctrlKey||e.metaKey) return;
  const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1,' ':0}[e.key]; if(d==null) return; const rs=[...g.querySelectorAll('[role=radio]')], i=rs.indexOf(e.target); if(i<0) return;
  e.preventDefault(); e.stopPropagation(); const r=rs[(i+d+rs.length)%rs.length]; r.focus(); r.click(); },true);   // Space chooses the focused one; arrows move and choose

/* a row of tabs that does not fit scrolls sideways: the edge it goes on past fades (data-more), and the chosen tab is brought into sight */
function tabFade(n){ const a=n.scrollLeft>2, b=n.scrollLeft+n.clientWidth<n.scrollWidth-2, v=(a?'l':'')+(a&&b?' ':'')+(b?'r':''); if((n.dataset.more||'')!==v) n.dataset.more=v; }
document.querySelectorAll('.mtabs2,.setnav').forEach(n=>{ n.addEventListener('scroll',()=>tabFade(n),{passive:true}); new ResizeObserver(()=>tabFade(n)).observe(n);
  new MutationObserver(()=>{ const t=n.querySelector('[aria-selected=true]'); if(t){ const l=t.offsetLeft-n.offsetLeft; if(l<n.scrollLeft+40||l+t.offsetWidth>n.scrollLeft+n.clientWidth-40) n.scrollLeft=Math.max(0,l-(n.clientWidth-t.offsetWidth)/2); } tabFade(n); }).observe(n,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-selected']}); });

/* ================= first-run setup: language → controller → motion and graphics → a first program =================
   A compact card over the open workspace, never a wall: Skip or ESC closes it for good, Help brings it back. No key, no account. */
const SETUP={i:0,pick:null,ret:null};
function setupList(){ const sc=SHOWCASE.list.filter(it=>it.machines.includes(S.machine)&&pg()[it.name]!=null).map(it=>it.name);
  return (sc.length?sc:mgtNames()).slice(0,4); }
function setupOpen(i,first){ if(openModalEl) closeModal(true); SETUP.i=i||0; SETUP.pick=null; SETUP.ret=first?null:document.activeElement;
  $('setup').hidden=false; document.body.classList.add('setup-on'); setupRender(); measure(); resize(); if(first) announce(T('setup.aria')+' · ESC = '+T('setup.skip')); else $('setup-next').focus(); }
function setupRender(){ const i=SETUP.i; $('setup-t').textContent=T('setup.t.'+(i+1)); $('setup-n').textContent=(i+1)+' / 4'; $('setup-q').innerHTML=PT.help('setup.t.'+(i+1),'setup.p.'+(i+1));
  let h='';
  if(i===0) h=PT.tiles('lang',LANGS,SET.get('lang'),T('set.lang'),{long:false});
  else if(i===1) h=PT.tiles('machine',Object.values(MACHINES).map(m=>[m.id,m.label]),S.machine,T('aria.machine'),{group:'data-mach="1"'});
  else if(i===2) h=`<span class="gl">${esc(T('set.motion'))}</span>`+PT.tiles('motion',[['full',T('motion.full')],['reduced',T('motion.reduced')]],REDUCED?'reduced':'full',T('set.motion'))+
    `<span class="gl">${esc(T('set.quality'))}</span>`+PT.tiles('quality',choices('quality','q.'),SET.get('quality'),T('set.quality'),{long:false});
  else { const L=setupList(); if(!L.includes(SETUP.pick)) SETUP.pick=L.includes(S.pgm)?S.pgm:L[0];
    h=PT.tiles('pgm',L.map(n=>[n,n]),SETUP.pick,T('setup.t.4'),{attr:'data-pgm',group:'data-pgms="1"',cols:2,long:false}); }
  $('setup-bd').innerHTML=h; $('setup-back').disabled=i===0; $('setup-next').textContent=T(i===3?'setup.start':'coach.next'); }
$('setup-bd').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; const bd=$('setup-bd');
  if(b.dataset.pgm){ SETUP.pick=b.dataset.pgm; setupRender(); const a=bd.querySelector(`[data-pgm="${b.dataset.pgm}"]`); if(a) a.focus(); return; }
  if(b.closest('[data-mach]')){ const v=b.dataset.v; setMachine(v); setupRender(); const a=bd.querySelector(`[data-mach] [data-v="${v}"]`); if(a) a.focus(); return; }
  const g=b.closest('[data-set]'); if(!g) return; const key=g.dataset.set, raw=b.dataset.v; SET.set(key,raw); setupRender();
  const a=bd.querySelector(`[data-set="${key}"] [data-v="${raw}"]`); if(a) a.focus(); });
$('setup-skip').onclick=()=>setupClose();
$('setup-back').onclick=()=>{ SETUP.i=Math.max(0,SETUP.i-1); setupRender(); };
$('setup-next').onclick=()=>{ if(SETUP.i<3){ SETUP.i++; setupRender(); return; }
  const n=SETUP.pick; setupClose(); if(n&&pg()[n]!=null){ openPgm(n); showPane('gfx'); } };
function setupClose(){ $('setup').hidden=true; document.body.classList.remove('setup-on'); requestAnimationFrame(resize); if(SET) SET.set('setup',1); const r=SETUP.ret; SETUP.ret=null; restoreFocus(r); }

/* ================= render loop ================= */
function resize(){
  const r=gfxEl.getBoundingClientRect(); if(r.width<2||r.height<2) return;
  renderer.setSize(r.width,r.height,false); camera.aspect=r.width/r.height; camera.updateProjectionMatrix();
  if(FXO) try{ FXO.resize(r.height,camera.fov,renderer.getPixelRatio()); FXO.set({density:UIAPI.density()}); }catch(e){}
  if(CO) try{ CO.resize(r.width,r.height); }catch(e){}
  if(viewFitted) fitCamera();                           // still the default view: refit to the new shape
  emit('resize',{w:r.width,h:r.height});
}
new ResizeObserver(resize).observe(gfxEl);
addEventListener('resize',resize);

/* the holder as drawn: as set, but from above over a part that is small in the view it would cover all of the cut: an outline there */
function holderAs(){ if(!$('setup').hidden) return 'hide'; const v=SET?SET.get('holder'):'hide'; return v==='show'&&S.view==='TOP'&&!S.cam&&S.partRect?'outline':v; }
let last=performance.now(), kvT=0, paintAcc=0, ovlPainted=false;
/* The first picture: a graphics driver needs up to 0.4 s for each kind of surface the first time ever, seconds in all, and a page that
   waits for it answers nothing. So the programs of what is to be seen are asked for first, the view stays empty and the listing, the
   keys and the position display work; the picture comes when they are there (or after 15 s, then it waits as any page does). What has
   nothing to show yet (chips, drops) is left out of it and prepared after it, one kind at a time and without drawing for it. */
let made=0, madeAt=0, later=null;                        // made: 0 nothing, 1 asked for, 2 picture shown, 3 all prepared
const bare=o=>o.count===0||o.geometry?.drawRange.count===0, unready=()=>renderer.info.programs.filter(p=>!p.isReady()).length;
function firstPicture(draw,now){
  if(!UIAPI.prepare){ made=3; return draw(); }
  if(!made){ if(!madeAt){ madeAt=now; const v=scene.children.filter(o=>o.visible&&!o.isLight); for(const o of v) o.visible=false; draw(); for(const o of v) o.visible=true; }
    if(UIAPI.lit===false) return;
    const seen=[]; scene.traverseVisible(o=>{ if(o.material&&!bare(o)) seen.push(o); }); UIAPI.prepare(seen); made=1; return; }
  if(made===1&&unready()>3&&now-madeAt<15000) return;        // three are worth waiting for: a program from the browser's cache is quick to use, but late to say so
  const off=[]; scene.traverseVisible(o=>{ if(o.material&&bare(o)) off.push(o); }); for(const o of off) o.visible=false; draw(); for(const o of off) o.visible=true;
  if(made===1){ made=2; later=[]; scene.traverse(o=>{ if(o.material) later.push(o); }); }
}
function prepareRest(){ const n=renderer.info.programs.length;
  while(later.length&&renderer.info.programs.length===n) UIAPI.prepare([later.pop()]);
  if(!later.length&&!unready()) made=3; }
/* Drawn at all? An embedder that hides the frame (visibility:hidden, or inert: the Play shop keeps the one simulator mounted
   while the player walks the floor) gets no pixels from it, so the GL draw is skipped; the program, the clock and the
   plugins keep running. Same-origin only (frameElement); anywhere else, or standalone, it is shown. On a machine without a GPU
   one hidden frame cost a second of software rendering and held the page's main thread from its own work. */
function frameShown(){ try{ const fe=window.frameElement; if(!fe) return true; return getComputedStyle(fe).visibility!=='hidden'&&!fe.closest('[inert]'); }catch(e){ return true; } }
/* ---- drawn on demand: at the display's rate while a program runs, the view moves, and for a moment after anything was done to the
   page; 60 times a second while something else still moves by itself (a turning cutter in a feed hold, coolant that ripples and
   dries); else the loop rests: it only looks up four times a second (the clocks, and what a module or a test changed on its own)
   and draws when the picture would be another one. What moves is seen in the scene itself (lookOf), so an effect needs no word
   with this loop. ---- */
const AWAKE=600, BEAT=250, SLOW=14;                      // ms. SLOW and the wait for the next frame make 60 a second
var stirred=0, moved=0, resting=0, beat=false, ticking=false, viewWas=0, lookWas=0, mix=0;      // var: wake() is called while the modules start
function wake(){ stirred=performance.now(); if(beat) last=stirred; if(!resting) return;
  clearTimeout(resting); resting=0; last=stirred; requestAnimationFrame(tick); }
function rest(ms){ resting=setTimeout(()=>{ resting=0; beat=true; requestAnimationFrame(tick); },ms); }
['pointerdown','pointerup','pointercancel','wheel','keydown','keyup','input','change','click','touchstart','touchmove','message','visibilitychange','webglcontextrestored']
  .forEach(t=>{ addEventListener(t,wake,{capture:true,passive:true}); });
addEventListener('pointermove',e=>{ if(e.buttons) wake(); },{capture:true,passive:true});
/* one number for the camera, one for the picture: where everything visible stands and what is in its buffers */
const mix1=v=>{ mix=Math.imul(mix^(Math.round(v*1e4)|0),16777619); }, mix3=v=>{ mix1(v.x); mix1(v.y); mix1(v.z); }, pose=o=>{ mix3(o.position); mix3(o.quaternion); mix1(o.quaternion.w); };
function viewOf(){ mix=1; pose(camera); mix1(camera.fov); mix1(canvas.width); mix1(canvas.height); return mix; }
function lookOf(shown){ mix=shown?1:2;
  scene.traverseVisible(o=>{ mix1(o.id); pose(o); mix3(o.scale); if(o.isLight){ mix1(o.intensity); mix1(o.color.getHex()); }
    for(const m of o.material?[o.material].flat():[]){ mix1(m.id); mix1(m.opacity); if(m.color) mix1(m.color.getHex()); }
    const g=o.geometry; if(!g||g.drawRange.count===0||g.instanceCount===0||o.count===0) return;       // nothing of it is drawn
    mix1(g.id); mix1(g.drawRange.start); mix1(Math.min(g.drawRange.count,1e5)); mix1(o.count||0); mix1(o.instanceMatrix?o.instanceMatrix.version:0);
    for(const k in g.attributes){ const a=g.attributes[k]; if(a.array&&a.array.length<=128) a.array.forEach(mix1); else mix1(a.version); } });   // small ones by value: viz.js writes the same lines anew each time
  return mix; }
function tick(now){
  const dt=clamp((now-last)/1000,0,.1); last=now; ticking=true; beat=false;
  if(S.running&&S.speed>0){ const end=S.stepTo?S.stepTo.t:S.total; let nt=Math.min(end,S.t+dt*S.speed*(S.ovr/100));
    const tc=handGate(S.t,nt); if(tc) nt=tc.t;           // Settings, tool change by hand: the machine stops there
    if(!seek(nt,true)){ if(!S.stepTo) syncExec();        // one block: it stays highlighted to its end
      const sg=S.segs[segAt(S.t)]; if(sg?.tool&&!tc) S.inSpindle=sg.tool;
      if(tc) handHold(tc); else if(nt>=end-1e-9){ if(S.stepTo) stepDone(S.stepTo.k); else programEnd('PROGRAM END · M2'); } } }
  if(hmDirty){ paintAcc+=dt; if(!S.running||paintAcc>(NX*NY>60000?.1:.05)){ paintHM(); paintAcc=0; } }
  { const n=S.segs.length&&S.t>0?segAt(S.t)+1:0; for(const p of gPaths) p.g.setDrawRange(0,p.till[n]*2); }
  renderDro(now);
  // S.turning is read where it is asked for (see turningNow): before the first block and after M2 the spindle stands still
  if(toolCutter&&S.turning&&!REDUCED) toolCutter.rotation.z+=dt*Math.sign(S.seg.spindle)*-Math.min(Math.abs(S.seg.spindle)/60,9)*Math.PI*2*.25;
  { const s=S.seg, p=S.pos;
    const cutting=!!(s&&p&&s.kind==='feed'&&s.spindle&&p.z<ST.z1-1e-3&&p.x>ST.x0-s.toolR&&p.x<ST.x1+s.toolR&&p.y>ST.y0-s.toolR&&p.y<ST.y1+s.toolR);
    if(FXO){ let dir={x:0,y:0}; if(s){ const dx=s.b.x-s.a.x, dy=s.b.y-s.a.y, l=Math.hypot(dx,dy); if(l>1e-6) dir={x:dx/l,y:dy/l}; }
      try{ FXO.update(dt,{running:S.running,cutting,pos:p?toWorld(p):{x:0,y:0,z:0},dir,toolR:s?s.toolR:3,spindle:s?s.spindle:0,
        coolant:!!(s&&s.coolant),speed:S.speed||64,stockTop:ST.z1}); }catch(e){} }
    S.cutting=cutting; camFollow(); S.partRect=partRect();
    if(BUS.tick) emit('tick',dt,{running:S.running,cutting,pos:p?toWorld(p):null,seg:s}); }
  traceTick(dt);
  if(now-kvT>250){ kvT=now; renderKV(); renderCompare(); pathDraw();
    const b=S.res.blocks[S.cursor];
    $('ovl-l').innerHTML=`PGM <b>${esc(S.pgm)}</b><br>${esc(T('chk.block'))} <b>${b&&b.n!=null?b.n:'--'}</b> / ${(S.res.blocks.filter(x=>x.n!=null).pop()||{n:0}).n}<br>`+
      `${esc(X('BLANK'))} <b>${fmt(ST.x1-ST.x0)}×${fmt(ST.y1-ST.y0)}×${fmt(ST.z1-ST.z0)}</b> mm`;
    hdrStat(); scrubText();
    { const e=toolEntry(curToolT), p=S.pos||{x:0,y:0,z:0}, t='T'+curToolT+(e&&e.name?' '+e.name:'')+' · X '+fmt(p.x)+' Y '+fmt(p.y)+' Z '+fmt(p.z), d=$('gl-desc'); if(!S.running&&d.textContent!==t) d.textContent=t; }   // the picture in words
    $('ovl-r').innerHTML=`${S.view} · ${S.speed?S.speed+'×':'MAX'}<br>${fmtT(S.t)} / ${fmtT(S.total)}<br>OVR <b>${S.ovr}%</b>${skipOn()?`<br>${esc(T('skip.name'))}: <b>${esc(T('skip.on'))}</b>`:''}`;
    if(!ovlPainted){ ovlPainted=true; if(viewFitted) fitCamera(); } }   // the first fit ran before the overlays had text
  controls.update(); fitClip();                          // the far plane follows a zoom out
  if(CO) try{ if(S.partRect) CO.setAvoid([S.partRect].concat(S.labelRects||[]),S.toolRects); else CO.setAvoid(); CO.update(); }catch{}
  if(window.TNC_HOLDERVIEW){ const hs=TNC_HOLDERVIEW.apply(toolHolder,holderAs(),THREE); if(CO){ CO.set('holder',{visible:hs!=='none'}); CO.set('part',{visible:gfxEl.clientWidth>=600}); } }   // drawing only, running or not: the engine still checks HOLDER / VICE_HOLDER
  const shown=frameShown();
  { const v=viewOf(); if(v!==viewWas){ viewWas=v; stirred=now; } }
  const full=(made<2&&shown)||S.running||hmDirty||S.shake>0||now-stirred<=AWAKE;
  if(!full){ const l=lookOf(shown); if(l!==lookWas){ lookWas=l; moved=now; } }
  ticking=false;
  if(made===2&&shown) prepareRest();
  if(!full&&now-moved>AWAKE){ rest(made===2?SLOW:BEAT); return; }
  const pic=()=>{ if(UIAPI.render) try{ UIAPI.render(scene,camera); return; }catch(e){ UIAPI.render=null; } renderer.render(scene,camera); };
  const draw=()=>{ if(shown) if(made<3) firstPicture(pic,now); else pic(); };
  if(S.shake>0){ const o=camera.position.clone(), k=S.shake*4; camera.position.x+=(Math.random()-.5)*k; camera.position.y+=(Math.random()-.5)*k; camera.position.z+=(Math.random()-.5)*k;
    draw(); camera.position.copy(o); S.shake=Math.max(0,S.shake-dt*2.2); }
  else draw();
  if(full) requestAnimationFrame(tick); else rest(SLOW);
}

/* ================= boot ================= */
(window.TNC_UI_PLUGINS||[]).forEach(fn=>{ try{ fn(UIAPI); }catch(e){ console.warn('plugin failed',e); } });
(async function boot(){
let fresh=false;
try{ PROF=await PSTORE.load(); }catch(e){ PROF=null; }
if(!PROF){ PROF=PSTORE.legacy()||PSTORE.blank(''); fresh=true; }
loadStore();
if(fresh) persist();
raw.value=S.text;
if(!TIER.speedOk(S.speed)) S.speed=1;
speedSync();
tierSync();
modeSync(S.mode);
inspSync();
if(window.TNC_I18N) try{ TNC_I18N.set(TNC_I18N.lang||'sv'); }catch{}
settingsApply();
compile(); machSync(); setMode(S.mode); renderProjects(); syncToggles(); resize(); profChip(); setSideTab(S.sideTab); renderUserPrograms(); langSync();
if(S.flowView&&window.TNC_FLOW){ S.flowView=false; toggleFlow(); }
const flash=sess.get('tnc.flash'); if(flash){ sess.del('tnc.flash'); setTimeout(()=>say(flash),400); }
if(sess.get('tnc.askname')){ sess.del('tnc.askname'); if(!PROF.name) openProfile(); }
/* first visit: the optional setup card over the open workspace. Not inside the plain web-app embed, and not in Play
   (its shell teaches the first steps); the Business edition shows it embedded too. */
const BR=window.TNC_BRIDGE||{}, edition=(SET&&SET.edition)||'core';
if(SET&&!SET.get('setup')&&edition!=='play'&&(!BR.embedded||edition==='business')) setupOpen(0,true);
$('b-exit').hidden=!(edition==='play'&&BR.embedded); $('b-exit').onclick=()=>{ if(BR.exit) BR.exit(); };
requestAnimationFrame(tick);
emit('ready');
})();
})();

