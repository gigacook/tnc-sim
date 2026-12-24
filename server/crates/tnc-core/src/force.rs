//! Cutting forces from real data (Kienzle). The constants live in one table file, kienzle.json, a source on every row.
//!   kc  = kc1.1 × hm^(−mc) × (1 − rake°/100)                     N/mm²  (rake correction: Wikipedia, Cutting force
//!                                                                         (machining): fγ = 1 + 0.01·(γ0 − γ), γ0 = 0)
//!   force per tooth F = kc × ap × hm                              N
//!   power  Pc = ae × ap × vf × kc ÷ (60 × 10⁶)                   kW     (Sandvik Coromant, milling formulas)
//!   torque Mc = Pc × 30 × 10³ ÷ (π × n)                           Nm     (Sandvik Coromant, milling formulas)
//! Units in: hm, ap, ae mm; vf mm/min; n rpm; rake degrees. Outside the data the answer is Unknown with the reason,
//! never an extrapolated number. Where the table's second source disagrees with kc1.1, the answer carries a band.

use serde_json::Value;
use std::sync::OnceLock;

/// The table file, compiled in (the same copy native and in the browser).
pub const TABLE_JSON: &str = include_str!("kienzle.json");

#[derive(Clone, Debug, PartialEq)]
pub struct Check { pub lo: f64, pub hi: f64, pub source: String }

#[derive(Clone, Debug, PartialEq)]
pub struct Row {
    pub id: String, pub label: String, pub presets: Vec<String>, pub iso: String,
    pub kc11: f64, pub mc: Option<f64>, pub source: String, pub check: Option<Check>,
}

/// One cut: chip thickness hm, depth ap, width ae (mm), feed vf (mm/min), spindle n (rpm), rake angle (degrees).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cut { pub hm: f64, pub ap: f64, pub ae: f64, pub vf: f64, pub n: f64, pub rake: f64 }

/// Low and high ends of the outputs when the two sources disagree (all outputs scale with kc1.1).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Band { pub kc11_lo: f64, pub kc11_hi: f64, pub kc: (f64, f64), pub force: (f64, f64), pub power: (f64, f64), pub torque: (f64, f64) }

#[derive(Clone, Debug, PartialEq)]
pub struct Forces { pub material: String, pub kc: f64, pub force: f64, pub power: f64, pub torque: f64, pub band: Option<Band>, pub source: String }

#[derive(Clone, Debug, PartialEq)]
pub enum Answer { Known(Forces), Unknown(String) }

fn parse_table(s: &str) -> Result<Vec<Row>, String> {
    let v: Value = serde_json::from_str(s).map_err(|e| format!("kienzle.json does not parse: {e}"))?;
    let rows = v.get("rows").and_then(|r| r.as_array()).ok_or("kienzle.json: no rows")?;
    let txt = |r: &Value, k: &str| r.get(k).and_then(|x| x.as_str()).map(str::to_string);
    let mut out = vec![];
    for (i, r) in rows.iter().enumerate() {
        let id = txt(r, "id").ok_or(format!("row {i}: no id"))?;
        let source = txt(r, "source").filter(|s| !s.trim().is_empty()).ok_or(format!("row {id}: no source"))?;
        let kc11 = r.get("kc11").and_then(|x| x.as_f64()).ok_or(format!("row {id}: no kc11"))?;
        let check = match r.get("check") {
            None | Some(Value::Null) => None,
            Some(c) => Some(Check {
                lo: c.get("lo").and_then(|x| x.as_f64()).ok_or(format!("row {id}: check without lo"))?,
                hi: c.get("hi").and_then(|x| x.as_f64()).ok_or(format!("row {id}: check without hi"))?,
                source: txt(c, "source").filter(|s| !s.trim().is_empty()).ok_or(format!("row {id}: check without source"))?,
            }),
        };
        out.push(Row {
            label: txt(r, "label").unwrap_or_else(|| id.clone()), iso: txt(r, "iso").unwrap_or_default(),
            presets: r.get("presets").and_then(|p| p.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default(),
            mc: r.get("mc").and_then(|x| x.as_f64()), kc11, source, check, id,
        });
    }
    Ok(out)
}

/// The table rows (parsed once; a row without a source fails here, and the tests make that fail the build).
pub fn table() -> &'static [Row] {
    static T: OnceLock<Vec<Row>> = OnceLock::new();
    T.get_or_init(|| parse_table(TABLE_JSON).expect("kienzle.json"))
}

/// A row by its id or by a preset id of sim/materials.js.
pub fn row(material: &str) -> Option<&'static Row> {
    table().iter().find(|r| r.id == material || r.presets.iter().any(|p| p == material))
}

pub fn forces(material: &str, cut: &Cut) -> Answer {
    let Some(r) = row(material) else {
        return Answer::Unknown(format!("no data here: '{material}' is not in the force table (kienzle.json); a sourced kc1.1 and mc row would settle it"));
    };
    let Some(mc) = r.mc else {
        return Answer::Unknown(format!("no data here: {} has kc1.1 {} but its source gives no mc; a sourced mc would settle it", r.label, r.kc11));
    };
    let pos = |x: f64| x.is_finite() && x > 0.0;
    for (name, x) in [("hm", cut.hm), ("ap", cut.ap), ("ae", cut.ae), ("vf", cut.vf), ("n", cut.n)] {
        if !pos(x) { return Answer::Unknown(format!("no data here: {name} = {x}, the model needs a positive {name}")); }
    }
    let rake_f = 1.0 - cut.rake / 100.0;
    if !cut.rake.is_finite() || rake_f <= 0.0 {
        return Answer::Unknown(format!("no data here: rake {}°, the correction (1 − rake/100) is not positive", cut.rake));
    }
    let kc = r.kc11 * cut.hm.powf(-mc) * rake_f;
    let force = kc * cut.ap * cut.hm;
    let power = cut.ae * cut.ap * cut.vf * kc / 60e6;
    let torque = power * 30e3 / (std::f64::consts::PI * cut.n);
    // every output is kc1.1 × the same factor, so a band in kc1.1 scales them all
    let band = r.check.as_ref().filter(|c| r.kc11 < c.lo || r.kc11 > c.hi).map(|c| {
        let (lo, hi) = (c.lo.min(r.kc11), c.hi.max(r.kc11));
        let s = |x: f64| (x * lo / r.kc11, x * hi / r.kc11);
        Band { kc11_lo: lo, kc11_hi: hi, kc: s(kc), force: s(force), power: s(power), torque: s(torque) }
    });
    Answer::Known(Forces { material: r.id.clone(), kc, force, power, torque, band, source: r.source.clone() })
}

/* ---- JSON ---- */
fn pair(o: &mut crate::val::Obj, k: &'static str, p: (f64, f64)) { o.raw(k, |w| { w.push('['); crate::val::num(w, p.0); w.push(','); crate::val::num(w, p.1); w.push(']'); }); }

/// {material, hm, ap, ae, vf, n, rake} -> {known:true, material, kc, force, power, torque, band|null, source}
///                                     or {known:false, answer:"unknown", reason}
pub fn forces_json(input: &str) -> String {
    let v: Value = serde_json::from_str(input).unwrap_or(Value::Null);
    let g = |k: &str| v.get(k).and_then(|x| x.as_f64()).unwrap_or(f64::NAN);
    let m = v.get("material").and_then(|x| x.as_str()).unwrap_or("");
    let cut = Cut { hm: g("hm"), ap: g("ap"), ae: g("ae"), vf: g("vf"), n: g("n"), rake: v.get("rake").and_then(|x| x.as_f64()).unwrap_or(0.0) };
    let mut out = String::new();
    match forces(m, &cut) {
        Answer::Unknown(reason) => { crate::val::Obj::new(&mut out).bool("known", false).str("answer", "unknown").str("reason", &reason).end(); }
        Answer::Known(f) => {
            let mut o = crate::val::Obj::new(&mut out);
            o.bool("known", true).str("material", &f.material).num("kc", f.kc).num("force", f.force).num("power", f.power).num("torque", f.torque);
            match f.band {
                None => { o.raw("band", |w| w.push_str("null")); }
                Some(b) => { o.raw("band", |w| { let mut bo = crate::val::Obj::new(w); bo.num("kc11Lo", b.kc11_lo).num("kc11Hi", b.kc11_hi);
                    pair(&mut bo, "kc", b.kc); pair(&mut bo, "force", b.force); pair(&mut bo, "power", b.power); pair(&mut bo, "torque", b.torque); bo.end(); }); }
            }
            o.str("source", &f.source).end();
        }
    }
    out
}

/// The whole table as JSON: {rows:[{id, label, presets, iso, kc11, mc|null, source, check|null}]}
pub fn table_json() -> String {
    let mut out = String::from("{\"rows\":[");
    for (i, r) in table().iter().enumerate() {
        if i > 0 { out.push(','); }
        let mut o = crate::val::Obj::new(&mut out);
        o.str("id", &r.id).str("label", &r.label)
            .raw("presets", |w| { w.push('['); for (k, p) in r.presets.iter().enumerate() { if k > 0 { w.push(','); } crate::val::string(w, p); } w.push(']'); })
            .str("iso", &r.iso).num("kc11", r.kc11).opt_num("mc", r.mc).str("source", &r.source);
        match &r.check {
            None => { o.raw("check", |w| w.push_str("null")); }
            Some(c) => { o.raw("check", |w| { crate::val::Obj::new(w).num("lo", c.lo).num("hi", c.hi).str("source", &c.source).end(); }); }
        }
        o.end();
    }
    out.push_str("]}");
    out
}

/* ---- mean chip thickness: hm from the programmed cut ----
   Machinery's Handbook, 31st ed. (Industrial Press), "Equivalent chip thickness" (online excerpt:
   https://online.flippingbook.com/view/954192180/1380/):
     ECT = fz × z / π × (ar / D) × aa / CEL,   ECT = hm × (z / 2) × (AE / 180),   hm = ECT when z = 360 / AE
     AE (engagement angle, degrees) = arccos(1 − 2 × (ar / D))      end (peripheral) milling, the cutter on one side
                                    = arccos(1 − 2 × (ar / D)²)     face milling, the cutter centred on the cut
   Putting z = 360 / AE into the first line:  hm = fz × (ar / D) × (360 / π) ÷ AE.
   The handbook's own check: "hm = 0.108 mm for fz0 = 0.17 mm when ar / D = 1" (0.17 × 2 / π = 0.1082).
   Entering angle κr: the chip thins by sin κr (Sandvik Coromant, milling formulas: fz = hex / sin κr,
   https://www.sandvik.coromant.com/en-gb/knowledge/machining-formulas-definitions/milling-formulas-definitions).
   ar = ae (radial width), D = cutter diameter, all mm. */

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Engage { Side, Centred }

/// Mean chip thickness in mm, or None where the formula does not hold (0 < ae ≤ D, fz > 0, 0 < κr ≤ 90°).
pub fn mean_chip(fz: f64, ae: f64, d: f64, kr_deg: f64, engage: Engage) -> Option<f64> {
    let ok = |x: f64| x.is_finite() && x > 0.0;
    if !ok(fz) || !ok(ae) || !ok(d) || !ok(kr_deg) || kr_deg > 90.0 || ae > d + 1e-9 { return None; }
    let r = (ae / d).min(1.0);
    let c = match engage { Engage::Side => 1.0 - 2.0 * r, Engage::Centred => 1.0 - 2.0 * r * r };
    let ae_deg = c.clamp(-1.0, 1.0).acos().to_degrees();
    if !ok(ae_deg) { return None; }
    Some(fz * r * (360.0 / std::f64::consts::PI) / ae_deg * kr_deg.to_radians().sin())
}

/// What the zone check knows about a cutter from its name in the tool table. Flute counts are the engine's
/// CHIP_LOAD rule (sim.rs flutes: end mills 3, the face mill 5); the face mill's 45° entering angle is the insert the
/// simulator draws (tools3d.js buildFacemill, square 45° inserts). Other tools: the mean-chip formula above is for flat
/// end mills and face mills, so they answer unknown.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cutter { pub teeth: f64, pub kr: f64 }

pub fn cutter(name: &str) -> Result<Cutter, String> {
    let u = name.to_ascii_uppercase();
    if u.contains("FACEMILL") { return Ok(Cutter { teeth: 5.0, kr: 45.0 }); }
    if u.contains("BALL") { return Err(format!("no data here: {name} is a ball mill; its chip thickness changes along the ball and the formula here covers flat end mills and face mills")); }
    if u.contains("ENDMILL") { return Ok(Cutter { teeth: 3.0, kr: 90.0 }); }
    Err(format!("no data here: {name} is not an end mill or a face mill; the milling force model does not cover it"))
}

/* ---- the three zones (P3 part 4e) ----
   FINE        inside the tool maker's window (vc and fz) for this tool and material, power and torque under the
               spindle's, force under the cutter's limit.
   NEVER FINE  a limit is over for every value the data allows (the whole band, where two sources disagree):
               force over the cutter's limit snaps it; power or torque over the spindle's stalls it; fz under the
               window rubs the edge; vc under the window in steel builds an edge (Wikipedia, Built-up edge: "alloys,
               such as steel ... are prone to forming a BUE", "The cutting speed is low").
   UNKNOWN     a limit or window that is not known, a band that straddles a limit, a cut outside the data, and any
               material whose two sources disagree (the file: "any material with one source or two that disagree"),
               which can be NEVER FINE when its whole band is over a limit but never FINE.
   No limit is ever filled in here: a missing one is unknown. */

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Limits { pub power: Option<f64>, pub torque: Option<f64>, pub force: Option<f64> }
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Window { pub vc: Option<(f64, f64)>, pub fz: Option<(f64, f64)> }

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum State { Under, Over, Unknown }

#[derive(Clone, Debug, PartialEq)]
pub struct ZoneCheck { pub what: &'static str, pub state: State, pub lo: f64, pub hi: f64, pub limit: Option<f64>, pub why: String }

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Zone { Fine, Never, Unknown }

#[derive(Clone, Debug, PartialEq)]
pub struct ZoneAnswer { pub zone: Zone, pub stop: Option<&'static str>, pub hm: Option<f64>, pub vc: f64, pub forces: Option<Forces>, pub checks: Vec<ZoneCheck> }

/// One programmed cut: material, tool name, diameter d, feed per tooth fz, spindle n, width ae, depth ap (mm, rpm).
#[derive(Clone, Debug, PartialEq)]
pub struct ZoneIn { pub material: String, pub tool: String, pub d: f64, pub fz: f64, pub n: f64, pub ae: f64, pub ap: f64, pub rake: f64,
    pub engage: Engage, pub limits: Limits, pub window: Window }

/// steel rows (BUE-prone by the source above)
fn steel(material: &str) -> bool { matches!(row(material).map(|r| r.id.as_str()), Some("mild-steel" | "low-alloy-steel" | "stainless-304")) }

pub fn zone(c: &ZoneIn) -> ZoneAnswer {
    let vc = std::f64::consts::PI * c.d * c.n / 1000.0;
    let mut checks: Vec<ZoneCheck> = vec![];
    let unknown = |what: &'static str, why: String| ZoneCheck { what, state: State::Unknown, lo: f64::NAN, hi: f64::NAN, limit: None, why };
    let cut = cutter(&c.tool);
    let hm = cut.as_ref().ok().and_then(|k| mean_chip(c.fz, c.ae, c.d, k.kr, c.engage));
    let forces = match (&cut, hm) {
        (Err(why), _) => { checks.push(unknown("cut", why.clone())); None }
        (Ok(_), None) => { checks.push(unknown("cut", format!("no data here: the mean chip formula needs fz > 0 and 0 < ae ≤ D (fz {}, ae {}, D {})", c.fz, c.ae, c.d))); None }
        (Ok(k), Some(h)) => {
            let vf = c.fz * k.teeth * c.n;
            match forces(&c.material, &Cut { hm: h, ap: c.ap, ae: c.ae, vf, n: c.n, rake: c.rake }) {
                Answer::Unknown(why) => { checks.push(unknown("cut", why)); None }
                Answer::Known(f) => Some(f),
            }
        }
    };
    if let Some(f) = &forces {
        let b = f.band;
        let lims: [(&'static str, f64, Option<(f64, f64)>, Option<f64>, &str); 3] = [
            ("force", f.force, b.map(|b| b.force), c.limits.force, "the cutter's breaking load (from the tool maker)"),
            ("power", f.power, b.map(|b| b.power), c.limits.power, "the spindle's power (on the machine plate)"),
            ("torque", f.torque, b.map(|b| b.torque), c.limits.torque, "the spindle's torque (on the machine plate)"),
        ];
        for (what, v, band, limit, needs) in lims {
            let (lo, hi) = band.unwrap_or((v, v));
            let (state, why) = match limit {
                None => (State::Unknown, format!("no data here: {needs} is not known")),
                Some(l) if lo > l => (State::Over, String::new()),
                Some(l) if hi <= l => (State::Under, String::new()),
                Some(_) => (State::Unknown, "the two sources for this material disagree, and the limit lies inside their band".to_string()),
            };
            checks.push(ZoneCheck { what, state, lo, hi, limit, why });
        }
        if let Some(b) = b {
            checks.push(ZoneCheck { what: "sources", state: State::Unknown, lo: b.kc11_lo, hi: b.kc11_hi, limit: None,
                why: format!("the two sources for this material disagree: kc1.1 {} to {} N/mm²", b.kc11_lo, b.kc11_hi) });
        }
    }
    // the tool maker's window
    let win = |what: &'static str, x: f64, w: Option<(f64, f64)>, low_never: Option<&str>| -> ZoneCheck {
        match w {
            None => ZoneCheck { what, state: State::Unknown, lo: x, hi: x, limit: None, why: "no data here: the tool maker's cutting data for this tool and material is not known".to_string() },
            Some((a, b)) if x >= a && x <= b => ZoneCheck { what, state: State::Under, lo: a, hi: b, limit: None, why: String::new() },
            Some((a, b)) if x < a && low_never.is_some() => ZoneCheck { what, state: State::Over, lo: a, hi: b, limit: Some(a), why: low_never.unwrap_or("").to_string() },
            Some((a, b)) => ZoneCheck { what, state: State::Unknown, lo: a, hi: b, limit: None, why: "outside the tool maker's window: tool life here is not in the data".to_string() },
        }
    };
    checks.push(win("fz", c.fz, c.window.fz, Some("rub")));
    checks.push(win("vc", vc, c.window.vc, if steel(&c.material) { Some("bue") } else { None }));
    let over = |w: &str| checks.iter().any(|k| k.what == w && k.state == State::Over);
    let stop = if over("force") { Some("snap") } else if over("power") || over("torque") { Some("stall") } else { None };
    let zone = if checks.iter().any(|k| k.state == State::Over) { Zone::Never }
        else if checks.iter().any(|k| k.state == State::Unknown) || forces.is_none() { Zone::Unknown } else { Zone::Fine };
    ZoneAnswer { zone, stop, hm, vc, forces, checks }
}

/// {material, tool, d, fz, n, ae, ap, rake?, engage:"side"|"centred", limits:{power,torque,force}, window:{vc:[a,b],fz:[a,b]}}
///    (vf in mm/min instead of fz: fz = vf / (n × teeth))
/// -> {zone:"fine"|"never"|"unknown", stop:"snap"|"stall"|null, hm, vc, fz, teeth, forces:{...}|null, checks:[{what,state,lo,hi,limit,why}]}
pub fn zone_json(input: &str) -> String {
    let v: Value = serde_json::from_str(input).unwrap_or(Value::Null);
    let g = |k: &str| v.get(k).and_then(|x| x.as_f64()).unwrap_or(f64::NAN);
    let s = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    let lim = |k: &str| v.get("limits").and_then(|l| l.get(k)).and_then(|x| x.as_f64()).filter(|x| x.is_finite() && *x > 0.0);
    let pair = |k: &str| v.get("window").and_then(|w| w.get(k)).and_then(|a| a.as_array()).and_then(|a| {
        let (x, y) = (a.first()?.as_f64()?, a.get(1)?.as_f64()?);
        (x.is_finite() && y.is_finite() && x >= 0.0 && y > x).then_some((x, y))
    });
    // fz, or the table feed vf (mm/min) with the cutter's teeth: fz = vf / (n × z)  (Sandvik, milling formulas)
    let fz = if v.get("fz").is_some() { g("fz") } else { cutter(&s("tool")).map(|k| g("vf") / (g("n") * k.teeth)).unwrap_or(f64::NAN) };
    let c = ZoneIn { material: s("material"), tool: s("tool"), d: g("d"), fz, n: g("n"), ae: g("ae"), ap: g("ap"),
        rake: v.get("rake").and_then(|x| x.as_f64()).unwrap_or(0.0),
        engage: if s("engage") == "centred" { Engage::Centred } else { Engage::Side },
        limits: Limits { power: lim("power"), torque: lim("torque"), force: lim("force") }, window: Window { vc: pair("vc"), fz: pair("fz") } };
    let a = zone(&c);
    let mut out = String::new();
    let mut o = crate::val::Obj::new(&mut out);
    o.str("zone", match a.zone { Zone::Fine => "fine", Zone::Never => "never", Zone::Unknown => "unknown" }).opt_str("stop", a.stop)
        .opt_num("hm", a.hm).num("vc", a.vc).opt_num("fz", c.fz.is_finite().then_some(c.fz))
        .opt_num("teeth", cutter(&c.tool).ok().map(|k| k.teeth));
    match &a.forces {
        None => { o.raw("forces", |w| w.push_str("null")); }
        Some(f) => { o.raw("forces", |w| { let mut fo = crate::val::Obj::new(w);
            fo.str("material", &f.material).num("kc", f.kc).num("force", f.force).num("power", f.power).num("torque", f.torque).bool("band", f.band.is_some()).str("source", &f.source); fo.end(); }); }
    }
    o.raw("checks", |w| {
        w.push('[');
        for (i, k) in a.checks.iter().enumerate() {
            if i > 0 { w.push(','); }
            let fin = |x: f64| x.is_finite().then_some(x);
            crate::val::Obj::new(w).str("what", k.what).str("state", match k.state { State::Under => "under", State::Over => "over", State::Unknown => "unknown" })
                .opt_num("lo", fin(k.lo)).opt_num("hi", fin(k.hi)).opt_num("limit", k.limit).str("why", &k.why).end();
        }
        w.push(']');
    });
    o.end();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOL: f64 = 0.02; // the step's finish line: within 2 % of the hand-worked value

    fn near(what: &str, engine: f64, hand: f64) {
        let off = (engine - hand).abs() / hand.abs();
        assert!(off <= TOL, "{what}: engine {engine} vs hand {hand} ({:.3} % off)", off * 100.0);
    }
    fn known(m: &str, c: Cut) -> Forces {
        match forces(m, &c) { Answer::Known(f) => f, Answer::Unknown(r) => panic!("{m}: unknown ({r})") }
    }
    fn check(m: &str, c: Cut, kc: f64, f: f64, pc: f64, mc: f64) -> Forces {
        let r = known(m, c);
        near(&format!("{m} kc"), r.kc, kc); near(&format!("{m} force"), r.force, f);
        near(&format!("{m} power"), r.power, pc); near(&format!("{m} torque"), r.torque, mc);
        r
    }

    /* The 6 fixed cuts. Every number worked by hand from the formula and the table row, not from the code.
       ln 10 = 2.302585; e^x by e^(round) × e^(rest). */

    #[test]
    fn cut1_mild_steel() {
        // row mild-steel: kc1.1 1350, mc 0.21 (ISCAR no. 1). hm 0.1, rake 0, ap 5, ae 10, vf 500, n 2000.
        // hm^-mc = 0.1^-0.21 = 10^0.21 = e^(0.21 × 2.302585) = e^0.483543 = e^0.48 × e^0.003543 = 1.616074 × 1.003549 = 1.62181
        // kc = 1350 × 1.62181 × (1 − 0/100) = 2189.44 N/mm²
        // F  = 2189.44 × 5 × 0.1 = 1094.72 N
        // Pc = 10 × 5 × 500 × 2189.44 / 6e7 = 54 736 000 / 6e7 = 0.912267 kW
        // Mc = 0.912267 × 30 000 / (π × 2000) = 27 368.0 / 6283.185 = 4.35577 Nm
        check("mild-steel", Cut { hm: 0.1, ap: 5.0, ae: 10.0, vf: 500.0, n: 2000.0, rake: 0.0 }, 2189.44, 1094.72, 0.912267, 4.35577);
    }

    #[test]
    fn cut2_low_alloy_steel() {
        // row low-alloy-steel: 1775, 0.24 (ISCAR no. 6). hm 0.2, rake 6, ap 3, ae 6, vf 800, n 1500.
        // 0.2^-0.24 = 5^0.24 = e^(0.24 × 1.609438) = e^0.386265 = e^0.38 × e^0.006265 = 1.462285 × 1.006285 = 1.47148
        // kc = 1775 × 1.47148 × (1 − 6/100) = 2611.87 × 0.94 = 2455.16 N/mm²
        // F  = 2455.16 × 3 × 0.2 = 1473.10 N
        // Pc = 6 × 3 × 800 × 2455.16 / 6e7 = 14 400 × 2455.16 / 6e7 = 0.589238 kW
        // Mc = 0.589238 × 30 000 / (π × 1500) = 17 677.1 / 4712.389 = 3.75120 Nm
        check("low-alloy-steel", Cut { hm: 0.2, ap: 3.0, ae: 6.0, vf: 800.0, n: 1500.0, rake: 6.0 }, 2455.16, 1473.10, 0.589238, 3.75120);
    }

    #[test]
    fn cut3_stainless_304() {
        // row stainless-304: 2150, 0.20 (ISCAR no. 14). hm 0.05, rake 10, ap 2, ae 4, vf 300, n 1000.
        // 0.05^-0.20 = 20^0.2 = e^(0.2 × 2.995732) = e^0.599146 = e^0.6 × e^-0.000854 = 1.822119 × 0.999146 = 1.82056
        // kc = 2150 × 1.82056 × 0.90 = 3914.20 × 0.9 = 3522.78 N/mm²
        // F  = 3522.78 × 2 × 0.05 = 352.278 N
        // Pc = 4 × 2 × 300 × 3522.78 / 6e7 = 2400 × 3522.78 / 6e7 = 0.140911 kW
        // Mc = 0.140911 × 30 000 / (π × 1000) = 4227.34 / 3141.593 = 1.34560 Nm
        check("stainless-304", Cut { hm: 0.05, ap: 2.0, ae: 4.0, vf: 300.0, n: 1000.0, rake: 10.0 }, 3522.78, 352.278, 0.140911, 1.34560);
    }

    #[test]
    fn cut4_cast_iron() {
        // row cast-iron: 1350, 0.28 (ISCAR no. 16). hm 0.15, rake 0, ap 4, ae 20, vf 600, n 800.
        // 0.15^-0.28 = e^(0.28 × ln 6.66667) = e^(0.28 × 1.897120) = e^0.531194 = e^0.53 × e^0.001194 = 1.698932 × 1.001195 = 1.70096
        // kc = 1350 × 1.70096 = 2296.30 N/mm²
        // F  = 2296.30 × 4 × 0.15 = 1377.78 N
        // Pc = 20 × 4 × 600 × 2296.30 / 6e7 = 48 000 × 2296.30 / 6e7 = 1.83704 kW
        // Mc = 1.83704 × 30 000 / (π × 800) = 55 111.2 / 2513.274 = 21.9280 Nm
        check("cast-iron", Cut { hm: 0.15, ap: 4.0, ae: 20.0, vf: 600.0, n: 800.0, rake: 0.0 }, 2296.30, 1377.78, 1.83704, 21.9280);
    }

    #[test]
    fn cut5_aluminium_with_band() {
        // row aluminium: 800, 0.25 (ISCAR no. 22). hm 0.1, rake 12, ap 6, ae 8, vf 2400, n 8000.
        // 0.1^-0.25 = 10^0.25 = √√10 = √3.162278 = 1.778279
        // kc = 800 × 1.778279 × 0.88 = 1422.62 × 0.88 = 1251.91 N/mm²
        // F  = 1251.91 × 6 × 0.1 = 751.146 N
        // Pc = 8 × 6 × 2400 × 1251.91 / 6e7 = 115 200 × 1251.91 / 6e7 = 2.40367 kW
        // Mc = 2.40367 × 30 000 / (π × 8000) = 72 110.1 / 25 132.74 = 2.86917 Nm
        // Sandvik ISO N 350-700 does not hold 800: a band from kc1.1 350 to 800 -> kc 1251.91 × 350/800 = 547.711 .. 1251.91
        let r = check("aluminium", Cut { hm: 0.1, ap: 6.0, ae: 8.0, vf: 2400.0, n: 8000.0, rake: 12.0 }, 1251.91, 751.146, 2.40367, 2.86917);
        let b = r.band.expect("aluminium: the two sources disagree, a band");
        near("aluminium band kc lo", b.kc.0, 547.711); near("aluminium band kc hi", b.kc.1, 1251.91);
    }

    #[test]
    fn cut6_titanium_by_preset_id() {
        // row titanium (preset id "titanium"): 2110, 0.22 (ISCAR no. 37). hm 0.08, rake 5, ap 3, ae 5, vf 200, n 600.
        // 0.08^-0.22 = e^(0.22 × ln 12.5) = e^(0.22 × 2.525729) = e^0.555660 = e^0.55 × e^0.00566 = 1.733253 × 1.005676 = 1.74309
        // kc = 2110 × 1.74309 × 0.95 = 3677.92 × 0.95 = 3494.02 N/mm²
        // F  = 3494.02 × 3 × 0.08 = 838.565 N
        // Pc = 5 × 3 × 200 × 3494.02 / 6e7 = 3000 × 3494.02 / 6e7 = 0.174701 kW
        // Mc = 0.174701 × 30 000 / (π × 600) = 5241.03 / 1884.956 = 2.78044 Nm
        let r = check("titanium", Cut { hm: 0.08, ap: 3.0, ae: 5.0, vf: 200.0, n: 600.0, rake: 5.0 }, 3494.02, 838.565, 0.174701, 2.78044);
        let b = r.band.expect("titanium: Sandvik 1300-1400 against ISCAR 2110, a band");
        // band kc1.1 1300 .. 2110: kc lo = 3494.02 × 1300 / 2110 = 2152.72
        near("titanium band kc lo", b.kc.0, 2152.72);
    }

    #[test]
    fn mild_steel_band_and_stainless_no_band() {
        // mild steel 1350 is under Sandvik's P 1400-3100: a band; stainless 2150 is inside 1800-2850: one number
        let c = Cut { hm: 0.1, ap: 1.0, ae: 1.0, vf: 100.0, n: 1000.0, rake: 0.0 };
        assert!(known("mild-steel", c).band.is_some());
        assert!(known("stainless-304", c).band.is_none());
    }

    #[test]
    fn outside_the_data_is_unknown() {
        let c = Cut { hm: 0.1, ap: 2.0, ae: 5.0, vf: 400.0, n: 1000.0, rake: 0.0 };
        // a material the table does not hold
        match forces("unobtainium", &c) { Answer::Unknown(r) => assert!(r.contains("unobtainium"), "{r}"), a => panic!("{a:?}") }
        // a row the source gives without mc: no force, no guessed exponent
        match forces("hardened-steel-55hrc", &c) { Answer::Unknown(r) => assert!(r.contains("mc"), "{r}"), a => panic!("{a:?}") }
        // cuts the model does not describe: no chip, no depth, no spindle, rake at or past 100°
        for bad in [Cut { hm: 0.0, ..c }, Cut { ap: -1.0, ..c }, Cut { n: 0.0, ..c }, Cut { vf: f64::NAN, ..c }, Cut { rake: 100.0, ..c }] {
            assert!(matches!(forces("mild-steel", &bad), Answer::Unknown(_)), "{bad:?}");
        }
        // through JSON, as the browser asks
        let j = forces_json(r#"{"material":"unobtainium","hm":0.1,"ap":2,"ae":5,"vf":400,"n":1000}"#);
        assert!(j.contains(r#""known":false"#) && j.contains(r#""answer":"unknown""#), "{j}");
    }

    #[test]
    fn every_row_has_a_source() {
        for r in table() { assert!(!r.source.trim().is_empty(), "{} has no source", r.id); }
        // a row without one fails the parse, so it fails the build's tests
        let bad = r#"{"rows":[{"id":"x","kc11":1000,"mc":0.2}]}"#;
        assert!(parse_table(bad).is_err());
        let bad_check = r#"{"rows":[{"id":"x","kc11":1000,"mc":0.2,"source":"s","check":{"lo":1,"hi":2}}]}"#;
        assert!(parse_table(bad_check).is_err());
        assert_eq!(table().len(), 9);
    }

    #[test]
    fn json_round_trip() {
        let j = forces_json(r#"{"material":"steel","hm":0.1,"ap":5,"ae":10,"vf":500,"n":2000,"rake":0}"#);
        let v: Value = serde_json::from_str(&j).unwrap();
        assert_eq!(v["known"], true);
        assert!((v["force"].as_f64().unwrap() - 1094.72).abs() / 1094.72 < TOL);
        let t: Value = serde_json::from_str(&table_json()).unwrap();
        assert_eq!(t["rows"].as_array().unwrap().len(), 9);
        assert!(t["rows"][8]["mc"].is_null());
    }

    /* ---- mean chip thickness, worked by hand (360/π = 114.591559; arccos read from cos tables) ---- */

    #[test]
    fn hm_slot_is_the_handbooks_own_check() {
        // Machinery's Handbook: "hm = 0.108 mm for fz0 = 0.17 mm when ar / D = 1"
        // ar/D = 1 -> AE = arccos(1 − 2) = 180°; hm = 0.17 × 1 × 114.591559 / 180 = 0.108225
        let h = mean_chip(0.17, 10.0, 10.0, 90.0, Engage::Side).unwrap();
        near("slot hm", h, 0.108225);
        assert!((h - 0.108).abs() < 0.0005, "{h}");
    }

    #[test]
    fn hm_side_milling() {
        // D 10, ae 2, fz 0.1: ar/D 0.2 -> AE = arccos(0.6) = 53.1301° (cos 53.13° = 0.6, the 3-4-5 triangle)
        // hm = 0.1 × 0.2 × 114.591559 / 53.1301 = 0.1 × 0.431360 = 0.0431360
        near("side hm", mean_chip(0.1, 2.0, 10.0, 90.0, Engage::Side).unwrap(), 0.0431360);
        // half immersion, D 10, ae 5, fz 0.05: AE = arccos(0) = 90°; hm = 0.05 × 0.5 × 114.591559 / 90 = 0.0318310
        near("half hm", mean_chip(0.05, 5.0, 10.0, 90.0, Engage::Side).unwrap(), 0.0318310);
    }

    #[test]
    fn hm_face_milling_centred_with_entering_angle() {
        // D 50, ae 40, fz 0.2, κr 45°: (ar/D)² = 0.64 -> AE = arccos(1 − 1.28) = arccos(−0.28) = 180° − 73.7398° = 106.2602°
        // hm = 0.2 × 0.8 × 114.591559 / 106.2602 × sin 45° = 0.16 × 1.078405 × 0.707107 = 0.122007
        near("face hm", mean_chip(0.2, 40.0, 50.0, 45.0, Engage::Centred).unwrap(), 0.122007);
    }

    #[test]
    fn hm_outside_the_formula_is_none() {
        assert!(mean_chip(0.1, 12.0, 10.0, 90.0, Engage::Side).is_none(), "ae > D");
        assert!(mean_chip(0.0, 2.0, 10.0, 90.0, Engage::Side).is_none(), "no feed");
        assert!(mean_chip(0.1, 0.0, 10.0, 90.0, Engage::Side).is_none(), "no width");
        assert!(mean_chip(0.1, 2.0, 10.0, 0.0, Engage::Side).is_none(), "κr 0");
    }

    /* ---- zones. The base cut, by hand: mild steel, ENDMILL_12 (D 12, 3 teeth, κr 90°), fz 0.1, n 2000, ae 6, ap 5.
       hm = 0.1 × 0.5 × 114.591559 / 90 = 0.0636620
       hm^-0.21: ln 0.0636620 = 1.851004 − 4.605170 = −2.754166; × −0.21 = 0.578375; e^0.578375 = 1.768267 × 1.008410 = 1.783138
       kc = 1350 × 1.783138 = 2407.24;  vf = 0.1 × 3 × 2000 = 600 mm/min
       F  = 2407.24 × 5 × 0.0636620 = 766.25 N;  Pc = 6 × 5 × 600 × 2407.24 / 6e7 = 0.722172 kW;  Mc = 0.722172 × 30 000 / (π × 2000) = 3.44812 Nm
       band (Sandvik 1400-3100 against 1350): × 3100/1350 = × 2.296296 -> F 1759.53, Pc 1.658321, Mc 7.91789.   vc = π × 12 × 2000 / 1000 = 75.398 */
    fn base() -> ZoneIn {
        ZoneIn { material: "steel".into(), tool: "ENDMILL_12".into(), d: 12.0, fz: 0.1, n: 2000.0, ae: 6.0, ap: 5.0, rake: 0.0,
            engage: Engage::Side, limits: Limits::default(), window: Window::default() }
    }
    fn st(a: &ZoneAnswer, w: &str) -> State { a.checks.iter().find(|k| k.what == w).map(|k| k.state).unwrap_or_else(|| panic!("no check {w}")) }

    #[test]
    fn zone_base_cut_numbers_and_unknown_without_limits() {
        let a = zone(&base());
        near("zone hm", a.hm.unwrap(), 0.0636620); near("zone vc", a.vc, 75.398);
        let f = a.forces.as_ref().unwrap();
        near("zone force", f.force, 766.25); near("zone power", f.power, 0.722172); near("zone torque", f.torque, 3.44812);
        // no spindle, tool or window data: every limit says unknown, never a guessed number
        assert_eq!(a.zone, Zone::Unknown); assert_eq!(a.stop, None);
        for w in ["force", "power", "torque", "fz", "vc"] { assert_eq!(st(&a, w), State::Unknown, "{w}"); }
    }

    #[test]
    fn zone_fine_needs_every_limit_and_the_window() {
        // mild steel, limits over the band's top (F 1759.53, Pc 1.658, Mc 7.918), window around vc 75.4 and fz 0.1:
        // still unknown, because its two sources disagree (ISCAR 1350 against Sandvik 1400-3100)
        let c = ZoneIn { limits: Limits { power: Some(2.0), torque: Some(10.0), force: Some(2000.0) },
            window: Window { vc: Some((50.0, 150.0)), fz: Some((0.05, 0.15)) }, ..base() };
        let a = zone(&c);
        assert_eq!((a.zone, st(&a, "sources")), (Zone::Unknown, State::Unknown), "{:?}", a.checks);
        // stainless 304 (2150, 0.20, inside Sandvik's 1800-2850: one number), same cut:
        // hm^-0.20 = e^(0.2 × 2.754166) = e^0.550833 = 1.733253 × 1.000833 = 1.734697; kc = 2150 × 1.734697 = 3729.60
        // F = 3729.60 × 5 × 0.0636620 = 1187.17 N; Pc = 18 000 × 3729.60 / 6e7 = 1.118880 kW; Mc = 1.118880 × 30 000 / (π × 2000) = 5.34226 Nm
        let c = ZoneIn { material: "stainless".into(), ..c };
        let a = zone(&c);
        let f = a.forces.as_ref().unwrap();
        near("stainless force", f.force, 1187.17); near("stainless power", f.power, 1.118880); near("stainless torque", f.torque, 5.34226);
        assert_eq!(a.zone, Zone::Fine, "{:?}", a.checks);
        // one limit missing is enough to make it unknown
        let a = zone(&ZoneIn { limits: Limits { torque: None, ..c.limits }, ..c.clone() });
        assert_eq!(a.zone, Zone::Unknown);
        // mild steel with a limit inside its band (1.0 kW between 0.722 and 1.658): unknown
        let a = zone(&ZoneIn { material: "steel".into(), limits: Limits { power: Some(1.0), ..c.limits }, ..c.clone() });
        assert_eq!(st(&a, "power"), State::Unknown); assert_eq!(a.zone, Zone::Unknown);
    }

    #[test]
    fn zone_stall_and_snap() {
        // 0.5 kW spindle: even the band's low end 0.722 kW is over -> stall
        let a = zone(&ZoneIn { limits: Limits { power: Some(0.5), ..Default::default() }, ..base() });
        assert_eq!((a.zone, a.stop), (Zone::Never, Some("stall")));
        // torque 3 Nm: 3.448 over -> stall
        let a = zone(&ZoneIn { limits: Limits { torque: Some(3.0), ..Default::default() }, ..base() });
        assert_eq!((a.zone, a.stop), (Zone::Never, Some("stall")));
        // breaking load 700 N: 766.25 over -> snap, and a snap outranks a stall
        let a = zone(&ZoneIn { limits: Limits { force: Some(700.0), power: Some(0.5), torque: None }, ..base() });
        assert_eq!((a.zone, a.stop), (Zone::Never, Some("snap")));
    }

    #[test]
    fn zone_rubbing_and_built_up_edge() {
        // fz 0.1 under a window starting at 0.12: the edge rubs (never fine, no stop)
        let a = zone(&ZoneIn { window: Window { fz: Some((0.12, 0.2)), vc: None }, ..base() });
        assert_eq!((a.zone, a.stop, st(&a, "fz")), (Zone::Never, None, State::Over));
        // vc 75.4 under a window from 100 in steel: built-up edge
        let a = zone(&ZoneIn { window: Window { vc: Some((100.0, 200.0)), fz: None }, ..base() });
        assert_eq!((a.zone, st(&a, "vc")), (Zone::Never, State::Over));
        assert!(a.checks.iter().any(|k| k.what == "vc" && k.why == "bue"));
        // the same speed in aluminium: the source names steel, so only unknown
        let a = zone(&ZoneIn { material: "aluminium".into(), window: Window { vc: Some((100.0, 200.0)), fz: None }, ..base() });
        assert_eq!(st(&a, "vc"), State::Unknown);
        // over the window's top: tool life is not in the data, unknown
        let a = zone(&ZoneIn { window: Window { vc: Some((20.0, 60.0)), fz: None }, ..base() });
        assert_eq!(st(&a, "vc"), State::Unknown);
    }

    #[test]
    fn zone_outside_the_data_is_unknown() {
        for c in [ZoneIn { tool: "BALL_6".into(), ..base() }, ZoneIn { tool: "DRILL_8.5".into(), ..base() },
                  ZoneIn { material: "unobtainium".into(), ..base() }, ZoneIn { ae: 20.0, ..base() }, ZoneIn { fz: 0.0, ..base() }] {
            let a = zone(&ZoneIn { limits: Limits { power: Some(0.01), torque: Some(0.01), force: Some(1.0) }, ..c });
            assert_eq!(a.zone, Zone::Unknown, "{:?}", a.checks); assert!(a.forces.is_none()); assert_eq!(a.stop, None);
        }
        let j = zone_json(r#"{"material":"steel","tool":"ENDMILL_12","d":12,"fz":0.1,"n":2000,"ae":6,"ap":5,"limits":{"force":700}}"#);
        let v: Value = serde_json::from_str(&j).unwrap();
        assert_eq!(v["zone"], "never"); assert_eq!(v["stop"], "snap");
        assert!((v["forces"]["force"].as_f64().unwrap() - 766.25).abs() / 766.25 < TOL);
        // the same cut given as the table feed: vf 600 = 0.1 × 3 × 2000
        let v: Value = serde_json::from_str(&zone_json(r#"{"material":"steel","tool":"ENDMILL_12","d":12,"vf":600,"n":2000,"ae":6,"ap":5}"#)).unwrap();
        near("vf -> fz", v["fz"].as_f64().unwrap(), 0.1); assert_eq!(v["teeth"], 3.0);
        let j = zone_json(r#"{"material":"steel","tool":"BALL_6","d":6,"fz":0.1,"n":2000,"ae":3,"ap":1}"#);
        let v: Value = serde_json::from_str(&j).unwrap();
        assert_eq!(v["zone"], "unknown"); assert!(v["forces"].is_null()); assert!(v["hm"].is_null());
    }
}
