/* ==========================================================================
 * TNC 426 simulator  --  tier.js
 * The plan tier the simulator runs in (P3 part 2, "the old machine"): 'free' or 'paid'.
 *
 *   free   real time only, as if you stood at the machine: 1x, no fast forward, no jump to a block
 *          (no scrubbing, no moving the machine by picking a block). Jobs 1 and 2.
 *   paid   fast forward to 50x and MAX, jump to a block. All jobs.
 *   The tool changer works in both; changing by hand is a setting (settings.js `hand`).
 *
 * Where the tier comes from: never from here. The plan is the account kit's (web/src/kit-tnc: pickKit, then
 * kit.plans.can('no-wait'), the same call the kit's friction uses to tell paid from free). The web app around the page
 * asks it and sends {type:'tnc:plan', paid} over the bridge (bridge.js), which calls set(). Nobody to ask = free:
 * the offline single file and /sim/ on its own have no account, and the kit counts "no session" as free.
 * A gate is a kindness, not a lock on a secret: the file is public (MIT); set() is also what the tests call.
 *
 * Two sources, one answer: `host` (the tnc:plan message, and every set() without {from:'code'}) and `code` (a personal
 * code on this browser, unlock.js, set(t, {from:'code'})). Paid when either is paid; source() says which ('host' first,
 * then 'code', '' when free). With no code active, set('free') behaves exactly as before.
 * ========================================================================== */
(function (root) {
  'use strict';
  var host = 'free', code = 'free', tier = 'free', fns = [];
  var api = {
    /* speeds each tier may use; 0 = MAX (runs to the end or the first crash) */
    SPEEDS: { free: [1], paid: [1, 4, 16, 50, 0] },
    get: function () { return tier; },
    paid: function () { return tier === 'paid'; },
    source: function () { return host === 'paid' ? 'host' : code === 'paid' ? 'code' : ''; },
    set: function (t, how) {
      t = t === 'paid' ? 'paid' : 'free';
      if (how && how.from === 'code') code = t; else host = t;
      t = host === 'paid' || code === 'paid' ? 'paid' : 'free';
      if (t === tier) return tier;
      tier = t;
      fns.slice().forEach(function (fn) { try { fn(tier, how || {}); } catch (e) { if (typeof console !== 'undefined') console.warn('tier listener', e); } });
      return tier;
    },
    on: function (fn) { fns.push(fn); return function () { fns = fns.filter(function (f) { return f !== fn; }); }; },
    speedOk: function (v) { return api.SPEEDS[tier].indexOf(v) >= 0; }
  };
  root.TNC_TIER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
