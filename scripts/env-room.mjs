#!/usr/bin/env node
/* Bakes the light the metal reflects (three.js' RoomEnvironment through its PMREMGenerator) into sim/env-room.js, so that a visitor's
 * graphics card does not work it out at every start (its shader programs alone took 0.6 to 1 s on a first visit).
 *   node scripts/env-room.mjs            only after a new three.js version changed the room or the PMREM layout
 * The room is grey, so one channel is enough. A pixel is a 16-bit half float, kept to 1/256 of its value (finer than a screen shows),
 * stored as the difference to what its neighbours foretell (low bytes, then high bytes), deflated, base64. sim/look.js reads it. */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const ROOT = new URL('../', import.meta.url), HOST = 'http://127.0.0.1/', DROP = 2;   // DROP: mantissa bits left out of 10
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--ignore-gpu-blocklist'] }), page = await browser.newPage();
await page.route(HOST + '**', (r) => {
  const p = new URL(r.request().url()).pathname;
  if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>' });
  return r.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('node_modules/three' + p, ROOT)) });
});
await page.goto(HOST);
const got = await page.evaluate(async () => {
  const T = await import('/build/three.module.js'), { RoomEnvironment } = await import('/examples/jsm/environments/RoomEnvironment.js');
  const renderer = new T.WebGLRenderer(), rt = new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.035), px = new Uint16Array(rt.width * rt.height * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
  const g = []; let grey = true; for (let i = 0; i < px.length; i += 4) { g.push(px[i]); if (px[i] !== px[i + 1] || px[i] !== px[i + 2]) grey = false; }
  return { w: rt.width, h: rt.height, g, grey, three: T.REVISION };
});
await browser.close();
if (!got.grey) throw new Error('the room has colour now: store three channels');
const { w, h } = got, n = w * h, v = got.g.map((x) => (x + (1 << (DROP - 1))) >> DROP), out = Buffer.alloc(n * 2);
for (let i = 0, y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
  const l = x ? v[i - 1] : 0, u = y ? v[i - w] : 0, c = x && y ? v[i - w - 1] : 0, guess = Math.max(Math.min(l, u), Math.min(Math.max(l, u), l + u - c)), d = v[i] - guess, z = d < 0 ? -2 * d - 1 : 2 * d;
  out[i] = z & 255; out[n + i] = z >> 8;
}
const text = gzipSync(out, { level: 9 }).toString('base64'), file = new URL('sim/env-room.js', ROOT);
writeFileSync(file, `/* made by scripts/env-room.mjs from three.js r${got.three} (RoomEnvironment, PMREM): do not edit */\nwindow.TNC_ENV_ROOM = { w: ${w}, h: ${h}, drop: ${DROP}, gz: '${text}' };\n`);
console.log(`${fileURLToPath(file)}  ${w} x ${h}, ${Math.round(text.length / 1024)} KB`);
