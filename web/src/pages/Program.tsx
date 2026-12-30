import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, bytes, duration, when } from '../lib/format';
import { usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { useKeys } from '../lib/keys';
import { Choice } from '../components/Choice';
import { Editor } from '../components/Editor';
import { ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';
import { ReportPanel, StatusBadge } from '../components/ReportPanel';
import { SimFrame, type SimMessage } from '../components/SimFrame';
import { Switch } from '../components/Switch';
import { tabId, Tabs } from '../components/Tabs';
import type { ProgramDetail, Report } from '../lib/types';

type View = 'code' | 'split' | 'sim';
type Tab = 'check' | 'versions' | 'share' | 'details';

/** The simulator names programs NAME.H, upper case; so does the server. */
const simName = (n: string) => String(n).toUpperCase().replace(/\.[HI]$/, '').replace(/[^A-Z0-9_]/g, '_').slice(0, 16) + '.H';

export function Program() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ['program', id], queryFn: () => api.program(id) });
  const { t } = words();
  const { p } = pageWords();
  usePageName(detail.data?.name ?? (detail.error ? t.library : ''));

  if (detail.isLoading) return <div className="panel-empty">{p.loading}</div>;
  if (detail.error)
    return (
      <div className="panel-empty">
        <h1 className="sr-only">{t.library}</h1>
        <ServerError error={detail.error} />
        <Link to="/library">{p.back}</Link>
      </div>
    );
  // remount the workspace per program so drafts never leak between programs
  return <Workspace key={id} program={detail.data!} onSaved={(p) => qc.setQueryData(['program', id], p)} />;
}

function Workspace({ program, onSaved }: { program: ProgramDetail; onSaved: (p: ProgramDetail) => void }) {
  const qc = useQueryClient();
  const { t } = words();
  const { p } = pageWords();
  const keys = useKeys();
  const [draft, setDraft] = useState(program.content);
  const [base, setBase] = useState(program.version);
  const [saved, setSaved] = useState(program.content);
  const [savedReport, setSavedReport] = useState<Report | null>(program.report);
  const [report, setReport] = useState<Report | null>(program.report);
  const [checking, setChecking] = useState(false);
  const [view, setView] = useState<View>(() => (localStorage.getItem('tnc.view') as View) || 'code');
  const [tab, setTab] = useState<Tab>('check');
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState<string | null>(null);
  const [jump, setJump] = useState<{ line: number; n: number } | null>(null);
  const dirty = draft !== saved;

  /** A version the server now holds becomes the editor's base. */
  const adopt = (p: ProgramDetail) => {
    setBase(p.version);
    setSaved(p.content);
    setDraft(p.content);
    setSavedReport(p.report);
    setReport(p.report);
    setConflict(null);
    onSaved(p);
  };

  useEffect(() => {
    try {
      localStorage.setItem('tnc.view', view);
    } catch {
      /* private mode */
    }
  }, [view]);

  // live check while typing (not saved)
  useEffect(() => {
    if (!dirty) {
      setReport(savedReport);
      setChecking(false);
      return;
    }
    setChecking(true);
    const wait = setTimeout(() => {
      api
        .check(draft, program.machine)
        .then(setReport)
        .catch(() => {})
        .finally(() => setChecking(false));
    }, 600);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // don't lose edits on close
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const save = useMutation({
    mutationFn: (force: boolean) =>
      api.saveProgram(program.id, {
        content: draft,
        base_version: force ? undefined : base,
        message: message.trim() || undefined,
        source: view === 'code' ? 'edit' : 'simulator',
      }),
    onSuccess: (p) => {
      adopt(p);
      setMessage('');
      qc.invalidateQueries({ queryKey: ['programs'] });
      qc.invalidateQueries({ queryKey: ['versions', program.id] });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) setConflict(e.message);
    },
  });
  const doSave = () => dirty && !save.isPending && save.mutate(false);

  const tools = useQuery({ queryKey: ['tools', program.machine], queryFn: () => api.tools(program.machine) });

  const onSim = (m: SimMessage) => {
    if (m.type === 'tnc:changed' && m.machine === program.machine && m.name === simName(program.name)) setDraft(m.text);
  };

  const reload = async () => adopt(await api.program(program.id));

  return (
    <div className="workspace">
      <div className="ws-head">
        <div className="ws-title">
          <Link to="/library" className="muted">
            {t.library}
          </Link>
          <span className="muted">/</span>
          <h1>{program.name}</h1>
          <span className="muted small">
            TNC {program.machine} · v{base}
            {dirty && ` · ${p.unsaved}`}
          </span>
        </div>
        <button type="button" className="primary" disabled={!dirty || save.isPending} onClick={doSave} title={keys ? 'Ctrl/⌘ S' : undefined}>
          {save.isPending ? p.saving : p.save}
        </button>
        <Choice
          label={t.view}
          quiet
          options={[
            { id: 'code', text: p.editor },
            { id: 'split', text: p.split },
            { id: 'sim', text: p.sim },
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      {conflict && (
        <div className="card notice warn" role="alert">
          <b>{p.elsewhere}</b> <span lang="en">{conflict}</span>
          <div className="acts">
            <button type="button" onClick={reload}>
              {p.loadTheirs}
            </button>
            <button type="button" className="danger" onClick={() => save.mutate(true)}>
              {p.saveMine}
            </button>
          </div>
        </div>
      )}
      {!conflict && <ServerError error={save.error} />}

      <div className={'ws-body view-' + view}>
        {view !== 'sim' && (
          <div className="ws-editor">
            <Editor value={draft} onChange={setDraft} report={report} onSave={doSave} jump={jump} />
          </div>
        )}
        {view !== 'code' && (
          <div className="ws-sim">
            <SimFrame
              program={{ name: program.name, text: draft, machine: program.machine, tools: tools.data?.tools }}
              onMessage={onSim}
            />
          </div>
        )}
        {view === 'code' && (
          <aside className="ws-side">
            <Tabs
              label={t.panels}
              tabs={[
                { id: 'check', text: p.check },
                { id: 'versions', text: p.versions },
                { id: 'share', text: p.share },
                { id: 'details', text: p.details },
              ]}
              value={tab}
              onChange={setTab}
              panel="program-panel"
            />
            <div className="tab-body" id="program-panel" role="tabpanel" aria-labelledby={tabId('program-panel', tab)}>
              {tab === 'check' && <ReportPanel report={report} checking={checking} onLine={(line) => setJump({ line, n: Date.now() })} />}
              {tab === 'versions' && (
                <Versions
                  program={program}
                  message={message}
                  onMessage={setMessage}
                  current={base}
                  dirty={dirty}
                  onRestored={adopt}
                  onPreview={(text) => setDraft(text)}
                />
              )}
              {tab === 'share' && <Shares programId={program.id} version={base} />}
              {tab === 'details' && <Details program={program} version={base} />}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function Versions({
  program,
  message,
  onMessage,
  current,
  dirty,
  onRestored,
  onPreview,
}: {
  program: ProgramDetail;
  /** the note the next save carries */
  message: string;
  onMessage: (text: string) => void;
  current: number;
  dirty: boolean;
  onRestored: (p: ProgramDetail) => void;
  onPreview: (text: string) => void;
}) {
  const qc = useQueryClient();
  const { p: w } = pageWords();
  const versions = useQuery({ queryKey: ['versions', program.id, current], queryFn: () => api.versions(program.id) });
  const restore = useMutation({
    mutationFn: (v: number) => api.restore(program.id, v),
    onSuccess: (p) => {
      onRestored(p);
      qc.invalidateQueries({ queryKey: ['programs'] });
      qc.invalidateQueries({ queryKey: ['versions', program.id] });
    },
  });
  const load = async (v: number) => {
    if (dirty && !confirm(w.replaceDraft(v))) return;
    const d = await api.version(program.id, v);
    onPreview(d.content);
  };
  if (versions.isLoading) return <div className="panel-empty">{w.loading}</div>;
  return (
    <div>
      <label>
        {w.note}
        <input className="msg" value={message} onChange={(e) => onMessage(e.target.value)} />
      </label>
      <ServerError error={restore.error} />
      <ul className="versions">
        {versions.data?.map((v) => (
          <li key={v.version} className={v.version === current ? 'current' : ''}>
            <div className="row between">
              <b>v{v.version}</b>
              <StatusBadge ok={v.ok} errors={v.error_count} />
            </div>
            <div className="muted small" title={when(v.created_at)}>
              {ago(v.created_at)} · {v.source}
              {v.author ? ` · ${v.author}` : ''} · {bytes(v.size)} · {duration(v.cycle_time)}
            </div>
            {v.message && <div className="small">{v.message}</div>}
            {v.version !== current && (
              <div className="acts">
                <button type="button" className="small" onClick={() => load(v.version)}>
                  {w.toEditor}
                </button>
                <button type="button" className="small" onClick={() => restore.mutate(v.version)} disabled={restore.isPending}>
                  {w.restore}
                </button>
                <a className="button small" href={api.downloadUrl(program.id, { version: v.version })}>
                  {w.download}
                </a>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Shares({ programId, version }: { programId: string; version: number }) {
  const { t } = words();
  const qc = useQueryClient();
  const { p } = pageWords();
  const shares = useQuery({ queryKey: ['shares', programId], queryFn: () => api.shares(programId) });
  const [pin, setPin] = useState(false);
  const [days, setDays] = useState(0);
  const [copied, setCopied] = useState('');
  const create = useMutation({
    mutationFn: () => api.createShare(programId, { version: pin ? version : undefined, expires_days: days || undefined }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', programId] }),
  });
  const revoke = useMutation({
    mutationFn: (token: string) => api.revokeShare(token),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', programId] }),
  });
  const copy = (url: string) => navigator.clipboard?.writeText(url).then(() => setCopied(url));
  return (
    <div className="shares">
      <div className="stack">
        <div className="with-help">
          <h2>{p.link}</h2>
          <Help about={p.link}>{p.linkWhy}</Help>
        </div>
        <div className="switch-row">
          <Switch label={p.pin(version)} on={pin} onChange={setPin} />
          <Help about={p.pin(version)}>{p.pinWhy}</Help>
        </div>
        <Choice label={p.expires} options={['0', '1', '7', '30'].map((d) => ({ id: d, text: d === '0' ? p.never : p.days(+d) }))} value={String(days)} onChange={(d) => setDays(+d)} />
        <button type="button" className="primary" onClick={() => create.mutate()} disabled={create.isPending}>
          {p.makeLink}
        </button>
      </div>
      <ServerError error={create.error} />
      <ul className="versions">
        {shares.data?.map((s) => {
          const live = !s.revoked_at && !(s.expires_at && s.expires_at < new Date().toISOString());
          return (
            <li key={s.token} className={live ? '' : 'dim'}>
              <div className="row between">
                <code className="small ellipsis">{s.url}</code>
              </div>
              <div className="muted small">
                {s.version ? `v${s.version}` : p.newest} · {p.made} {ago(s.created_at)}
                {s.expires_at && ` · ${p.until} ${when(s.expires_at)}`}
                {s.revoked_at && ` · ${p.revoked}`}
              </div>
              {live && (
                <div className="acts">
                  <button type="button" className="small" onClick={() => copy(s.url)}>
                    {copied === s.url ? p.copied : p.copy}
                  </button>
                  <a className="button small" href={s.url} target="_blank" rel="noreferrer">
                    {t.open}
                  </a>
                  <button type="button" className="small danger" onClick={() => revoke.mutate(s.token)}>
                    {p.revoke}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Details({ program, version }: { program: ProgramDetail; version: number }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { info } = useAuth();
  const projects = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const [name, setName] = useState(program.name.replace(/\.H$/, ''));
  const [machine, setMachine] = useState(program.machine);
  const [project, setProject] = useState(program.project_id ?? '');
  const nameRef = useRef(program.name);
  const update = useMutation({
    mutationFn: () => api.updateProgram(program.id, { name, machine, project_id: project || null }),
    onSuccess: (p) => {
      nameRef.current = p.name;
      qc.invalidateQueries({ queryKey: ['program', program.id] });
      qc.invalidateQueries({ queryKey: ['programs'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteProgram(program.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['programs'] });
      nav('/');
    },
  });
  const { p } = pageWords();
  return (
    <div className="stack">
      <label>
        {p.name}
        <input value={name} maxLength={16} onChange={(e) => setName(e.target.value.toUpperCase())} />
      </label>
      <Choice label={p.mach} options={(info?.machines ?? ['426', '430']).map((m) => ({ id: m, text: `TNC ${m}` }))} value={machine} onChange={setMachine} />
      <label>
        {p.project}
        {/* a list, however few there are today: projects grow */}
        <select data-many="" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{p.none}</option>
          {projects.data?.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => update.mutate()} disabled={update.isPending}>
        {p.apply}
      </button>
      <ServerError error={update.error} />
      <div className="muted small" role="status">
        {update.isSuccess && p.savedAs(nameRef.current)}
      </div>

      <hr />
      <div className="with-help">
        <h2>{p.download}</h2>
        <Help about={p.forControl}>{p.forControlWhy}</Help>
      </div>
      <div className="acts">
        <a className="button" href={api.downloadUrl(program.id, { version })}>
          {program.name}
        </a>
        <a className="button" href={api.downloadUrl(program.id, { version, encoding: 'cp1252' })}>
          {p.forControl}
        </a>
      </div>
      <dl className="stats small">
        <dt>{p.created}</dt>
        <dd>{when(program.created_at)}</dd>
        <dt>{p.lastSaved}</dt>
        <dd>{when(program.updated_at)}</dd>
      </dl>
      <hr />
      <button type="button" className="danger" onClick={() => confirm(p.askTrash(program.name)) && remove.mutate()}>
        {p.toTrash}
      </button>
    </div>
  );
}
