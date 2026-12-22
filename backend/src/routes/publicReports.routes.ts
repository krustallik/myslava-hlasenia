import { Router, type Request } from 'express';
import { area } from '../domain/area.js';
import { readReportInput, isTrackingToken } from '../domain/reportInput.js';
import { isPeriod, RETENTION_LIMIT_DAYS } from '../domain/reportRules.js';
import { createReportRateLimit, createTrackingRateLimit } from '../middleware/reportRateLimit.js';
import type { ReportUpload } from '../middleware/reportUpload.js';
import { getRetentionDays } from '../services/appSettings.service.js';
import { getPublicPhoto, listPublicDisorders, listPublicLamps } from '../services/reports/publicReports.js';
import { getResidentPhoto, getResidentReport, withdrawConsent } from '../services/reports/residentReport.js';
import { submitReport } from '../services/reports/submitReport.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isUuid } from '../utils/requestNumbers.js';
import { sendPhoto } from '../utils/sendPhoto.js';

/** The browser keeps the answer, but asks each time whether it still holds. */
const ASK_AGAIN = 'no-cache';

const wantsThumbnail = (request: Request) => request.query.size === 'small';

function photoId(request: Request): string {
  if (!isUuid(request.params.photoId)) throw new AppError(404, 'Fotografia sa nenašla');
  return request.params.photoId;
}

/** The private link carries the token behind #, which no server ever sees; the page sends it in this header. */
function trackingToken(request: Request): string {
  const token = request.get('x-report-token');
  if (!isTrackingToken(token)) {
    throw new AppError(404, 'There is no report for this link.', { code: 'REPORT_UNKNOWN' });
  }
  return token;
}

/** Everything a visitor without an account can do. */
export function createPublicRouter(upload: ReportUpload): Router {
  const router = Router();

  router.get(
    '/site',
    asyncHandler(async (_request, response) => {
      const retention = { days: await getRetentionDays(), limitDays: RETENTION_LIMIT_DAYS };
      response.setHeader('Cache-Control', ASK_AGAIN).json({ success: true, data: { area, retention } });
    }),
  );
  router.get(
    '/lamps',
    asyncHandler(async (_request, response) => {
      response.setHeader('Cache-Control', ASK_AGAIN).json({ success: true, data: await listPublicLamps() });
    }),
  );
  router.get(
    '/disorders',
    asyncHandler(async (request, response) => {
      const period = request.query.period ?? 'month';
      if (!isPeriod(period)) throw new AppError(400, 'Neplatné obdobie');
      response.setHeader('Cache-Control', ASK_AGAIN).json({ success: true, data: await listPublicDisorders(period) });
    }),
  );
  router.get(
    '/photos/:photoId',
    asyncHandler(async (request, response) => {
      sendPhoto(response, await getPublicPhoto(photoId(request), wantsThumbnail(request)), 'public, max-age=300');
    }),
  );

  router.post(
    '/reports',
    createReportRateLimit(),
    asyncHandler(async (request, response) => {
      const photos = await upload(request, response);
      const receipt = await submitReport(readReportInput((request.body ?? {}) as Record<string, unknown>), photos);
      response.status(receipt.duplicate ? 200 : 201).json({ success: true, data: receipt });
    }),
  );

  const myReport = Router();
  myReport.use(createTrackingRateLimit());
  myReport.get(
    '/',
    asyncHandler(async (request, response) => {
      response.json({ success: true, data: await getResidentReport(trackingToken(request)) });
    }),
  );
  myReport.get(
    '/photos/:photoId',
    asyncHandler(async (request, response) => {
      const image = await getResidentPhoto(trackingToken(request), photoId(request), wantsThumbnail(request));
      sendPhoto(response, image, 'no-store');
    }),
  );
  myReport.delete(
    '/personal-data',
    asyncHandler(async (request, response) => {
      await withdrawConsent(trackingToken(request));
      response.json({ success: true, data: null });
    }),
  );
  router.use('/my-report', myReport);
  return router;
}
