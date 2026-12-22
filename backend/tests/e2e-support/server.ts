import { createServer } from 'node:http';
import { createApp } from '../../src/app.js';
import { assertMigrationsCurrent } from '../../src/db/migrate.js';
import { pool } from '../../src/db/pool.js';
import {
  startImportQueueWorker,
  stopImportQueueWorker,
} from '../../src/services/streetLightsImport/importQueueWorker.js';
import { assertDisposableDatabase } from './disposableDatabase.js';

assertDisposableDatabase(process.env);

const port = Number(process.env.PORT ?? 5000);
const server = createServer(createApp(process.env));

async function start(): Promise<void> {
  await assertMigrationsCurrent(pool);
  await startImportQueueWorker();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  process.stdout.write(`E2E_BACKEND_READY ${port}\n`);
}

void start().catch(async (error: unknown) => {
  console.error(error);
  await pool.end();
  process.exitCode = 1;
});

const shutdown = () => {
  void stopImportQueueWorker().finally(() => {
    if (server.listening) server.close(() => void pool.end());
    else void pool.end();
  });
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
