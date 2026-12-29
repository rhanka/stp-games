import { useId } from 'preact/hooks';

interface SelectProps {
  /** Said before the label by a screen reader only. */
  about?: string;
  label: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  disabled?: boolean;
  describedBy?: string;
  onChange(value: string): void;
}

export function Select({ about, label, value, options, disabled, describedBy, onChange }: SelectProps) {
  const id = useId();
  return (
    <div>
      <label for={id}>{about && <span class="visually-hidden">{`${about}, `}</span>}{label}</label>
      <select id={id} value={value} disabled={disabled} aria-describedby={describedBy} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map(([choice, text]) => <option key={choice} value={choice}>{text}</option>)}
      </select>
    </div>
  );
}
