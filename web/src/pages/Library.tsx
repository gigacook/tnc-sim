import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, bytes, duration } from '../lib/format';
import { PAGE_LANG, usePageName, words } from '../lib/page';
import { ErrorText } from '../components/ErrorText';
import { StatusBadge } from '../components/ReportPanel';
import type { ImportReport, Machine } from '../lib/types';

export function Library() {
  const { info } = useAuth();
  const machines = info?.machines ?? ['426', '430'];
  const qc = useQueryClient();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const project = sp.get('project') ?? '';
  const machine = sp.get('machine') ?? '';
  const trash = sp.get('trash') === '1';
  const { t, lang } = words();
  usePageName(trash ? t.trash : t.library);
  const [q, setQ] = useState(sp.get('q') ?? '');
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
  };

  const projects = useQuery({ queryKey: ['projects'], queryFn: api.projects });
  const programs = useQuery({
    queryKey: ['programs', { project, machine, q: sp.get('q') ?? '', trash }],
    queryFn: () => api.programs({ project: project || undefined, machine: machine || undefined, q: sp.get('q') || undefined, trash }),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['programs'] });
    qc.invalidateQueries({ queryKey: ['projects'] });
  };

  // new program
  const [newName, setNewName] = useState('');
  const [newMachine, setNewMachine] = useState<Machine>(machine || '426');
  const create = useMutation({
    mutationFn: () => api.createProgram({ name: newName, machine: newMachine, project_id: project && project !== 'none' ? project : null }),
    onSuccess: (p) => {
      refresh();
      nav(`/programs/${p.id}`);
    },
  });

  // projects
  const addProject = useMutation({ mutationFn: (name: string) => api.createProject(name), onSuccess: refresh });
  const renameProject = useMutation({ mutationFn: (a: { id: string; name: string }) => api.renameProject(a.id, a.name), onSuccess: refresh });
  const dropProject = useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: () => {
      set('project', '');
      refresh();
    },
  });

  // import
  const fileInput = useRef<HTMLInputElement>(null);
  const [importMachine, setImportMachine] = useState<Machine>('426');
  const [imported, setImported] = useState<ImportReport | null>(null);
  const [drag, setDrag] = useState(false);
  const doImport = useMutation({
    mutationFn: (files: File[]) => api.importFiles(files, importMachine, project && project !== 'none' ? project : null),
    onSuccess: (r) => {
      setImported(r);
      refresh();
      qc.invalidateQueries({ queryKey: ['tools'] });
    },
  });
  const onFiles = (list: FileList | null) => list && list.length && doImport.mutate(Array.from(list));

  const restore = useMutation({ mutationFn: (id: string) => api.undeleteProgram(id), onSuccess: refresh });

  const projectName = (id: string | null) => projects.data?.find((p) => p.id === id)?.name;

  return (
    <div
      className={'library' + (drag ? ' dragging' : '')}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      <h1 className="sr-only" lang={lang}>
        {trash ? t.trash : t.library}
      </h1>
      <aside className="sidebar">
        <h2>Projects</h2>
        <ul className="navlist">
          <li>
            <button type="button" aria-current={!project && !trash ? 'true' : undefined} onClick={() => setSp({}, { replace: true })}>
              All programs
            </button>
          </li>
          <li>
            <button type="button" aria-current={project === 'none' ? 'true' : undefined} onClick={() => set('project', 'none')}>
              Not in a project
            </button>
          </li>
          {projects.data?.map((p) => (
            <li key={p.id}>
              <button type="button" aria-current={project === p.id ? 'true' : undefined} onClick={() => set('project', p.id)}>
                <span>{p.name}</span>
                <span className="count">{p.program_count}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          className="ghost small"
          onClick={() => {
            const n = prompt('New project name');
            if (n) addProject.mutate(n);
          }}
        >
          + New project
        </button>
        {project && project !== 'none' && (
          <div className="row gap-s">
            <button
              className="ghost small"
              onClick={() => {
                const n = prompt('Rename project', projectName(project));
                if (n) renameProject.mutate({ id: project, name: n });
              }}
            >
              Rename
            </button>
            <button
              className="ghost small danger"
              onClick={() => confirm('Delete this project? Its programs stay in the library.') && dropProject.mutate(project)}
            >
              Delete
            </button>
          </div>
        )}
        <hr />
        <ul className="navlist">
          <li>
            <button type="button" aria-pressed={trash} onClick={() => set('trash', trash ? '' : '1')}>
              Trash
            </button>
          </li>
        </ul>
        <hr />
        <a className="button ghost small" href={api.exportUrl()}>
          Export everything (.zip)
        </a>
      </aside>

      <section className="main-col">
        <div className="toolbar">
          <form
            className="row gap-s grow"
            onSubmit={(e) => {
              e.preventDefault();
              set('q', q.trim());
            }}
          >
            <input className="grow" aria-label={t.search} lang={lang} placeholder="Search names and program text…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label={t.machine} lang={lang} value={machine} onChange={(e) => set('machine', e.target.value)}>
              <option value="" lang={PAGE_LANG}>
                All machines
              </option>
              {machines.map((m) => (
                <option key={m} value={m}>
                  TNC {m}
                </option>
              ))}
            </select>
          </form>
        </div>

        {!trash && (
          <div className="card-row">
            <form
              className="card inline-form"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (newName.trim()) create.mutate();
              }}
            >
              <strong>New program</strong>
              <input aria-label={t.programName} lang={lang} placeholder="NAME" value={newName} onChange={(e) => setNewName(e.target.value.toUpperCase())} maxLength={24} />
              <select aria-label={t.newMachine} lang={lang} value={newMachine} onChange={(e) => setNewMachine(e.target.value)}>
                {machines.map((m) => (
                  <option key={m} value={m}>
                    TNC {m}
                  </option>
                ))}
              </select>
              <button className="primary" disabled={create.isPending || !newName.trim()}>
                Create
              </button>
              {create.error && <ErrorText>{create.error.message}</ErrorText>}
            </form>
            <div className="card inline-form">
              <strong>Import</strong>
              <select aria-label={t.importMachine} lang={lang} value={importMachine} onChange={(e) => setImportMachine(e.target.value)} title="Machine for plain .H files">
                {machines.map((m) => (
                  <option key={m} value={m}>
                    TNC {m}
                  </option>
                ))}
              </select>
              <button onClick={() => fileInput.current?.click()} disabled={doImport.isPending}>
                {doImport.isPending ? 'Importing…' : 'Choose files'}
              </button>
              <span className="muted small">.H .I .T .zip, or a simulator profile .json — or drop them here</span>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept=".h,.H,.i,.I,.t,.T,.zip,.json,.txt"
                onChange={(e) => {
                  onFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}

        {doImport.error && <ErrorText>{doImport.error.message}</ErrorText>}
        {imported && <ImportSummary r={imported} onClose={() => setImported(null)} />}

        {programs.isLoading ? (
          <div className="panel-empty">Loading…</div>
        ) : programs.error ? (
          <ErrorText>{programs.error.message}</ErrorText>
        ) : programs.data!.length === 0 ? (
          <div className="panel-empty">
            {trash ? 'The trash is empty.' : sp.get('q') ? 'Nothing matches.' : 'No programs yet — create one or drop .H files here.'}
          </div>
        ) : (
          <table className="grid programs">
            <thead>
              <tr>
                <th>Name</th>
                <th>Machine</th>
                <th>Project</th>
                <th>Check</th>
                <th>Cycle</th>
                <th>Ver.</th>
                <th>Size</th>
                <th>{trash ? 'Deleted' : 'Changed'}</th>
                {trash && (
                  <th>
                    <span className="sr-only" lang={lang}>
                      {t.actions}
                    </span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {programs.data!.map((p) => (
                <tr key={p.id}>
                  <td>{trash ? <span>{p.name}</span> : <Link to={`/programs/${p.id}`}>{p.name}</Link>}</td>
                  <td>TNC {p.machine}</td>
                  <td className="muted">{projectName(p.project_id) ?? ''}</td>
                  <td>
                    <StatusBadge ok={p.ok} errors={p.error_count} />
                  </td>
                  <td>{duration(p.cycle_time)}</td>
                  <td>v{p.version}</td>
                  <td>{bytes(p.size)}</td>
                  <td title={p.deleted_at ?? p.updated_at}>{ago(p.deleted_at ?? p.updated_at)}</td>
                  {trash && (
                    <td>
                      <button className="small" onClick={() => restore.mutate(p.id)}>
                        Restore
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {restore.error && <ErrorText>{restore.error.message}</ErrorText>}
      </section>
    </div>
  );
}

function ImportSummary({ r, onClose }: { r: ImportReport; onClose: () => void }) {
  const line = (label: string, items: { name: string; machine: Machine; id: string }[]) =>
    items.length > 0 && (
      <div>
        <b>{label}</b>{' '}
        {items.map((i, n) => (
          <span key={i.id}>
            {n > 0 && ', '}
            <Link to={`/programs/${i.id}`}>{i.name}</Link>
          </span>
        ))}
      </div>
    );
  const { t, lang } = words();
  return (
    <div className="card notice" role="status">
      <button type="button" className="ghost close" onClick={onClose} aria-label={t.close} lang={lang}>
        ×
      </button>
      {line('New:', r.created)}
      {line('Updated:', r.updated)}
      {line('Unchanged:', r.unchanged)}
      {r.tools_added > 0 && <div>{r.tools_added} missing tools added to the tool table.</div>}
      {r.tool_tables.map((name) => (
        <div key={name}>Tool table: {name}</div>
      ))}
      {r.projects > 0 && <div>{r.projects} projects created.</div>}
      {r.skipped.map((s) => (
        <div key={s.name} className="error">
          Skipped {s.name}: {s.reason}
        </div>
      ))}
    </div>
  );
}
