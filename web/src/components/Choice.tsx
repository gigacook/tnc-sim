import { PAGE_LANG } from '../lib/page';

interface Props<K extends string> {
  /** what is chosen, for a screen reader */
  label: string;
  /** the language of `label` on a page in PAGE_LANG, where the buttons keep the page's */
  labelLang?: string;
  options: readonly { id: K; text: string }[];
  value: K;
  onChange(id: NoInfer<K>): void;
}

/** One of a few, as a row of buttons: the chosen one is pressed. */
export function Choice<K extends string>({ label, labelLang, options, value, onChange }: Props<K>) {
  return (
    <fieldset className="seg" aria-label={label} lang={labelLang}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={labelLang && PAGE_LANG}
          className={o.id === value ? 'on' : undefined}
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.text}
        </button>
      ))}
    </fieldset>
  );
}
