import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { when } from '../lib/format';
import { useArrival, useHtmlLang, usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { Editor } from '../components/Editor';
import { ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';
import { ReportPanel } from '../components/ReportPanel';

/** /s/:token — a program someone shared. Readable without an account. */
export function SharePage() {
  const { token = '' } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const share = useQuery({ queryKey: ['share', token], queryFn: () => api.publicShare(token), retry: false });
  const [jump, setJump] = useState<{ line: number; n: number } | null>(null);
  const copy = useMutation({ mutationFn: () => api.copyShare(token), onSuccess: (p) => nav(`/programs/${p.id}`) });
  const { t } = words();
  const { p, lang } = pageWords();
  useHtmlLang(lang);
  useArrival(`/s/${token}`);
  usePageName(share.data?.name ?? (share.error ? t.shareGone : ''));

  if (share.isLoading) return <div className="panel-empty">{p.loading}</div>;
  if (share.error)
    return (
      <main className="center-page">
        <div className="card">
          <h1>{t.shareGone}</h1>
          <p className="muted">{p.goneWhy}</p>
          <Link to="/library">TNC Library</Link>
        </div>
      </main>
    );
  const s = share.data!;
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/library" className="brand">
          <img src="/favicon.svg" alt="" width={22} height={22} />
          <span>TNC Library</span>
        </Link>
        <div className="topbar-right">
          <span className="muted">{p.sharedBy(s.owner_name)}</span>
        </div>
      </header>
      <main className="content">
        <div className="workspace">
          <div className="ws-head">
            <div className="ws-title">
              <h1>{s.name}</h1>
              <span className="badge muted">TNC {s.machine}</span>
              <span className="muted small">
                v{s.version}
                {s.version !== s.latest_version && ` (${p.newestIs(s.latest_version)})`} · {when(s.updated_at)}
              </span>
            </div>
            <div className="acts">
              {user ? (
                <button className="primary" onClick={() => copy.mutate()} disabled={copy.isPending}>
                  {p.copyToLibrary}
                </button>
              ) : (
                <Link className="button primary" to="/library">
                  {p.signInToCopy}
                </Link>
              )}
              <a className="button" href={api.publicDownloadUrl(token)}>
                {p.download}
              </a>
              <span className="with-help">
                <a className="button" href={api.publicDownloadUrl(token, 'cp1252')}>
                  {p.forControl}
                </a>
                <Help about={p.forControl}>{p.forControlWhy}</Help>
              </span>
            </div>
          </div>
          <ServerError error={copy.error} />
          <div className="ws-body view-code">
            <div className="ws-editor">
              <Editor value={s.content} readOnly report={s.report} jump={jump} />
            </div>
            <aside className="ws-side">
              <div className="tab-body">
                <ReportPanel report={s.report} onLine={(line) => setJump({ line, n: Date.now() })} />
              </div>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}
