import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/format';
import { usePageName, words } from '../lib/page';
import { pageWords } from '../lib/page-strings';
import { Choice } from '../components/Choice';
import { ErrorText, ServerError } from '../components/ErrorText';
import { Help } from '../components/Help';
import type { Machine, Tool } from '../lib/types';

const HOLDERS = ['ISO50', 'SK40'];

/** The operator's tool table per machine: it overrides the built-in tools by number in every check. */
export function Tools() {
  const { info } = useAuth();
  const machines = info?.machines ?? ['426', '430'];
  const [machine, setMachine] = useState<Machine>('426');
  const { t: text } = words();
  const { p } = pageWords();
  usePageName(text.tools);
  const qc = useQueryClient();
  const table = useQuery({ queryKey: ['tools', machine], queryFn: () => api.tools(machine) });
  const [rows, setRows] = useState<Tool[]>([]);
  const [holder, setHolder] = useState('ISO50');
  const [showBuiltin, setShowBuiltin] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (table.data) {
      setRows(table.data.tools);
      setHolder(table.data.holder);
    }
  }, [table.data]);

  const done = (t: Awaited<ReturnType<typeof api.tools>>) => {
    qc.setQueryData(['tools', machine], t);
    qc.invalidateQueries({ queryKey: ['programs'] });
  };
  const save = useMutation({ mutationFn: () => api.saveTools(machine, rows, holder), onSuccess: done });
  const upload = useMutation({ mutationFn: (f: File) => api.uploadToolT(machine, f), onSuccess: done });

  const dirty = table.data && (JSON.stringify(rows) !== JSON.stringify(table.data.tools) || holder !== table.data.holder);
  const setRow = (i: number, patch: Partial<Tool>) => setRows((r) => r.map((t, n) => (n === i ? { ...t, ...patch } : t)));
  const dup = new Set(rows.map((r) => r.t).filter((t, i, a) => a.indexOf(t) !== i));
  const builtin = [...(table.data?.builtin ?? [])].sort((a, b) => a.t - b.t);

  return (
    <div className="page narrow stack-l">
      <div className="toolbar">
        <div className="with-help">
          <h1>{text.tools}</h1>
          <Help about={text.tools}>{p.toolsWhy}</Help>
        </div>
        <Choice label={text.machine} quiet options={machines.map((m) => ({ id: m, text: `TNC ${m}` }))} value={machine} onChange={setMachine} />
      </div>

      {table.isLoading ? (
        <div className="panel-empty">{p.loading}</div>
      ) : table.error ? (
        <ServerError error={table.error} />
      ) : (
        <>
          <section className="stack">
            {rows.length === 0 ? (
              <p className="muted" role="status">
                {p.noTools}
              </p>
            ) : (
              <table className="grid cards tools">
                <thead>
                  <tr>
                    <th>T</th>
                    <th>{p.name}</th>
                    <th>L (mm)</th>
                    <th>R (mm)</th>
                    <th>
                      <span className="sr-only">{text.actions}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the number is what is being typed; a row keeps its place
                    <tr key={i} className={dup.has(t.t) ? 'bad-row' : ''}>
                      <td data-label="T">
                        <input aria-label={`T${t.t} ${text.toolNumber}`} type="number" min={0} max={32767} value={t.t} onChange={(e) => setRow(i, { t: +e.target.value })} />
                      </td>
                      <td data-label={p.name}>
                        <input aria-label={`T${t.t} ${text.toolName}`} value={t.name} maxLength={16} onChange={(e) => setRow(i, { name: e.target.value.toUpperCase() })} />
                      </td>
                      <td data-label="L (mm)">
                        <input aria-label={`T${t.t} ${text.toolLength}`} type="number" step="0.001" value={t.l} onChange={(e) => setRow(i, { l: +e.target.value })} />
                      </td>
                      <td data-label="R (mm)">
                        <input aria-label={`T${t.t} ${text.toolRadius}`} type="number" step="0.001" min={0} value={t.r} onChange={(e) => setRow(i, { r: +e.target.value })} />
                      </td>
                      <td>
                        <button type="button" className="ghost danger" onClick={() => setRows((r) => r.filter((_, n) => n !== i))} aria-label={text.remove(`T${t.t}`)}>
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {dup.size > 0 && (
              <ErrorText>
                {p.twice} {[...dup].join(', ')}
              </ErrorText>
            )}
            <div className="acts">
              <button type="button" onClick={() => setRows((r) => [...r, { t: Math.max(0, ...r.map((x) => x.t)) + 1, name: '', l: 0, r: 5 }])}>
                {p.addTool}
              </button>
              <button type="button" className="primary" disabled={!dirty || save.isPending || dup.size > 0} onClick={() => save.mutate()}>
                {p.save}
              </button>
            </div>
            <span className="muted small" role="status">
              {table.data?.updated_at ? p.savedAgo(ago(table.data.updated_at)) : p.notSaved}
            </span>
            <ServerError error={save.error || upload.error} />
          </section>

          <section className="card stack">
            <h2>{p.holderFiles}</h2>
            <Choice label={p.holder} options={[...new Set([...HOLDERS, holder])].map((h) => ({ id: h, text: h }))} value={holder} onChange={setHolder} />
            <div className="acts">
              <button type="button" onClick={() => file.current?.click()} disabled={upload.isPending}>
                {p.replaceT}
              </button>
              <a className="button" href={api.toolTUrl(machine)}>
                {p.downloadT}
              </a>
            </div>
            <input
              ref={file}
              type="file"
              hidden
              accept=".t,.T,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = '';
              }}
            />
            <button type="button" className="link" aria-expanded={showBuiltin} onClick={() => setShowBuiltin(!showBuiltin)}>
              {showBuiltin ? p.hideBuiltin(builtin.length) : p.showBuiltin(builtin.length)}
            </button>
            {showBuiltin && (
              <table className="grid small">
                <thead>
                  <tr>
                    <th>T</th>
                    <th>{p.name}</th>
                    <th>L</th>
                    <th>R</th>
                  </tr>
                </thead>
                <tbody>
                  {builtin.map((t) => (
                    <tr key={t.t} className={rows.some((r) => r.t === t.t) ? 'dim' : ''}>
                      <td>{t.t}</td>
                      <td>{t.name}</td>
                      <td>{t.l}</td>
                      <td>{t.r}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
