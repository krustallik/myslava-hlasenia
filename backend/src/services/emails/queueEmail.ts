import type { PoolClient } from 'pg';
import { isEmail } from '../../domain/reportInput.js';
import type { ReportStatus } from '../../domain/reportRules.js';
import { MAILBOX_IS_SET_UP } from './mailerState.js';

type Client = Pick<PoolClient, 'query'>;

/** Anybody can type the address of a stranger into the form. */
const MOST_FOR_ONE_ADDRESS_A_DAY = 10;
/** More than a village needs, and few enough for the provider not to take the mailbox for a sender of spam. */
const MOST_FOR_ALL_A_DAY = 200;

/** Where the office does not check addresses, there may be anything in place of one. */
async function hasAddress(client: Client, reportId: number): Promise<boolean> {
  const { rows } = await client.query<{ address: string | null }>(
    'SELECT contact_email AS address FROM reports WHERE id = $1',
    [reportId],
  );
  return isEmail(rows[0].address);
}

/** The report has arrived: a letter with the private link. Above the limits the page of the resident offers the link. */
export async function queueReceived(client: Client, reportId: number): Promise<void> {
  if (!(await hasAddress(client, reportId))) return;
  await client.query(
    `INSERT INTO report_emails (report_id, kind)
     SELECT r.id, 'received' FROM reports r
      WHERE r.id = $1 AND ${MAILBOX_IS_SET_UP}
        AND (SELECT COUNT(*) < $2 AND COUNT(*) FILTER (WHERE LOWER(other.contact_email) = LOWER(r.contact_email)) < $3
               FROM report_emails e JOIN reports other ON other.id = e.report_id
              WHERE e.created_at > NOW() - INTERVAL '1 day')`,
    [reportId, MOST_FOR_ALL_A_DAY, MOST_FOR_ONE_ADDRESS_A_DAY],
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
  if (!closed || !(await hasAddress(client, reportId))) return;
  await client.query(`INSERT INTO report_emails (report_id, kind) SELECT $1, $2 WHERE ${MAILBOX_IS_SET_UP}`, [
    reportId,
    status,
  ]);
}
