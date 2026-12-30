/* ============================================================
   The two-axis swivel head in the 3-D view (plugin on the TNC_UI bus). Drawing only: the crash check knows the holder, not
   the head's bodies. Drawn for every machine whose config has `head` (machines.js; today the TNC 430).

   The operator's machine: B is the outer axis, turns about the machine's Y and carries A on its left side (X-). A is the
   inner axis, turns about X (at B0) and holds the spindle. At A0 B0 the tool points to Z-. Both turn right-handed:
     direction of the tool = Ry(B) · Rx(A) · (0, 0, -1)      A-90 B0 -> Y-   A0 B-90 -> X+   A-90 B-90 -> Y-
   One place turns angles into a pose: renderDro() in ui.js poses the tool with rotation (A, B, 0) in the order YXZ, its tip
   on the programmed point. pose() below reads that rotation and hangs the head on the tool, so the two cannot disagree.
   The scene graph is the machine's: head (at the B axis, not turned) > head-b (turns B) > head-a (turns A) > spindle.

   Sizes: the proportions of the operator's own sketch. placeholder HEAD1: he gave "about 250 mm" for both pivots, not
   which distances he meant. Read here as pivotA = A axis to spindle face, along the tool, and pivotB = B axis to spindle
   axis, sideways; with both at 250 the bodies come out within a tenth of his sketch.

   The part always stays in sight: where a body would cover the blank, that piece of the body is not drawn (a test per pixel
   of the ray from the eye to the blank's box), in every view and at every angle.
   The "Tool holder" setting (holderview.js) applies to the head too: shown or hidden; as an
   outline only the spindle nose is drawn, the bodies would run lines across the whole view.
   ============================================================ */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  /* the operator's sketch, in its own units: A axis to spindle face 1.4, B axis to spindle axis 1.55 */
  var SKETCH = { pivotA: 1.4, pivotB: 1.55 };
  var FACE_R = 60, FACE_H = 16;                          // spindle nose: just over the ISO 50 flange (100 mm), under the A body

  /* the head config of a machine, or null: only the arrangement above can be drawn */
  function config(id) {
    var h = ((typeof TNC_MACHINE_CONFIGS !== 'undefined' && TNC_MACHINE_CONFIGS[id]) || {}).head;
    return h && h.inner === 'A' && h.outer === 'B' && h.pivotA > 0 && h.pivotB > 0 ? h : null;
  }

  /* where the B axis is, for a tool of gauge length l with its tip in `tip` (into `out`): the chain above, backwards */
  function pivot(h, side, tip, a, b, l, out) {
    var d = h.pivotA + l, x = side * h.pivotB, y = d * Math.sin(a), z = -d * Math.cos(a);
    return out.set(tip.x - x * Math.cos(b) - z * Math.sin(b), tip.y - y, tip.z + x * Math.sin(b) - z * Math.cos(b));
  }

  function build(THREE, h) {
    var side = h.side === 'right' ? 1 : -1, ua = h.pivotA / SKETCH.pivotA, ub = h.pivotB / SKETCH.pivotB;
    var blank = { lo: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() } };

    /* the cut-away: a fragment is dropped when the eye's ray goes on into the blank's box behind it; a thin rim is dithered */
    function keepPartInSight(shader) {
      shader.uniforms.uBlankLo = blank.lo; shader.uniforms.uBlankHi = blank.hi;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeadW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHeadW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeadW;\nuniform vec3 uBlankLo, uBlankHi;\n' +
        'bool coversBlank(float grow) {\n  vec3 r = vHeadW - cameraPosition, a = (uBlankLo - grow - cameraPosition) / r, b = (uBlankHi + grow - cameraPosition) / r, n = min(a, b), f = max(a, b);\n' +
        '  return min(min(f.x, f.y), f.z) > max(max(max(n.x, n.y), n.z), 1.0);\n}')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' +
          'if (coversBlank(2.0) || (coversBlank(6.0) && mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0)) discard;');
    }
    function material(rough, metal) {
      var m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, envMapIntensity: 0.6 });
      m.onBeforeCompile = keepPartInSight;
      return m;
    }
    /* a cast body: a box with rounded and bevelled edges, w × h in X and Z, d in Y, centred */
    function cast(w, h, d, r) {
      var s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r, bevel = Math.min(r, d) * 0.3;
      s.absarc(x, y, r - bevel, 0, Math.PI / 2); s.absarc(-x, y, r - bevel, Math.PI / 2, Math.PI);
      s.absarc(-x, -y, r - bevel, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r - bevel, Math.PI * 1.5, Math.PI * 2);
      return new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 })
        .translate(0, 0, bevel - d / 2).rotateX(Math.PI / 2);
    }
    function mesh(name, geo, mat, x, y, z) { var m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); return m; }

    var head = new THREE.Group(), B = new THREE.Group(), A = new THREE.Group(), mats = { ram: material(0.5, 0.3), b: material(0.55, 0.25), a: material(0.5, 0.25), nose: material(0.35, 0.8) };
    head.name = 'head'; B.name = 'head-b'; A.name = 'head-a';
    var bw = 2.3 * ub, bh = 2 * ub, bd = 1.5 * ub, aw = Math.max(0.75 * ub, FACE_R * 2), ad = aw, top = 0.9 * ua, low = h.pivotA - FACE_H;
    head.add(mesh('head-ram', cast(1.4 * ub, 0.8 * ub, 3.2 * ub, 0.08 * ub), mats.ram, 0, 0.9 * ub, 1.5 * ub));
    head.add(B); B.add(mesh('head-b-body', cast(bw, bh, bd, 0.14 * ub), mats.b, 0, 0, 0));
    A.position.x = side * h.pivotB; B.add(A);
    A.add(mesh('head-a-body', cast(aw, top + low, ad, 0.12 * ub), mats.a, 0, 0, (top - low) / 2));
    A.add(mesh('head-nose', new THREE.CylinderGeometry(FACE_R - 4, FACE_R, FACE_H, 40).rotateX(-Math.PI / 2), mats.nose, 0, 0, -h.pivotA + FACE_H / 2));

    head.traverse(function (o) { if (o.isMesh && o.name !== 'head-nose') o.userData.tncNoOutline = true; });
    return { h: h, side: side, head: head, B: B, A: A, mats: mats, blank: blank,
      spotsB: spots(bw, bd, bh, side), spotsA: spots(aw, ad, top + low, side), low: low,
      boxB: box(-bw / 2, -bd / 2, -bh / 2, bw / 2, bd / 2, bh / 2), boxA: box(-aw / 2, -ad / 2, -low, aw / 2, ad / 2, top) };
    function box(x0, y0, z0, x1, y1, z1) { return new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); }
  }

  /* where a callout may point at a body: [x, y, z, and the face's normal], four spots on each face, the face toward the
     operator (Y-) first and the spots nearest the tool first */
  function spots(w, d, h, side) {
    var out = [];
    [[0, -1, 0], [side, 0, 0], [-side, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].forEach(function (n) {
      [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(function (c) {
        /* on the flat of each face, clear of the rounded edges; on the ends beside the spindle nose, not under it */
        out.push([w * (n[0] / 2 || side * c[0] * (n[2] ? 0.34 : 0.36)), d * (n[1] / 2 || (n[0] ? c[0] * 0.3 : c[1] * 0.44)), h * (n[2] / 2 || c[1] * 0.45)].concat(n));
      });
    });
    return out;
  }

  /* paint from the environment's own colours (ui.js envColors): B a light casting, A nearly white, the machine's ram in the
     environment's tint, the nose dark steel */
  function paint(m, c) {
    m.b.color.copy(c.ink).lerp(c.tint, 0.5).multiplyScalar(0.6);
    m.a.color.copy(c.ink).multiplyScalar(0.8);
    m.ram.color.copy(c.tint).lerp(c.bg, 0.55);
    m.nose.color.copy(c.ink).lerp(c.bg, 0.6);
  }

  window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || [];
  window.TNC_UI_PLUGINS.push(function (ui) {
    var THREE = ui.THREE, SET = window.TNC_SETTINGS, rig = null, on = false, tool = null, length = 0, colors = null, callouts = null, drawn = '';
    var bodies = [], spot = new THREE.Vector3(), eye = new THREE.Vector3(), way = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
    var toA = new THREE.Matrix4(), toB = new THREE.Matrix4(), work = new THREE.Box3();

    /* the pose of this frame, from the tool as ui.js has just posed it */
    function pose() {
      var r = tool.rotation;
      rig.A.rotation.x = r.x; rig.B.rotation.y = r.y;
      pivot(rig.h, rig.side, tool.position, r.x, r.y, length, rig.head.position);
    }
    function label() {
      if (!callouts) return;
      bodies = [['head.b', rig.B, rig.spotsB, [40, -26], 'var(--gck-accent)'], ['head.a', rig.A, rig.spotsA, [-40, -26], 'var(--gck-success)']].map(function (b) {
        var text = window.TNC_I18N ? TNC_I18N.t(b[0]) : b[0];
        return { outer: b[1] === rig.B, mesh: b[1].children[0], spots: b[2], item: callouts.add(b[0], b[1].children[0], text, { anchor: b[2][0], offset: b[3], color: b[4] }) };
      });
    }
    /* does the box (in the frame of `m`, or the world's) stand between the spot and the eye? round: the cylinder in it */
    function hides(box, m, round) {
      var near = 0, far = 1, k, f, d, t0, t1, a, b, q;
      from.copy(spot); to.copy(eye);
      if (m) { from.applyMatrix4(m); to.applyMatrix4(m); }
      to.sub(from);
      for (k = round ? 2 : 0; k < 3; k++) {
        f = from.getComponent(k); d = to.getComponent(k) || 1e-9; t0 = (box.min.getComponent(k) - f) / d; t1 = (box.max.getComponent(k) - f) / d;
        near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1));
      }
      if (round) {
        a = to.x * to.x + to.y * to.y || 1e-9; b = (from.x * to.x + from.y * to.y) / a; q = b * b - (from.x * from.x + from.y * from.y - box.max.x * box.max.x) / a;
        if (q <= 0) return false;
        near = Math.max(near, -b - Math.sqrt(q)); far = Math.min(far, -b + Math.sqrt(q));
      }
      return near < far;
    }
    /* may the callout point there? The face looks at the eye (not edge-on), the spot is in the picture, and nothing stands in front of it:
       the blank with the vice under it (its jaws reach 25 mm out in Y), the spindle with the holder, the other body */
    function good(body, p) {
      var m = body.mesh.matrixWorld;
      spot.set(p[0], p[1], p[2]).applyMatrix4(m); way.set(p[3], p[4], p[5]).transformDirection(m);
      eye.setFromMatrixPosition(ui.camera.matrixWorld);
      if (way.dot(from.copy(eye).sub(spot).normalize()) < 0.3) return false;
      from.copy(spot).project(ui.camera);
      if (!(Math.abs(from.x) < 0.95 && Math.abs(from.y) < 0.85 && from.z < 1)) return false;
      work.min.copy(rig.blank.lo.value); work.max.copy(rig.blank.hi.value);
      work.min.y -= 25; work.max.y += 25; work.min.z -= 200;
      if (hides(work, null, false)) return false;
      work.min.set(-FACE_R, -FACE_R, -rig.h.pivotA - length); work.max.set(FACE_R, FACE_R, -rig.low);
      return !hides(work, toA, true) && !(body.outer ? hides(rig.boxA, toA, false) : hides(rig.boxB, toB, false));
    }
    /* each callout keeps its spot while that is good, else takes the next good one; without one it is not shown */
    function aim() {
      var i, k, b, ok;
      if (!callouts) return;
      rig.head.updateMatrixWorld(true); toA.copy(rig.A.matrixWorld).invert(); toB.copy(rig.B.matrixWorld).invert();
      for (i = 0; i < bodies.length; i++) {
        b = bodies[i]; ok = drawn === 'solid' && good(b, b.item.anchor);
        for (k = 0; !ok && drawn === 'solid' && k < b.spots.length; k++) if (good(b, b.spots[k])) { b.item.anchor = b.spots[k]; ok = true; }
        b.item.visible = ok;
      }
    }
    ui.on('env', function (e) { colors = e.colors; if (rig) paint(rig.mats, colors); });
    ui.on('settings', function () { if (on) label(); });          // the language may have changed
    ui.on('tool', function (e) { tool = e.group; length = e.entry ? Math.max(1, e.entry.l || 60) : 0; });
    ui.on('scene', function (e) {
      var h = e.rig ? null : config(ui.state.machine);            // a profile with its own rig draws its own head
      on = !!h; callouts = e.callouts || null; bodies = [];
      if (!on) { if (rig) ui.scene.remove(rig.head); return; }
      /* built once and kept beside the scene's rebuilt part (not under it): an edit recompiles nothing here */
      if (rig && rig.h !== h) { ui.scene.remove(rig.head); rig.head.traverse(function (o) { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); rig = null; }
      if (!rig) { rig = build(THREE, h); if (colors) paint(rig.mats, colors); }
      ui.scene.add(rig.head);
      rig.blank.lo.value.set(e.stock.x0, e.stock.y0, e.stock.z0); rig.blank.hi.value.set(e.stock.x1, e.stock.y1, e.stock.z1);
      pose(); label();
    });
    ui.on('tick', function () {
      if (!on || !tool) return;
      pose();
      if (window.TNC_HOLDERVIEW) drawn = TNC_HOLDERVIEW.apply(rig.head, SET ? SET.get('holder') : 'hide', THREE);
      if (ui.state.labels) aim();
    });
  });
})();
