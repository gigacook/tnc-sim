import { useEffect, useReducer } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { useDisclosure } from '../lib/disclosure';
import { PAGE_LANG, PageName, useArrival, useHtmlLang, words } from '../lib/page';

type Named = { name: string; times: number };

export function Layout() {
  const { user, info, signOut } = useAuth();
  // phones: the page links fold behind a Menu button (disclosure); wide screens show them inline
  const { open, setOpen, toggle } = useDisclosure();
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page is the trigger; the path is not read here
  useEffect(() => setOpen(false), [pathname, setOpen]);
  useHtmlLang(PAGE_LANG);
  const { main, inside } = useArrival(pathname);
  // the first name after a load is the document's title, which the browser says itself; every later one is said here
  const [page, name] = useReducer((p: Named, to: string): Named => (to === p.name ? p : { name: to, times: p.times + 1 }), { name: '', times: 0 });

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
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
          <span aria-hidden="true">☰</span> Menu
        </button>
        <nav id="site-nav" aria-label="Pages" className={open ? 'open' : undefined}>
          <NavLink to="/library" end>
            Programs
          </NavLink>
          <NavLink to="/work">Machine</NavLink>
          <NavLink to="/tools">Tool tables</NavLink>
          <NavLink to="/account">Account</NavLink>
          {__TNC_ADMIN__ && user?.role === 'admin' &&<NavLink to="/admin">Users</NavLink>}
        </nav>
        <div className="topbar-right">
          {info && !info.interpreter && (
            <span className="badge warn" title="Programs are stored but not checked">
              interpreter off
            </span>
          )}
          <span className="muted">{user?.name}</span>
          {!info?.local && (
            <button type="button" className="ghost" onClick={signOut}>
              Sign out
            </button>
          )}
        </div>
      </header>
      <main className="content" id="main" tabIndex={-1} ref={main}>
        <PageName value={name}>
          <Outlet />
        </PageName>
      </main>
      <p className="sr-only" role="status" lang={words().lang}>
        {inside || page.times > 1 ? page.name : ''}
      </p>
    </div>
  );
}
