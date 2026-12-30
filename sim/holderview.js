/* ============================================================
   TNC_HOLDERVIEW — hide the tool holder (P3 part 3). Presentation only.
   The setting `holder` (settings.js): 'hide' (default) | 'show' | 'outline'. The holder is not drawn ('hide') or drawn
   as a thin outline ('outline') ALWAYS: running, stopped, single block and test run alike, so a person who chose
   "no holder" never sees it come back (until 2026-12-21 it came back whenever the program stopped).
   The crash check never looks here: the engine checks the holder (codes HOLDER and VICE_HOLDER in
   server/crates/tnc-core/src/sim.rs) from the tool table and the holder size, drawn or not.
   ui.js calls apply() once per frame (and hides the holder's label with it), cycles the setting with the O key and
   shows it as the "Tool holder" choice in Settings, View and effects.
   ============================================================ */
var TNC_HOLDERVIEW = (function () {
  'use strict';
  var MODES = ['show', 'hide', 'outline'];

  /* what the holder looks like: 'solid', 'none' or 'outline' (the setting alone decides; running or not plays no part) */
  function state(mode) {
    if (mode === 'hide') return 'none';
    return mode === 'outline' ? 'outline' : 'solid';
  }

  /* one thin edge outline per mesh of the holder, made the first time it is needed and kept on the holder */
  function outlines(holder, THREE) {
    if (holder.userData.tncOutline) return holder.userData.tncOutline;
    var made = [];
    var mat = new THREE.LineBasicMaterial({ color: 0xa596ff, transparent: true, opacity: 0.4, depthTest: true });   // quiet: the cut is the picture
    holder.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      if (o.userData.tncNoOutline) { made.push({ mesh: o, line: null }); return; }      // too big for a wire drawing (the bodies of the swivel head): its lines would cross the whole view
      var line = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 35), mat);
      line.name = 'holder-outline';
      line.visible = false;
      line.raycast = function () {};
      o.add(line);
      made.push({ mesh: o, line: line });
    });
    holder.userData.tncOutline = made;
    return made;
  }

  /* apply the setting to one holder (THREE.Object3D) for this frame; returns the state drawn */
  function apply(holder, mode, THREE) {
    var s = state(mode);
    if (!holder) return s;
    if (holder.userData.tncHolderState === s) return s;
    holder.userData.tncHolderState = s;
    holder.visible = s !== 'none';
    var lines = s === 'outline' || holder.userData.tncOutline ? outlines(holder, THREE || window.THREE) : [];
    lines.forEach(function (x) {
      if (x.line) x.line.visible = s === 'outline';
      /* an outline only: the mesh itself is not drawn, its children (the outline) are */
      if (x.mesh.material) {
        (Array.isArray(x.mesh.material) ? x.mesh.material : [x.mesh.material]).forEach(function (m) {
          if (m.userData.tncColorWrite === undefined) m.userData.tncColorWrite = m.colorWrite;
          m.colorWrite = s === 'outline' ? false : m.userData.tncColorWrite;
          m.depthWrite = s !== 'outline';
        });
      }
      if (x.mesh.userData.tncShadow === undefined) x.mesh.userData.tncShadow = x.mesh.castShadow;
      x.mesh.castShadow = s === 'outline' ? false : x.mesh.userData.tncShadow;
    });
    return s;
  }

  function next(mode) { return MODES[(MODES.indexOf(mode) + 1) % MODES.length]; }

  return { MODES: MODES, state: state, apply: apply, next: next };
})();
if (typeof module !== 'undefined') module.exports = TNC_HOLDERVIEW;
