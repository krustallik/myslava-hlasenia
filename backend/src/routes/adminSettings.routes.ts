import { Router } from 'express';
import { RETENTION_DAYS, RETENTION_LIMIT_DAYS } from '../domain/reportRules.js';
import { logAdminActivity } from '../services/adminActivity.service.js';
import { getRetentionDays, setRetentionDays } from '../services/appSettings.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const { min, max } = RETENTION_DAYS;

router.get(
  '/retention',
  asyncHandler(async (_request, response) => {
    response.json({
      success: true,
      data: { days: await getRetentionDays(), min, max, limitDays: RETENTION_LIMIT_DAYS },
    });
  }),
);
router.put(
  '/retention',
  asyncHandler(async (request, response) => {
    const days = await setRetentionDays((request.body as { days?: unknown } | undefined)?.days);
    await logAdminActivity(request.admin!.id, 'retention_changed', 'app_setting', null, { days });
    response.json({ success: true, data: { days, min, max, limitDays: RETENTION_LIMIT_DAYS } });
  }),
);

export default router;
