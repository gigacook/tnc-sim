/* Runs inside the page on a real phone browser (tests/devices/run.mjs puts it into the page it serves) and posts what it saw. */
(async () => {
  const out = [], ok = (c, what, d) => out.push({ ok: !!c, what, d: d == null ? '' : String(d) }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = f(); } catch (e) { /* not there yet */ } if (v) return v; if (Date.now() > end) return null; await wait(200); } };
  const errors = window.__errors || [], $ = (s) => document.querySelector(s), tap = (el) => { el.scrollIntoView({ block: 'nearest' }); el.click(); };
  const post = (kind, body) => fetch('/result?' + kind, { method: 'POST', body: JSON.stringify(body) });
  try {
    const t0 = performance.now();
    ok(await until(() => document.querySelectorAll('#plist .blk').length > 5, 120000), 'the listing is on screen');
    ok(await until(() => TNC_UI.picture >= 2, 120000), 'the first 3-D picture is drawn', Math.round(performance.now() - t0) + ' ms');
    ok(TNC_ENGINE.ready(), 'the engine (WebAssembly) runs');
    const fits = (where) => ok(document.documentElement.scrollWidth <= innerWidth + 1, where + ': nothing wider than the screen', document.documentElement.scrollWidth + ' of ' + innerWidth);
    fits('start');
    const skip = $('#setup-skip'); if (skip && skip.offsetParent) { tap(skip); await wait(300); }
    ok(getComputedStyle(document.body).color !== 'rgb(0, 0, 0)' && getComputedStyle(document.documentElement).getPropertyValue('--gc-ink').trim(), 'the colours are understood', getComputedStyle(document.body).color);
    await post('shot', { name: 'start' }); await wait(4000);
    const small = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return b.checkVisibility && b.checkVisibility() && r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && Math.min(r.width, r.height) < 24; });
    ok(!small.length, 'no button under 24 px on the first screen', small.map((b) => b.id || b.textContent.trim().slice(0, 20)).join(', '));
    tap($('#b-start'));
    ok(await until(() => TNC_UI.state.running && TNC_UI.state.t > 0.5, 60000), 'the program runs', 't=' + TNC_UI.state.t);
    const f0 = TNC_UI.renderer.info.render.frame; await wait(3000); const fps = (TNC_UI.renderer.info.render.frame - f0) / 3; ok(fps > 0.5, 'pictures follow while it runs', fps.toFixed(1) + ' a second (a simulator without a graphics card)');
    await post('shot', { name: 'running' }); await wait(4000);
    document.getElementById('b-gear').click(); document.querySelector('#set-tabs [data-tab="mach"]').click(); await wait(600); ok($('#send-pgm') && $('#m-set').getBoundingClientRect().width <= innerWidth + 1, 'Settings opens and fits'); fits('settings');
    await post('shot', { name: 'settings' }); await wait(4000);
    ok(!errors.length, 'no page errors', errors.slice(0, 4).join(' | '));
  } catch (e) { ok(false, 'the self test ran to its end', e && (e.stack || e.message)); }
  await post('done', { ua: navigator.userAgent, size: innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio, out });
})();
