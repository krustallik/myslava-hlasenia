import type { PoolClient } from 'pg';
import type { ReportStatus } from '../../domain/reportRules.js';

type Client = Pick<PoolClient, 'query'>;

/** Letters wait only where somebody has set up a mailbox and it has worked lately. */
const MAILBOX_IS_SET_UP = `EXISTS (
  SELECT 1 FROM app_settings WHERE key = 'mailer' AND updated_at > NOW() - INTERVAL '7 days')`;

/** Anybody can type the address of a stranger into the form. */
const MOST_FOR_ONE_ADDRESS_A_DAY = 10;

/** The report has arrived: a letter with the private link. */
export async function queueReceived(client: Client, reportId: number): Promise<void> {
  await client.query(
    `INSERT INTO report_emails (report_id, kind)
     SELECT r.id, 'received' FROM reports r
      WHERE r.id = $1 AND r.contact_email IS NOT NULL AND ${MAILBOX_IS_SET_UP}
        AND (SELECT COUNT(*) FROM report_emails e JOIN reports other ON other.id = e.report_id
              WHERE LOWER(other.contact_email) = LOWER(r.contact_email)
                AND e.created_at > NOW() - INTERVAL '1 day') < $2`,
    [reportId, MOST_FOR_ONE_ADDRESS_A_DAY],
  );
}

/** The office has changed the status. The end of the work is announced; what was said before and has not left yet is not. */
export async function queueStatus(client: Client, reportId: number, status: ReportStatus): Promise<void> {
  const closed = status === 'resolved' || status === 'rejected';
  await client.query(
    `DELETE FROM report_emails
      WHERE report_id = $1 AND sent_at IS NULL AND failed_at IS NULL AND (kind <> 'received' OR $2)`,
    [reportId, closed],
  );
  if (!closed) return;
  await client.query(
    `INSERT INTO report_emails (report_id, kind)
     SELECT id, $2 FROM reports WHERE id = $1 AND contact_email IS NOT NULL AND ${MAILBOX_IS_SET_UP}`,
    [reportId, status],
  );
}
