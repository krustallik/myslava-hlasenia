import { pool } from '../db/pool.js';
import { PERIOD_INTERVALS, type Period } from '../domain/reportRules.js';

/** Days and months follow the clocks in Slovakia, wherever the server stands. */
const TIME_ZONE = "AT TIME ZONE 'Europe/Bratislava'";
const LOCAL_NOW = `(NOW() ${TIME_ZONE})`;

/** One more opening of the public site today. Who it was is not written anywhere. */
export async function countVisit(): Promise<void> {
  await pool.query(
    `INSERT INTO site_visits (day, visits) VALUES (${LOCAL_NOW}::date, 1)
     ON CONFLICT (day) DO UPDATE SET visits = site_visits.visits + 1`,
  );
}

export async function countVisitsOfMonth(): Promise<number> {
  const { rows } = await pool.query<{ visits: number }>(
    `SELECT COALESCE(SUM(visits), 0)::integer AS visits FROM site_visits
      WHERE day > (${LOCAL_NOW} - INTERVAL '1 month')::date`,
  );
  return rows[0].visits;
}

/** The last twelve calendar months, also those in which nothing happened. */
const MONTHS = `
  SELECT to_char(month, 'YYYY-MM') AS month, COALESCE(v.visits, 0)::integer AS visits,
         COALESCE(r.lamps, 0)::integer AS lamps, COALESCE(r.disorders, 0)::integer AS disorders
    FROM generate_series(
           date_trunc('month', ${LOCAL_NOW}) - INTERVAL '11 months', ${LOCAL_NOW}, INTERVAL '1 month'
         ) AS month
    LEFT JOIN (SELECT date_trunc('month', day::timestamp) AS month, SUM(visits) AS visits
                 FROM site_visits GROUP BY 1) v USING (month)
    LEFT JOIN (SELECT date_trunc('month', submitted_at ${TIME_ZONE}) AS month,
                      COUNT(*) FILTER (WHERE kind = 'lamp') AS lamps,
                      COUNT(*) FILTER (WHERE kind = 'disorder') AS disorders
                 FROM reports GROUP BY 1) r USING (month)
   ORDER BY month`;

const SENT_IN_PERIOD = '($1::interval IS NULL OR submitted_at >= NOW() - $1::interval)';

/** How the site is used, month by month, and what people reported in the period. */
export async function getStatistics(period: Period) {
  const params = [PERIOD_INTERVALS[period]];
  const [months, visits, kinds, reports] = await Promise.all([
    pool.query(MONTHS),
    pool.query(`SELECT to_char(MIN(day), 'YYYY-MM-DD') AS since FROM site_visits`),
    pool.query(
      `SELECT kind, category, COUNT(*)::integer AS count FROM reports WHERE ${SENT_IN_PERIOD}
        GROUP BY kind, category ORDER BY count DESC, kind, category`,
      params,
    ),
    // The middle one of all solved reports: a single forgotten one does not spoil it, as it would an average.
    pool.query(
      `SELECT COUNT(*)::integer AS sent,
              COUNT(*) FILTER (WHERE status IN ('new', 'in_progress'))::integer AS open,
              COUNT(*) FILTER (WHERE status = 'resolved')::integer AS resolved,
              COUNT(*) FILTER (WHERE status = 'rejected')::integer AS rejected,
              (EXTRACT(EPOCH FROM percentile_cont(0.5) WITHIN GROUP (ORDER BY closed_at - submitted_at)
                 FILTER (WHERE status = 'resolved')) / 86400)::float8 AS "daysToSolve"
         FROM reports WHERE ${SENT_IN_PERIOD}`,
      params,
    ),
  ]);
  return { months: months.rows, visitsSince: visits.rows[0].since, kinds: kinds.rows, reports: reports.rows[0] };
}
