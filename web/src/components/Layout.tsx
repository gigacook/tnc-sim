import { useEffect, useReducer } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { useDisclosure } from '../lib/disclosure';
import { PageName, useArrival, useHtmlLang, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { Help } from './Help';

type Named = { name: string; times: number };

export function Layout() {
  const { user, info } = useAuth();
  // phones: the page links fold behind a Menu button (disclosure); wide screens show them inline
  const { open, setOpen, toggle } = useDisclosure();
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page is the trigger; the path is not read here
  useEffect(() => setOpen(false), [pathname, setOpen]);
  const { t } = words();
  const { p, lang } = pageWords();
  useHtmlLang(lang);
  const { main, inside } = useArrival(pathname);
  // the first name after a load is the document's title, which the browser says itself; every later one is said here
  const [page, name] = useReducer((p: Named, to: string): Named => (to === p.name ? p : { name: to, times: p.times + 1 }), { name: '', times: 0 });

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {p.skip}
      </a>
      <header className="topbar">
        <NavLink to="/library" className="brand">
          <img src="/favicon.svg" alt="" width={22} height={22} />
          <span>TNC Library</span>
        </NavLink>
        <button
          ref={toggle}
          type="button"
          className="ghost nav-toggle"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((o) => !o)}
        >
          <span aria-hidden="true">{open ? '×' : '☰'}</span> {p.menu}
        </button>
        <nav id="site-nav" aria-label={p.pages} className={open ? 'open' : undefined}>
          <NavLink to="/library" end>
            {t.library}
          </NavLink>
          <NavLink to="/work">{p.machine}</NavLink>
          <NavLink to="/tools">{t.tools}</NavLink>
          <NavLink to="/account">{t.account}</NavLink>
          {__TNC_ADMIN__ && user?.role === 'admin' && <NavLink to="/admin">{t.users}</NavLink>}
        </nav>
        {info && !info.interpreter && (
          <div className="topbar-right with-help">
            <span className="badge warn">{p.unchecked}</span>
            <Help about={p.checkOff}>{p.checkOffWhy}</Help>
          </div>
        )}
      </header>
      <main className="content" id="main" tabIndex={-1} ref={main}>
        <PageName value={name}>
          <Outlet />
        </PageName>
      </main>
      <p className="sr-only" role="status">
        {inside || page.times > 1 ? page.name : ''}
      </p>
    </div>
  );
}
