import type { ReactNode } from 'react';
import type { SetURLSearchParams } from 'react-router-dom';
import { REPORT_CATEGORIES } from '@shared/reportNames';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportFilters } from '@admin/types/reports';
import { updateAdminQuery } from '@admin/utils/adminUrlState';
import styles from './AdminReportsPage.module.css';
import { KINDS, PERIODS, STATUSES } from './reportFilters';

interface SelectProps {
  label: string;
  value: string;
  options: ReadonlyArray<readonly [value: string, name: string]>;
  onChange: (value: string) => void;
}

function Select({ label, value, options, onChange }: SelectProps) {
  return (
    <label className={shared.selectField}>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

interface Props {
  filters: ReportFilters;
  search: string;
  onSearch: (text: string) => void;
  setParams: SetURLSearchParams;
  children: ReactNode;
}

export function ReportFilterBar({ filters, search, onSearch, setParams, children }: Props) {
  const { kind, category = '', status = 'all', period = 'all' } = filters;
  const change = (values: Record<string, string | null>) => updateAdminQuery(setParams, { ...values, page: null });
  return (
    <div className={styles.filters} role="search" aria-label="Filtre hlásení">
      <label className={`${shared.field} ${styles.search}`}>
        <span>Hľadať</span>
        <input
          type="search"
          autoComplete="off"
          placeholder="Číslo, lampa, opis, meno, telefón, e-mail"
          maxLength={100}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      </label>
      <Select label="Stav" value={status} options={STATUSES} onChange={(value) => change({ status: value })} />
      <Select
        label="Druh"
        value={kind ?? ''}
        options={KINDS}
        onChange={(value) => change({ kind: value || null, category: null })}
      />
      {kind && (
        <Select
          label="Čo sa stalo"
          value={category}
          options={[
            ['', 'Čokoľvek'],
            ...Object.entries(REPORT_CATEGORIES[kind]).map(([code, { sk }]) => [code, sk] as const),
          ]}
          onChange={(value) => change({ category: value || null })}
        />
      )}
      <Select
        label="Obdobie"
        value={period}
        options={PERIODS}
        onChange={(value) => change({ period: value === 'all' ? null : value })}
      />
      {children}
    </div>
  );
}
