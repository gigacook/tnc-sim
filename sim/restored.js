/* ==========================================================================
 * TNC 426 simulator  --  restored.js
 * Functions of the simulator before the redesign (c6e6e7d) that the new interface lost and that come back here,
 * one per entry, each named in docs/FEATURE_MAP.md. Wired through the plugin bus (window.TNC_UI_PLUGINS), never
 * by editing ui.js beyond the one helper it needs.
 *
 *   aiLoaded(name)  the AI view's Load (aigen.js) also writes the loaded program as a numbered listing into
 *                   TNC-SIMULATOR/AI-GEN, the way aiGenerate() did at c6e6e7d ("also saved to TNC-SIMULATOR/AI-GEN").
 *                   Chrome / Edge write into the picked Downloads folder; other browsers download
 *                   TNC-SIMULATOR_AI-GEN_<name> (ui.js download()).
 *
 * Plain browser JS, no modules. Exposes one global: TNC_RESTORED.
 * ========================================================================== */
var TNC_RESTORED = (function () {
  var ui = null;
  var api = {
    aiLoaded: function (name) {
      if (!ui || !name || typeof ui.saveListing !== 'function') return false;
      return ui.saveListing(name, 'AI-GEN');
    }
  };

  if (typeof window !== 'undefined') {
    if (!window.TNC_UI_PLUGINS) window.TNC_UI_PLUGINS = [];
    window.TNC_UI_PLUGINS.push(function (u) { ui = u; });
  }
  return api;
})();
