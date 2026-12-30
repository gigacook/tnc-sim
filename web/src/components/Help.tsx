import { useId, type ReactNode } from 'react';
import { helpName } from '../lib/help';
import { browserStore, readSettings } from '../lib/settings';

/** The "?" beside a label or a heading; lib/help.ts opens and closes it. `about`: the thing it explains. No links in the text. */
export function Help({ about, children }: { about: string; children: ReactNode }) {
  const id = useId();
  return (
    <span className="help">
      <button type="button" aria-expanded="false" aria-controls={id} aria-describedby={id} aria-label={helpName(readSettings(browserStore()).lang, about)}>
        <span aria-hidden="true">?</span>
      </button>
      <span className="help-tip" id={id} popover="manual">
        {children}
      </span>
    </span>
  );
}
