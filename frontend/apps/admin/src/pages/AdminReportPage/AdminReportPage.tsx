import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { categoryOf } from '@shared/reportNames';
import { RequestError } from '@admin/components/RequestError/RequestError';
import { StatusBadge } from '@admin/components/StatusBadge/StatusBadge';
import { useAdminRequest } from '@admin/hooks/useAdminRequest';
import { lastReports } from '@admin/pages/AdminReportsPage/lastReports';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail } from '@admin/types/reports';
import styles from './AdminReportPage.module.css';
import { ContactCard } from './ContactCard';
import { MoreOptions } from './MoreOptions';
import { ReportFacts } from './ReportFacts';
import { ReportHistory } from './ReportHistory';
import { ReportPhotos } from './ReportPhotos';
import { ReportSteps } from './ReportSteps';
import { useLettersOnTheWay } from './useLettersOnTheWay';

export function AdminReportPage() {
  const id = Number(useParams().id);
  return <Report key={id} id={id} />;
}

function Report({ id }: { id: number }) {
  const { data, error, reload } = useAdminRequest(
    useCallback(() => adminApi.getReport(id), [id]),
    { failure: 'Hlásenie sa nepodarilo načítať.' },
  );
  const [report, setReport] = useState<ReportDetail | null>(null);
  // Own changes leave unfinished texts alone. Loading the report again starts the whole page anew.
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    setReport(data);
    setLoaded((count) => count + 1);
  }, [data]);
  // Not the rest: a change of a colleague has to be loaded as a whole.
  const update = useCallback(
    (part: Pick<ReportDetail, 'emails'> | Pick<ReportDetail, 'photos' | 'events'>) =>
      setReport((current) => current && { ...current, ...part }),
    [],
  );
  useLettersOnTheWay(report, update);

  const back = (
    <Link to={lastReports()} className={shared.buttonSecondary}>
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
  const props = { report, onSaved: setReport, onReload: reload };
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
      {/* On a phone one under the other: what happened, what to do, what has been done. */}
      <div key={loaded} className={styles.columns}>
        <div className={styles.facts}>
          <ReportFacts {...props} />
          <ReportPhotos report={report} onPublished={update} />
        </div>
        <div className={styles.work}>
          <ReportSteps {...props} />
          <ContactCard report={report} />
          <MoreOptions {...props} />
        </div>
        <ReportHistory report={report} />
      </div>
    </section>
  );
}
