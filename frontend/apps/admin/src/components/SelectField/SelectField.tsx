import shared from '@admin/styles/adminShared.module.css';

interface Props {
  label: string;
  value: string;
  options: ReadonlyArray<readonly [value: string, name: string]>;
  onChange: (value: string) => void;
}

/** A list to choose one thing from, with its name above. */
export function SelectField({ label, value, options, onChange }: Props) {
  return (
    <label className={shared.selectField}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
