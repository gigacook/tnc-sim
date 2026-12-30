/* ==========================================================================
 * TNC 426 simulator  --  look.js
 * Cheap visual polish: an environment map so the metal-look materials have
 * something to reflect, correct color pipeline (sRGB + ACES filmic), and a
 * single FXAA pass through the plugin bus's `ui.render` hook to soften the
 * height-field's diagonal stair-stepping. No new UI; nothing to toggle by
 * keyboard. Swappable: delete this file (and its MODULES line) and the
 * simulator renders exactly as it did before, just flatter.
 *
 * Plain browser JS, no modules. Exposes one global: TNC_LOOK.
 * ========================================================================== */
var TNC_LOOK = (function () {
  'use strict';

  var api = { set: function () {} };

  if (typeof window !== 'undefined') {
    (window.TNC_UI_PLUGINS = window.TNC_UI_PLUGINS || []).push(function (ui) {
      var THREE = ui.THREE, renderer = ui.renderer, scene = ui.scene, camera = ui.camera;
      var opts = { fxaa: true };

      /* ---- color pipeline ---- */
      try {
        if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;   // r152+
        else if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
        if (THREE.ACESFilmicToneMapping !== undefined) {
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          // r186's env/lighting defaults render the stock almost pure white and
          // flat; pull exposure down so faces actually shade differently and
          // cut depth reads. Speed over polish -- tuned by eye, not measured.
          renderer.toneMappingExposure = 0.72;
        }
      } catch (e) {}

      /* ---- environment: a plain interior room, ready made (sim/env-room.js; scripts/env-room.mjs says how it is stored) ---- */
      function room(o, bytes) {
        var w = o.w, h = o.h, n = w * h, v = new Uint16Array(n), px = new Uint16Array(n * 4), i = 0, x, y, l, u, c, z;
        for (y = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
          l = x ? v[i - 1] : 0; u = y ? v[i - w] : 0; c = x && y ? v[i - w - 1] : 0; z = bytes[i] | bytes[n + i] << 8;
          v[i] = Math.max(Math.min(l, u), Math.min(Math.max(l, u), l + u - c)) + (z & 1 ? -(z + 1) / 2 : z / 2);
          px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v[i] << o.drop; px[i * 4 + 3] = 15360;   // 1.0
        }
        var t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.CubeUVReflectionMapping);
        t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
        t.onUpdate = function () { t.image.data = null; t.onUpdate = null; };   // on the graphics card now: 6 MB less here
        return t;
      }
      var packed = window.TNC_ENV_ROOM;
      if (packed) {
        ui.lit = false;                   // the first picture waits for it (ui.js)
        let bin = atob(packed.gz), gz = new Uint8Array(bin.length);
        for (let b = 0; b < bin.length; b++) gz[b] = bin.charCodeAt(b);
        delete window.TNC_ENV_ROOM; packed = { w: packed.w, h: packed.h, drop: packed.drop };
        new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(function (buf) {
          scene.environment = room(packed, new Uint8Array(buf));
          scene.environmentIntensity = 0.32;   // the room alone was washing the part flat white
        }).catch(function (e) { console.warn('no environment', e); }).then(function () { ui.lit = true; });
      }

      /* ---- key/fill re-tune ----
       * ui.js multiplies its r128 intensities by Math.PI (LK) for r155+'s
       * physical light units, which is the right call for a scene lit only
       * by directional lights -- but stacked on top of the PMREM room
       * environment above (image-based light hitting every face at once) it
       * blows every face to the same near-white and kills the top/side
       * shading difference that makes the part read as machined metal.
       * ui.js hands these two lights out through the plugin bus precisely so
       * a look-and-feel module can re-tune them; pull them back down. */
      try {
        if (ui.lights && ui.lights.key) ui.lights.key.intensity = 1.05;
        if (ui.lights && ui.lights.fill) ui.lights.fill.intensity = 0.42;
      } catch (e) {}

      /* ---- FXAA, wired through the shared render hook ---- */
      var composer = null, fxaaPass = null;
      try {
        if (THREE.EffectComposer && THREE.RenderPass && THREE.ShaderPass && THREE.FXAAShader) {
          composer = new THREE.EffectComposer(renderer);
          composer.addPass(new THREE.RenderPass(scene, camera));
          if (THREE.OutputPass) composer.addPass(new THREE.OutputPass());   // tone mapping + sRGB before FXAA (r152+)
          fxaaPass = new THREE.ShaderPass(THREE.FXAAShader);
          fxaaPass.renderToScreen = true;
          composer.addPass(fxaaPass);
        }
      } catch (e) { composer = null; fxaaPass = null; }

      function applyRenderHook() {
        if (opts.fxaa && composer) {
          ui.render = function () { composer.render(); };
        } else {
          ui.render = null;               // falls back to renderer.render(scene,camera) in ui.js
        }
      }
      applyRenderHook();
      /* the shader programs of these objects, asked for without waiting; they depend on where the picture is drawn to */
      ui.prepare = function (objects) {
        renderer.setRenderTarget(opts.fxaa && composer ? composer.readBuffer : null);
        renderer.compile({ traverse: function (f) { objects.forEach(f); }, traverseVisible: function () {} }, camera, scene);
        renderer.setRenderTarget(null);
      };

      ui.on('resize', function (r) {
        if (!composer || !fxaaPass) return;
        var w = Math.max(1, r.w), h = Math.max(1, r.h), pr = renderer.getPixelRatio();
        try {
          composer.setPixelRatio(pr);
          composer.setSize(w, h);
          fxaaPass.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
        } catch (e) {}
      });

      api.set = function (o) {
        if (!o) return;
        if (typeof o.fxaa === 'boolean') opts.fxaa = o.fxaa;
        applyRenderHook();
      };
    });
  }

  return api;
})();
if (typeof module !== 'undefined') module.exports = TNC_LOOK;
