import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '@admin/components/Card/Card';
import { NumberTiles } from '@admin/components/NumberTiles/NumberTiles';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { SelectField } from '@admin/components/SelectField/SelectField';
import { PERIODS, readPeriod, type Period } from '@admin/config/periods';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { Statistics } from '@admin/types/statistics';
import { updateAdminQuery } from '@admin/utils/adminUrlState';
import styles from './AdminStatisticsPage.module.css';
import { KindBars } from './KindBars';
import { Months } from './Months';
import { MostReportedLamps } from './MostReportedLamps';

function describeDays(days: number | null): string {
  if (days === null) return '—';
  const whole = Math.round(days);
  if (whole === 0) return 'do 1 dňa';
  return `${whole} ${whole === 1 ? 'deň' : whole <= 4 ? 'dni' : 'dní'}`;
}

function ReportsOfPeriod({ statistics, period }: { statistics: Statistics; period: Period }) {
  const { kinds, reports } = statistics;
  if (reports.sent === 0) return <p className={shared.emptyState}>V tomto období nikto nič nenahlásil.</p>;
  const highest = Math.max(...kinds.map(({ count }) => count));
  const target = (status: string) => `reports?status=${status}&period=${period}`;
  const bars = (title: string, wanted: 'lamp' | 'disorder') => {
    const rows = kinds.filter(({ kind }) => kind === wanted);
    return (
      <Card title={title}>
        {rows.length === 0 ? (
          <p className={shared.muted}>V tomto období nič.</p>
        ) : (
          <KindBars rows={rows} highest={highest} color={`var(--chart-${wanted})`} period={period} />
        )}
      </Card>
    );
  };
  return (
    <>
      <NumberTiles
        label="Hlásenia za obdobie"
        tiles={[
          { label: 'Prijaté', value: reports.sent, target: target('all') },
          { label: 'Nevybavené', value: reports.open, target: target('open') },
          { label: 'Vyriešené', value: reports.resolved, target: target('resolved') },
          { label: 'Zamietnuté', value: reports.rejected, target: target('rejected') },
          { label: 'Vyriešenie obyčajne trvá', value: describeDays(reports.daysToSolve) },
        ]}
      />
      {reports.daysToSolve !== null && (
        <p className={shared.muted}>Obyčajne: polovica hlásení bola vyriešená rýchlejšie, polovica pomalšie.</p>
      )}
      <div className={styles.cards}>
        {bars('Neporiadok', 'disorder')}
        {bars('Poruchy lámp', 'lamp')}
      </div>
      <Card title="Najčastejšie hlásené lampy">
        <MostReportedLamps period={period} />
      </Card>
    </>
  );
}

export function AdminStatisticsPage() {
  const [params, setParams] = useSearchParams();
  const period = readPeriod(params, 'year');
  const { data, loading, error, reload } = useAdminRequest(
    useCallback((signal: AbortSignal) => adminApi.getStatistics(period, signal), [period]),
    { failure: 'Štatistiku sa nepodarilo načítať' },
  );

  return (
    <section className={`${shared.page} ${styles.statistics}`}>
      <header className={shared.header}>
        <h1 className={shared.heading}>Štatistika</h1>
      </header>
      {loading && !data && <p role="status">Načítavam štatistiku…</p>}
      <RequestError message={error} onRetry={reload} />
      {data && (
        <>
          <h2>Posledných 12 mesiacov</h2>
          <Months months={data.months} visitsSince={data.visitsSince} />
          <div className={styles.period}>
            <h2>Čo ľudia hlásia</h2>
            <SelectField
              label="Obdobie"
              value={period}
              options={PERIODS}
              onChange={(value) => updateAdminQuery(setParams, { period: value, page: null })}
            />
          </div>
          <div className={`${styles.reports} ${loading ? styles.busy : ''}`} aria-busy={loading}>
            <ReportsOfPeriod statistics={data} period={period} />
          </div>
        </>
      )}
    </section>
  );
}
