import { Router } from 'express';
import { RETENTION_DAYS, RETENTION_LIMIT_DAYS } from '../domain/reportRules.js';
import { savePreferences } from '../services/adminAccount.service.js';
import { logAdminActivity } from '../services/adminActivity.service.js';
import {
  getContactChecks,
  getRetentionDays,
  getSmsState,
  setContactChecks,
  setRetentionDays,
} from '../services/appSettings.service.js';
import { getMailState } from '../services/emails/mailerState.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const retentionOf = (days: number) => {
  const { min, max } = RETENTION_DAYS;
  return { days, min, max, limitDays: RETENTION_LIMIT_DAYS };
};

/** What holds for the whole office. How one administrator arranged the pages comes with signing in. */
router.get(
  '/',
  asyncHandler(async (_request, response) => {
    const [days, contactChecks, mail, sms] = await Promise.all([
      getRetentionDays(),
      getContactChecks(),
      getMailState(),
      getSmsState(),
    ]);
    response.json({ success: true, data: { retention: retentionOf(days), contactChecks, mail, sms } });
  }),
);
router.put(
  '/retention',
  asyncHandler(async (request, response) => {
    const days = await setRetentionDays((request.body as { days?: unknown } | undefined)?.days);
    await logAdminActivity(request.admin!.id, 'retention_changed', 'app_setting', null, { days });
    response.json({ success: true, data: retentionOf(days) });
  }),
);
router.put(
  '/contact-checks',
  asyncHandler(async (request, response) => {
    const checks = await setContactChecks(request.body);
    await logAdminActivity(request.admin!.id, 'contact_checks_changed', 'app_setting', null, { ...checks });
    response.json({ success: true, data: checks });
  }),
);
router.put(
  '/preferences',
  asyncHandler(async (request, response) => {
    response.json({ success: true, data: await savePreferences(request.admin!.id, request.body) });
  }),
);

export default router;
