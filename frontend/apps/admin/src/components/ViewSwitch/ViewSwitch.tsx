import styles from './ViewSwitch.module.css';

interface Props<View extends string> {
  views: ReadonlyArray<readonly [value: View, name: string]>;
  view: View;
  /** What the administrator likes more stands first. */
  favourite?: View;
  label?: string;
  onChange: (view: View) => void;
}

/** The same data as a list or on a map. */
export function ViewSwitch<View extends string>({
  views,
  view,
  favourite,
  label = 'Zobrazenie',
  onChange,
}: Props<View>) {
  const ordered = [...views].sort(([a], [b]) => Number(b === favourite) - Number(a === favourite));
  return (
    <div className={styles.views} role="group" aria-label={label}>
      {ordered.map(([value, name]) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => onChange(value)}>
          {name}
        </button>
      ))}
    </div>
  );
}
