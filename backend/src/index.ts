import { createApp } from './app.js';
import { config } from './config/index.js';
import { assertMigrationsCurrent } from './db/migrate.js';
import { pool } from './db/pool.js';
import { getRetentionDays } from './services/appSettings.service.js';
import { applyRetention } from './services/reports/personalData.js';
import { startImportQueueWorker, stopImportQueueWorker } from './services/streetLightsImport/importQueueWorker.js';

const HOUSEKEEPING_INTERVAL_MS = 15 * 60 * 1000;

/** Deletes personal data whose time has come; no request waits for it. */
async function deleteOldPersonalData(): Promise<void> {
  const deleted = await applyRetention(await getRetentionDays());
  if (deleted > 0) console.log(`Personal data deleted after the retention time: ${deleted} reports`);
}

async function start(): Promise<void> {
  try {
    await pool.query('SELECT 1');
    await assertMigrationsCurrent(pool);
    await deleteOldPersonalData();
    await startImportQueueWorker();
    console.log('Database connection and migration ledger verified');
  } catch {
    console.error('Database connection failed');
    process.exit(1);
  }

  const timer = setInterval(() => {
    deleteOldPersonalData().catch(() => console.error('Deleting old personal data failed'));
  }, HOUSEKEEPING_INTERVAL_MS);
  const server = createApp(process.env).listen(config.port, () => {
    console.log(`Backend listening on port ${config.port}`);
  });

  const shutdown = async () => {
    clearInterval(timer);
    await stopImportQueueWorker();
    if (server.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

void start();
