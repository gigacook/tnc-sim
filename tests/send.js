// The texts of "send in a program / a machine" (sim/send.js): what is left out, what fits an address, and that the fields it
// fills in are the ones the GitHub forms have.   node tests/send.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const S = require('../sim/send.js'); let bad = 0, n = 0;
const ok = (c, what, d) => { n++; if (!c) bad++; console.log((c ? '  ok    ' : '  FAIL  ') + what + (c || !d ? '' : '  (' + d + ')')); };
const P = ['BEGIN PGM SECRETPART MM', '; CUSTOMER ACME', '* - ROUGH ACME', '1 TOOL CALL 5 Z S2000 ; ACME CUTTER', '2 CYCL DEF 200 DRILLING', '   Q200=2 ;SET-UP CLEARANCE', '   Q201=-22 ;Acme depth', '3 L X+10 Y-5 R0 FMAX M3', 'END PGM SECRETPART MM'].join('\r\n');
const c = S.clean(P);
ok(!/acme|secret/i.test(c), 'names in comments, structure lines and the program name are left out', c);
ok(/Q200=2 ;SET-UP CLEARANCE/.test(c) && /3 L X\+10 Y-5 R0 FMAX M3/.test(c) && /TOOL CALL 5 Z S2000/.test(c), 'every block and the control\'s own parameter names stay');
const o = { text: P, control: 'TNC 430', tools: [{ t: 5, name: 'D8', l: 100, r: 4 }, { t: 6, name: 'D9', l: 90, r: 4.5 }] };
const r = S.program(o), q = new URL(r.url).searchParams;
ok(q.get('program') === c && r.file === null, 'a short program goes into the form'); ok(/T5/.test(q.get('tools')) && !/T6/.test(q.get('tools')), 'only the tools it calls');
ok(/ACME/.test(new URL(S.program({ ...o, keep: true }).url).searchParams.get('program')), 'comments stay when the operator says so');
const long = S.program({ ...o, text: 'BEGIN PGM A MM\n' + 'L X+1 Y+1 R0 FMAX\n'.repeat(5000) + 'END PGM A MM' });
ok(long.url.length <= S.MAX && long.file.split('\n').length === 5002, 'a long one is a file, whole, and the address stays short', long.url.length);
const cfg = require('../sim/machines.js')['430'], m = S.machine({ control: 'TNC 430', cfg, tools: o.tools }), mq = new URL(m.url).searchParams;
ok(/X 2 to 1250.2, 9000/.test(mq.get('axes')) && m.url.length < S.MAX, 'the machine form starts from the profile that is chosen', mq.get('axes'));
ok(S.machine({ control: 'TNC 426', cfg: null, tools: [] }).url.indexOf('axes=') < 0, 'nothing is invented for a profile without figures');
for (const [u, f] of [[r.url, 'program.yml'], [m.url, 'machine.yml']]) { const yml = fs.readFileSync(path.join(root, '.github/ISSUE_TEMPLATE', f), 'utf8');
  for (const k of new URL(u).searchParams.keys()) if (k !== 'template') ok(new RegExp('id: ' + k + '\\b').test(yml), f + ' has the field ' + k);
  ok(/id: consent[\s\S]*required: true/.test(yml) && /This page is public/.test(yml), f + ' asks for permission and says it is public'); }
console.log(bad ? `${bad} of ${n} FAILED` : `ALL ${n} SEND-IN CHECKS PASS`); process.exit(bad ? 1 : 0);
