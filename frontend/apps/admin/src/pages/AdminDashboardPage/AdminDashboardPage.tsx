import { Link } from 'react-router-dom';
import { adminPath } from '@admin/config/adminRoutes';
import { AdminImportPanel } from '@admin/components/AdminImportPanel/AdminImportPanel';
import { ExportMenu } from '@admin/components/ExportMenu/ExportMenu';
import { ReportsTable } from '@admin/components/ReportsTable/ReportsTable';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { RetentionCard } from '@admin/components/RetentionCard/RetentionCard';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import styles from '@admin/styles/adminShared.module.css';
import pageStyles from './AdminDashboardPage.module.css';

export function AdminDashboardPage() {
  const {
    data: overview,
    loading,
    error,
    reload,
  } = useAdminRequest(adminApi.getDashboardOverview, { failure: 'Prehľad sa nepodarilo načítať' });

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
          <div className={pageStyles.metrics} role="group" aria-label="Súhrnné údaje">
            {(
              [
                ['Nové hlásenia', overview.newReports, 'reports?status=new'],
                ['Rieši sa', overview.inProgress, 'reports?status=in_progress'],
                ['Lampy za mesiac', overview.lampMonth, 'reports?kind=lamp&period=month&status=all'],
                ['Neporiadok za mesiac', overview.disorderMonth, 'reports?kind=disorder&period=month&status=all'],
              ] as const
            ).map(([label, value, target]) => (
              <Link key={label} to={adminPath(target)} className={pageStyles.metric}>
                <span className={pageStyles.metricLabel}>{label}</span>
                <strong>{value.toLocaleString('sk-SK')}</strong>
              </Link>
            ))}
          </div>

          <section className={pageStyles.activity} aria-labelledby="recent-reports-heading">
            <h2 id="recent-reports-heading">Najnovšie hlásenia</h2>
            {overview.recent.length === 0 ? (
              <p className={styles.emptyState}>Zatiaľ neprišlo žiadne hlásenie.</p>
            ) : (
              <ReportsTable rows={overview.recent} />
            )}
          </section>

          <div className={pageStyles.tools}>
            <AdminImportPanel actions={<ExportMenu />} onImported={reload} />
            <RetentionCard />
          </div>
        </>
      )}
    </section>
  );
}
