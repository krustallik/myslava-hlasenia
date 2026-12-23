import { createHash, createHmac } from 'node:crypto';
import { config } from '../../config/index.js';

/**
 * The secret of the page where a resident follows the report. It is not stored: whoever needs it, the answer to the form
 * or a letter months later, makes it again from the number of the form and the secret of the server.
 */
export const linkToken = (attemptId: string): string =>
  createHmac('sha256', config.jwtSecret).update(`report-link:${attemptId}`).digest('base64url');

/** Only this is in the database, so a copy of the database opens nobody's page. */
export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();
