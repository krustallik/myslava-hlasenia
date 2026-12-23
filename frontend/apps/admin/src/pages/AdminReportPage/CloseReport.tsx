import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ReportKind } from '@shared/reportNames';
import shared from '@admin/styles/adminShared.module.css';
import { closingEffects, type Closing } from './closingEffects';
import styles from './ReportSteps.module.css';
import { useReportChange, type ReportProps } from './useReportChange';

export const MAX_NOTE = 2000;

const WORDS: Record<Closing, { title: string; message: string; examples: Record<ReportKind, string>; submit: string }> =
  {
    resolved: {
      title: 'Označiť ako vyriešené',
      message: 'Správa pre obyvateľa (nepovinná)',
      examples: { lamp: 'Napríklad: Svietidlo sme vymenili.', disorder: 'Napríklad: Odpad sme odviezli.' },
      submit: 'Uzavrieť hlásenie',
    },
    rejected: {
      title: 'Zamietnuť hlásenie',
      message: 'Prečo ho zamietate? Obyvateľ si to prečíta.',
      examples: {
        lamp: 'Napríklad: Táto lampa nepatrí mestskej časti.',
        disorder: 'Napríklad: Pozemok nepatrí mestskej časti.',
      },
      submit: 'Zamietnuť hlásenie',
    },
  };

/** The last step. A letter cannot be taken back, so first it says what will happen. */
export function CloseReport({ closing, onCancel, ...props }: ReportProps & { closing: Closing; onCancel: () => void }) {
  const { report } = props;
  const { save, saving, failure } = useReportChange(props);
  const [message, setMessage] = useState(report.publicNote ?? '');
  const [sameLamp, setSameLamp] = useState(false);
  const [reasonMissing, setReasonMissing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const words = WORDS[closing];
  useEffect(() => heading.current?.focus(), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const publicNote = message.trim();
    if (closing === 'rejected' && !publicNote) {
      setReasonMissing(true);
      field.current?.focus();
      return;
    }
    setReasonMissing(false);
    void save({ status: closing, publicNote, ...(sameLamp && { sameLamp }) });
  };

  return (
    <form className={styles.closing} noValidate onSubmit={submit}>
      <h3 ref={heading} tabIndex={-1}>
        {words.title}
      </h3>
      <label className={shared.field}>
        <span>{words.message}</span>
        <textarea
          ref={field}
          rows={3}
          maxLength={MAX_NOTE}
          placeholder={words.examples[report.kind]}
          aria-invalid={reasonMissing}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </label>
      {reasonMissing && (
        <p className={shared.error} role="alert">
          Napíšte obyvateľovi, prečo hlásenie zamietate.
        </p>
      )}
      {closing === 'resolved' && report.otherOpenForLamp > 0 && (
        <label className={shared.checkboxRow}>
          <input type="checkbox" checked={sameLamp} onChange={(event) => setSameLamp(event.target.checked)} />
          <span>
            Uzavrieť aj ďalšie nevybavené hlásenia tejto lampy ({report.otherOpenForLamp}). Ich odosielatelia dostanú tú
            istú správu.
          </span>
        </label>
      )}
      <div className={styles.effects}>
        <strong>Čo sa stane:</strong>
        <ul>
          {closingEffects(report, closing, sameLamp).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </div>
      {failure}
      <div className={shared.actions}>
        <button type="submit" className={shared.button} disabled={saving}>
          {saving ? 'Ukladám…' : words.submit}
        </button>
        <button type="button" className={shared.buttonSecondary} disabled={saving} onClick={onCancel}>
          Späť
        </button>
      </div>
    </form>
  );
}
