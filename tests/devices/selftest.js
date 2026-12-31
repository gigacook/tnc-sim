/* Runs inside the page on a real phone browser (tests/devices/run.mjs puts it into the page it serves) and posts what it saw. */
(async () => {
  const out = [], ok = (c, what, d) => out.push({ ok: !!c, what, d: d == null ? '' : String(d) }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { let v = null; try { v = f(); } catch (e) { /* not there yet */ } if (v) return v; if (Date.now() > end) return null; await wait(200); } };
  const errors = window.__errors || [], $ = (s) => document.querySelector(s), tap = (el) => { el.scrollIntoView({ block: 'nearest' }); el.click(); };
  const post = (kind, body) => fetch('/result?' + kind, { method: 'POST', body: JSON.stringify(body) });
  // a picture can take minutes on a slow machine, longer than a browser waits for an answer: ask until it is taken
  const shot = async (name) => { await post('shot', { name }); await until2(async () => (await (await fetch('/taken?' + name)).text()) === 'yes', 300000); };
  const until2 = async (f, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await f()) return true; } catch (e) { /* ask again */ } await wait(1000); } return false; };
  // how much of the middle of the 3-D view is something other than the background: the part fills it, a broken drawing leaves crumbs
  const covered = () => { const U = TNC_UI, c = U.renderer.domElement, x = Object.assign(document.createElement('canvas'), { width: 80, height: 80 }).getContext('2d', { willReadFrequently: true });
    if (U.render) U.render(U.scene, U.camera); else U.renderer.render(U.scene, U.camera); // the view is still when nothing moves, and an old picture cannot be read
    x.drawImage(c, c.width * 0.3, c.height * 0.35, c.width * 0.4, c.height * 0.35, 0, 0, 80, 80); const d = x.getImageData(0, 0, 80, 80).data; let hit = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 2] > d[i] + 12) hit++; return hit / 6400; };
  // the phone's own graphics without any of our code: one triangle over the whole canvas must colour the middle
  const bare = (antialias) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('webgl2', { antialias }); if (!g) return 'no webgl2'; const p = g.createProgram();
    for (const [k, s] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}'], [g.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float;out vec4 o;void main(){o=vec4(0.,1.,0.,1.);}']]) { const h = g.createShader(k); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); }
    g.linkProgram(p); g.useProgram(p); g.clearColor(1, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3); const x = document.createElement('canvas').getContext('2d'); x.drawImage(c, 0, 0); const d = x.getImageData(20, 20, 1, 1).data; return d[1] > 200 && d[0] < 50 ? 'draws' : 'BROKEN ' + [...d]; };
  try {
    const t0 = performance.now();
    ok(await until(() => document.querySelectorAll('#plist .blk').length > 5, 120000), 'the listing is on screen');
    ok(await until(() => TNC_UI.picture >= 2, 120000), 'the first 3-D picture is drawn', Math.round(performance.now() - t0) + ' ms');
    ok(TNC_ENGINE.ready(), 'the engine (WebAssembly) runs');
    const fits = (where) => ok(document.documentElement.scrollWidth <= innerWidth + 1, where + ': nothing wider than the screen', document.documentElement.scrollWidth + ' of ' + innerWidth);
    fits('start');
    const skip = $('#setup-skip'); if (skip && skip.offsetParent) { tap(skip); await wait(300); }
    ok(getComputedStyle(document.body).color !== 'rgb(0, 0, 0)' && getComputedStyle(document.documentElement).getPropertyValue('--gc-ink').trim(), 'the colours are understood', getComputedStyle(document.body).color);
    await shot('start');
    const gl = TNC_UI.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), smooth = bare(true), plain = bare(false), part = covered();
    ok(part > 0.25, 'the part is visible in the 3-D view', Math.round(part * 100) + ' % of the middle; a bare triangle without our code: smoothing on ' + smooth + ', off ' + plain + '; ' + gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) + ', samples ' + gl.getParameter(gl.SAMPLES));
    const small = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return b.checkVisibility && b.checkVisibility() && r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && Math.min(r.width, r.height) < 24; });
    ok(!small.length, 'no button under 24 px on the first screen', small.map((b) => b.id || b.textContent.trim().slice(0, 20)).join(', '));
    tap($('#b-start'));
    ok(await until(() => TNC_UI.state.running && TNC_UI.state.t > 0.5, 60000), 'the program runs', 't=' + TNC_UI.state.t);
    const f0 = TNC_UI.renderer.info.render.frame; await wait(3000); const fps = (TNC_UI.renderer.info.render.frame - f0) / 3; ok(fps > 0.5, 'pictures follow while it runs', fps.toFixed(1) + ' a second (a simulator without a graphics card)');
    await shot('running');
    document.getElementById('b-gear').click(); document.querySelector('#set-tabs [data-tab="mach"]').click(); await wait(600); ok($('#send-pgm') && $('#m-set').getBoundingClientRect().width <= innerWidth + 1, 'Settings opens and fits'); fits('settings');
    await shot('settings');
    ok(!errors.length, 'no page errors', errors.slice(0, 4).join(' | '));
  } catch (e) { ok(false, 'the self test ran to its end', e && (e.stack || e.message)); }
  await post('done', { ua: navigator.userAgent, size: innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio, out });
})();
