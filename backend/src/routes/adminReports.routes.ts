import { Router, type Request } from 'express';
import {
  getOverview,
  getReport,
  getReportPhoto,
  mapReports,
  readReportId,
  searchReports,
} from '../services/reports/adminReports.js';
import { changeReport, deleteReport, eraseReportPersonalData, publishPhoto } from '../services/reports/changeReport.js';
import { exportReportData, exportReportsCsv } from '../services/reports/exportReports.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isUuid } from '../utils/requestNumbers.js';
import { sendPhoto } from '../utils/sendPhoto.js';

const router = Router();

const bodyOf = (request: Request) => (request.body ?? {}) as Record<string, unknown>;

function photoId(request: Request): string {
  if (!isUuid(request.params.photoId)) throw new AppError(404, 'Fotografia sa nenašla');
  return request.params.photoId;
}

router.get(
  '/overview',
  asyncHandler(async (_request, response) => {
    response.json({ success: true, data: await getOverview() });
  }),
);
// Searching by a name or an e-mail: in the body, because addresses of requests are written to logs.
router.post(
  '/search',
  asyncHandler(async (request, response) => {
    response.json({ success: true, data: await searchReports(bodyOf(request)) });
  }),
);
router.post(
  '/map',
  asyncHandler(async (request, response) => {
    response.json({ success: true, data: await mapReports(bodyOf(request)) });
  }),
);
router.post(
  '/export',
  asyncHandler(async (request, response) => {
    const csv = await exportReportsCsv(bodyOf(request));
    const day = new Date().toISOString().slice(0, 10);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="hlasenia-${day}.csv"`);
    response.end(csv);
  }),
);
router.get(
  '/:id',
  asyncHandler(async (request, response) => {
    response.json({ success: true, data: await getReport(readReportId(request.params.id)) });
  }),
);
router.patch(
  '/:id',
  asyncHandler(async (request, response) => {
    const id = readReportId(request.params.id);
    await changeReport(id, bodyOf(request), request.admin!);
    response.json({ success: true, data: await getReport(id) });
  }),
);
router.get(
  '/:id/photos/:photoId',
  asyncHandler(async (request, response) => {
    const id = readReportId(request.params.id);
    const image = await getReportPhoto(id, photoId(request), request.query.size === 'small');
    sendPhoto(response, image, 'private, no-store');
  }),
);
router.put(
  '/:id/photos/:photoId',
  asyncHandler(async (request, response) => {
    const id = readReportId(request.params.id);
    const { isPublic } = bodyOf(request);
    if (typeof isPublic !== 'boolean') throw new AppError(400, 'Neplatná požiadavka');
    await publishPhoto(id, photoId(request), isPublic, request.admin!);
    response.json({ success: true, data: await getReport(id) });
  }),
);
router.get(
  '/:id/personal-data',
  asyncHandler(async (request, response) => {
    const id = readReportId(request.params.id);
    const data = await exportReportData(id, request.admin!);
    response.setHeader('Content-Disposition', `attachment; filename="hlasenie-${id}.json"`);
    response.json(data);
  }),
);
router.delete(
  '/:id/personal-data',
  asyncHandler(async (request, response) => {
    const id = readReportId(request.params.id);
    await eraseReportPersonalData(id, request.admin!);
    response.json({ success: true, data: await getReport(id) });
  }),
);
router.delete(
  '/:id',
  asyncHandler(async (request, response) => {
    await deleteReport(readReportId(request.params.id), request.admin!);
    response.json({ success: true, data: null });
  }),
);

export default router;
