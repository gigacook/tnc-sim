import { useId, type CSSProperties, type ReactNode } from 'react';
import { choiceWidth } from '../lib/choice';

export interface Option<K extends string> {
  id: K;
  text: string;
  /** the language of `text`, and its full name, when it names a language */
  lang?: string;
  name?: string;
}
interface Props<K extends string> {
  /** what is chosen */
  label: string;
  /** the label is only for a screen reader: what is chosen shows from the place */
  quiet?: boolean;
  /** a "?" beside the label */
  help?: ReactNode;
  className?: string;
  options: readonly Option<K>[];
  value: K;
  onChange(id: NoInfer<K>): void;
}

/** One of a few, as tiles of one size: all in one row, or under each other where they do not fit (controls.css). */
export function Choice<K extends string>({ label, quiet, help, className, options, value, onChange }: Props<K>) {
  const id = useId();
  return (
    <fieldset className={`choice ${className ?? ''}`} aria-labelledby={quiet ? undefined : id} aria-label={quiet ? label : undefined} style={{ '--choice-width': choiceWidth(options.map((o) => o.text)) } as CSSProperties}>
      {!quiet && (
        <span className="with-help">
          <span className="choice-label" id={id}>
            {label}
          </span>
          {help}
        </span>
      )}
      <div className="choice-row" data-n={options.length}>
        {options.map((o) => (
          <button key={o.id} type="button" className="choice-b" lang={o.lang} aria-label={o.name} title={o.name} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
            {o.text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
