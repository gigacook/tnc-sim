import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago, bytes, duration, when } from '../lib/format';
import { useDisclosure } from '../lib/disclosure';
import { usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { Choice } from '../components/Choice';
import { ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';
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
  const { t } = words();
  const { p } = pageWords();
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

  // one of the two cards behind the buttons over the list
  const [card, setCard] = useState<'new' | 'import' | null>(null);
  const toggleCard = (c: 'new' | 'import') => setCard((now) => (now === c ? null : c));
  // phones: projects, filters and the trash fold behind a button
  const { open: side, setOpen: setSide, toggle: sideButton } = useDisclosure();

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
      setCard(null);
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
      <h1 className="sr-only">{trash ? t.trash : t.library}</h1>
      <div className="toolbar">
        <search>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set('q', q.trim());
            }}
          >
            <input type="search" aria-label={t.search} placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
        </search>
        <div className="lib-acts">
          <button type="button" className="primary" data-open="new" aria-expanded={card === 'new'} aria-controls="lib-card" onClick={() => toggleCard('new')}>
            {p.newProgram}
          </button>
          <button type="button" data-open="import" aria-expanded={card === 'import'} aria-controls="lib-card" onClick={() => toggleCard('import')}>
            {p.import}
          </button>
          <button ref={sideButton} type="button" className="side-toggle" aria-expanded={side} aria-controls="lib-side" onClick={() => setSide((o) => !o)}>
            {p.projects}
          </button>
        </div>
      </div>

      <aside className={side ? 'sidebar open' : 'sidebar'} id="lib-side">
        <h2>{p.projects}</h2>
        <ul className="navlist">
          <li>
            <button type="button" aria-current={!project && !trash ? 'true' : undefined} onClick={() => setSp({}, { replace: true })}>
              {p.all}
            </button>
          </li>
          <li>
            <button type="button" aria-current={project === 'none' ? 'true' : undefined} onClick={() => set('project', 'none')}>
              {p.noProject}
            </button>
          </li>
          {projects.data?.map((x) => (
            <li key={x.id}>
              <button type="button" aria-current={project === x.id ? 'true' : undefined} onClick={() => set('project', x.id)}>
                <span>{x.name}</span>
                <span className="count">{x.program_count}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" aria-current={trash ? 'true' : undefined} onClick={() => set('trash', trash ? '' : '1')}>
              {t.trash}
            </button>
          </li>
        </ul>
        <div className="acts">
          <button
            type="button"
            className="small"
            onClick={() => {
              const n = prompt(p.askProject);
              if (n) addProject.mutate(n);
            }}
          >
            {p.newProject}
          </button>
          {project && project !== 'none' && (
            <>
              <button
                type="button"
                className="small"
                onClick={() => {
                  const n = prompt(p.askProject, projectName(project));
                  if (n) renameProject.mutate({ id: project, name: n });
                }}
              >
                {p.rename}
              </button>
              <button type="button" className="small danger" onClick={() => confirm(p.dropProject) && dropProject.mutate(project)}>
                {p.del}
              </button>
            </>
          )}
        </div>
        <Choice label={p.mach} options={[{ id: '', text: p.any }, ...machines.map((m) => ({ id: m as string, text: m }))]} value={machine} onChange={(m) => set('machine', m)} />
        <a className="button small" href={api.exportUrl()}>
          {p.exportAll}
        </a>
      </aside>

      <section className="main-col">
        <div id="lib-card" hidden={!card}>
          {card === 'new' && (
            <form
              className="card stack narrow-card"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                if (newName.trim()) create.mutate();
              }}
            >
              <h2>{p.newProgram}</h2>
              <label>
                {p.name}
                <input className="mono" value={newName} onChange={(e) => setNewName(e.target.value.toUpperCase())} maxLength={24} />
              </label>
              <Choice label={p.mach} options={machines.map((m) => ({ id: m, text: `TNC ${m}` }))} value={newMachine} onChange={setNewMachine} />
              <button className="primary" disabled={create.isPending || !newName.trim()}>
                {p.create}
              </button>
              <ServerError error={create.error} />
            </form>
          )}
          {card === 'import' && (
            <div className="card stack narrow-card">
              <div className="with-help">
                <h2>{p.import}</h2>
                <Help about={p.files}>{p.filesWhy}</Help>
              </div>
              <Choice
                label={p.plainMachine}
                help={<Help about={p.plainMachine}>{p.plainMachineWhy}</Help>}
                options={machines.map((m) => ({ id: m, text: `TNC ${m}` }))}
                value={importMachine}
                onChange={setImportMachine}
              />
              <button type="button" className="primary" onClick={() => fileInput.current?.click()} disabled={doImport.isPending}>
                {doImport.isPending ? p.importing : p.choose}
              </button>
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
          )}
        </div>

        <ServerError error={doImport.error} />
        {imported && <ImportSummary r={imported} onClose={() => setImported(null)} />}

        {programs.isLoading ? (
          <div className="panel-empty">{p.loading}</div>
        ) : programs.error ? (
          <ServerError error={programs.error} />
        ) : programs.data!.length === 0 ? (
          <div className="panel-empty">{trash ? p.trashEmpty : sp.get('q') ? p.noMatch : p.empty}</div>
        ) : (
          // on a narrow screen the machine, the project and the version stand under the name (.meta), and their columns are gone (.wide)
          <table className="grid programs">
            <thead>
              <tr>
                <th>{p.name}</th>
                <th className="wide">{p.mach}</th>
                <th className="wide">{p.project}</th>
                <th>{p.check}</th>
                <th className="wide">{p.cycle}</th>
                <th className="wide">{p.ver}</th>
                <th className="wide">{p.size}</th>
                <th>{trash ? p.deleted : p.changed}</th>
                {trash && (
                  <th>
                    <span className="sr-only">{t.actions}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {programs.data!.map((x) => (
                <tr key={x.id}>
                  <td>
                    {trash ? <span>{x.name}</span> : <Link to={`/programs/${x.id}`}>{x.name}</Link>}
                    <span className="meta">{[`TNC ${x.machine}`, `v${x.version}`, projectName(x.project_id)].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="wide">TNC {x.machine}</td>
                  <td className="wide muted">{projectName(x.project_id) ?? ''}</td>
                  <td>
                    <StatusBadge ok={x.ok} errors={x.error_count} />
                  </td>
                  <td className="wide">{duration(x.cycle_time)}</td>
                  <td className="wide">v{x.version}</td>
                  <td className="wide">{bytes(x.size)}</td>
                  <td>
                    <time dateTime={x.deleted_at ?? x.updated_at} title={when(x.deleted_at ?? x.updated_at)}>
                      {ago(x.deleted_at ?? x.updated_at)}
                    </time>
                  </td>
                  {trash && (
                    <td>
                      <button type="button" className="small" onClick={() => restore.mutate(x.id)}>
                        {p.restore}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ServerError error={restore.error} />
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
  const { t } = words();
  const { p } = pageWords();
  return (
    <div className="card notice" role="status">
      <button type="button" className="ghost close" onClick={onClose} aria-label={t.close}>
        ×
      </button>
      {line(p.isNew, r.created)}
      {line(p.isUpdated, r.updated)}
      {line(p.isSame, r.unchanged)}
      {r.tools_added > 0 && <div>{p.toolsAdded(r.tools_added)}</div>}
      {r.tool_tables.map((name) => (
        <div key={name}>{p.toolTable}: {name}</div>
      ))}
      {r.projects > 0 && <div>{p.projectsMade(r.projects)}</div>}
      {r.skipped.map((s) => (
        <div key={s.name} className="error">
          {p.skipped(s.name)} <span lang="en">{s.reason}</span>
        </div>
      ))}
    </div>
  );
}
