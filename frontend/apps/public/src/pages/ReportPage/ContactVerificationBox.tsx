import { useEffect, useState } from 'react';
import { ApiError } from '@/api/client';
import { requestContactCode, verifyContactCode, type VerificationChannel } from '@/api/reports';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './ContactVerificationBox.module.css';

export interface VerifiedContact {
  target: string;
  intentId: string;
  token: string;
}

interface Props {
  channel: VerificationChannel;
  target: string;
  valid: boolean;
  verified: VerifiedContact | null;
  onVerified: (result: VerifiedContact | null) => void;
}

export function ContactVerificationBox({ channel, target, valid, verified, onVerified }: Props) {
  const { locale, messages } = usePreferences();
  const copy = messages.form.verification;
  const [intentId, setIntentId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reset verification state whenever the resident edits the phone number or e-mail.
  useEffect(() => {
    setIntentId(null);
    setCode('');
    setCooldown(0);
    setError(null);
    if (verified && verified.target !== target) onVerified(null);
  }, [target, verified, onVerified]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (verified && verified.target === target) {
    return (
      <p className={styles.verified} role="status">
        {channel === 'phone' ? copy.verifiedPhone : copy.verifiedEmail}
      </p>
    );
  }

  const explainError = (err: unknown): string => {
    if (!(err instanceof ApiError)) return copy.deliveryFailed;
    switch (err.code) {
      case 'OTP_INVALID':
        return copy.invalidCode;
      case 'OTP_EXPIRED':
      case 'OTP_ATTEMPTS_EXHAUSTED':
        return copy.expired;
      case 'OTP_COOLDOWN':
      case 'OTP_RATE_LIMITED':
      case 'OTP_SEND_LIMIT':
        return copy.busy;
      default:
        return copy.deliveryFailed;
    }
  };

  const sendCode = async (isResend: boolean) => {
    if (!valid || busy) return;
    setBusy('send');
    setError(null);
    try {
      const result = await requestContactCode({
        channel,
        target,
        ...(isResend && intentId ? { intentId } : {}),
        locale,
      });
      setIntentId(result.intentId);
      setCooldown(result.retryAfterSeconds);
    } catch (err) {
      setError(explainError(err));
    } finally {
      setBusy(null);
    }
  };

  const checkCode = async () => {
    if (!intentId || !/^\d{6}$/.test(code.trim()) || busy) return;
    setBusy('verify');
    setError(null);
    try {
      const result = await verifyContactCode({ channel, target, intentId, code: code.trim() });
      onVerified({ target, intentId, token: result.verificationToken });
    } catch (err) {
      setError(explainError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.box}>
      {!intentId ? (
        <div className={styles.row}>
          <button
            type="button"
            className={ui.secondary}
            disabled={!valid || busy !== null}
            onClick={() => void sendCode(false)}
          >
            {busy === 'send' ? copy.sending : channel === 'phone' ? copy.sendPhone : copy.sendEmail}
          </button>
        </div>
      ) : (
        <>
          <p className={ui.muted}>{channel === 'phone' ? copy.sentPhone : copy.sentEmail}</p>
          <div className={styles.row}>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              aria-label={copy.codeLabel}
              placeholder="000000"
              className={styles.codeInput}
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                setError(null);
              }}
            />
            <button
              type="button"
              className={ui.primary}
              disabled={code.length !== 6 || busy !== null}
              onClick={() => void checkCode()}
            >
              {busy === 'verify' ? copy.verifying : copy.verify}
            </button>
            <button
              type="button"
              className={ui.secondary}
              disabled={cooldown > 0 || busy !== null}
              onClick={() => void sendCode(true)}
            >
              {cooldown > 0 ? copy.resendIn(cooldown) : copy.resend}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className={ui.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
