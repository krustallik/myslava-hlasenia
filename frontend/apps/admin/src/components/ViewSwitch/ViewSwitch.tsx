import styles from './ViewSwitch.module.css';

interface Props<View extends string> {
  views: ReadonlyArray<readonly [value: View, name: string]>;
  view: View;
  onChange: (view: View) => void;
}

/** The same data as a list or on a map. */
export function ViewSwitch<View extends string>({ views, view, onChange }: Props<View>) {
  return (
    <div className={styles.views} role="group" aria-label="Zobrazenie">
      {views.map(([value, name]) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => onChange(value)}>
          {name}
        </button>
      ))}
    </div>
  );
}
