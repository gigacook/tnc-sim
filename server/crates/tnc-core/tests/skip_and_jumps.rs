//! Optional block skip (manual 11.6, p. 415) and FN 9-12 jumps inside subprograms (10.6, p. 364; 9.2, p. 342-343).
//! Anonymous reduced programs in the shape a TNC 430 writes its own listings.

use tnc_core::{opts_from_json, run};

fn go(text: &str, opts: &str) -> tnc_core::Run { run(text, &opts_from_json(opts)) }
fn errs(r: &tnc_core::Run) -> Vec<String> { r.errors.iter().map(|(_, m)| m.clone()).collect() }
/// the block numbers (as the control shows them) in the order they ran
fn ran(r: &tnc_core::Run) -> Vec<i64> {
    r.compiled.exec.iter().filter_map(|&i| r.blocks[i].n).map(|n| n as i64).collect()
}

const SKIP: &str = "0  BEGIN PGM SKIP MM\n\
1  BLK FORM 0.1 Z X+0 Y+0 Z-20\n\
2  BLK FORM 0.2 X+100 Y+100 Z+0\n\
3  TOOL CALL 1 Z S1000\n\
/4  L Z+50 R0 FMAX\n\
5 /L Z+40 R0 FMAX\n\
/STOP\n\
7  L Z+30 R0 FMAX\n\
8  END PGM SKIP MM\n";

#[test]
fn skip_blocks_parse_in_every_form_and_keep_the_slash() {
    let r = go(SKIP, "{}");
    assert!(errs(&r).is_empty(), "{:?}", errs(&r));
    let b: Vec<&tnc_core::val::Block> = r.blocks.iter().filter(|b| b.raw.starts_with('/')).collect();
    assert_eq!(b.iter().map(|b| b.raw.as_str()).collect::<Vec<_>>(), ["/L Z+50 R0 FMAX", "/L Z+40 R0 FMAX", "/STOP"]);
    assert_eq!(b.iter().map(|b| b.n.unwrap() as i64).collect::<Vec<_>>(), [4, 5, 6]);
}

#[test]
fn skip_off_runs_the_slash_blocks_skip_on_leaves_them_out() {
    let off = go(SKIP, "{}");
    assert_eq!(off.compiled.moves.iter().map(|m| m.to.z).collect::<Vec<_>>(), [50.0, 40.0, 30.0]);
    let on = go(SKIP, r#"{"block_skip": true}"#);
    assert_eq!(on.compiled.moves.iter().map(|m| m.to.z).collect::<Vec<_>>(), [30.0]);
    assert!(!ran(&on).contains(&4) && !ran(&on).contains(&6));
}

#[test]
fn skip_does_not_work_for_tool_def() {
    let p = "0  BEGIN PGM TD MM\n/1  TOOL DEF 7 L+50 R+6\n2  TOOL CALL 7 Z S1000\n3  L X+10 R0 FMAX\n4  END PGM TD MM\n";
    let on = go(p, r#"{"block_skip": true}"#);
    assert!(errs(&on).is_empty(), "{:?}", errs(&on));
    assert_eq!(on.compiled.moves[0].tool_r, 6.0);
}

/// a subprogram whose loop jumps back to its own label, called once from inside another subprogram and once directly
const LOOP: &str = "0  BEGIN PGM LOOP MM\n\
1  TOOL CALL 1 Z S1000\n\
2  Q1 = 3\n\
3  CALL LBL 1\n\
4  Q1 = 2\n\
5  CALL LBL 101\n\
6  L Z+100 R0 FMAX M2\n\
7  LBL 1\n\
8  Q9 = 0\n\
9  LBL 101\n\
10  L IX+1 R0 F100\n\
11  Q1 = Q1 - 1\n\
12  FN 11: IF +Q1 GT +0 GOTO LBL 101\n\
13  LBL 0\n\
14  END PGM LOOP MM\n";

#[test]
fn jump_back_to_the_called_label_loops() {
    let r = go(LOOP, "{}");
    assert!(errs(&r).is_empty(), "{:?}", errs(&r));
    // 3 passes through CALL LBL 1, 2 through CALL LBL 101, then the M2 block
    let xs: Vec<f64> = r.compiled.moves.iter().map(|m| m.to.x).collect();
    assert_eq!(&xs[..5], [1.0, 2.0, 3.0, 4.0, 5.0]);
    assert_eq!(r.compiled.moves.len(), 6);
    assert_eq!(*ran(&r).last().unwrap(), 6);
}

#[test]
fn a_subprogram_may_jump_anywhere_and_returns_at_lbl_0() {
    let p = "0  BEGIN PGM OUT MM\n\
1  TOOL CALL 1 Z S1000\n\
2  CALL LBL 1\n\
3  L Z+100 R0 FMAX M2\n\
4  LBL 1\n\
5  FN 9: IF +0 EQU +0 GOTO LBL 2\n\
6  L X+99 R0 FMAX\n\
7  LBL 0\n\
8  LBL 2\n\
9  L X+5 R0 FMAX\n\
10  LBL 0\n\
11  END PGM OUT MM\n";
    let r = go(p, "{}");
    assert!(errs(&r).is_empty(), "{:?}", errs(&r));
    assert_eq!(r.compiled.moves.iter().map(|m| (m.to.x, m.to.z)).collect::<Vec<_>>(), [(5.0, 0.0), (5.0, 100.0)]);
}

#[test]
fn a_jump_out_of_a_repeating_section_is_still_refused() {
    let p = "0  BEGIN PGM REP MM\n\
1  TOOL CALL 1 Z S1000\n\
2  Q1 = 0\n\
3  LBL 1\n\
4  Q1 = Q1 + 1\n\
5  FN 11: IF +Q1 GT +1 GOTO LBL 2\n\
6  CALL LBL 1 REP 2\n\
7  LBL 2\n\
8  L X+5 R0 FMAX\n\
9  END PGM REP MM\n";
    let r = go(p, "{}");
    assert_eq!(errs(&r), ["JUMP TO LABEL NOT PERMITTED"]);
}

#[test]
fn a_wrapped_comment_keeps_the_listing_numbers() {
    let p = "0  BEGIN PGM WRAP MM\n1  ; a long comment that the control wraps ~\n    and goes on here\n2  TOOL CALL 1 Z S1000\n/3  STOP\n4  END PGM WRAP MM\n";
    let r = go(p, "{}");
    assert!(errs(&r).is_empty(), "{:?}", errs(&r));
    let ns: Vec<Option<i64>> = r.blocks.iter().filter(|b| !b.raw.is_empty()).map(|b| b.n.map(|n| n as i64)).collect();
    assert_eq!(ns, [Some(0), Some(1), Some(1), Some(2), Some(3), Some(4)]);
}
