import { Router } from 'express';
import adminAccountsRoutes from './adminAccounts.routes.js';
import { createAdminAuthRouter } from './adminAuth.routes.js';
import adminLogsRoutes from './adminLogs.routes.js';
import adminReportsRoutes from './adminReports.routes.js';
import adminSettingsRoutes from './adminSettings.routes.js';
import adminStatisticsRoutes from './adminStatistics.routes.js';
import adminStreetLightsRoutes from './adminStreetLights.routes.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();

router.use('/auth', createAdminAuthRouter());

router.use(requireAdmin);
router.use('/accounts', adminAccountsRoutes);
router.use('/street-lights', adminStreetLightsRoutes);
router.use('/logs', adminLogsRoutes);
router.use('/reports', adminReportsRoutes);
router.use('/settings', adminSettingsRoutes);
router.use('/statistics', adminStatisticsRoutes);

export default router;
