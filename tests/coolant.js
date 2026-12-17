/* Coolant right and wrong (sim/coolant-rules.js, P3 part 6c): every kind x material x rough/finish gives the expected
   zone and its reason row, every row that is not UNKNOWN names its source, and the answer folds into the engine's zones.
   node tests/coolant.js  (the fold checks need sim/engine/tnc_core.wasm) */
const R = require('../sim/coolant-rules.js');
let pass = 0, fail = 0;
function ok(c, name, d) { if (c) { pass++; } else { fail++; console.log('  FAIL  ' + name + (d ? '  (' + d + ')' : '')); } }

/* the expected table, written out by hand from Sandvik's rule (not computed from the rules file).
   kinds in order flood, through, mist, air, dry; each cell "zone:row". HRSA at high speed (not low). */
const K = ['flood', 'through', 'mist', 'air', 'dry'];
const RW = 'never:rough-wet', RD = 'fine:rough-dry', RA = 'fine:rough-airy', FF = 'unknown:finish-fluid', FD = 'fine:finish-dry';
const EXPECT = {
  steel:       { rough: [RW, RW, RA, RA, RD], finish: [FF, FF, FD, FD, FD] },
  ground:      { rough: [RW, RW, RA, RA, RD], finish: [FF, FF, FD, FD, FD] },
  brass:       { rough: [RW, RW, RA, RA, RD], finish: [FF, FF, FD, FD, FD] },
  stainless:   { rough: [RW, RW, RA, RA, RD], finish: ['fine:finish-wet', 'fine:finish-wet', 'unknown:finish-airy', 'unknown:finish-airy', 'never:finish-smear'] },
  aluminium:   { rough: [RW, RW, RA, RA, RD], finish: ['fine:finish-wet', 'fine:finish-wet', 'unknown:finish-airy', 'unknown:finish-airy', 'never:finish-smear'] },
  aerospace:   { rough: [RW, RW, RA, RA, RD], finish: ['fine:finish-wet', 'fine:finish-wet', 'unknown:finish-airy', 'unknown:finish-airy', 'never:finish-smear'] },
  'cast-iron': { rough: ['fine:iron-wet', 'fine:iron-wet', 'unknown:iron-airy', 'unknown:iron-airy', 'never:iron-dry'], finish: ['fine:iron-wet', 'fine:iron-wet', 'unknown:iron-airy', 'unknown:iron-airy', 'never:iron-dry'] },
  cast:        { rough: ['fine:iron-wet', 'fine:iron-wet', 'unknown:iron-airy', 'unknown:iron-airy', 'never:iron-dry'], finish: ['fine:iron-wet', 'fine:iron-wet', 'unknown:iron-airy', 'unknown:iron-airy', 'never:iron-dry'] },
  titanium:    { rough: [RW, RW, RA, RA, RD], finish: [FF, FF, FD, 'never:ti-fines', 'never:ti-fines'] },
  turbine:     { rough: [RW, RW, RA, RA, RD], finish: [FF, FF, FD, FD, FD] }
};
const HIGH = { titanium: 120, turbine: 80 };
let cells = 0;
for (const mat of Object.keys(EXPECT)) for (const op of ['rough', 'finish']) K.forEach((kind, i) => {
  const v = R.verdict({ material: mat, kind, op, vc: HIGH[mat] || 200 }), got = v.zone + ':' + v.id; cells++;
  ok(got === EXPECT[mat][op][i], `${mat} ${op} ${kind}`, `got ${got}, want ${EXPECT[mat][op][i]}`);
  ok(v.zone === 'unknown' ? !!v.need : !!(v.src && /^https:\/\//.test(v.src.url) && v.quote), `${mat} ${op} ${kind}: a source with its quote, or what would settle it`, JSON.stringify(v));
  ok(v.text && R.say(v, 'en').startsWith(R.kindName(kind, 'en') + ': '), `${mat} ${op} ${kind}: the plain line`);
});
console.log(`  ok    ${cells} cells: 5 kinds x ${Object.keys(EXPECT).length} materials x rough/finish give the expected zone and reason`);

/* the exceptions that hang on more than kind, material and rough/finish */
const low = (mat, kind, op) => R.verdict({ material: mat, kind, op, vc: mat === 'titanium' ? 30 : 15 });
for (const mat of ['titanium', 'turbine']) for (const op of ['rough', 'finish']) {
  const z = K.map((k) => { const v = low(mat, k, op); return v.zone + ':' + v.id; });
  ok(JSON.stringify(z) === JSON.stringify(['fine:hrsa-low-wet', 'fine:hrsa-low-wet', 'unknown:hrsa-low-airy', 'unknown:hrsa-low-airy', 'never:hrsa-low-dry']), `${mat} ${op} at low speed: wet fine, dry never fine, mist/air unknown`, JSON.stringify(z));
  ok(low(mat, 'flood', op).placeholders.includes('hrsa') && /placeholder/.test(R.say(low(mat, 'flood', op), 'en')), `${mat} ${op} low speed: the line says the speed limit is a placeholder`);
}
ok(R.verdict({ material: 'titanium', kind: 'flood', op: 'rough', vc: 60 }).id === 'hrsa-band' && R.verdict({ material: 'titanium', kind: 'flood', op: 'rough', vc: 60 }).zone === 'unknown', 'titanium between low and high speed: unknown, no number in the source');
ok(R.verdict({ material: 'turbine', kind: 'dry', op: 'rough' }).id === 'hrsa-speed', 'Inconel without a speed: unknown');
ok(R.verdict({ material: 'steel', kind: 'flood', op: 'finish', thin: true }).id === 'thin-wet' && R.verdict({ material: 'steel', kind: 'dry', op: 'rough', thin: true }).zone === 'never', 'thin walls: wet fine, dry never fine (distortion)');
ok(R.verdict({ material: 'steel', kind: 'mist', op: 'rough', thin: true }).zone === 'unknown', 'thin walls with mist: unknown');
ok(R.verdict({ material: 'steel', kind: 'dry', op: 'rough', switching: true }).id === 'switch' && R.verdict({ material: 'aluminium', kind: 'flood', op: 'rough', switching: true }).zone === 'never', 'coolant on and off in hot rough milling: never fine, the edge cracks');
ok(R.verdict({ material: 'steel', kind: 'dry', op: 'finish', switching: true }).id === 'finish-dry', 'switching in a finishing cut is not the rough-milling crack rule');
ok(R.verdict({ material: 'unobtainium', kind: 'flood', op: 'rough' }).id === 'material' && R.verdict({ material: 'steel', kind: 'flood' }).id === 'op', 'no row: unknown material, or rough/finish not known');
ok(R.op({ d: 10, ae: 10, ap: 3 }) === 'rough' && R.op({ d: 10, ae: 10, ap: 0.3 }) === 'finish' && R.op({ d: 10, ae: 0.8, ap: 10 }) === 'finish' && R.op(null) === null, 'rough or finish from the measured cut (placeholder rule)');
ok(R.verdict({ material: 'steel', kind: 'dry', op: 'rough', opAuto: true }).placeholders.includes('finish'), 'an automatic rough/finish call is marked as a placeholder');
ok(/Grovfräsning med skärvätska/.test(R.say(R.verdict({ material: 'steel', kind: 'flood', op: 'rough' }), 'sv')), 'Swedish line');
ok(R.ROWS.every((r) => r.zone === 'unknown' ? !!r.need : (r.src && R.SRC[r.src] && r.quote)), 'every FINE or NEVER FINE row carries a source and its quote');

/* the fold into the engine's zone answer */
let E = null; try { E = require('../sim/engine.js'); } catch (e) {}
if (E && E.FORCE) {
  const q = { material: 'stainless', tool: 'ENDMILL_12', d: 12, n: 120 * 1000 / (Math.PI * 12), fz: 0.08, ae: 12, ap: 5, engage: 'side',
    limits: { power: 50, torque: 500, force: 20000 }, window: { vc: [60, 400], fz: [0.04, 0.15] } };
  const r = E.FORCE.zone(q);
  ok(r.zone === 'fine', 'engine: stainless slot inside the window is fine', r.zone);
  const wet = R.fold(r, R.verdict({ material: 'stainless', kind: 'flood', op: 'rough', vc: r.vc }));
  ok(wet.zone === 'never' && wet.coolant.id === 'rough-wet' && wet.checks.some((c) => c.what === 'coolant' && c.state === 'over') && r.zone === 'fine', 'flood in a rough cut turns a fine zone never fine; the engine answer is not changed', wet.zone);
  ok(R.fold(r, R.verdict({ material: 'stainless', kind: 'dry', op: 'rough' })).zone === 'fine', 'dry rough stays fine');
  ok(R.fold(r, R.verdict({ material: 'stainless', kind: 'mist', op: 'finish' })).zone === 'unknown', 'an uncovered combination turns fine into unknown (no data here)');
  const rub = E.FORCE.zone(Object.assign({}, q, { fz: 0.02 }));
  ok(rub.zone === 'never' && R.fold(rub, R.verdict({ material: 'stainless', kind: 'dry', op: 'rough' })).zone === 'never', 'an engine never fine stays never fine');
} else console.log('  skip  fold checks (no engine)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
