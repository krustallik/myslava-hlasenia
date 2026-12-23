import { Router } from 'express';
import { isPeriod } from '../domain/reportRules.js';
import { getStatistics } from '../services/statistics.service.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (request, response) => {
    const period = request.query.period ?? 'year';
    if (!isPeriod(period)) throw new AppError(400, 'Neplatné obdobie');
    response.json({ success: true, data: await getStatistics(period) });
  }),
);

export default router;
