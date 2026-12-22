/** The words for what can be reported. The server knows only the codes, see backend/src/domain/reportRules.ts. */
export type ReportKind = 'lamp' | 'disorder';
export type ReportStatus = 'new' | 'in_progress' | 'resolved' | 'rejected';
export type Period = 'month' | 'half-year' | 'year' | 'all';

interface Name {
  icon: string;
  sk: string;
  en: string;
}

export const REPORT_CATEGORIES: Record<ReportKind, Record<string, Name>> = {
  lamp: {
    not_lit: { icon: '🌑', sk: 'Nesvieti', en: 'Not lit' },
    goes_out: { icon: '✨', sk: 'Bliká alebo zhasína', en: 'Flickers or goes out' },
    group_not_lit: { icon: '🌃', sk: 'Nesvieti viac lámp', en: 'Several lamps are dark' },
    exposed_wires: { icon: '⚡', sk: 'Odkryté vodiče', en: 'Exposed wires' },
    damaged_pole: { icon: '🔨', sk: 'Poškodený stĺp alebo svietidlo', en: 'Damaged pole or light' },
    damaged_base: { icon: '🧱', sk: 'Poškodená päta stĺpa', en: 'Damaged foot of the pole' },
    tilted: { icon: '📐', sk: 'Naklonený stĺp', en: 'Leaning pole' },
    overgrown: { icon: '🌿', sk: 'Zakrytá zeleňou', en: 'Covered by greenery' },
    other: { icon: '✏️', sk: 'Iné', en: 'Something else' },
  },
  disorder: {
    parking: { icon: '🚗', sk: 'Zle zaparkované auto', en: 'Badly parked car' },
    dump: { icon: '🛋️', sk: 'Skládka alebo odpad', en: 'Dumped waste' },
    full_bin: { icon: '🗑️', sk: 'Plný kôš alebo kontajner', en: 'Full bin or container' },
    fallen_tree: { icon: '🌳', sk: 'Spadnutý strom alebo konár', en: 'Fallen tree or branch' },
    road: { icon: '🚧', sk: 'Poškodená cesta alebo chodník', en: 'Damaged road or pavement' },
    vandalism: { icon: '💢', sk: 'Vandalizmus', en: 'Vandalism' },
    animals: { icon: '🐾', sk: 'Problém so zvieratami', en: 'Problem with animals' },
    other: { icon: '✏️', sk: 'Iné', en: 'Something else' },
  },
};

export const STATUS_NAMES: Record<ReportStatus, { sk: string; en: string }> = {
  new: { sk: 'Nové', en: 'New' },
  in_progress: { sk: 'Rieši sa', en: 'In progress' },
  resolved: { sk: 'Vyriešené', en: 'Solved' },
  rejected: { sk: 'Zamietnuté', en: 'Declined' },
};

export const categoryOf = (kind: ReportKind, category: string): Name =>
  REPORT_CATEGORIES[kind][category] ?? REPORT_CATEGORIES[kind].other;
