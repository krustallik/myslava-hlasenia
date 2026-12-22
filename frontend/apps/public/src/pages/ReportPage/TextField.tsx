import type { InputHTMLAttributes } from 'react';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './ReportForm.module.css';

interface Props extends Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'autoComplete' | 'inputMode'> {
  name: string;
  label: string;
  hint?: string;
  value: string;
  error?: string;
  required?: boolean;
  multiline?: boolean;
  onChange: (value: string) => void;
}

export function TextField({ name, label, hint, value, error, required = false, multiline, onChange, ...input }: Props) {
  const { messages } = usePreferences();
  const id = `report-${name}`;
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    name,
    value,
    'aria-required': required,
    'aria-invalid': Boolean(error),
    'aria-describedby': described,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} {!required && <span className={ui.muted}>({messages.form.optional})</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className={ui.muted}>
          {hint}
        </p>
      )}
      {multiline ? (
        <textarea {...common} rows={4} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...common} {...input} onChange={(event) => onChange(event.target.value)} />
      )}
      {error && (
        <p id={`${id}-error`} className={ui.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
