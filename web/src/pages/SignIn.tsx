import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { at } from '../lib/base';
import { useArrival, useHtmlLang, usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';

/** Sign in; or, on a new server, create the first (admin) account. */
export function SignIn() {
  const { info, refresh } = useAuth();
  const setup = !!info?.needs_setup;
  const [mode, setMode] = useState<'in' | 'up'>(setup ? 'up' : 'in');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const up = setup || mode === 'up';
  const { t } = words();
  const { p, lang } = pageWords();
  useHtmlLang(lang);
  usePageName(up ? t.signUp : t.signIn);
  const { main } = useArrival('sign-in');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (up) await api.signup(email, name, password);
      else await api.login(email, password);
      await refresh();
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  }

  if (info?.local)
    return (
      <main className="panel-empty" ref={main} tabIndex={-1}>
        <h1 className="sr-only">
          {t.signIn}
        </h1>
        <p role="alert">{p.desktop}</p>
      </main>
    );

  return (
    <main className="center-page" ref={main} tabIndex={-1}>
      <form className="card auth" onSubmit={submit}>
        <h1>
          <img src="/favicon.svg" alt="" width={28} height={28} /> TNC Library
        </h1>
        {setup && (
          <div className="with-help">
            <h2>{p.firstAccount}</h2>
            <Help about={p.firstAccount}>{p.firstWhy}</Help>
          </div>
        )}
        <label>
          {t.email}
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {up && (
          <label>
            {t.personName}
            <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          {up ? t.password : p.password}
          <input
            type="password"
            required
            minLength={up ? 8 : undefined}
            autoComplete={up ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <ServerError error={error} />
        <button type="submit" className="primary" disabled={busy}>
          {up ? p.createAccount : t.signIn}
        </button>
        {!setup && info?.signup && (
          <button type="button" className="link" onClick={() => setMode(up ? 'in' : 'up')}>
            {up ? p.haveAccount : t.signUp}
          </button>
        )}
        <a className="alone" href={at('sim/')}>
          {p.openSim}
        </a>
      </form>
    </main>
  );
}
