import { useEffect } from 'react';
import { adminApi } from '@admin/services/adminApi';
import type { ReportDetail } from '@admin/types/reports';

/** The sender looks for letters every five seconds. */
const LOOK_EVERY_MS = 4_000;
const MOST_LOOKS = 5;

/** A letter leaves within seconds after a step: the page shows it without being loaded again. */
export function useLettersOnTheWay(
  report: ReportDetail | null,
  onChange: (part: Pick<ReportDetail, 'emails'>) => void,
): void {
  const id = report?.id;
  const waiting = report?.emails.some(({ state }) => state === 'waiting') ?? false;
  useEffect(() => {
    if (!waiting || id === undefined) return;
    let looks = 0;
    const timer = window.setInterval(() => {
      looks += 1;
      if (looks >= MOST_LOOKS) window.clearInterval(timer);
      adminApi.getReport(id).then(
        ({ emails }) => onChange({ emails }),
        () => undefined,
      );
    }, LOOK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [id, waiting, onChange]);
}
