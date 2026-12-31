// Settings, Machine and tools, "Send in": a click opens the GitHub form filled in, and before the click nothing leaves the page.
//   node tests/ui/send.mjs        (needs index.html: python build.py)
import { offlineSim } from '../e2e/lib.mjs';
const t = await offlineSim('send in a program or a machine'), { ok } = t;
for (const [width, height] of [[1440, 900], [390, 844]]) {
  const { ctx, page, errors, requests } = await t.open(await t.context({ width, height }));
  await page.evaluate(() => { window.__open = []; window.open = (u) => { window.__open.push(u); return null; }; document.getElementById('b-gear').click(); document.querySelector('#set-tabs [data-tab="mach"]').click(); });
  const note = page.locator('#send-note'); await note.scrollIntoViewIfNeeded();
  ok(await note.isVisible() && /GitHub/.test(await note.textContent()), `${width}: says in sight that it is public`);
  const box = await page.locator('#send-pgm').boundingBox(); ok(box.x >= 0 && box.x + box.width <= width && box.height >= (width < 900 ? 44 : 24), `${width}: the button fits`, JSON.stringify(box));
  ok(!(await page.evaluate(() => __open.length)) && !requests.length, `${width}: nothing is sent before the click`);
  await page.locator('#send-pgm').click(); await page.locator('#send-keep').click(); await page.locator('#send-pgm').click(); await page.locator('#send-mach').click();
  const urls = await page.evaluate(() => __open), q = urls.map((u) => new URL(u));
  ok(urls.length === 3 && q.every((u) => u.origin === 'https://github.com' && u.pathname === '/gigacook/tnc-sim/issues/new' && u.href.length <= 7000), `${width}: three forms on GitHub`, urls.map((u) => u.length).join());
  ok(q[0].searchParams.get('template') === 'program.yml' && q[2].searchParams.get('template') === 'machine.yml', `${width}: the right forms`);
  ok(await page.locator('#send-keep').getAttribute('aria-checked') === 'true', `${width}: the switch shows its state`);
  ok(!/^\s*\d*\s*;/m.test(q[0].searchParams.get('program') || ''), `${width}: no comment lines by default`);
  ok(!errors.length, `${width}: no page errors`, errors.join(' | ')); await ctx.close();
}
await t.finish();
