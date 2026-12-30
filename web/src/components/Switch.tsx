interface Props {
  label: string;
  on: boolean;
  onChange(on: boolean): void;
}

/** On or off: the whole row is the switch. */
export function Switch({ label, on, onChange }: Props) {
  return (
    <button type="button" role="switch" className="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span>{label}</span>
      <i aria-hidden="true" />
    </button>
  );
}
