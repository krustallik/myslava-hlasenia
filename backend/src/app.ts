import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import { createRuntimeConfig } from './config/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAdminCsrfGuard, createHostBoundary } from './middleware/productionRequestBoundary.js';
import { createReportUpload, type ReportUploadLimits } from './middleware/reportUpload.js';
import adminRoutes from './routes/admin.routes.js';
import healthRoutes from './routes/health.routes.js';
import { createPublicRouter } from './routes/publicReports.routes.js';
import siteRoutes from './routes/site.routes.js';
import { createProxyTrustPredicate, parseTrustedProxyCidrs } from './security/clientAddress.js';

export interface AppOptions {
  /** Smaller in the tests, so that a test can exceed them. */
  reportUploadLimits?: ReportUploadLimits;
}

/** Builds the API without starting the database connection or the background work. */
export function createApp(env: Record<string, string | undefined> = process.env, options: AppOptions = {}): Express {
  const runtimeConfig = createRuntimeConfig(env);
  const app = express();
  app.disable('x-powered-by');
  const trustedProxyCidrs = parseTrustedProxyCidrs(runtimeConfig.trustProxyCidrs.join(','));
  app.set('trust proxy', trustedProxyCidrs.length > 0 ? createProxyTrustPredicate(trustedProxyCidrs) : false);

  app.use(cookieParser());
  app.use(express.json());
  app.use('/api', (_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', createHostBoundary(runtimeConfig, 'either'));
  app.use('/api', healthRoutes, siteRoutes);

  app.use('/api/admin', createHostBoundary(runtimeConfig, 'admin'), createAdminCsrfGuard(runtimeConfig), adminRoutes);
  app.use(
    '/api',
    createHostBoundary(runtimeConfig, 'public'),
    createPublicRouter(createReportUpload(options.reportUploadLimits)),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
