import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { categoryOf } from '@shared/reportNames';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { StatusBadge } from '@admin/components/StatusBadge/StatusBadge';
import { adminPath } from '@admin/config/adminRoutes';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminReportPage.module.css';
import { ContactCard } from './ContactCard';
import { ReportEditor } from './ReportEditor';
import { ReportFacts } from './ReportFacts';
import { ReportHistory } from './ReportHistory';
import { ReportPhotos } from './ReportPhotos';

export function AdminReportPage() {
  const id = Number(useParams().id);
  return <Report key={id} id={id} />;
}

function Report({ id }: { id: number }) {
  const navigate = useNavigate();
  const { data, error, reload } = useAdminRequest(
    useCallback(() => adminApi.getReport(id), [id]),
    { failure: 'Hlásenie sa nepodarilo načítať.' },
  );
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  useEffect(() => setReport(data), [data]);

  const remove = async () => {
    if (!window.confirm(`Naozaj zmazať celé hlásenie č. ${id} aj s fotografiami? Nedá sa to vrátiť.`)) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await adminApi.deleteReport(id);
      void navigate(adminPath('reports'));
    } catch (cause) {
      setDeleteError(errorMessage(cause, 'Zmazanie zlyhalo'));
      setDeleting(false);
    }
  };

  const back = (
    <Link to={adminPath('reports')} className={shared.buttonSecondary}>
      Späť na hlásenia
    </Link>
  );
  if (!report) {
    return (
      <section className={shared.page}>
        {error ? <RequestError message={error} onRetry={reload} /> : <p role="status">Načítavam…</p>}
        {error && <p>{back}</p>}
      </section>
    );
  }
  const { icon, sk } = categoryOf(report.kind, report.category);
  return (
    <section className={shared.page}>
      <header className={shared.header}>
        <div>
          <h1 className={shared.heading}>
            <span aria-hidden="true">{icon}</span> {sk}
          </h1>
          <p>
            <StatusBadge status={report.status} /> Hlásenie č. {id}
          </p>
        </div>
        {back}
      </header>
      <div className={styles.columns}>
        <div className={styles.column}>
          <ReportFacts report={report} />
          <ReportPhotos report={report} onChange={setReport} />
          <ReportHistory events={report.events} />
        </div>
        <div className={styles.column}>
          {/* The version changes only when these fields do, so publishing a photograph keeps an unfinished text. */}
          <ReportEditor key={report.version} report={report} onSaved={setReport} onReload={reload} />
          <ContactCard report={report} onRemoved={setReport} />
          <section className={shared.card}>
            <h2 className={styles.title}>Zmazať hlásenie</h2>
            <p className={shared.muted}>
              Pre omyly a spam. Vybavené hlásenia nechajte, zmiznú z nich iba osobné údaje.
            </p>
            <button type="button" className={shared.buttonDanger} disabled={deleting} onClick={() => void remove()}>
              {deleting ? 'Mažem…' : 'Zmazať hlásenie'}
            </button>
            {deleteError && (
              <p className={shared.error} role="alert">
                {deleteError}
              </p>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
