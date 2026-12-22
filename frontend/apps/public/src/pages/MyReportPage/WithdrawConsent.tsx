import { useState } from 'react';
import { deleteMyData } from '@/api/reports';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';

type Step = 'start' | 'sure' | 'deleting';

export function WithdrawConsent({ token, onDone }: { token: string; onDone: () => void }) {
  const { messages } = usePreferences();
  const text = messages.mine;
  const [step, setStep] = useState<Step>('start');
  const [failed, setFailed] = useState(false);
  const remove = async () => {
    setStep('deleting');
    setFailed(false);
    try {
      await deleteMyData(token);
      onDone();
    } catch {
      setFailed(true);
      setStep('sure');
    }
  };
  return (
    <section className={ui.card}>
      <h2>{text.withdraw}</h2>
      <p>{text.withdrawHint}</p>
      {step === 'start' ? (
        <div className={ui.actions}>
          <button type="button" className={ui.danger} onClick={() => setStep('sure')}>
            {text.withdraw}
          </button>
        </div>
      ) : (
        <>
          <p role="alert">
            <strong>{text.withdrawSure}</strong>
          </p>
          <div className={ui.actions}>
            <button type="button" className={ui.secondary} autoFocus onClick={() => setStep('start')}>
              {messages.map.cancel}
            </button>
            <button type="button" className={ui.danger} disabled={step === 'deleting'} onClick={() => void remove()}>
              {text.withdrawYes}
            </button>
          </div>
        </>
      )}
      {failed && (
        <p className={ui.error} role="alert">
          {text.withdrawFailed}
        </p>
      )}
    </section>
  );
}
