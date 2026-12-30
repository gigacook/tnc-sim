// KitAccount.tsx - the /konto route of the web app (both editions): the kit's account screens. With a tnc-server behind
// the page they use its accounts (adapter tnc-server); on a static host (GitHub Pages) a profile in this browser (local).
// The machine (/work) and the simulator never need it. Styled by brand-scoped.css, so nothing leaks into the workspace.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { KitMode } from './accounts';
import { sharedKit } from './follow-plan';
import { mountAccount } from './mount-account';
import { tncFooter } from './pages';
import { KIT_STRINGS } from './strings';
import { SITE_URL } from './site';
import { FOOTER_CSS } from '../kit/footer/footer';
import { Help } from '../components/Help';
import { htmlLang } from '../lib/bridge';
import { useArrival, useHtmlLang, usePageName } from '../lib/page';
import { browserStore, readSettings } from '../lib/settings';
import './brand-scoped.css';
import './kit-account.css';

export function KitAccount() {
  const host = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  // the language chosen in the simulator or in Play, as on every page of the shell
  const [lang] = useState(() => readSettings(browserStore()).lang);
  const t = KIT_STRINGS[lang];
  useHtmlLang(htmlLang(lang));
  usePageName(t.account);
  const { main } = useArrival('/konto');
  const kitLang = lang === 'sv' ? 'sv' : 'en'; // the kit speaks sv and en
  const [state, setState] = useState<'wait' | KitMode | 'error'>('wait');
  useEffect(() => {
    let undo: (() => void) | undefined;
    let gone = false;
    sharedKit()
      .then(async ({ kit, mode }) => {
        if (gone || !host.current) return;
        undo = await mountAccount(host.current, kit, mode, kitLang);
        setState(mode);
      })
      .catch(() => setState('error'));
    return () => {
      gone = true;
      undo?.();
    };
  }, [kitLang]);
  // the site is dark (the kit pages carry data-theme="dark"): so is this route, down to the page background and scrollbars
  useEffect(() => {
    const root = document.documentElement;
    const had = root.getAttribute('data-theme');
    root.setAttribute('data-theme', 'dark');
    return () => (had === null ? root.removeAttribute('data-theme') : root.setAttribute('data-theme', had));
  }, []);
  // the footer bar (the kit's own escaped markup); its links point at the public site's kit pages, absolute because
  // this route lives under any base
  useEffect(() => {
    if (foot.current) foot.current.innerHTML = tncFooter(kitLang, '').replace(/href="(?!https?:|mailto:|#)([^"]*)"/g, (_m, h: string) => `href="${SITE_URL}${h}"`);
  }, [kitLang]);
  return (
    <div className="kit-scope kit-account-page" data-theme="dark" data-mode={state}>
      <main className="kit-account-main" ref={main} tabIndex={-1} aria-label={t.account}>
        <p>
          <Link className="gc-btn gc-btn--plain" to="/work">{t.back}</Link>
        </p>
        <div className="with-help">
          <h1>{t.account}</h1>
          {t.note && <Help about={t.account}>{t.note}</Help>}
        </div>
        {state === 'wait' && <p role="status">{t.loading}</p>}
        {state === 'error' && <p role="alert">{t.noJs}</p>}
        <div ref={host} lang={kitLang} />
      </main>
      <style>{FOOTER_CSS}</style>
      <div ref={foot} lang={kitLang} />
    </div>
  );
}
