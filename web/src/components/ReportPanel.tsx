import type { ReactNode } from 'react';
import type { Report } from '../lib/types';
import { duration, mm } from '../lib/format';
import { pageWords } from '../lib/page-strings';

interface Props {
  report: Report | null | undefined;
  checking?: boolean;
  /** a fault was chosen: show its line in the editor */
  onLine: (line: number) => void;
}

export function StatusBadge({ ok, errors }: { ok: boolean | null | undefined; errors?: number | null }) {
  const { p } = pageWords();
  if (ok == null) return <span className="badge muted">{p.notChecked}</span>;
  if (ok) return <span className="badge ok">{p.ok}</span>;
  return <span className="badge bad">{errors ? p.errors(errors) : p.crash}</span>;
}

/** One fault: a button that goes to its line. The interpreter writes English. */
function Fault({ line, kind, onLine, children }: { line: number; kind: 'err' | 'warn'; onLine: Props['onLine']; children: ReactNode }) {
  return (
    <li className={kind}>
      <button type="button" onClick={() => onLine(line)}>
        <span className="ln">{line}</span>
        <span lang="en">{children}</span>
      </button>
    </li>
  );
}

/** The interpreter's verdict: errors, crashes/warnings from the simulation, and the run's numbers. */
export function ReportPanel({ report, checking, onLine }: Props) {
  const { p } = pageWords();
  if (!report) return <div className="panel-empty">{checking ? p.checking : p.noCheck}</div>;
  const s = report.stats;
  return (
    <div className="report">
      <div className="report-head">
        <StatusBadge ok={report.ok} errors={report.errors.length} />
        {checking && <span className="muted small">{p.checking}</span>}
      </div>

      {report.errors.length > 0 && (
        <ul className="diag">
          {report.errors.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: two faults can be the same in every word; the list is replaced as a whole
            <Fault key={'e' + i} line={e.line} kind="err" onLine={onLine}>
              {e.msg}
              <code>{e.raw}</code>
            </Fault>
          ))}
        </ul>
      )}
      {report.events.length > 0 && (
        <ul className="diag">
          {report.events.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: as above
            <Fault key={'v' + i} line={e.line} kind={e.sev === 'crash' ? 'err' : 'warn'} onLine={onLine}>
              <b>{e.sev.toUpperCase()}</b> {e.msg}
            </Fault>
          ))}
        </ul>
      )}

      <dl className="stats">
        <dt>{p.cycle}</dt>
        <dd>{duration(s.cycle_time)}</dd>
        <dt>{p.blocks}</dt>
        <dd>{report.blocks}</dd>
        <dt>{p.moves}</dt>
        <dd>{s.move_count}</dd>
        <dt>{p.feedPath}</dt>
        <dd>{mm(s.path_feed)}</dd>
        <dt>{p.rapidPath}</dt>
        <dd>{mm(s.path_rapid)}</dd>
        <dt>{p.zRange}</dt>
        <dd>
          {mm(s.min_z)} … {mm(s.max_z)}
        </dd>
        {report.stock && (
          <>
            <dt>{p.blank}</dt>
            <dd>
              {Math.round(report.stock.x1 - report.stock.x0)} × {Math.round(report.stock.y1 - report.stock.y0)} ×{' '}
              {Math.round(report.stock.z1 - report.stock.z0)} mm
            </dd>
          </>
        )}
        {s.removed_volume > 0 && (
          <>
            <dt>{p.removed}</dt>
            <dd>{(s.removed_volume / 1000).toFixed(1)} cm³</dd>
          </>
        )}
      </dl>

      {s.tools_used.length > 0 && (
        <table className="grid small">
          <thead>
            <tr>
              <th>T</th>
              <th>{p.name}</th>
              <th>R</th>
              <th>{p.moves}</th>
              <th>{p.time}</th>
            </tr>
          </thead>
          <tbody>
            {s.tools_used.map((t) => (
              <tr key={t.t}>
                <td>{t.t}</td>
                <td>{t.name ?? '—'}</td>
                <td>{t.r}</td>
                <td>{t.moves}</td>
                <td>{duration(t.time)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
