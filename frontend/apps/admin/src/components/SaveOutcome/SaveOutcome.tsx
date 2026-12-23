import type { Outcome } from '@admin/hooks/useInstantSave';
import shared from '@admin/styles/adminShared.module.css';

/** Whether the last change of a setting has been saved. */
export function SaveOutcome({ outcome }: { outcome: Outcome | null }) {
  if (!outcome) return null;
  const { text, failed } = outcome;
  return (
    <p className={failed ? shared.error : shared.success} role={failed ? 'alert' : 'status'}>
      {text}
    </p>
  );
}
