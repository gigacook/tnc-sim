/* The calculators (web/src/kit-tnc/calc.ts): each answer worked by hand below, and the chip and force ones against the
 * simulator's own engine (server/crates/tnc-core/src/force.rs, through sim/engine.js) on the same inputs.
 *   node --test tests/calc.test.mjs        (Node 22.6+ reads the .ts file directly) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CALCS, feedFromFz, fmt, fzFromFeed, kienzle, meanChip, parseNum, rpmFromVc, vcFromRpm } from '../web/src/kit-tnc/calc.ts';

const require = createRequire(import.meta.url);
const E = require('../sim/engine.js');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);

test('cutting speed and spindle speed: n = vc x 1000 / (pi x D)', () => {
  // by hand: 100 x 1000 / (pi x 10) = 100000 / 31.4159265 = 3183.0989
  near(rpmFromVc(100, 10), 3183.0988618, 1e-6);
  // by hand: pi x 10 x 3000 / 1000 = 94.2477796
  near(vcFromRpm(3000, 10), 94.2477796, 1e-6);
  near(vcFromRpm(rpmFromVc(180, 16), 16), 180, 1e-9); // the two are each other's inverse
  near(CALCS.rpm.run({ vc: 100, d: 10 }).n, 3183.0988618, 1e-6);
  assert.equal(CALCS.rpm.run({ vc: 100, d: 0 }), null);
});

test('feed: vf = fz x z x n and back', () => {
  near(feedFromFz(0.05, 3, 3000), 450, 1e-9); // 0.05 x 3 x 3000
  near(fzFromFeed(450, 3, 3000), 0.05, 1e-12); // 450 / 9000
  near(CALCS.feed.run({ fz: 0.05, z: 3, n: 3000 }).vf, 450, 1e-9);
  assert.equal(CALCS.fz.run({ vf: 450, z: 0, n: 3000 }), null);
});

test('mean chip thickness: the Machinery Handbook check, and two worked cuts', () => {
  // ae/D = 1, one side: AE = arccos(1 - 2) = 180 deg; hm = 0.17 x 1 x (360/pi) / 180 = 0.17 x 2 / pi = 0.108225
  near(meanChip(0.17, 10, 10, 90, 'side'), 0.17 * 2 / Math.PI, 1e-12);
  near(meanChip(0.17, 10, 10, 90, 'side'), 0.108, 5e-4); // "hm = 0.108 mm for fz0 = 0.17 mm when ar/D = 1"
  // ae/D = 0.5, one side: AE = arccos(0) = 90 deg; hm = 0.1 x 0.5 x (360/pi) / 90 = 0.1 x 2/pi x 0.5 x 2 = 0.0636620
  near(meanChip(0.1, 6, 12, 90, 'side'), 0.0636619772, 1e-9);
  // the same cut with a 45 degree entering angle: x sin 45 = 0.0450158
  near(meanChip(0.1, 6, 12, 45, 'side'), 0.0636619772 * Math.SQRT1_2, 1e-9);
  // centred (face milling), ae/D = 0.5: AE = arccos(1 - 2 x 0.25) = arccos(0.5) = 60 deg; hm = 0.1 x 0.5 x (360/pi) / 60 = 0.0954930
  near(meanChip(0.1, 25, 50, 90, 'centred'), 0.0954929659, 1e-9);
  assert.equal(meanChip(0.1, 13, 12, 90, 'side'), null); // wider than the cutter: no answer
  assert.equal(meanChip(0.1, 6, 12, 120, 'side'), null); // entering angle over 90
});

test('Kienzle: aluminium, hm 0.1, ap 5, ae 10, vf 600, n 3000, worked by hand', () => {
  const row = { kc11: 800, mc: 0.25, lo: 350, hi: 700 };
  const k = kienzle(row, { hm: 0.1, ap: 5, ae: 10, vf: 600, n: 3000, rake: 0 });
  // kc = 800 x 0.1^-0.25 = 800 x 1.7782794 = 1422.6235 N/mm2
  near(k.kc, 1422.6235, 1e-3);
  // F = kc x ap x hm = 1422.6235 x 5 x 0.1 = 711.3118 N
  near(k.force, 711.3118, 1e-3);
  // P = ae x ap x vf x kc / 60e6 = 10 x 5 x 600 x 1422.6235 / 60e6 = 0.711312 kW
  near(k.power, 0.711312, 1e-6);
  // M = P x 30e3 / (pi x n) = 0.711312 x 30000 / 9424.778 = 2.264176 Nm
  near(k.torque, 2.264176, 1e-6);
  // the sources disagree (800 against 350 to 700): a band from kc1.1 350 to 800, every output scaled by 350/800 at the low end
  assert.equal(k.band.kc11Lo, 350);
  assert.equal(k.band.kc11Hi, 800);
  near(k.band.power[0], 0.711312 * 350 / 800, 1e-6);
  near(k.band.power[1], 0.711312, 1e-6);
  // a rake angle of 10 degrees: x (1 - 0.1)
  near(kienzle(row, { hm: 0.1, ap: 5, ae: 10, vf: 600, n: 3000, rake: 10 }).kc, 1422.6235 * 0.9, 1e-3);
  // mild steel inside Sandvik's range 1400..3100? 1350 is below it: also a band
  assert.ok(kienzle({ kc11: 1350, mc: 0.21, lo: 1400, hi: 3100 }, { hm: 0.1, ap: 1, ae: 1, vf: 1, n: 1, rake: 0 }).band);
  // stainless 2150 lies inside 1800..2850: no band
  assert.equal(kienzle({ kc11: 2150, mc: 0.2, lo: 1800, hi: 2850 }, { hm: 0.1, ap: 1, ae: 1, vf: 1, n: 1, rake: 0 }).band, null);
  // no mc in the table row: unknown, never a guess
  assert.equal(kienzle({ kc11: 4600, mc: null, lo: 2550, hi: 4870 }, { hm: 0.1, ap: 5, ae: 10, vf: 600, n: 3000, rake: 0 }), null);
  assert.equal(kienzle(row, { hm: 0, ap: 5, ae: 10, vf: 600, n: 3000, rake: 0 }), null);
});

test('the force and chip formulas give the engine\'s answers, every table row, several cuts', () => {
  const rows = E.FORCE.table().rows;
  assert.equal(rows.length, 9);
  let n = 0;
  for (const r of rows) for (const c of [{ hm: 0.05, ap: 2, ae: 6, vf: 300, n: 2000, rake: 0 }, { hm: 0.1, ap: 5, ae: 10, vf: 600, n: 3000, rake: 6 }, { hm: 0.2, ap: 12, ae: 25, vf: 1500, n: 800, rake: 0 }]) {
    const eng = E.FORCE.forces({ material: r.id, ...c });
    const mine = kienzle({ kc11: r.kc11, mc: r.mc, lo: r.check?.lo ?? null, hi: r.check?.hi ?? null }, c);
    if (!eng.known) { assert.equal(mine, null, `${r.id}: the engine says unknown, so must the calculator`); n++; continue; }
    near(mine.kc, eng.kc, 1e-9); near(mine.force, eng.force, 1e-9); near(mine.power, eng.power, 1e-12); near(mine.torque, eng.torque, 1e-12);
    assert.equal(!!mine.band, !!eng.band, `${r.id}: a band where the engine has one`);
    if (eng.band) { near(mine.band.kc11Lo, eng.band.kc11Lo, 0); near(mine.band.kc11Hi, eng.band.kc11Hi, 0); near(mine.band.power[0], eng.band.power[0], 1e-12); near(mine.band.torque[1], eng.band.torque[1], 1e-12); }
    n++;
  }
  assert.equal(n, 27);
  // mean chip thickness against the engine's zone check: an end mill on one side, a face mill centred
  for (const [tool, d, engage, kr, ae, fz] of [['ENDMILL_12', 12, 'side', 90, 6, 0.1], ['ENDMILL_12', 12, 'side', 90, 12, 0.08], ['FACEMILL_50', 50, 'centred', 45, 25, 0.12], ['FACEMILL_50', 50, 'centred', 45, 40, 0.1]]) {
    const z = E.FORCE.zone({ material: 'aluminium', tool, d, fz, n: 3000, ae, ap: 3, rake: 0, engage, limits: { power: 7.5, torque: 50, force: 5000 }, window: { vc: [100, 300], fz: [0.05, 0.15] } });
    near(meanChip(fz, ae, d, kr, engage), z.hm, 1e-12);
  }
});

test('numbers in and out: a comma or a point in, the language\'s decimal sign out', () => {
  assert.equal(parseNum('0,05'), 0.05);
  assert.equal(parseNum(' 3183.1 '), 3183.1);
  assert.ok(Number.isNaN(parseNum('1,2,3')));
  assert.ok(Number.isNaN(parseNum('abc')));
  assert.equal(fmt(3183.0988, 1, 'sv'), '3183,1');
  assert.equal(fmt(3183.0988, 1, 'en'), '3183.1');
});
