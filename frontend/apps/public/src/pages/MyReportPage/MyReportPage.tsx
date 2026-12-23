import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { getSite } from '@/api/mapData';
import { getMyReport, type Receipt } from '@/api/reports';
import { Page } from '@/components/Page';
import ui from '@/components/ui.module.css';
import { useLoaded } from '@/hooks/useLoaded';
import { usePageTitle, usePreferences } from '@/i18n/Preferences';
import { MyReportDetails } from './MyReportDetails';
import { SaveLink } from './SaveLink';
import { WithdrawConsent } from './WithdrawConsent';

/** The page only the sender can open: the secret stands after # and browsers never send that part to a server. */
export function MyReportPage() {
  const { hash } = useLocation();
  return <MyReport key={hash} token={hash.slice(1)} />;
}

function MyReport({ token }: { token: string }) {
  const { messages } = usePreferences();
  const text = messages.mine;
  const { state } = useLocation() as { state: { receipt?: Receipt } | null };
  const receipt = state?.receipt;
  const report = useLoaded(useCallback(() => getMyReport(token), [token]));
  const site = useLoaded(getSite);
  const unknown = report.error instanceof ApiError && report.error.code === 'REPORT_UNKNOWN';
  const number = report.data?.number ?? receipt?.number;
  const emailedTo = report.data?.linkEmailed ? report.data.email : null;
  // Also when the report could not be loaded: then nobody knows whether a letter has left.
  const linkOnlyHere = report.data ? !report.data.linkEmailed : report.error !== null;
  const title = number ? text.title(number) : unknown ? text.unknownTitle : messages.title;
  usePageTitle(title);

  return (
    <Page title={title}>
      {receipt && (
        <section className={ui.card} role="status">
          <h2>✓ {text.thanks}</h2>
          {receipt.duplicate && <p>{text.duplicate}</p>}
          {emailedTo && <p>{text.linkEmailed(emailedTo)}</p>}
        </section>
      )}
      {number && linkOnlyHere && <SaveLink />}
      {report.data ? (
        <>
          <MyReportDetails token={token} report={report.data} area={site.data?.area ?? null} />
          {!report.data.personalDataRemovedAt && <WithdrawConsent token={token} onDone={report.reload} />}
        </>
      ) : unknown ? (
        <p>{text.unknown}</p>
      ) : report.error ? (
        <section className={ui.card}>
          <p role="alert">{text.failed}</p>
          <p>
            <button type="button" className={ui.primary} onClick={report.reload}>
              {messages.retry}
            </button>
          </p>
        </section>
      ) : (
        <p role="status">{messages.loading}</p>
      )}
    </Page>
  );
}
