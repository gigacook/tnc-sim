/* Chips and sparks from the force model (sim/chips.js, P3 part 5): the engine's zone answer picks the shape, the heat
   and the sparks. node tests/chips.js  (needs sim/engine/tnc_core.wasm) */
const E = require('../sim/engine.js'), C = require('../sim/chips.js');
let pass = 0, fail = 0;
function ok(c, name, d) { if (c) { pass++; console.log('  ok    ' + name); } else { fail++; console.log('  FAIL  ' + name + (d ? '  (' + d + ')' : '')); } }

/* one slot cut with ENDMILL_12 (3 teeth), full width, 5 deep; the tool maker's window and limits typed in */
function cut(material, n, fz, o = {}) {
  const q = { material, tool: 'ENDMILL_12', d: 12, n, fz, ae: o.ae || 12, ap: o.ap || 5, engage: 'side',
    limits: { power: 50, torque: 500, force: 20000 }, window: { vc: o.vc || [60, 400], fz: o.fz || [0.04, 0.15] } };
  const r = E.FORCE.zone(q);
  const m = { d: 12, ae: q.ae, ap: q.ap, vf: fz * 3 * n, n };
  return { r, c: C.model({ material, r, m, coolant: !!o.coolant }) };
}
const rpm = (vc) => vc * 1000 / (Math.PI * 12);

let x = cut('steel', rpm(180), 0.12);
ok(x.r.zone !== 'never' && x.c.shape === 'c' && x.c.known, 'steel at a good feed and speed (unknown: its two sources disagree): C chips', JSON.stringify([x.r.zone, x.c.shape]));
ok(x.c.heat > 0.6 && x.c.spark === 'steel' && x.c.sparks > 0, 'dry steel at high speed: hot colours and sparks, counted from the power', JSON.stringify([x.c.heat, x.c.sparks, x.c.power]));
const hot = x.c.sparks;
ok(cut('steel', rpm(180), 0.12, { coolant: true }).c.sparks === 0, 'coolant on: no sparks');
x = cut('steel', rpm(180), 0.12, { ap: 10 });
ok(x.c.sparks > hot, 'more cutting power, more sparks', `${x.c.sparks} > ${hot}`);
x = cut('steel', rpm(30), 0.12);
ok(x.r.zone === 'never' && x.c.shape === 'smear' && x.c.why === 'bue', 'steel under the speed window: smear (built-up edge)', JSON.stringify([x.r.zone, x.c.shape]));
x = cut('stainless', rpm(120), 0.02);
ok(x.c.shape === 'ribbon' && x.c.why === 'rub', 'stainless under the feed window: long ribbons', x.c.shape);
x = cut('stainless', rpm(120), 0.08);
ok(x.c.shape === 'coil' && x.c.sparks === 0, 'stainless at the right feed: tight coils, no sparks', JSON.stringify([x.c.shape, x.c.sparks]));
x = cut('aluminium', rpm(400), 0.1);
ok(x.c.shape === 'coil' && x.c.sparks === 0 && x.c.heat != null, 'aluminium full width at the right feed: coils, never sparks', x.c.shape);
x = cut('aluminium', rpm(400), 0.05, { ae: 2 });
ok(x.c.shape === 'curl', 'aluminium light cut: flat curls', x.c.shape);
x = cut('aluminium', rpm(400), 0.01);
ok(x.c.shape === 'ribbon', 'aluminium under the feed window: ribbons', x.c.shape);
x = cut('cast-iron', rpm(150), 0.1);
ok(x.c.shape === 'crumb' && x.c.haze >= 30 && x.c.spark === 'iron', 'cast iron: grains, a dust haze you can see (30/s or more), orange sparks', JSON.stringify(x.c));
const hz = x.c.haze;
x = cut('cast-iron', rpm(150), 0.01);
ok(x.c.shape === 'crumb' && x.c.why === 'dust' && x.c.haze > hz, 'cast iron rubbing: finer dust, more haze', JSON.stringify([x.c.why, x.c.haze, hz]));
x = cut('brass', rpm(200), 0.1);
ok(x.c.shape === 'crumb' && x.c.sparks === 0, 'brass: grains, no sparks', JSON.stringify([x.c.shape, x.c.sparks]));
x = cut('titanium', rpm(60), 0.08);
ok(x.c.shape === 'saw' && x.c.spark === 'ti', 'titanium: sawtooth segments, white sparks', JSON.stringify([x.c.shape, x.c.spark]));
x = cut('turbine', rpm(40), 0.06);
ok(x.c.shape === 'saw' && x.c.sparks === 0, 'Inconel: sawtooth, no sparks', JSON.stringify([x.c.shape, x.c.sparks]));
/* no force answer: a ball mill gives no forces, so no heat and no sparks, and the line says so */
const rb = E.FORCE.zone({ material: 'titanium', tool: 'BALL_6', d: 6, n: 3000, fz: 0.05, ae: 3, ap: 1 });
const cb = C.model({ material: 'titanium', r: rb, m: { d: 6, ae: 3, ap: 1, vf: 450 } });
ok(!cb.known && cb.heat == null && cb.sparks === 0 && cb.shape === 'saw', 'a ball mill: material shape only, no heat, no sparks', JSON.stringify(cb));
ok(/No force answer here/.test(C.say(cb, 'en')) && /Inget kraftsvar/.test(C.say(cb, 'sv')), 'the line names the missing force answer (en, sv)');
ok(/C chips, (straw|brown|blue)/.test(C.say(cut('steel', rpm(180), 0.12).c, 'en')), 'the C chip line names its heat colour');
ok(/Sparks from [\d,]+ kW/.test(C.say(cut('steel', rpm(180), 0.12).c, 'sv', true).replace('Gnistor från', 'Sparks from')), 'Swedish spark line with a decimal comma');
/* the coolant kind on the Cutting forces card (sim/coolant-rules.js): only liquid quenches sparks; M8 with air or dry keeps them */
const CR = require('../sim/coolant-rules.js'), steelHot = (kind, on = true) => cut('steel', rpm(180), 0.12, { coolant: C.quench(on, kind, CR) }).c.sparks;
ok(steelHot('flood') === 0 && steelHot('through') === 0, 'M8 with flood or through the tool: no sparks', JSON.stringify([steelHot('flood'), steelHot('through')]));
ok(steelHot('dry') > 0 && steelHot('air') > 0 && steelHot('mist') > 0, 'M8 with the card on dry, air or oil mist: sparks stay (no liquid at the cut)', JSON.stringify([steelHot('dry'), steelHot('air'), steelHot('mist')]));
ok(steelHot('flood', false) > 0 && C.quench(true, null, null) === true && C.quench(true, 'dry', null) === true, 'coolant off: sparks whatever the card says; without the coolant module M8 means flood');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
