import type { KeyboardEvent } from 'react';

interface Props<K extends string> {
  /** what the tabs choose between, for a screen reader */
  label: string;
  tabs: readonly { id: K; text: string }[];
  value: K;
  onChange(id: NoInfer<K>): void;
  /** the id of the one panel they all fill: <div id={panel} role="tabpanel" aria-labelledby={tabId(panel, value)}> */
  panel: string;
}

export const tabId = (panel: string, tab: string) => `${panel}-${tab}`;

/** A tab list as the ARIA pattern has it: one stop for the Tab key, the arrows, Home and End choose. One row, which moves sideways. */
export function Tabs<K extends string>({ label, tabs, value, onChange, panel }: Props<K>) {
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const now = tabs.findIndex((t) => t.id === value);
    const to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const n = (to + tabs.length) % tabs.length;
    onChange(tabs[n].id);
    (e.currentTarget.children[n] as HTMLElement).focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={key}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={tabId(panel, t.id)}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          aria-controls={panel}
          tabIndex={t.id === value ? 0 : -1}
          data-autofocus={t.id === value ? '' : undefined}
          onClick={() => onChange(t.id)}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}
