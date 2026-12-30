#!/usr/bin/env node
/* The kit wired into the site and the shop (P3 1a), in a real browser on a plain static host:
 *   - every kit page (help, terms, privacy, AI policy, sales, certificate, verify, account; sv and en) answers, has the
 *     kit's footer bar (feedback opens a new GitHub issue, no address invented), and every local link it has resolves;
 *   - the certificate page never claims an accreditation, ISO or a partner, and says nothing is issued yet;
 *   - the local account: create one in this browser, the panel says it lives here, a reload asks for the password,
 *     logging in opens it again; the shop's /konto route uses the same local accounts with no server;
 *   - pictures at 390 and 1440 px: front-door footer, a kit footer, the sales page, the certificate, the account.
 *
 *   python build.py && node scripts/build-site.mjs && npm run build:play && node tests/e2e/kit-pages.mjs
 *   (KIT_SHOTS=<folder> puts the pictures there; else artifacts/kit)
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { checks, launch, requireBuild, ROOT, serve, shots } from './lib.mjs';

const DOCS = join(ROOT, 'docs');
const OUT = process.env.KIT_SHOTS || shots('kit');
mkdirSync(OUT, { recursive: true });
const PAGES = ['help', 'news', 'terms', 'privacy', 'ai-policy', 'sales', 'cert', 'verify', 'account'];
const c = checks('Kit pages, footer bar and local accounts');
const site = await serve(DOCS);
const shop = await serve(requireBuild('play'));
const { browser } = await launch();

async function ctxAt(w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.route(/^https:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); // the page works with nothing from outside
  return ctx;
}

try {
  const ctx = await ctxAt(1440);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
  for (const lang of ['', 'en/']) for (const id of PAGES) {
    const path = `/${lang}${id}/`;
    const res = await page.goto(site.url + path);
    const st = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent ?? '',
      footer: !!document.querySelector('footer.gc-footer-bar'),
      fb: (() => { const f = document.querySelector('.gc-fb__form'); return f ? `${f.method} ${f.action} ${f.querySelector('[type=hidden]')?.name}` : ''; })(),
      links: [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)),
      lang: document.documentElement.lang,
    }));
    c.ok(res.status() === 200 && st.h1 && st.footer, `${path}: answers, has its heading and the footer bar`, JSON.stringify({ status: res.status(), h1: st.h1, footer: st.footer }));
    c.ok(st.fb === 'get https://github.com/gigacook/tnc-sim/issues/new title', `${path}: feedback opens a new GitHub issue (GET, title and body)`, st.fb);
    const broken = st.links.map((h) => new URL(h).pathname).filter((p) => !p.startsWith('/shop/') && !p.startsWith('/sim/'))
      .filter((p) => !existsSync(join(DOCS, ...p.split('/').filter(Boolean), p.endsWith('/') ? 'index.html' : '')));
    c.ok(broken.length === 0, `${path}: every local link resolves`, broken.join(' '));
  }
  // the certificate never claims what is not true (P1 7h), and says nothing is issued yet
  for (const lang of ['', 'en/']) {
    await page.goto(`${site.url}/${lang}cert/`);
    const text = await page.evaluate(() => document.querySelector('main').innerText);
    c.ok(!/accredited|\bISO\b|partner/i.test(text.replace(/ISO 50|SK50/g, '')) && (lang ? /Not open yet/ : /Inte öppet än/).test(text), `/${lang}cert/: no accreditation, ISO or partner claim; it says it is not open yet`);
    await page.goto(`${site.url}/${lang}verify/`);
    c.ok(await page.locator('gc-cert-verify form').count() === 1, `/${lang}verify/: the verify form is there (script ran)`);
  }
  c.ok(errors.length === 0, 'kit pages: no page errors', errors.slice(0, 3).join(' | '));
  await ctx.close();

  // ---- the local account on the site, then the shop's /konto ----
  for (const w of [1440, 390]) {
    const x = await ctxAt(w);
    const p = await x.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${site.url}/en/account/`);
    await p.waitForSelector('gc-account-login form', { timeout: 15000 });
    await p.locator('gc-account-login').evaluate((el) => el.dispatchEvent(new CustomEvent('gc-account-open', { bubbles: true, detail: { view: 'register' } })));
    await p.waitForSelector('gc-account-register:not([hidden]) form');
    await p.fill('gc-account-register [name=name]', `Op ${w}`);
    await p.fill('gc-account-register [name=password]', 'correct horse 1');
    await p.click('gc-account-register [type=submit]');
    const inside = await p.waitForSelector('gc-account-panel:not([hidden])', { timeout: 20000 }).then(() => true, () => false);
    const said = inside ? await p.locator('gc-account-panel').innerText() : '';
    c.ok(inside && /lives in this browser/.test(said), `[${w}] site: a new local account opens its panel, which says it lives in this browser`, said.slice(0, 120));
    await p.screenshot({ path: join(OUT, `account-panel-${w}.png`), fullPage: false });
    await p.reload();
    await p.waitForSelector('gc-account-login:not([hidden]) form', { timeout: 15000 });
    c.ok(await p.locator('gc-account-panel').evaluate((el) => el.hidden), `[${w}] site: after a reload the account asks for the password again (the key is never stored open)`);
    await p.fill('gc-account-login [name=handle], gc-account-login input:not([type=password])', `Op ${w}`);
    await p.fill('gc-account-login [type=password]', 'correct horse 1');
    await p.click('gc-account-login [type=submit]');
    c.ok(await p.waitForSelector('gc-account-panel:not([hidden])', { timeout: 20000 }).then(() => true, () => false), `[${w}] site: logging in opens the panel again`);
    c.ok(errs.length === 0, `[${w}] site account: no page errors`, errs.slice(0, 3).join(' | '));

    // the shop: same accounts code, no server behind it -> local
    await p.goto(`${shop.url}/konto`);
    const shopLogin = await p.waitForSelector('.kit-account-page[data-mode="local"] gc-account-login form', { timeout: 20000 }).then(() => true, () => false);
    c.ok(shopLogin, `[${w}] shop /konto: no server answers, so the account is local and asks to log in`);
    c.ok(await p.locator('.kit-account-page footer.gc-footer-bar').count() === 1, `[${w}] shop /konto: the footer bar is there`);
    const bg = await p.evaluate(() => getComputedStyle(document.querySelector('.kit-account-page')).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
    c.ok(Math.max(...bg) < 60, `[${w}] shop /konto: dark like the site (background rgb(${bg.join(', ')}))`);
    await p.screenshot({ path: join(OUT, `shop-konto-${w}.png`) });
    c.ok(errs.length === 0, `[${w}] shop /konto: no page errors`, errs.slice(0, 3).join(' | '));
    // the machine never needs it: /work opens with no account
    await p.goto(`${shop.url}/work`);
    c.ok(await p.waitForSelector('iframe', { timeout: 20000 }).then(() => true, () => false), `[${w}] shop /work: the machine opens with no account`);

    // pictures of the new screens
    await p.goto(`${site.url}/`);
    await p.locator('footer.gc-footer').scrollIntoViewIfNeeded();
    await p.locator('footer.gc-footer').screenshot({ path: join(OUT, `front-footer-${w}.png`) });
    await p.goto(`${site.url}/help/`);
    await p.locator('footer.gc-footer-bar').screenshot({ path: join(OUT, `kit-footer-${w}.png`) });
    for (const id of PAGES) for (const lang of ['', 'en/']) {
      await p.goto(`${site.url}/${lang}${id}/`);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      c.ok(wide <= 0, `[${w}] /${lang}${id}/: no sideways scroll`, `${wide} px too wide`);
    }
    await p.goto(`${site.url}/en/sales/`);
    await p.screenshot({ path: join(OUT, `sales-${w}.png`), fullPage: true });
    await p.goto(`${site.url}/en/cert/`);
    await p.screenshot({ path: join(OUT, `cert-${w}.png`), fullPage: true });
    await x.close();
  }
} finally {
  await browser.close();
  await site.close();
  await shop.close();
}
process.exit(c.done());
