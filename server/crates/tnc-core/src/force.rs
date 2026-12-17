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
fn pair(o: &mut crate::val::Obj, k: &str, p: (f64, f64)) { o.raw(k, |w| { w.push('['); crate::val::num(w, p.0); w.push(','); crate::val::num(w, p.1); w.push(']'); }); }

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
}
