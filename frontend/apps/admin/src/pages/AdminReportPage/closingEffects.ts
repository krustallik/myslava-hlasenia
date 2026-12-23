import type { ReportDetail } from '@admin/types/reports';

export type Closing = 'resolved' | 'rejected';

function letter({ mail, contactEmail, personalDataRemovedAt }: ReportDetail, closing: Closing): string {
  if (personalDataRemovedAt) return 'E-mail neodíde, kontakt na obyvateľa je už vymazaný.';
  if (mail === 'no_address') {
    return 'E-mail neodíde, obyvateľ nezadal použiteľnú adresu. Stav a správu uvidí na stránke svojho hlásenia.';
  }
  if (mail === 'no_mailbox') {
    return 'E-mail neodíde, lebo posielanie e-mailov ešte nie je nastavené. Stav a správu uvidí obyvateľ na stránke svojho hlásenia.';
  }
  return closing === 'resolved'
    ? `Na adresu ${contactEmail} odíde e-mail, že je hlásenie vyriešené. Ak napíšete správu, bude v ňom aj ona.`
    : `Na adresu ${contactEmail} odíde e-mail, že je hlásenie uzavreté, aj s vaším vysvetlením.`;
}

function publicMap(report: ReportDetail, closing: Closing, withSameLamp: boolean): string | null {
  const { kind, lightPointId, otherOpenForLamp } = report;
  if (kind === 'disorder') {
    return closing === 'resolved'
      ? 'Na verejnej mape bude označené ako vyriešené a vašu správu si tam prečíta každý. Nepíšte do nej mená ani kontakty.'
      : 'Z verejnej mapy zmizne.';
  }
  if (lightPointId === null) return null;
  return otherOpenForLamp > 0 && !withSameLamp
    ? 'Lampa ostane na mape nahlásená, kým nie sú uzavreté všetky jej hlásenia.'
    : 'Lampa bude na mape opäť vyzerať ako ostatné.';
}

/** What closing the report does, told before it happens: who gets a letter and what the public map shows. */
export const closingEffects = (report: ReportDetail, closing: Closing, withSameLamp: boolean): string[] =>
  [letter(report, closing), publicMap(report, closing, withSameLamp)].filter((text) => text !== null);
