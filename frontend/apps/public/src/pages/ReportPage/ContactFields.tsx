import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import type { ContactChecks } from '@/api/mapData';
import { ContactVerificationBox, type VerifiedContact } from './ContactVerificationBox';
import { isEmail, isPhone, type Field, type ReportValues } from './reportRules';
import styles from './ReportForm.module.css';
import { TextField } from './TextField';

interface Props {
  values: ReportValues;
  checks: ContactChecks;
  verifiedPhone: VerifiedContact | null;
  verifiedEmail: VerifiedContact | null;
  onPhoneVerified: (value: VerifiedContact | null) => void;
  onEmailVerified: (value: VerifiedContact | null) => void;
  say: (field: Field) => string | undefined;
  onChange: (changed: Partial<ReportValues>) => void;
}

export function ContactFields({
  values,
  checks,
  verifiedPhone,
  verifiedEmail,
  onPhoneVerified,
  onEmailVerified,
  say,
  onChange,
}: Props) {
  const text = usePreferences().messages.form;
  const consentError = say('consent');
  return (
    <section className={ui.card}>
      <h2>{text.contact}</h2>
      <p className={ui.muted}>{text.contactHint}</p>
      <TextField
        name="phone"
        type="tel"
        autoComplete="tel"
        label={text.phone}
        maxLength={60}
        value={values.phone}
        error={say('phone')}
        required
        onChange={(phone) => onChange({ phone })}
      />
      {checks.phone && (
        <ContactVerificationBox
          channel="phone"
          target={values.phone}
          valid={isPhone(values.phone)}
          verified={verifiedPhone}
          onVerified={onPhoneVerified}
        />
      )}
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        label={text.email}
        maxLength={254}
        value={values.email}
        error={say('email')}
        required
        onChange={(email) => onChange({ email })}
      />
      {checks.email && (
        <ContactVerificationBox
          channel="email"
          target={values.email}
          valid={isEmail(values.email)}
          verified={verifiedEmail}
          onVerified={onEmailVerified}
        />
      )}
      <TextField
        name="name"
        type="text"
        autoComplete="name"
        label={text.name}
        value={values.name}
        error={say('name')}
        onChange={(name) => onChange({ name })}
      />
      <div className={styles.consent}>
        <input
          id="report-consent"
          type="checkbox"
          name="consent"
          checked={values.consent}
          aria-required
          aria-invalid={Boolean(consentError)}
          aria-describedby={consentError && 'consent-error'}
          onChange={(event) => onChange({ consent: event.target.checked })}
        />
        <label htmlFor="report-consent">{text.consentStart}</label>
        {/* A new tab, so nobody loses the form or its photographs. */}
        <a href="/info" target="_blank" rel="noreferrer">
          {text.consentLink}
        </a>
      </div>
      {consentError && (
        <p id="consent-error" className={ui.error} role="alert">
          {consentError}
        </p>
      )}
    </section>
  );
}
