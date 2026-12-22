import type { ReportKind } from '@shared/reportNames';
import { usePreferences } from '@/i18n/Preferences';
import styles from './LayerSwitch.module.css';

export function LayerSwitch({ layer, onChange }: { layer: ReportKind; onChange: (layer: ReportKind) => void }) {
  const text = usePreferences().messages.map;
  const layers: Array<[ReportKind, icon: string, name: string]> = [
    ['lamp', '💡', text.lampLayer],
    ['disorder', '⚠️', text.disorderLayer],
  ];
  return (
    <fieldset className={styles.switch}>
      <legend className={styles.legend}>{text.layers}</legend>
      {layers.map(([value, icon, name]) => (
        <label key={value}>
          <input type="radio" name="layer" value={value} checked={layer === value} onChange={() => onChange(value)} />
          <span>
            <span aria-hidden="true">{icon}</span> {name}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
