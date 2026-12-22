import { Router } from 'express';
import { area } from '../domain/area.js';
import { RETENTION_LIMIT_DAYS } from '../domain/reportRules.js';
import { getRetentionDays } from '../services/appSettings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

/** What both sites need before they can draw a map: the border of Myslava, and how long personal data is kept. */
router.get(
  '/site',
  asyncHandler(async (_request, response) => {
    const retention = { days: await getRetentionDays(), limitDays: RETENTION_LIMIT_DAYS };
    response.setHeader('Cache-Control', 'no-cache').json({ success: true, data: { area, retention } });
  }),
);

export default router;
