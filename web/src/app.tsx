import { StrictMode, lazy, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link, Navigate, RouterProvider, type RouteObject } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from './lib/api';
import { AuthProvider, useAuth } from './lib/auth';
import './tokens.css';
import { Work } from './pages/Work';
import './styles.css';
import './controls.css';
import { installHelp } from './lib/help';
import { watchKeys } from './lib/keys';
import { ROUTER_BASE } from './lib/base';
import { browserStore, readSettings } from './lib/settings';
import { WORK_STRINGS } from './lib/work-strings';
import { htmlLang } from './lib/bridge';

// The signed-in pages are only useful with a server, so they load on demand: the machine workspace
// (and the Play edition) never pay for the editor, the library or the admin page.
const page = <T extends string>(load: () => Promise<Record<T, ComponentType>>, name: T) => lazy(() => load().then((m) => ({ default: m[name] })));
const Layout = page(() => import('./components/Layout'), 'Layout');
const SignIn = page(() => import('./pages/SignIn'), 'SignIn');
const Library = page(() => import('./pages/Library'), 'Library');
const Program = page(() => import('./pages/Program'), 'Program');
const Tools = page(() => import('./pages/Tools'), 'Tools');
const Account = page(() => import('./pages/Account'), 'Account');
// __TNC_ADMIN__ is a build-time literal (vite.config.ts): the public shop build has no admin chunk or route at all
const Admin = __TNC_ADMIN__ ? page(() => import('./pages/Admin'), 'Admin') : null;
const SharePage = page(() => import('./pages/SharePage'), 'SharePage');
// the kit's account screens (P3 1a): tnc-server accounts behind a server, a profile in this browser without one
const KitAccount = page(() => import('./kit-tnc/KitAccount'), 'KitAccount');

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
    },
  },
});

const wait = <div className="panel-empty">…</div>;

/** Signed-in pages; otherwise the sign-in (or first-account) form. Without a server: a way back to the machine. */
function Private() {
  const { user, loading, info } = useAuth();
  const lang = readSettings(browserStore()).lang;
  const t = WORK_STRINGS[lang];
  if (loading) return <div className="panel-empty" lang={htmlLang(lang)} role="status">{t.connecting}</div>;
  if (!info)
    return (
      <main className="panel-empty error" lang={htmlLang(lang)}>
        <h1>{t.noServer}</h1>
        <p>{t.noServerWhy}</p>
        <p>
          <Link className="button primary" to="/work">
            {t.noServerGo}
          </Link>
        </p>
      </main>
    );
  return <Suspense fallback={wait}>{user ? <Layout /> : <SignIn />}</Suspense>;
}

function AdminOnly() {
  const { user } = useAuth();
  return Admin && user?.role === 'admin' ? <Admin /> : <Navigate to="/library" replace />;
}

/**
 * Start the web shell.
 * @param home where `/` and unknown paths go: `/work` (Business) or `/play` (Play)
 * @param extra routes only this edition has (Play adds `/play`; Business adds nothing)
 */
export function mount(home: string, extra: RouteObject[] = []) {
  installHelp();
  watchKeys();
  const router = createBrowserRouter([
    { path: '/', element: <Navigate to={home} replace /> },
    { path: '/work', element: <Work /> },
    ...extra,
    {
      path: '/s/:token',
      element: (
        <Suspense fallback={wait}>
          <SharePage />
        </Suspense>
      ),
    },
    {
      element: <Private />,
      children: [
        { path: 'library', element: <Library /> },
        { path: 'programs/:id', element: <Program /> },
        { path: 'tools', element: <Tools /> },
        { path: 'account', element: <Account /> },
        ...(__TNC_ADMIN__ ? [{ path: 'admin', element: <AdminOnly /> }] : []),
      ],
    },
    {
      path: '/konto',
      element: (
        <Suspense fallback={wait}>
          <KitAccount />
        </Suspense>
      ),
    },
    { path: '/simulator', element: <Navigate to="/work" replace /> },
    { path: '*', element: <Navigate to={home} replace /> },
  ], ROUTER_BASE ? { basename: ROUTER_BASE } : undefined);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
