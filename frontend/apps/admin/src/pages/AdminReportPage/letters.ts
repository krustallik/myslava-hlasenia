import type { ReportEmail } from '@admin/types/reports';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';

function reason(error: string | null): string {
  if (error === 'LATE') return 'schránka úradu dlho nefungovala a správa by už prišla neskoro';
  return error?.startsWith('EENVELOPE')
    ? 'poštový server túto adresu odmietol'
    : 'poštový server správu ani po viacerých pokusoch neprijal';
}

/** What became of the letter about the end of the work. */
export function closingLetter(email: ReportEmail | undefined): string {
  switch (email?.state) {
    case 'sent':
      return `E-mail obyvateľovi odišiel ${formatOperatorDateTime(email.at)}.`;
    case 'waiting':
      return 'E-mail obyvateľovi čaká na odoslanie.';
    case 'failed':
      return `E-mail obyvateľovi sa nepodarilo doručiť: ${reason(email.error)}. Ak treba, zavolajte mu.`;
    default:
      return 'Obyvateľ nedostal e-mail, stav vidí na stránke svojho hlásenia.';
  }
}

const ABOUT: Record<ReportEmail['kind'], string> = {
  received: 'Hlásenie sme prijali',
  resolved: 'Hlásenie je vyriešené',
  rejected: 'Hlásenie je uzavreté',
};
const STATES: Record<ReportEmail['state'], string> = {
  sent: 'odoslaný',
  waiting: 'čaká na odoslanie',
  failed: 'nedoručený',
};

/** A line in the history of the report. */
export const letterLine = ({ kind, state }: ReportEmail) => `E-mail „${ABOUT[kind]}“ – ${STATES[state]}`;
