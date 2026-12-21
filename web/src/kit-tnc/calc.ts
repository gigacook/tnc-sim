// calc.ts - the formulas of the calculator pages (P1 5b: cutting speed, feed, power). Pure numbers in, numbers out, no DOM.
// The chip and force formulas are the simulator's own (server/crates/tnc-core/src/force.rs): tests/calc.test.mjs runs
// both on the same inputs and demands the same answers. The page builder renders the worked example from these functions
// at build time; calc-entry.ts (docs/kit/calc.js) calls the same ones when a visitor changes a number.

export type Engage = 'side' | 'centred';

/** Spindle speed n (rpm) for a cutting speed vc (m/min) on a cutter or workpiece of diameter d (mm): n = vc x 1000 / (pi x d). */
export const rpmFromVc = (vc: number, d: number): number => (vc * 1000) / (Math.PI * d);
/** Cutting speed vc (m/min) at spindle speed n (rpm) and diameter d (mm): vc = pi x d x n / 1000. */
export const vcFromRpm = (n: number, d: number): number => (Math.PI * d * n) / 1000;
/** Table feed vf (mm/min) from feed per tooth fz (mm), teeth z and spindle speed n (rpm): vf = fz x z x n. */
export const feedFromFz = (fz: number, z: number, n: number): number => fz * z * n;
/** Feed per tooth fz (mm) from table feed vf (mm/min), teeth z and spindle speed n (rpm): fz = vf / (z x n). */
export const fzFromFeed = (vf: number, z: number, n: number): number => vf / (z * n);

const pos = (x: number): boolean => Number.isFinite(x) && x > 0;

/** Mean chip thickness hm (mm) from the programmed cut, as force.rs mean_chip (Machinery's Handbook, equivalent chip
 *  thickness; Sandvik Coromant for the entering angle kr): hm = fz x (ae/D) x (360/pi) / AE x sin kr, with the
 *  engagement angle AE = arccos(1 - 2 x ae/D) (end milling, one side) or arccos(1 - 2 x (ae/D)^2) (face milling, centred).
 *  null where the formula does not hold: 0 < ae <= D, fz > 0, 0 < kr <= 90. */
export function meanChip(fz: number, ae: number, d: number, krDeg: number, engage: Engage): number | null {
  if (!pos(fz) || !pos(ae) || !pos(d) || !pos(krDeg) || krDeg > 90 || ae > d + 1e-9) return null;
  const r = Math.min(ae / d, 1);
  const c = engage === 'side' ? 1 - 2 * r : 1 - 2 * r * r;
  const aeDeg = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
  if (!pos(aeDeg)) return null;
  return (fz * r * (360 / Math.PI)) / aeDeg * Math.sin((krDeg * Math.PI) / 180);
}

export interface Cut { hm: number; ap: number; ae: number; vf: number; n: number; rake: number }
export interface Row { kc11: number; mc: number | null; lo: number | null; hi: number | null }
export interface Forces {
  kc: number; force: number; power: number; torque: number;
  band: { kc11Lo: number; kc11Hi: number; kc: [number, number]; force: [number, number]; power: [number, number]; torque: [number, number] } | null;
}

/** Kienzle, as force.rs forces(): kc = kc1.1 x hm^-mc x (1 - rake/100) N/mm2; force per tooth F = kc x ap x hm N;
 *  power Pc = ae x ap x vf x kc / (60 x 10^6) kW; torque Mc = Pc x 30 x 10^3 / (pi x n) Nm. null where the model has
 *  no answer: no mc in the table row, or a number that is not positive. When the row's second source (lo..hi)
 *  does not hold kc1.1, the outputs also come as a band, all scaled with kc1.1. */
export function kienzle(row: Row, cut: Cut): Forces | null {
  if (row.mc === null || !Number.isFinite(row.mc)) return null;
  if (![cut.hm, cut.ap, cut.ae, cut.vf, cut.n].every(pos)) return null;
  const rakeF = 1 - cut.rake / 100;
  if (!Number.isFinite(cut.rake) || rakeF <= 0) return null;
  const kc = row.kc11 * Math.pow(cut.hm, -row.mc) * rakeF;
  const force = kc * cut.ap * cut.hm;
  const power = (cut.ae * cut.ap * cut.vf * kc) / 60e6;
  const torque = (power * 30e3) / (Math.PI * cut.n);
  let band: Forces['band'] = null;
  if (row.lo !== null && row.hi !== null && (row.kc11 < row.lo || row.kc11 > row.hi)) {
    const lo = Math.min(row.lo, row.kc11), hi = Math.max(row.hi, row.kc11);
    const s = (x: number): [number, number] => [(x * lo) / row.kc11, (x * hi) / row.kc11];
    band = { kc11Lo: lo, kc11Hi: hi, kc: s(kc), force: s(force), power: s(power), torque: s(torque) };
  }
  return { kc, force, power, torque, band };
}

// ---- the calculators, as data: the page builder and the browser script read the same table ----

export type CalcId = 'rpm' | 'vc' | 'feed' | 'fz' | 'chip' | 'power';
export interface Field { name: string; en: string; sv: string; unit: string; value: number; step: string; min: number; max?: number }
export interface OutDef { name: string; en: string; sv: string; unit: string; digits: number }
export interface Calc {
  id: CalcId;
  fields: Field[];
  outs: OutDef[];
  /** values by field name (plus kc11, mc, lo, hi for the power calculator, NaN where the table has none) -> outputs by name, or null = no answer */
  run(v: Record<string, number>): Record<string, number> | null;
}

const f = (name: string, en: string, sv: string, unit: string, value: number, step = 'any', min = 0): Field => ({ name, en, sv, unit, value, step, min });

export const CALCS: Record<CalcId, Calc> = {
  rpm: {
    id: 'rpm',
    fields: [f('vc', 'Cutting speed vc', 'Skärhastighet vc', 'm/min', 100), f('d', 'Diameter D', 'Diameter D', 'mm', 10)],
    outs: [{ name: 'n', en: 'Spindle speed n', sv: 'Spindelvarvtal n', unit: 'rpm', digits: 1 }],
    run: (v) => (pos(v.vc!) && pos(v.d!) ? { n: rpmFromVc(v.vc!, v.d!) } : null),
  },
  vc: {
    id: 'vc',
    fields: [f('n', 'Spindle speed n', 'Spindelvarvtal n', 'rpm', 3000), f('d', 'Diameter D', 'Diameter D', 'mm', 10)],
    outs: [{ name: 'vc', en: 'Cutting speed vc', sv: 'Skärhastighet vc', unit: 'm/min', digits: 1 }],
    run: (v) => (pos(v.n!) && pos(v.d!) ? { vc: vcFromRpm(v.n!, v.d!) } : null),
  },
  feed: {
    id: 'feed',
    fields: [f('fz', 'Feed per tooth fz', 'Matning per tand fz', 'mm', 0.05), f('z', 'Number of teeth z', 'Antal tänder z', '', 3, '1', 1), f('n', 'Spindle speed n', 'Spindelvarvtal n', 'rpm', 3000)],
    outs: [{ name: 'vf', en: 'Table feed vf (F in the program)', sv: 'Bordsmatning vf (F i programmet)', unit: 'mm/min', digits: 1 }],
    run: (v) => (pos(v.fz!) && pos(v.z!) && pos(v.n!) ? { vf: feedFromFz(v.fz!, v.z!, v.n!) } : null),
  },
  fz: {
    id: 'fz',
    fields: [f('vf', 'Table feed vf (F)', 'Bordsmatning vf (F)', 'mm/min', 450), f('z', 'Number of teeth z', 'Antal tänder z', '', 3, '1', 1), f('n', 'Spindle speed n', 'Spindelvarvtal n', 'rpm', 3000)],
    outs: [{ name: 'fz', en: 'Feed per tooth fz', sv: 'Matning per tand fz', unit: 'mm', digits: 4 }],
    run: (v) => (pos(v.vf!) && pos(v.z!) && pos(v.n!) ? { fz: fzFromFeed(v.vf!, v.z!, v.n!) } : null),
  },
  chip: {
    id: 'chip',
    // the check in force.rs: Machinery's Handbook, hm = 0.108 mm for fz = 0.17 mm when ae/D = 1
    fields: [f('fz', 'Feed per tooth fz', 'Matning per tand fz', 'mm', 0.17), f('ae', 'Radial width ae', 'Radiellt ingrepp ae', 'mm', 10), f('d', 'Cutter diameter D', 'Fräsdiameter D', 'mm', 10),
      f('kr', 'Entering angle kr (90 = end mill)', 'Ingångsvinkel kr (90 = skaftfräs)', '°', 90, 'any', 0), f('engage', 'Cutter position: 0 = on one side of the cut, 1 = centred (face milling)', 'Fräsens läge: 0 = vid ena sidan av snittet, 1 = centrerad (planfräsning)', '', 0, '1', 0)],
    outs: [{ name: 'hm', en: 'Mean chip thickness hm', sv: 'Medelspåntjocklek hm', unit: 'mm', digits: 4 }],
    run: (v) => {
      const hm = meanChip(v.fz!, v.ae!, v.d!, v.kr!, v.engage === 1 ? 'centred' : 'side');
      return hm === null ? null : { hm };
    },
  },
  power: {
    id: 'power',
    fields: [f('hm', 'Mean chip thickness hm', 'Medelspåntjocklek hm', 'mm', 0.1), f('ap', 'Depth of cut ap', 'Skärdjup ap', 'mm', 5), f('ae', 'Radial width ae', 'Radiellt ingrepp ae', 'mm', 10),
      f('vf', 'Table feed vf', 'Bordsmatning vf', 'mm/min', 600), f('n', 'Spindle speed n', 'Spindelvarvtal n', 'rpm', 3000), f('rake', 'Rake angle', 'Spånvinkel', '°', 0, 'any', -45)],
    outs: [
      { name: 'kc', en: 'Specific cutting force kc', sv: 'Specifik skärkraft kc', unit: 'N/mm²', digits: 1 },
      { name: 'force', en: 'Force per tooth F', sv: 'Kraft per tand F', unit: 'N', digits: 1 },
      { name: 'power', en: 'Cutting power Pc', sv: 'Skäreffekt Pc', unit: 'kW', digits: 3 },
      { name: 'torque', en: 'Torque Mc', sv: 'Vridmoment Mc', unit: 'Nm', digits: 2 },
    ],
    run: (v) => {
      const row: Row = { kc11: v.kc11!, mc: Number.isFinite(v.mc!) ? v.mc! : null, lo: Number.isFinite(v.lo!) ? v.lo! : null, hi: Number.isFinite(v.hi!) ? v.hi! : null };
      const k = kienzle(row, { hm: v.hm!, ap: v.ap!, ae: v.ae!, vf: v.vf!, n: v.n!, rake: v.rake! });
      if (!k) return null;
      const o: Record<string, number> = { kc: k.kc, force: k.force, power: k.power, torque: k.torque };
      if (k.band) Object.assign(o, { kcLo: k.band.kc[0], kcHi: k.band.kc[1], forceLo: k.band.force[0], forceHi: k.band.force[1],
        powerLo: k.band.power[0], powerHi: k.band.power[1], torqueLo: k.band.torque[0], torqueHi: k.band.torque[1] });
      return o;
    },
  },
};

/** A number for the page: `digits` decimals, the decimal sign of the language (sv: comma). */
export function fmt(x: number, digits: number, lang: 'sv' | 'en'): string {
  const s = x.toFixed(digits);
  return lang === 'sv' ? s.replace('.', ',') : s;
}

/** A typed number: a decimal comma or a point; NaN for anything else. */
export function parseNum(s: string): number {
  const t = String(s).trim().replace(',', '.');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}
