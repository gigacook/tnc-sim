import { PAGE_LANG } from '../lib/page';
import type { KeyboardEvent } from 'react';

interface Props<K extends string> {
  /** what the tabs choose between, for a screen reader */
  label: string;
  /** the language of `label` on a page in PAGE_LANG, where the tabs keep the page's */
  labelLang?: string;
  tabs: readonly { id: K; text: string }[];
  value: K;
  onChange(id: NoInfer<K>): void;
  /** the id of the one panel they all fill: <div id={panel} role="tabpanel" aria-labelledby={tabId(panel, value)}> */
  panel: string;
  className: string;
}

export const tabId = (panel: string, tab: string) => `${panel}-${tab}`;

/** A tab list as the ARIA pattern has it: one stop for the Tab key, the arrows, Home and End choose. */
export function Tabs<K extends string>({ label, labelLang, tabs, value, onChange, panel, className }: Props<K>) {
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
    <div className={className} role="tablist" aria-label={label} lang={labelLang} onKeyDown={key}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={tabId(panel, t.id)}
          type="button"
          lang={labelLang && PAGE_LANG}
          role="tab"
          className={t.id === value ? 'on' : undefined}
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
