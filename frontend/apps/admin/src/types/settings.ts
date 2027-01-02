/** How long personal data stays: `days` after a report is closed, at the latest `limitDays` after it was sent. */
export interface RetentionSetting {
  days: number;
  min: number;
  max: number;
  limitDays: number;
}

/** What the public form insists on. */
export interface ContactChecks {
  phone: boolean;
  email: boolean;
}

export type MailState =
  { state: 'off' } | { state: 'works'; from: string } | { state: 'broken'; from: string; reason: string };

export type SmsState =
  | { state: 'off' }
  | { state: 'works'; from: string; balance: number | null; currency: string }
  | { state: 'broken'; from: string; reason: string };

/** What holds for the whole office. */
export interface OfficeSettings {
  retention: RetentionSetting;
  contactChecks: ContactChecks;
  mail: MailState;
  sms?: SmsState;
}
