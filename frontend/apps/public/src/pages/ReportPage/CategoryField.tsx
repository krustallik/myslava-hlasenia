import { REPORT_CATEGORIES, type ReportKind } from '@shared/reportNames';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './ReportForm.module.css';

interface Props {
  kind: ReportKind;
  value: string;
  error?: string;
  onChange: (category: string) => void;
}

export function CategoryField({ kind, value, error, onChange }: Props) {
  const { locale, messages } = usePreferences();
  return (
    <fieldset className={styles.categories} aria-describedby={error && 'category-error'}>
      <legend>{messages.form.what}</legend>
      {Object.entries(REPORT_CATEGORIES[kind]).map(([code, name]) => (
        <label key={code}>
          <input
            type="radio"
            name="category"
            value={code}
            checked={value === code}
            aria-invalid={Boolean(error)}
            onChange={() => onChange(code)}
          />
          <span>
            <span aria-hidden="true">{name.icon}</span> {name[locale]}
          </span>
        </label>
      ))}
      {error && (
        <p id="category-error" className={ui.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
