import { Link } from 'react-router-dom';
import { adminPath } from '@admin/config/adminRoutes';
import { AdminImportPanel } from '@admin/components/AdminImportPanel/AdminImportPanel';
import { ExportMenu } from '@admin/components/ExportMenu/ExportMenu';
import { NumberTiles } from '@admin/components/NumberTiles/NumberTiles';
import { ReportsTable } from '@admin/components/ReportsTable/ReportsTable';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { START_PAGE_PARTS } from '@admin/config/startPage';
import { useAdminAuth } from '@admin/context/AdminAuthContext';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import styles from '@admin/styles/adminShared.module.css';
import type { StartPagePart } from '@admin/types/admin';
import pageStyles from './AdminDashboardPage.module.css';

type CountName = 'newReports' | 'inProgress' | 'lampMonth' | 'disorderMonth' | 'visitsMonth';

/** Every number leads to what it counts. */
const NUMBERS: ReadonlyArray<[part: StartPagePart, count: CountName, target: string]> = [
  ['new', 'newReports', 'reports?status=new'],
  ['in_progress', 'inProgress', 'reports?status=in_progress'],
  ['lamp_month', 'lampMonth', 'reports?kind=lamp&period=month&status=all'],
  ['disorder_month', 'disorderMonth', 'reports?kind=disorder&period=month&status=all'],
  ['visits_month', 'visitsMonth', 'statistics'],
];

export function AdminDashboardPage() {
  const hidden = useAdminAuth().admin?.preferences.hidden ?? [];
  const isShown = (part: StartPagePart) => !hidden.includes(part);
  const numbers = NUMBERS.filter(([part]) => isShown(part));
  const {
    data: overview,
    loading,
    error,
    reload,
  } = useAdminRequest(adminApi.getDashboardOverview, { failure: 'Prehľad sa nepodarilo načítať' });
  const settings = <Link to={adminPath('settings')}>Nastaveniach</Link>;

  return (
    <section className={`${styles.page} ${pageStyles.dashboard}`}>
      <header className={styles.header}>
        <h1 className={styles.heading}>Prehľad</h1>
        <Link to={adminPath('reports')} className={styles.button}>
          Nevybavené hlásenia
        </Link>
      </header>

      {loading && !overview && <p role="status">Načítavam prehľad…</p>}
      <RequestError message={error} onRetry={reload} />
      {overview && (
        <>
          {overview.mail === 'broken' && (
            <p className={pageStyles.warning}>
              E-maily obyvateľom neodchádzajú. <Link to={adminPath('settings')}>Prečo</Link>
            </p>
          )}
          {numbers.length > 0 && (
            <div className={pageStyles.numbers}>
              <NumberTiles
                label="Súhrnné údaje"
                tiles={numbers.map(([part, count, target]) => ({
                  label: START_PAGE_PARTS[part],
                  value: overview[count],
                  target,
                }))}
              />
            </div>
          )}

          {isShown('recent') && (
            <section className={pageStyles.activity} aria-labelledby="recent-reports-heading">
              <h2 id="recent-reports-heading">{START_PAGE_PARTS.recent}</h2>
              {overview.recent.length === 0 ? (
                <p className={styles.emptyState}>Zatiaľ neprišlo žiadne hlásenie.</p>
              ) : (
                <ReportsTable rows={overview.recent} />
              )}
            </section>
          )}

          {isShown('import') && <AdminImportPanel actions={<ExportMenu />} onImported={reload} />}

          {hidden.length === Object.keys(START_PAGE_PARTS).length ? (
            <p className={styles.emptyState}>Všetko z tejto stránky ste skryli. Vrátiť to môžete v {settings}.</p>
          ) : (
            <p className={styles.muted}>Čo sa tu ukazuje, si vyberiete v {settings}.</p>
          )}
        </>
      )}
    </section>
  );
}
