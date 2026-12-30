#!/usr/bin/env node
/* The listing of a long program holds rows only where they are in sight (sim/ui.js renderPieces); the operator must not notice:
 *   node tests/ui/long-listing.mjs          after python3 build.py
 * The cursor, the scroll position, the text of every row on the way through, an edit, block skip, the REP countdown, a fault mark,
 * the browser's own search, the way back from PGM MGT, and the same on a phone, where the page scrolls and blocks wrap. */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const URL_ = pathToFileURL(fileURLToPath(new URL('../../index.html', import.meta.url))).href;
let passed = 0; const failed = [];
const ok = (v, what, got) => { if (v) passed++; else failed.push(what); console.log(`  ${v ? 'ok   ' : 'FAIL '} ${what}${v || got === undefined ? '' : '  (' + JSON.stringify(got) + ')'}`); };
const moves = (n) => Array.from({ length: n }, (_, i) => `${i % 50 ? '' : '/'}L X+${i % 90} Y+${(i * 7) % 70}${i % 97 ? '' : ' ; a long remark behind the block that has to wrap on a narrow screen, number ' + i}`);
const TEXT = ['BEGIN PGM LONG MM', 'BLK FORM 0.1 Z X+0 Y+0 Z-20', 'BLK FORM 0.2 X+100 Y+80 Z+0', 'TOOL CALL 5 Z S3000', 'L Z+50 R0 FMAX M3', 'L Z-1 F500', ...moves(2500), 'LBL 1', 'L IX+1', 'CALL LBL 1 REP 3/3', ...moves(500), 'L Z+50 R0 FMAX M2', 'END PGM LONG MM'].join('\n');

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const phone of [false, true]) {
  const L = phone ? '390 px' : '1440 px', page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: phone, isMobile: phone }), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.setItem('tnc.settings.v1', JSON.stringify({ v: 1, lang: 'en', setup: 1, decimal: 'point' })); } catch {} });
  await page.goto(URL_); await page.waitForFunction(() => document.querySelectorAll('#plist .blk').length > 5, null, { timeout: 60000 });
  await page.evaluate((t) => { TNC_TIER.set('paid'); TNC_UI.open('LONG.H', t); }, TEXT);
  if (phone) await page.click('#mt-pgm');
  const paint = () => page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))); }));
  /* the rows in sight: each says what its block says, they follow each other without a hole, and the highlighted one is there */
  const sight = () => page.evaluate((phone) => {
    const S = TNC_UI.state, B = S.res.blocks, box = phone ? { top: document.getElementById('mtabs').getBoundingClientRect().bottom, bottom: document.getElementById('dock').getBoundingClientRect().top } : document.getElementById('crt').getBoundingClientRect();
    const rows = [...document.querySelectorAll('#plist .blk')], seen = rows.map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.bottom > box.top && x.r.top < box.bottom);
    const cur = rows.filter((e) => e.classList.contains('cur')), at = cur[0] && cur[0].getBoundingClientRect(), i0 = seen.length ? +seen[0].e.dataset.i : -1;
    return { n: seen.length, first: i0, rows: rows.length, text: seen.every((x, k) => { const b = B[i0 + k]; return +x.e.dataset.i === i0 + k && x.e.querySelector('.bt').textContent.replace(/ \([^)]*\)$| left out.*$/i, '').replace(/REP \d\/\d/, 'REP').replace('F MAX', 'FMAX').startsWith(b.raw.replace(/REP \d\/\d/, 'REP')) && x.e.querySelector('.bn').textContent === (b.n == null || b.indent ? '' : String(b.n)); }),
      filled: seen.length > 0 && (seen[0].r.top <= box.top + 40 || i0 === 0) && (seen.at(-1).r.bottom >= box.bottom - 40 || i0 + seen.length === B.length),
      cur: cur.map((e) => +e.dataset.i), cursor: S.cursor, curIn: !!at && at.bottom > box.top && at.top < box.bottom };
  }, phone);
  const good = (s) => s.filled && s.text, onCur = (s) => s.cur.length === 1 && s.cur[0] === s.cursor && s.curIn;
  let s = await sight(); ok(good(s), `${L}: the first rows are there and right`, s); ok(s.rows < 1000, `${L}: only a part of the 3,010 blocks holds rows`, s.rows);
  await page.keyboard.press('1');
  for (const [k, what, want] of [['End', 'End', 3012], ['Home', 'Home', 0]]) { await page.keyboard.press(k); await paint(); s = await sight(); ok(good(s) && onCur(s) && Math.abs(s.cursor - want) < 4, `${L}: ${what}: the cursor's row is in sight, every row around it right`, s); }
  let bad = null; for (let i = 0; i < 130; i++) { await page.keyboard.press('ArrowDown'); if (i % 13 === 0) { s = await sight(); if (!good(s) || !onCur(s)) bad ||= s; } }
  ok(!bad && (await sight()).cursor === 130, `${L}: 130 times arrow down, over the seam between two pieces`, bad);
  bad = null; for (const f of [0.2, 0.55, 0.9, 0.4, 1, 0]) {
    await page.evaluate(([f, phone]) => { const c = document.getElementById('crt'), d = document.scrollingElement; if (phone) d.scrollTop = (d.scrollHeight - innerHeight) * f; else c.scrollTop = (c.scrollHeight - c.clientHeight) * f; }, [f, phone]);
    await paint(); await paint(); s = await sight(); if (!good(s)) bad ||= { f, ...s }; if (s.rows > 1200) bad ||= { f, rows: s.rows };
  }
  ok(!bad, `${L}: scrolled anywhere by hand: rows there, in order, right; those left behind are given back`, bad);
  /* a click, an edit, undo */
  const click = (i) => page.evaluate((i) => { const c = document.getElementById('crt'), n = TNC_UI.state.res.blocks.length, d = document.scrollingElement, q = () => document.querySelector(`#plist .blk[data-i="${i}"]`);
    if (!q()) { const p = document.getElementById('plist').children[Math.floor(i / 100)]; p.scrollIntoView(); (c.scrollHeight > c.clientHeight ? c : d).dispatchEvent(new Event('scroll', { bubbles: true })); } if (!q()) return n; q().click(); return TNC_UI.state.cursor; }, i);
  ok((await click(1500)) === 1500, `${L}: a click on a row far down takes it`); await paint();
  await page.keyboard.press('d'); await paint(); s = await sight(); ok(good(s) && onCur(s), `${L}: a block deleted: the rows after it moved up, with their numbers`, s);
  await page.keyboard.press('Control+z'); await paint(); s = await sight(); ok(good(s) && onCur(s), `${L}: undo`, s);
  /* PGM MGT over it and back */
  await page.keyboard.press('m'); await page.keyboard.press('Escape'); await paint(); s = await sight(); ok(good(s), `${L}: back from PGM MGT`, s);
  /* repeats counted in the row, single block */
  const CALL = await page.evaluate(() => TNC_UI.state.res.blocks.findIndex((b) => /^CALL LBL/.test(b.raw)));
  await page.keyboard.press('3'); await click(CALL); await paint(); const reps = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Space'); await paint(); await page.waitForTimeout(90); reps.push(await page.evaluate((i) => document.querySelector(`#plist .blk[data-i="${i}"]`)?.textContent.match(/REP\s*(\S+)/)?.[1] + ' at ' + TNC_UI.state.k, CALL)); }
  s = await sight(); ok(['3/3', '3/2', '3/1', '3/0'].filter((r) => reps.some((x) => x.startsWith(r))).length >= 3 && good(s) && onCur(s), `${L}: SINGLE-BLOCK through a repeat: the row counts down`, reps);
  /* block skip */
  await page.evaluate(() => { TNC_SETTINGS.set({ skip: true }); }); await click(2006); await paint();
  const dim = await page.evaluate(() => { const S = TNC_UI.state, ran = new Set(S.res.exec); return [...document.querySelectorAll('#plist .blk')].filter((e) => S.res.blocks[+e.dataset.i].raw.startsWith('/')).map((e) => e.classList.contains('leftout') && !!e.querySelector('.sr-only') && !ran.has(+e.dataset.i)); });
  ok(dim.length > 0 && dim.every(Boolean), `${L}: block skip: the marked rows are dimmed and say so`, dim); await page.evaluate(() => { TNC_SETTINGS.set({ skip: false }); });
  /* the browser's own search */
  if (!phone) { await page.keyboard.press('Home'); await page.evaluate(() => { document.getElementById('crt').scrollTop = 0; getSelection().removeAllRanges(); }); await paint();
    const hit = await page.evaluate(async () => { const f = window.find('number 2425'); await new Promise((r) => setTimeout(r, 300)); return { f, row: getSelection().anchorNode?.parentElement?.closest('#plist') != null }; });
    ok(hit.f && hit.row, `${L}: the browser's search finds a block that has no row yet`, hit); }
  /* a fault far down keeps its mark; back to a short program: all rows, as ever */
  await page.evaluate((t) => { TNC_UI.open('LONG.H', t.replace('L IX+1', 'L IX+1 QQ')); }, TEXT); await click(2507); await paint();
  ok(await page.evaluate(() => { const i = TNC_UI.state.res.blocks.findIndex((b) => b.error); return i > 0 && document.querySelector(`#plist .blk[data-i="${i}"]`)?.classList.contains('err'); }), `${L}: the block with a fault is marked`);
  await page.evaluate(() => { TNC_UI.open('SHORT.H', 'BEGIN PGM SHORT MM\nTOOL CALL 5 Z S3000\nL Z+50 R0 FMAX M3\nEND PGM SHORT MM'); }); await paint();
  ok(await page.evaluate(() => document.getElementById('plist').children.length === TNC_UI.state.res.blocks.length), `${L}: a short program after it: one row for every block`);
  ok(!errors.length, `${L}: no page error`, errors); await page.close();
}
await browser.close();
console.log(`\nlong listing: ${passed} passed, ${failed.length} failed`); for (const f of failed) console.log('  failed: ' + f);
process.exitCode = failed.length ? 1 : 0;
