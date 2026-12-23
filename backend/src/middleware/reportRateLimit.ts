import { rateLimit } from 'express-rate-limit';

/**
 * Residents do not log in, so only the address can be counted. A household or an office may share one,
 * hence numbers no honest group reaches; a script stops at them.
 */
const WINDOW_MS = 10 * 60 * 1000;

const createLimit = (limit: number) =>
  rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (request, response) => {
      // The photographs may still be arriving; a browser reads the answer only once they are taken.
      request.resume();
      response.setHeader('Cache-Control', 'no-store');
      response
        .status(429)
        .json({ success: false, code: 'TOO_MANY_REQUESTS', message: 'Too many requests. Try again later.' });
    },
  });

export const createReportRateLimit = () => createLimit(20);
/** A page loaded again does not count as another opening of the site. */
export const createVisitRateLimit = () => createLimit(30);
/** One page with five photographs asks six times. */
export const createTrackingRateLimit = () => createLimit(200);
