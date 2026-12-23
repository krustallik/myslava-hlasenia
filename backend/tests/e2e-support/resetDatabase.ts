import type { Pool } from 'pg';

export async function resetE2EDatabase(pool: Pick<Pool, 'query'>): Promise<void> {
  await pool.query(`
    TRUNCATE TABLE
      reports,
      report_photos,
      report_events,
      app_settings,
      site_visits,
      import_batch_rows,
      inventory_audit_events,
      import_batches,
      admin_activity_logs,
      admin_refresh_sessions,
      light_points,
      admins
    RESTART IDENTITY CASCADE
  `);
}
