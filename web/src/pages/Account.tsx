import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { when } from '../lib/format';
import { usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';

export function Account() {
  const { user, info, signOut } = useAuth();
  const { p } = pageWords();
  usePageName(words().t.account);
  const usage = useQuery({ queryKey: ['ai-usage'], queryFn: api.aiUsage, enabled: !!info?.ai.enabled });
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const pw = useMutation({
    mutationFn: () => api.changePassword(cur, next),
    onSuccess: () => {
      setCur('');
      setNext('');
    },
  });

  return (
    <div className="page narrow stack-l">
      <section className="card who">
        <h1>{user?.name}</h1>
        {!info?.local && (
          <button type="button" onClick={signOut}>
            {p.signOut}
          </button>
        )}
        <dl className="stats">
          <dt>{words().t.email}</dt>
          <dd>{user?.email}</dd>
          <dt>{p.role}</dt>
          <dd>{user?.role === 'admin' ? p.admin : p.user}</dd>
          <dt>{p.created}</dt>
          <dd>{when(user?.created_at)}</dd>
        </dl>
      </section>

      {!info?.local && (
        <section className="card">
          <h2>{p.password}</h2>
          <form
            className="stack"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              pw.mutate();
            }}
          >
            <label>
              {p.current}
              <input type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />
            </label>
            <label>
              {p.next}
              <input type="password" autoComplete="new-password" minLength={8} required value={next} onChange={(e) => setNext(e.target.value)} />
            </label>
            <button type="submit" className="primary" disabled={pw.isPending}>
              {p.changePassword}
            </button>
            <ServerError error={pw.error} />
            <div className="ok-text" role="status">
              {pw.isSuccess && p.passwordDone}
            </div>
          </form>
        </section>
      )}

      <section className="card">
        <div className="with-help">
          <h2>{p.ai}</h2>
          <Help about={p.ai}>{info?.ai.enabled ? p.aiOnWhy : p.aiOffWhy}</Help>
        </div>
        <dl className="stats">
          <dt>OpenRouter</dt>
          <dd>{info?.ai.enabled ? p.aiOn : p.aiOff}</dd>
          {info?.ai.enabled && (
            <>
              <dt>{p.model}</dt>
              <dd>
                <code>{info.ai.default_model}</code>
              </dd>
            </>
          )}
        </dl>
        {info?.ai.enabled && usage.data && (
          <div className="meter">
            <div className="meter-bar">
              <div style={{ width: `${Math.min(100, (usage.data.cost_usd / Math.max(usage.data.budget_usd, 0.0001)) * 100)}%` }} />
            </div>
            <span className="small">{p.usage(usage.data.cost_usd.toFixed(3), usage.data.budget_usd.toFixed(2), usage.data.calls)}</span>
          </div>
        )}
      </section>

      <section className="card">
        <h2>{p.server}</h2>
        <dl className="stats">
          <dt>{p.server}</dt>
          <dd>
            {info?.name} {info?.version}
          </dd>
          <dt>{p.interpreter}</dt>
          <dd>{info?.interpreter ?? p.aiOff}</dd>
          <dt>{p.machines}</dt>
          <dd>{info?.machines.map((m) => 'TNC ' + m).join(', ')}</dd>
        </dl>
      </section>
    </div>
  );
}
