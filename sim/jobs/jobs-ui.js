/* ==========================================================================
 * TNC 426 simulator  --  jobs/jobs-ui.js
 * Jobs in the simulator: the Jobs tab of the help drawer, the job sheet (story card, order, drawing, the measured
 * result, the bill) and the job bar above the run controls. All judging is jobs/jobs.js; this file only shows it.
 * Any registered job (jobs/job1.js ... job20.js): nothing here knows one job from another.
 * No account and no server: progress and the run ledger stay in this browser under tnc.jobs.v1, one entry per job.
 * The plan (sim/tier.js): free jobs open on any plan, the others on the paid plan; a locked card says so.
 *
 * A plugin on the ui.js bus. Deleting the jobs/ lines in build.py removes the Jobs tab and nothing else.
 * Interface text of this file: English, Swedish and Serbian (Latin), below. A job's own story is English and Swedish;
 * other languages read its English.
 * ========================================================================== */
var TNC_JOBS_UI = (function () {
  'use strict';
  let api = { open: null, state: null };
  if (typeof window === 'undefined' || typeof document === 'undefined' || !window.TNC_JOBS) return api;
  let JOBS = window.TNC_JOBS, LS = 'tnc.jobs.v1';

  let STR = {
    en: {
      tab: 'Jobs', lead: 'A job is an order at one machine: a customer, a drawing, a due date and a bill. Five units each. Every run costs.',
      job: 'Job', free: 'Free', done: 'Done', unit: 'Unit', units: 'Units', locked: 'Pass the unit before it first', paidOnly: 'Paid plan',
      sheet: 'Job sheet', run: 'Run and measure', skip: 'Skip to the result', next: 'Next unit', restart: 'Start the job over', leave: 'Leave the job', close: 'Close',
      running: 'The part is being cut. The result comes when the run ends.',
      order: 'The order', oCustomer: 'Customer', oMaterial: 'Material', oDrawing: 'Drawing', oDue: 'Due', oCosts: 'Costs', oBudget: 'Budget', oTools: 'Tools', oDims: 'Dimensions',
      drawingAlt: 'Drawing of the part: the blank, the cutter paths and the dimensions measured from the lower left corner.',
      task: 'Task', result: 'Result', pass: 'PASSED', fail: 'NOT YET', noRun: 'No run yet in this unit.',
      engineClean: 'The control: no error, no crash, no warning.', cycle: 'Cycle time {s} s.', cycleMax: 'Cycle time {s} s, the order allows {max} s.',
      dim: 'Dimension', nominal: 'Drawing', measured: 'Measured', dev: 'Off by', verdict: 'Verdict', ok: 'OK', out: 'OUT', notCut: 'not cut',
      w_x0: 'left edge, X', w_x1: 'right edge, X', w_y0: 'lower edge, Y', w_y1: 'upper edge, Y', w_depth: 'depth',
      w_wall: 'wall', w_cx: 'centre, X', w_cy: 'centre, Y', w_dia: 'width', w_floor: 'floor',
      f_ERROR: 'The control stops at block {block}: {msg}', f_CRASH: 'Crash at block {block}: {msg}', f_NOT_FINISHED: 'The program does not end with M2 or M30 and the tool retracted.',
      f_CHIP_LOAD: 'Chip load at block {block}: {msg}', f_WARNING: 'Warning at block {block}: {msg}', f_NOT_CUT: 'Not cut at all: {rows}.',
      f_OFFSET: 'Wrong offset: every feature sits {by} mm off in {axis}. The shapes are right, the zero is wrong.',
      f_FORM: 'Out of round: {group} is {x} mm off across X and {y} mm off across Y. Not one size, not one shift: the shape is wrong.',
      f_SIZE: 'Wrong size: {group} is {by} mm off across {axis}. Its edges are out one each way: the size is wrong, not the place.',
      f_POSITION: 'Position out of tolerance: {rows}.', f_DEPTH: 'Depth: {row} is {measured} mm, the drawing says {nominal} ±{tol}.',
      f_TIME: 'Time: one part takes {s} s, the order allows {max} s.',
      f_SPEED: 'Cutting speed: T{tool} cut at {vc} m/min, the limit is {max}.', f_COOLANT: 'Coolant: T{tool} cut dry.',
      oLimits: 'Limits', oExam: 'Exam', exam: 'Exam', attempt: 'attempt code {seed}',
      g_counterbore: 'counterbore', g_bore: 'bore', g_pocket: 'pocket', g_pockets: 'pockets', g_island: 'round island', g_diamond: 'diamond island',
      g_teeth: 'teeth', g_hub: 'hub', g_face: 'face', g_groove: 'groove', g_rosette: 'rosette', g_rings: 'inner rings', g_outside: 'outside contour',
      g_holes: 'holes', g_threads: 'threads', g_spots: 'spot holes', g_edge: 'edge', g_numerals: 'numerals', g_frame: 'frame', g_rivets: 'rivets',
      g_outline: 'outline', g_cavity: 'cavity', g_rough: 'roughing', g_seat: 'bearing seat', g_bolts: 'bolt holes', g_slot: 'slot', g_firtree: 'fir-tree',
      lesson: 'From the lesson', lessonLang: 'The lesson text is in English.', jobLang: 'This job\'s story is in English.',
      bill: 'The bill', billSoFar: 'The bill so far', bItem: 'Item', bCount: 'Count', bAmount: 'Amount', bBudget: 'Budget',
      b_tools: 'Tools: cutters broken', b_machine: 'Machine hours', b_blanks: 'Blanks for delivered parts', b_scrap: 'Scrap: blanks lost',
      bTotal: 'Total cost', bQuote: 'The customer pays', bResult: 'Left over', bLoss: 'Loss',
      bRuns: '{runs} runs on the way here: {good} good parts, {scrap} scrapped. The other {batch} parts run at {s} s each.',
      inBudget: 'Inside the budget.', overBudget: 'Over the budget.', jobDone: 'Job {n} is done.',
      noShowcase: 'This build does not hold the showcase programs, so the job cannot run here.', hours: 'h', pcs: 'pcs', spent: 'Runs so far: {runs}. Machine time {s} s.'
    },
    sv: {
      tab: 'Jobb', lead: 'Ett jobb är en order vid en maskin: en kund, en ritning, ett leveransdatum och en räkning. Fem delar var. Varje körning kostar.',
      job: 'Jobb', free: 'Gratis', done: 'Klart', unit: 'Del', units: 'Delar', locked: 'Klara delen före först', paidOnly: 'Betald plan',
      sheet: 'Jobbkort', run: 'Kör och mät', skip: 'Hoppa till resultatet', next: 'Nästa del', restart: 'Börja om jobbet', leave: 'Lämna jobbet', close: 'Stäng',
      running: 'Detaljen fräses. Resultatet kommer när körningen är slut.',
      order: 'Ordern', oCustomer: 'Kund', oMaterial: 'Material', oDrawing: 'Ritning', oDue: 'Leverans', oCosts: 'Kostnader', oBudget: 'Budget', oTools: 'Verktyg', oDims: 'Mått',
      drawingAlt: 'Ritning av detaljen: ämnet, fräsbanorna och måtten räknade från nedre vänstra hörnet.',
      task: 'Uppgift', result: 'Resultat', pass: 'GODKÄND', fail: 'INTE ÄN', noRun: 'Ingen körning än i den här delen.',
      engineClean: 'Styrningen: inget fel, ingen krasch, ingen varning.', cycle: 'Cykeltid {s} s.', cycleMax: 'Cykeltid {s} s, ordern tillåter {max} s.',
      dim: 'Mått', nominal: 'Ritning', measured: 'Mätt', dev: 'Avviker', verdict: 'Utslag', ok: 'OK', out: 'UTE', notCut: 'inte fräst',
      w_x0: 'vänster kant, X', w_x1: 'höger kant, X', w_y0: 'nedre kant, Y', w_y1: 'övre kant, Y', w_depth: 'djup',
      w_wall: 'vägg', w_cx: 'centrum, X', w_cy: 'centrum, Y', w_dia: 'bredd', w_floor: 'botten',
      f_ERROR: 'Styrningen stannar på block {block}: {msg}', f_CRASH: 'Krasch på block {block}: {msg}', f_NOT_FINISHED: 'Programmet slutar inte med M2 eller M30 och verktyget uppe.',
      f_CHIP_LOAD: 'Spånbelastning på block {block}: {msg}', f_WARNING: 'Varning på block {block}: {msg}', f_NOT_CUT: 'Inte fräst alls: {rows}.',
      f_OFFSET: 'Fel nollpunkt: allt sitter {by} mm fel i {axis}. Formerna är rätt, nollpunkten är fel.',
      f_FORM: 'Inte rund: {group} är {x} mm fel tvärs X och {y} mm fel tvärs Y. Inte ett mått, inte en förskjutning: formen är fel.',
      f_SIZE: 'Fel mått: {group} är {by} mm fel tvärs {axis}. Kanterna är fel åt var sitt håll: det är måttet som är fel, inte läget.',
      f_POSITION: 'Läge utanför tolerans: {rows}.', f_DEPTH: 'Djup: {row} är {measured} mm, ritningen säger {nominal} ±{tol}.',
      f_TIME: 'Tid: en detalj tar {s} s, ordern tillåter {max} s.',
      f_SPEED: 'Skärhastighet: T{tool} skar med {vc} m/min, gränsen är {max}.', f_COOLANT: 'Kylning: T{tool} skar torrt.',
      oLimits: 'Gränser', oExam: 'Prov', exam: 'Prov', attempt: 'försökskod {seed}',
      g_counterbore: 'försänkning', g_bore: 'urborrning', g_pocket: 'ficka', g_pockets: 'fickor', g_island: 'rund ö', g_diamond: 'rutformad ö',
      g_teeth: 'kuggar', g_hub: 'nav', g_face: 'planyta', g_groove: 'ränna', g_rosette: 'rosett', g_rings: 'inre ringar', g_outside: 'ytterkontur',
      g_holes: 'hål', g_threads: 'gängor', g_spots: 'centrumborrningar', g_edge: 'kant', g_numerals: 'siffror', g_frame: 'ram', g_rivets: 'nitar',
      g_outline: 'kontur', g_cavity: 'formrum', g_rough: 'grovbearbetning', g_seat: 'lagersäte', g_bolts: 'bulthål', g_slot: 'spår', g_firtree: 'granfot',
      lesson: 'Ur lektionen', lessonLang: 'Lektionstexten är på engelska.', jobLang: 'Jobbets berättelse är på engelska.',
      bill: 'Räkningen', billSoFar: 'Räkningen hittills', bItem: 'Post', bCount: 'Antal', bAmount: 'Belopp', bBudget: 'Budget',
      b_tools: 'Verktyg: avbrutna fräsar', b_machine: 'Maskintimmar', b_blanks: 'Ämnen till levererade detaljer', b_scrap: 'Kassation: förlorade ämnen',
      bTotal: 'Total kostnad', bQuote: 'Kunden betalar', bResult: 'Kvar', bLoss: 'Förlust',
      bRuns: '{runs} körningar på vägen hit: {good} bra detaljer, {scrap} kasserade. De övriga {batch} detaljerna går på {s} s styck.',
      inBudget: 'Inom budget.', overBudget: 'Över budget.', jobDone: 'Jobb {n} är klart.',
      noShowcase: 'Den här byggningen har inte exempelprogrammen, så jobbet kan inte köras här.', hours: 'h', pcs: 'st', spent: 'Körningar hittills: {runs}. Maskintid {s} s.'
    },
    sr: {
      tab: 'Poslovi', lead: 'Posao je porudžbina na jednoj mašini: kupac, crtež, rok i račun. Po pet delova. Svako pokretanje košta.',
      job: 'Posao', free: 'Besplatno', done: 'Gotovo', unit: 'Deo', units: 'Delovi', locked: 'Prvo položi prethodni deo', paidOnly: 'Plaćeni plan',
      sheet: 'Radni list', run: 'Pokreni i izmeri', skip: 'Preskoči na rezultat', next: 'Sledeći deo', restart: 'Počni posao iznova', leave: 'Napusti posao', close: 'Zatvori',
      running: 'Komad se obrađuje. Rezultat stiže kad se program završi.',
      order: 'Porudžbina', oCustomer: 'Kupac', oMaterial: 'Materijal', oDrawing: 'Crtež', oDue: 'Rok', oCosts: 'Troškovi', oBudget: 'Budžet', oTools: 'Alati', oDims: 'Mere',
      drawingAlt: 'Crtež komada: pripremak, putanje glodala i mere od donjeg levog ugla.',
      task: 'Zadatak', result: 'Rezultat', pass: 'POLOŽENO', fail: 'JOŠ NE', noRun: 'U ovom delu još nema pokretanja.',
      engineClean: 'Upravljanje: bez greške, bez sudara, bez upozorenja.', cycle: 'Vreme ciklusa {s} s.', cycleMax: 'Vreme ciklusa {s} s, porudžbina dozvoljava {max} s.',
      dim: 'Mera', nominal: 'Crtež', measured: 'Izmereno', dev: 'Odstupa', verdict: 'Ocena', ok: 'OK', out: 'VAN', notCut: 'nije obrađeno',
      w_x0: 'leva ivica, X', w_x1: 'desna ivica, X', w_y0: 'donja ivica, Y', w_y1: 'gornja ivica, Y', w_depth: 'dubina',
      w_wall: 'zid', w_cx: 'centar, X', w_cy: 'centar, Y', w_dia: 'širina', w_floor: 'dno',
      f_ERROR: 'Upravljanje staje u bloku {block}: {msg}', f_CRASH: 'Sudar u bloku {block}: {msg}', f_NOT_FINISHED: 'Program se ne završava sa M2 ili M30 i podignutim alatom.',
      f_CHIP_LOAD: 'Opterećenje strugotine u bloku {block}: {msg}', f_WARNING: 'Upozorenje u bloku {block}: {msg}', f_NOT_CUT: 'Uopšte nije obrađeno: {rows}.',
      f_OFFSET: 'Pogrešna nulta tačka: sve je pomereno {by} mm po {axis}. Oblici su dobri, nula nije.',
      f_FORM: 'Nije okruglo: {group} odstupa {x} mm preko X i {y} mm preko Y. Ni jedna mera, ni jedan pomak: oblik je pogrešan.',
      f_SIZE: 'Pogrešna mera: {group} odstupa {by} mm preko {axis}. Ivice su van, svaka na svoju stranu: pogrešna je mera, ne položaj.',
      f_POSITION: 'Položaj van tolerancije: {rows}.', f_DEPTH: 'Dubina: {row} je {measured} mm, crtež kaže {nominal} ±{tol}.',
      f_TIME: 'Vreme: jedan komad traje {s} s, porudžbina dozvoljava {max} s.',
      f_SPEED: 'Brzina rezanja: T{tool} je rezao sa {vc} m/min, granica je {max}.', f_COOLANT: 'Hlađenje: T{tool} je rezao na suvo.',
      oLimits: 'Ograničenja', oExam: 'Ispit', exam: 'Ispit', attempt: 'šifra pokušaja {seed}',
      g_counterbore: 'upust', g_bore: 'provrt', g_pocket: 'džep', g_pockets: 'džepovi', g_island: 'okruglo ostrvo', g_diamond: 'rombasto ostrvo',
      g_teeth: 'zupci', g_hub: 'glavčina', g_face: 'čeona površina', g_groove: 'kanal', g_rosette: 'rozeta', g_rings: 'unutrašnji prstenovi', g_outside: 'spoljna kontura',
      g_holes: 'rupe', g_threads: 'navoji', g_spots: 'zabušenja', g_edge: 'ivica', g_numerals: 'brojevi', g_frame: 'okvir', g_rivets: 'zakivci',
      g_outline: 'kontura', g_cavity: 'šupljina', g_rough: 'grubo glodanje', g_seat: 'ležište', g_bolts: 'rupe za zavrtnje', g_slot: 'žleb', g_firtree: 'jelkasti profil',
      lesson: 'Iz lekcije', lessonLang: 'Tekst lekcije je na engleskom.', jobLang: 'Priča ovog posla je na engleskom.',
      bill: 'Račun', billSoFar: 'Račun do sada', bItem: 'Stavka', bCount: 'Količina', bAmount: 'Iznos', bBudget: 'Budžet',
      b_tools: 'Alati: polomljena glodala', b_machine: 'Mašinski sati', b_blanks: 'Pripremci za isporučene komade', b_scrap: 'Škart: izgubljeni pripremci',
      bTotal: 'Ukupan trošak', bQuote: 'Kupac plaća', bResult: 'Ostaje', bLoss: 'Gubitak',
      bRuns: '{runs} pokretanja do ovde: {good} dobrih komada, {scrap} u škartu. Ostalih {batch} komada ide po {s} s.',
      inBudget: 'U okviru budžeta.', overBudget: 'Preko budžeta.', jobDone: 'Posao {n} je gotov.',
      noShowcase: 'Ova verzija nema primere programa, pa se posao ovde ne može pokrenuti.', hours: 'h', pcs: 'kom', spent: 'Pokretanja do sada: {runs}. Mašinsko vreme {s} s.'
    }
  };
  api.STR = STR;

  let ui = null, job = null, st = null, pending = null, waiting = false, sawRun = false;
  function lang() { let l = (ui && ui.lang) || (window.TNC_I18N && TNC_I18N.lang) || 'sv'; return STR[l] ? l : 'en'; }
  function S(k, v) { let s = STR[lang()][k] || STR.en[k] || k; return v ? s.replace(/\{(\w+)\}/g, function (a, n) { return v[n] != null ? v[n] : a; }) : s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function md(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'); }
  function comma() { try { return !!(window.TNC_SETTINGS && TNC_SETTINGS.decimalComma()); } catch (e) { return false; } }
  function num(v, d) { if (v == null || !isFinite(v)) return '--'; let s = (+v).toFixed(d == null ? 2 : d); return comma() ? s.replace('.', ',') : s; }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '±') + num(Math.abs(v)); }
  function kr(v) { let s = Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); return s + ' kr'; }
  function $(id) { return document.getElementById(id); }
  /* the job's text; the open job's with its seed (the exam: each attempt's debriefs say what it planted) */
  function TX(j) { return JOBS.text(j, lang(), j === job ? seedOf() : undefined); }
  /* a job written in Swedish and English only shows its English text to others, and says so to a voice that reads it */
  function own(j) { return j.text && j.text[lang()] ? '' : ' lang="en"'; }
  function inOwn(el, j) { if (own(j)) el.lang = 'en'; else el.removeAttribute('lang'); }
  function seedOf() { return st && st.seed != null ? st.seed : undefined; }
  function newSeed(j) { return typeof j.vary === 'function' ? Math.floor(Math.random() * 1e9) : undefined; }

  /* ---------- storage: one entry per job id ---------- */
  function loadAll() { try { let o = JSON.parse(localStorage.getItem(LS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function save() { if (!job || !st) return; let o = loadAll(); o[job.id] = st; try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  function stateOf(j) {
    let s = loadAll()[j.id];
    if (!s || typeof s !== 'object' || !Array.isArray(s.runs)) return JOBS.fresh(j, newSeed(j));
    let f = JOBS.fresh(j, typeof j.vary === 'function' ? (isFinite(s.seed) ? +s.seed : newSeed(j)) : undefined);
    f.reached = Math.max(0, Math.min(j.units.length - 1, s.reached | 0)); f.unit = Math.max(0, Math.min(f.reached, s.unit | 0));
    f.done = !!s.done; f.runs = s.runs; f.text = typeof s.text === 'string' ? s.text : null; f.last = s.last || null;
    return f;
  }

  /* ---------- the page parts: style, dialog, bar, tab ---------- */
  let css = document.createElement('style');
  css.textContent = [
    '.jb-bar{margin:0 0 6px}.jb-bar .coach-bd{padding:6px 10px;font-size:14px}.jb-bar .coach-ft{flex-wrap:wrap}',
    '.jb-steps{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px;padding:0;list-style:none}',
    '.jb-steps button{font:inherit;font-size:13px;min-height:44px;padding:0 12px;background:transparent;color:var(--gc-ink);border:1px solid var(--gc-line-strong);border-radius:var(--gc-radius-btn)}',
    '.jb-steps button[aria-current="step"]{background:var(--gc-accent-fill);border-color:var(--gc-accent-fill);color:var(--gc-on-accent)}',
    '.jb-steps button:disabled{opacity:.45}',
    '.jb-card{border:1px solid var(--gc-line-strong);border-radius:var(--gc-radius-md);padding:12px 14px;margin:0 0 14px;background:var(--gc-elevated)}',
    '.jb-card h4{margin:0 0 2px;font-size:17px;font-weight:600;color:var(--gc-ink)}.jb-card .who{font-size:13px;color:var(--gc-ink-2);margin:0 0 8px}',
    '.jb-card p{margin:0 0 .6em;font-size:15px;line-height:1.55}.jb-card p:last-child{margin-bottom:0}',
    '.jb-k{font-size:12px;font-weight:600;color:var(--gc-accent);text-transform:uppercase;letter-spacing:.06em;margin:0 0 4px}',
    '.jb-res{border-left:4px solid var(--gc-line-strong);padding:2px 0 2px 12px;margin:0 0 14px}',
    '.jb-res.pass{border-left-color:var(--gc-success)}.jb-res.fail{border-left-color:var(--gc-danger)}',
    '.jb-res .v{font-family:var(--gc-font-mono);font-weight:600;font-size:15px;margin:0 0 6px}.jb-res.pass .v{color:var(--gc-success)}.jb-res.fail .v{color:var(--gc-danger)}',
    '.jb-res ul{margin:0 0 .6em;padding-left:1.2em}.jb-res li{margin:.25em 0;font-size:15px;line-height:1.5}.jb-res p{margin:0 0 .6em;font-size:15px;line-height:1.5}',
    '.jb-sheet td.o{color:var(--gc-success)}.jb-sheet td.x{color:var(--gc-danger);font-weight:600}.jb-sheet td.r,.jb-sheet th.r{text-align:right}',
    '.jb-sheet tr.sum td{border-top:1px solid var(--gc-line-strong);font-weight:600}',
    '.jb-sheet details{margin:0 0 14px;border:1px solid var(--gc-line);border-radius:var(--gc-radius-md);padding:0 12px}',
    '.jb-sheet summary{font-weight:600;font-size:15px;min-height:44px;display:flex;align-items:center;cursor:pointer}',
    '.jb-sheet dl{margin:0 0 10px;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px;line-height:1.5}',
    '.jb-sheet dt{color:var(--gc-ink-2)}.jb-sheet dd{margin:0}',
    '.jb-note{font-size:13px;color:var(--gc-ink-2);line-height:1.5;margin:0 0 10px}',
    '.jb-draw{display:block;width:100%;height:auto;margin:0 0 8px;color:var(--gc-ink)}',
    '.jb-foot{display:flex;gap:8px;flex-wrap:wrap;padding:8px 12px;border-top:1px solid var(--gc-line);background:var(--gc-elevated);border-radius:var(--gc-radius-0-0-xl-xl)}',
    '.jb-foot .cbtn,.jb-bar .cbtn{min-height:44px}.jb-foot .sp{flex:1}',
    '.lcard.learn[aria-disabled="true"]{opacity:.6}',
    '@media (max-width:520px){.jb-sheet dl{grid-template-columns:1fr}.jb-sheet dt{margin-top:4px}}'
  ].join('\n');
  document.head.appendChild(css);

  let modal = document.createElement('div');
  modal.className = 'modal'; modal.id = 'm-job'; modal.hidden = true;
  modal.innerHTML = '<div class="mcard jb-sheet" role="dialog" aria-modal="true" aria-labelledby="m-job-t">' +
    '<div class="mhead"><span class="mt" id="m-job-t"></span>' + TNC_PARTS.closeButton('jb-close') + '</div>' +
    '<div class="mbody" id="jb-body" tabindex="0"></div>' +
    '<div class="jb-foot"><button class="cbtn pri" id="jb-run" type="button"></button><button class="cbtn" id="jb-next" type="button"></button><span class="sp"></span>' +
    '<button class="cbtn" id="jb-restart" type="button"></button><button class="cbtn" id="jb-leave" type="button"></button></div></div>';
  document.body.appendChild(modal);

  let bar = document.createElement('div');
  bar.className = 'coach jb-bar'; bar.id = 'jobbar'; bar.hidden = true;
  bar.innerHTML = '<div class="coach-hd"><span class="k" id="jbb-k"></span><span class="t" id="jbb-t"></span><button id="jbb-x" type="button">&times;</button></div>' +
    '<div class="coach-bd" id="jbb-task" aria-live="polite"></div>' +
    '<div class="coach-ft"><span class="pg" id="jbb-pg"></span><button class="cbtn" id="jbb-sheet" type="button"></button><button class="cbtn pri" id="jbb-run" type="button"></button></div>';
  (function () { let tp = document.querySelector('.tp'); if (tp) { let sc = tp.querySelector('.scrub'); tp.insertBefore(bar, sc ? sc.nextSibling : tp.firstChild); } })();

  function q(name, text) { return TNC_PARTS.help(name, text); }      // an explanation behind a "?" (the texts are this file's own, in the interface language)
  let tabs = $('help-tabs'), tab = null;
  if (tabs) {
    tab = document.createElement('button');
    tab.type = 'button'; tab.setAttribute('role', 'tab'); tab.dataset.tab = 'jobs'; tab.id = 'help-tab-jobs'; tab.setAttribute('aria-selected', 'false'); tab.textContent = STR.sv.tab;
    tabs.insertBefore(tab, tabs.children[2] || null);
  }

  /* ---------- the Jobs tab: every registered job, a locked one marked with the plan it needs ---------- */
  if (!window.TNC_HELP_TABS) window.TNC_HELP_TABS = {};
  window.TNC_HELP_TABS.jobs = function (body) {
    let all = loadAll(), p = paid();
    let hq = $('help-q'); if (hq) hq.innerHTML = q(S('tab'), S('lead'));
    body.innerHTML = '<div class="lgrid">' + JOBS.list.map(function (j) {
      let t = TX(j), s = all[j.id], open_ = JOBS.allowed(j, p);
      let tag = s && s.done ? '✓ ' + esc(S('done')) : j.free ? esc(S('free')) : open_ ? (j.exam ? esc(S('exam')) : '') : esc(S('paidOnly'));
      return '<button type="button" class="lcard learn" data-job="' + esc(j.id) + '"' + (open_ ? '' : ' aria-disabled="true" title="' + esc(TT('tier.jobs')) + '"') + '><span class="n">' + esc(S('job')) + ' ' + j.n + '</span><span class="t"' + own(j) + '>' + esc(t.title) + '</span>' +
        '<span class="dn">' + tag + '</span><span class="b"' + own(j) + '>' + esc(t.blurb) + '</span></button>';
    }).join('') + '</div>';
    body.onclick = function (e) { let c = e.target.closest('[data-job]'); if (c) open(c.dataset.job); };
  };

  /* ---------- the drawing: the reference program's own tool path, with the drawing's dimensions ----------
     Position dimensions are drawn as lines from the blank's left or lower edge: X ones above the blank (or below, with
     draw: 'bottom'), Y ones on the right (or left, with draw: 'left'); draw: 'none' leaves one out. Depths and widths are in the
     table under it. */
  let drawCache = {};
  function drawing(j) {
    let key = j.id + lang() + (seedOf() == null ? '' : ':' + seedOf());
    if (drawCache[key]) return drawCache[key];
    let E = window.TNC_ENGINE, B = j.drawing.blank, ref = JOBS.program(j, 'reference', seedOf()), paths = '';
    try {
      let tools = E.TOOLS.filter(function (t) { return j.tools.indexOf(t.t) >= 0; });
      let r = E.run(ref, { tools: tools, machine: null, holder: { stack: function () { return 100; } } }), ex = E.SIM.expand(r), by = {};
      let o = r.stock || { x0: 0, y0: 0, z1: 0 };
      ex.segs.forEach(function (s) {
        if (s.kind !== 'feed' || !(Math.min(s.a.z, s.b.z) < o.z1 - 1e-6)) return;
        /* one path per cutter and depth: a deeper level drawn over a shallower one reads darker (a step, a second pass) */
        let k = s.toolR + '|' + Math.round(Math.min(s.a.z, s.b.z) * 2) / 2, plunge = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) < 1e-6;
        if (!by[k]) by[k] = [];
        /* a plunge (a drilled hole) is a dot the size of the tool */
        by[k].push('M' + (s.a.x - o.x0).toFixed(2) + ' ' + (B.y - s.a.y + o.y0).toFixed(2) + (plunge ? 'h0.01' : 'L' + (s.b.x - o.x0).toFixed(2) + ' ' + (B.y - s.b.y + o.y0).toFixed(2)));
      });
      Object.keys(by).sort(function (a, b) { return +b.split('|')[1] - +a.split('|')[1]; }).forEach(function (k) {
        paths += '<path d="' + by[k].join('') + '" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="' + (2 * +k.split('|')[0]) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      });
    } catch (e) { paths = ''; }
    let n = function (v) { return num(v, v % 1 ? (Math.abs(v * 10 % 1) > 1e-9 ? 2 : 1) : 0); }, A = 'var(--gc-accent)';
    let sides = { top: [], bottom: [], left: [], right: [] }, seen = {};
    JOBS.dims(j, seedOf()).forEach(function (d) {
      if (/^(depth|floor|dia)$/.test(d.what) || d.draw === 'none') return;
      let ax = d.what === 'wall' ? d.dir.charAt(1) : (d.what === 'cx' || d.what.charAt(0) === 'x') ? 'x' : 'y';
      let side = d.draw || (ax === 'x' ? 'top' : 'right'), k = side + d.nominal;
      if (seen[k]) return; seen[k] = 1;
      sides[side].push(d);
    });
    let dimX = function (x, y, label) { return '<path d="M0 ' + y + 'H' + x + 'M' + x + ' ' + (y - 2) + 'V' + (y + 2) + '" stroke="' + A + '" stroke-width=".4" fill="none"/><text x="' + (x + 1.5) + '" y="' + (y + 1.6) + '" font-size="4.6" fill="' + A + '">' + label + '</text>'; };
    let dimY = function (x, yv, label, left) { let y = B.y - yv; return '<path d="M' + x + ' ' + B.y + 'V' + y + 'M' + (x - 2) + ' ' + y + 'H' + (left ? 0 : x + 2) + (left ? '' : 'M' + B.x + ' ' + y + 'H' + x) + '" stroke="' + A + '" stroke-width=".4" fill="none"/><text x="' + (left ? x - 2 : x + 2) + '" y="' + (y + (B.y - y) / 2 + 1.6) + '" font-size="4.6" fill="' + A + '"' + (left ? ' text-anchor="end"' : '') + '>' + label + '</text>'; };
    let lines = '';
    sides.top.forEach(function (d, i) { lines += dimX(d.nominal, -3 - 5 * i, n(d.nominal)); });
    sides.bottom.forEach(function (d, i) { lines += dimX(d.nominal, B.y + 4 + 5 * i, n(d.nominal)); });
    sides.right.forEach(function (d, i) { lines += dimY(B.x + 6 + 5 * i, d.nominal, n(d.nominal)); });
    sides.left.forEach(function (d, i) { lines += dimY(-6 - 5 * i, d.nominal, n(d.nominal), true); });
    let top = 7 + 5 * sides.top.length, bot = B.y + 10 + 5 * sides.bottom.length, lft = -18 - 5 * sides.left.length, rgt = B.x + 18 + 5 * sides.right.length;
    let svg = '<svg class="jb-draw" viewBox="' + lft + ' ' + (-top) + ' ' + (rgt - lft) + ' ' + (bot + top + 6) + '" role="img"' + (TX(j).drawingAlt ? own(j) : '') + ' aria-label="' + esc(TX(j).drawingAlt || S('drawingAlt')) + '" font-family="var(--gc-font-mono)">' +
      '<rect x="0" y="0" width="' + B.x + '" height="' + B.y + '" fill="none" stroke="currentColor" stroke-width=".7"/>' + paths + lines +
      '<text x="0" y="' + (bot + 4) + '" font-size="4.2" fill="currentColor" fill-opacity=".8">' + B.x + ' × ' + B.y + ' × ' + B.z + '</text></svg>';
    drawCache[key] = svg;
    return svg;
  }
  /* every dimension of the drawing, as a table under the drawing */
  function dimsTable(j) {
    return '<div class="tblw"><table id="jb-dimlist"><thead><tr><th>' + esc(S('dim')) + '</th><th class="r">' + esc(S('nominal')) + '</th></tr></thead><tbody>' +
      JOBS.dims(j, seedOf()).map(function (d) { return '<tr><td>' + esc(dimName({ id: d.id, group: d.group, what: d.what, axis: d.what === 'dia' ? (d.axis === 'y' ? 'Y' : 'X') : d.dir ? d.dir.charAt(1).toUpperCase() : '' })) + '</td><td class="r">' + num(d.nominal, 2) + ' ±' + num(d.tol, 2) + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }

  /* ---------- the sheet ---------- */
  function groupName(g) { let t = TX(job), s = String((t.groups && t.groups[g]) || S('g_' + g)); return s.charAt(0).toUpperCase() + s.slice(1); }
  function dimName(r) {
    let t = TX(job), own = t.dims && t.dims[r.id];
    let what = own || (r.what === 'wall' ? S('w_wall') + ', ' + r.axis : S('w_' + (r.what || (r.kind === 'depth' ? 'depth' : 'x0'))));
    return r.id + ' · ' + groupName(r.group) + ', ' + what;
  }
  function faultLine(f) {
    let v = { block: f.block, msg: f.msg, axis: f.axis, rows: (f.rows || []).join(', '), row: f.row, group: f.group != null ? groupName(f.group) : '' };
    if (f.by != null) v.by = signed(f.by);
    if (f.x != null) { v.x = signed(f.x); v.y = signed(f.y); }
    if (f.measured != null || f.code === 'DEPTH') { v.measured = num(f.measured); v.nominal = num(f.nominal, 1); v.tol = num(f.tol, 1); }
    if (f.seconds != null) { v.s = Math.ceil(f.seconds); v.max = f.max; }
    if (f.vc != null) { v.vc = num(f.vc, 1); v.max = num(f.max, 0); }
    if (f.tool != null) v.tool = f.tool;
    /* a broken cutter, by the engine (chip load) or by the job's own limits (speed, coolant) */
    return S('f_' + f.code, v) + (/^(CHIP_LOAD|SPEED|COOLANT)$/.test(f.code) ? ' ' + TX(job).chipRule : '');
  }
  function resultHtml(res, u, ut) {
    if (!res || res.unit !== u.id) return '<div class="jb-res"><p class="jb-k">' + esc(S('result')) + '</p><p>' + esc(S('noRun')) + '</p></div>';
    let h = '<div class="jb-res ' + (res.pass ? 'pass' : 'fail') + '" id="jb-res"><p class="jb-k">' + esc(S('result')) + '</p><p class="v">' + esc(S(res.pass ? 'pass' : 'fail')) + '</p>';
    if (res.faults.length) h += '<ul>' + res.faults.map(function (f) { return '<li data-fault="' + esc(f.code) + '">' + esc(faultLine(f)) + '</li>'; }).join('') + '</ul>';
    else if (u.layer === 1) h += '<p>' + esc(S('engineClean')) + '</p>';
    if (res.seconds != null && !res.faults.some(function (f) { return f.code === 'TIME'; }))
      h += '<p>' + esc(res.maxCycle != null ? S('cycleMax', { s: Math.ceil(res.seconds), max: res.maxCycle }) : S('cycle', { s: Math.ceil(res.seconds) })) + '</p>';
    if (res.pass) {
      h += '<p' + own(job) + '>' + md(ut.debrief) + '</p>';
      if (u.layer === 2) h += '<p' + own(job) + '>' + esc(TX(job).whyFault) + '</p>';     // the unit where the job's own fault is found
      let L = u.lesson && window.TNC_LESSONS && TNC_LESSONS.breakit.filter(function (x) { return x.id === u.lesson; })[0];
      if (L) h += '<p class="jb-k">' + esc(S('lesson')) + ' «<span lang="en">' + esc(L.title) + '</span>»</p><p lang="en">' + md(L.why) + '</p><p lang="en"><strong>' + md(L.rule) + '</strong></p>' + (lang() === 'en' ? '' : '<p class="jb-note">' + esc(S('lessonLang')) + '</p>');
    }
    h += '</div>';
    if (res.rows.length) {
      h += '<div class="tblw"><table id="jb-dims"><thead><tr><th>' + esc(S('dim')) + '</th><th class="r">' + esc(S('nominal')) + '</th><th class="r">' + esc(S('measured')) + q(S('measured'), TX(job).measureNote) + '</th><th class="r">' + esc(S('dev')) + '</th><th>' + esc(S('verdict')) + '</th></tr></thead><tbody>' +
        res.rows.map(function (r) {
          return '<tr><td>' + esc(dimName(r)) + '</td><td class="r">' + num(r.nominal, 1) + ' ±' + num(r.tol, 1) + '</td><td class="r">' + (r.measured == null ? esc(S('notCut')) : num(r.measured)) + '</td><td class="r">' + (r.dev == null ? '--' : signed(r.dev)) + '</td><td class="' + (r.ok ? 'o' : 'x') + '">' + esc(S(r.ok ? 'ok' : 'out')) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    return h;
  }
  function billHtml(res) {
    let secs = res && res.seconds != null ? res.seconds : 0, b = JOBS.bill(job, st.runs, secs), t = TX(job);
    api.lastBill = b;
    let cnt = function (r) { return r.id === 'machine' ? num(r.hours) + ' ' + S('hours') : r.count + ' ' + S('pcs'); };
    return '<p class="jb-k">' + esc(S(st.done ? 'bill' : 'billSoFar')) + q(S('bill'), t.storyNumbers) + '</p><div class="tblw"><table id="jb-bill"><thead><tr><th>' + esc(S('bItem')) + '</th><th class="r">' + esc(S('bCount')) + '</th><th class="r">' + esc(S('bAmount')) + '</th><th class="r">' + esc(S('bBudget')) + '</th></tr></thead><tbody>' +
      b.rows.map(function (r) { let over = r.budget != null && r.amount > r.budget + 1e-9;
        return '<tr data-row="' + r.id + '"><td>' + esc(S('b_' + r.id)) + '</td><td class="r">' + cnt(r) + '</td><td class="r' + (over ? ' x' : '') + '">' + kr(r.amount) + '</td><td class="r">' + (r.budget == null ? '--' : kr(r.budget)) + '</td></tr>'; }).join('') +
      '<tr class="sum" data-row="total"><td>' + esc(S('bTotal')) + '</td><td></td><td class="r">' + kr(b.total) + '</td><td></td></tr>' +
      '<tr data-row="quote"><td>' + esc(S('bQuote')) + '</td><td class="r">' + job.order.qty + ' ' + S('pcs') + '</td><td class="r">' + kr(b.quote) + '</td><td></td></tr>' +
      '<tr class="sum" data-row="result"><td>' + esc(S(b.result >= 0 ? 'bResult' : 'bLoss')) + '</td><td></td><td class="r ' + (b.result >= 0 ? 'o' : 'x') + '">' + kr(Math.abs(b.result)) + '</td><td>' + esc(S(b.withinBudget ? 'inBudget' : 'overBudget')) + '</td></tr>' +
      '</tbody></table></div><p class="jb-note">' + esc(S('bRuns', { runs: b.runs, good: b.good, scrap: b.scrapped, batch: b.batch, s: Math.ceil(secs) })) + '</p>';
  }
  function renderSheet() {
    if (!job) return;
    let t = TX(job), u = job.units[st.unit], ut = t.units[u.id], res = st.last && st.last.unit === u.id ? st.last : null;
    let tl = own(job);
    $('m-job-t').innerHTML = esc(S('job') + ' ' + job.n) + ' · <span' + tl + '>' + esc(t.title) + '</span>';
    $('jb-close').textContent = S('close');
    let h = '<ol class="jb-steps" aria-label="' + esc(S('units')) + '">' + job.units.map(function (x, i) {
      let open_ = JOBS.canOpen(st, i), passed = i < st.reached || st.done;
      return '<li><button type="button" data-unit="' + i + '"' + (i === st.unit ? ' aria-current="step"' : '') + (open_ ? '' : ' disabled title="' + esc(S('locked')) + '"') + '>' + (passed ? '✓ ' : '') + (i + 1) + ' · <span' + tl + '>' + esc(t.units[x.id].title) + '</span></button></li>';
    }).join('') + '</ol>';
    if (!(job.text && job.text[lang()])) h += '<p class="jb-note">' + esc(S('jobLang')) + '</p>';
    /* the exam: each attempt is its own seed (a new one on "Start the job over"); the note says no certificate */
    if (job.exam || t.examNote) h += '<p class="jb-note" id="jb-exam"><strong>' + esc(S('oExam')) + (seedOf() != null ? ' · ' + esc(S('attempt', { seed: seedOf() })) : '') + '.</strong> <span' + tl + '>' + esc(t.examNote || '') + '</span></p>';
    h += '<div class="jb-card"><h4' + tl + '>' + esc(ut.title) + '</h4><p class="who"' + tl + '>' + esc(ut.speaker) + '</p>' + ut.text.map(function (p) { return '<p' + tl + '>' + md(p) + '</p>'; }).join('') +
      '<p class="jb-k" style="margin-top:10px">' + esc(S('task')) + '</p><p' + tl + '><strong>' + md(ut.task) + '</strong></p></div>';
    h += resultHtml(res, u, ut);
    if (u.layer === 5 && res) h += billHtml(res);
    else if (st.runs.length) h += '<p class="jb-note">' + esc(S('spent', { runs: st.runs.length, s: Math.ceil(st.runs.reduce(function (a, r) { return a + r.seconds; }, 0)) })) + '</p>';
    if (st.done && u.layer === 5) h += '<p><strong>' + esc(S('jobDone', { n: job.n })) + '</strong></p>';
    h += '<details' + (st.unit === 0 && !res ? ' open' : '') + '><summary>' + esc(S('order')) + '</summary><p class="jb-note"' + tl + '>' + esc(t.role) + '</p>' + drawing(job) + '<dl>' +
      [['oCustomer', t.customer], ['oMaterial', t.material], ['oDrawing', t.drawing], ['oTools', t.tools], ['oLimits', t.limits], ['oDue', t.due], ['oCosts', t.costs], ['oBudget', t.budget]].filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(S(r[0])) + (r[0] === 'oBudget' ? q(S('oBudget'), t.storyNumbers) : '') + '</dt><dd' + tl + '>' + esc(r[1]) + '</dd>'; }).join('') +
      '</dl><p class="jb-k">' + esc(S('oDims')) + '</p>' + dimsTable(job) + '</details>';
    let body = $('jb-body'); body.innerHTML = h; body.scrollTop = 0;
    $('jb-run').textContent = S('run'); $('jb-restart').textContent = S('restart'); $('jb-leave').textContent = S('leave');
    let nx = $('jb-next'); nx.textContent = S('next'); nx.hidden = !(res && res.pass && st.unit < job.units.length - 1);
    $('jb-run').classList.toggle('pri', nx.hidden); nx.classList.toggle('pri', !nx.hidden);
  }
  function renderBar() {
    if (!job) { bar.hidden = true; return; }
    let t = TX(job), u = job.units[st.unit], ut = t.units[u.id];
    bar.hidden = false;
    $('jbb-k').textContent = S('job') + ' ' + job.n + ' · ' + S('unit') + ' ' + (st.unit + 1) + '/' + job.units.length;
    $('jbb-t').textContent = ut.title; inOwn($('jbb-t'), job);
    $('jbb-x').setAttribute('aria-label', S('leave'));
    $('jbb-task').textContent = waiting ? S('running') : ut.task; if (waiting) $('jbb-task').removeAttribute('lang'); else inOwn($('jbb-task'), job);
    $('jbb-sheet').textContent = S('sheet');
    $('jbb-run').textContent = waiting ? S('skip') : S('run');
    /* free tier (P3 part 2): no skipping the run, it plays at real time; the button stays in view with the plain line */
    let noSkip = waiting && !paid();
    if (noSkip) { $('jbb-run').setAttribute('aria-disabled', 'true'); $('jbb-run').title = TT('tier.speed'); }
    else { $('jbb-run').removeAttribute('aria-disabled'); $('jbb-run').removeAttribute('title'); }
    if (tab) tab.textContent = S('tab');
  }
  function showSheet() { renderSheet(); if (ui) ui.modal('m-job'); }

  /* ---------- the job ---------- */
  function handover() { return JOBS.program(job, 'handover', seedOf()); }
  function ensureProgram() {
    let name = job.programName + '.H';
    if (ui.program.name !== name) ui.open(job.programName, st.text || handover(), { machine: job.machine });
  }
  function open(id) {
    let j = JOBS.byId(id); if (!j || !ui) return;
    if (!JOBS.allowed(j, paid())) { ui.say(TT('tier.jobs')); return; }   // free: jobs 1 and 2 (P3 part 2)
    if (JOBS.program(j, 'reference') == null) { ui.say(S('noShowcase')); return; }
    job = j; st = stateOf(j); api.state = st; waiting = false; pending = null;
    ui.modal(null);
    ui.open(job.programName, st.text || handover(), { machine: job.machine });
    if (window.TNC_MATERIALS && TNC_MATERIALS.select && TNC_MATERIALS.byId(job.material) && (!TNC_MATERIALS.current || TNC_MATERIALS.current.id !== job.material)) try { TNC_MATERIALS.select(job.material); } catch (e) {}
    save(); renderBar(); showSheet();
  }
  function leave() { waiting = false; pending = null; job = null; st = null; api.state = null; if (ui) ui.modal(null); renderBar(); }
  function goUnit(i) { if (!job || !JOBS.canOpen(st, i)) return; st.unit = i; save(); renderBar(); renderSheet(); }
  function paid() { return !window.TNC_TIER || TNC_TIER.paid(); }
  function TT(k) { return window.TNC_I18N ? TNC_I18N.t(k) : k; }
  /* the verdict on the program as it runs on the screen: block skip ON leaves the "/" blocks out of both */
  function verdict(text) { return JOBS.judge(job, st.unit, text, seedOf(), { blockSkip: !!(window.TNC_SETTINGS && TNC_SETTINGS.get('skip')) }); }
  function run() {
    if (!job || !ui) return;
    if (waiting && !paid()) { ui.say(TT('tier.speed')); return; }
    if (waiting) return finish();
    ensureProgram();
    let text = ui.program.text; st.text = text;
    pending = verdict(text);
    ui.modal(null);
    if (pending.errors.length) return finish();
    waiting = true; sawRun = false; renderBar();
    ui.exec('play');
  }
  function finish() {
    if (!job || !pending) return;
    waiting = false; ui.exec('stop');
    JOBS.record(job, st, st.unit, pending);
    st.last = { unit: pending.unit, pass: pending.pass, faults: pending.faults, rows: pending.rows, seconds: pending.seconds, maxCycle: pending.maxCycle };
    pending = null; save(); renderBar(); showSheet();
  }
  /* starting over: a job with a seeded variant (the exam job) gets a new seed, so a new part */
  function restart() { if (!job) return; st = JOBS.fresh(job, newSeed(job)); api.state = st; save(); ui.open(job.programName, handover(), { machine: job.machine }); renderBar(); showSheet(); }

  $('jb-body').addEventListener('click', function (e) { let b = e.target.closest('[data-unit]'); if (b && !b.disabled) goUnit(+b.dataset.unit); });
  $('jb-run').onclick = run; $('jbb-run').onclick = run;
  $('jb-next').onclick = function () { goUnit(st.unit + 1); };
  $('jb-restart').onclick = restart;
  $('jb-leave').onclick = leave; $('jbb-x').onclick = leave;
  $('jbb-sheet').onclick = showSheet;

  if (!window.TNC_UI_PLUGINS) window.TNC_UI_PLUGINS = [];
  window.TNC_UI_PLUGINS.push(function (u) {
    ui = u;
    if (window.TNC_TIER && TNC_TIER.on) TNC_TIER.on(function () { if (job) renderBar(); });
    ui.on('tick', function () {
      if (!waiting) return;
      let rs = ui.runState();
      if (rs.running) { sawRun = true; return; }
      if (rs.done || (sawRun && rs.errors > 0)) finish();
    });
    let relabel = function () { if (tab) tab.textContent = S('tab'); if (job) { renderBar(); if (!modal.hidden) renderSheet(); } };
    ui.on('ready', relabel);
    try { if (window.TNC_SETTINGS && TNC_SETTINGS.on) TNC_SETTINGS.on((keys) => { if (waiting && keys.includes('skip')) pending = verdict(st.text); setTimeout(relabel, 0); }); } catch {}
    ui.on('program', function (ev) { if (job && ev && ev.name !== job.programName + '.H' && !waiting) { /* another program was opened: the job waits in its bar */ renderBar(); } });
  });

  api.open = open; api.leave = leave; api.run = run; api.finish = finish; api.goUnit = goUnit; api.restart = restart;
  api.current = function () { return job ? { job: job.id, state: st, waiting: waiting } : null; };
  return api;
})();
