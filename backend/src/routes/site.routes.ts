import { Router } from 'express';
import { area } from '../domain/area.js';
import { RETENTION_LIMIT_DAYS } from '../domain/reportRules.js';
import { getContactChecks, getRetentionDays } from '../services/appSettings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

/** The border of Myslava for the maps, how long personal data is kept, and what the form insists on. */
router.get(
  '/site',
  asyncHandler(async (_request, response) => {
    const [days, contactChecks] = await Promise.all([getRetentionDays(), getContactChecks()]);
    const retention = { days, limitDays: RETENTION_LIMIT_DAYS };
    response.setHeader('Cache-Control', 'no-cache').json({ success: true, data: { area, retention, contactChecks } });
  }),
);

export default router;
