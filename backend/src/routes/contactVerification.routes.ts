import { Router } from 'express';
import { getContactChecks } from '../services/appSettings.service.js';
import type { ContactVerificationService } from '../services/verification/contactVerification.service.js';
import type { VerificationChannel } from '../services/verification/verificationCrypto.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const isChannel = (value: unknown): value is VerificationChannel => value === 'email' || value === 'phone';

export function createContactVerificationRouter(service: ContactVerificationService): Router {
  const router = Router();

  router.post(
    '/request',
    asyncHandler(async (request, response) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (!isChannel(body.channel)) throw new AppError(400, 'Neplatný kanál overenia', { code: 'INVALID_CHANNEL' });
      const channel = body.channel;
      const checks = await getContactChecks();
      if (!checks[channel]) {
        throw new AppError(409, 'Overenie nie je zapnuté.', { code: 'VERIFICATION_DISABLED' });
      }
      const target = typeof body.target === 'string' ? body.target : '';
      const intentId = typeof body.intentId === 'string' && body.intentId ? body.intentId : undefined;
      const locale = body.locale === 'en' ? 'en' : 'sk';

      const result = await service.requestCode({
        channel,
        target,
        intentId,
        ipAddress: request.ip || 'unknown',
        locale,
      });

      switch (result.status) {
        case 'sent':
          response.json({
            success: true,
            data: {
              intentId: result.intentId,
              expiresInSeconds: result.expiresInSeconds,
              retryAfterSeconds: result.retryAfterSeconds,
            },
          });
          return;
        case 'invalid_target':
          throw new AppError(400, 'Neplatný kontakt.', { code: 'INVALID_TARGET', details: { field: channel } });
        case 'cooldown':
          response.setHeader('Retry-After', String(result.retryAfterSeconds));
          throw new AppError(429, 'Počkajte pred ďalším odoslaním kódu.', {
            code: 'OTP_COOLDOWN',
            details: { retryAfterSeconds: result.retryAfterSeconds },
          });
        case 'rate_limited':
          response.setHeader('Retry-After', String(result.retryAfterSeconds));
          throw new AppError(429, 'Priveľa žiadostí o overovací kód.', {
            code: 'OTP_RATE_LIMITED',
            details: { retryAfterSeconds: result.retryAfterSeconds },
          });
        case 'send_limit':
          throw new AppError(429, 'Dosiahli ste limit opätovného odoslania kódu.', { code: 'OTP_SEND_LIMIT' });
        case 'expired':
        case 'not_found':
          throw new AppError(410, 'Overenie vypršalo. Vyžiadajte si nový kód.', { code: 'OTP_EXPIRED' });
        case 'delivery_failed':
          response.status(503).json({
            success: false,
            message: 'Overovací kód sa nepodarilo odoslať. Skúste to znova.',
            code: 'OTP_DELIVERY_FAILED',
          });
          return;
      }
    }),
  );

  router.post(
    '/verify',
    asyncHandler(async (request, response) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (!isChannel(body.channel)) throw new AppError(400, 'Neplatný kanál overenia', { code: 'INVALID_CHANNEL' });
      const channel = body.channel;
      const target = typeof body.target === 'string' ? body.target : '';
      const intentId = typeof body.intentId === 'string' ? body.intentId : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';

      const result = await service.verifyCode({
        channel,
        target,
        intentId,
        code,
        ipAddress: request.ip || 'unknown',
      });

      switch (result.status) {
        case 'verified':
          response.json({
            success: true,
            data: { verificationToken: result.verificationToken, expiresInSeconds: result.expiresInSeconds },
          });
          return;
        case 'invalid_target':
          throw new AppError(400, 'Neplatný kontakt.', { code: 'INVALID_TARGET', details: { field: channel } });
        case 'invalid':
          throw new AppError(400, 'Nesprávny kód.', {
            code: 'OTP_INVALID',
            details: { attemptsRemaining: result.attemptsRemaining },
          });
        case 'rate_limited':
          response.setHeader('Retry-After', String(result.retryAfterSeconds));
          throw new AppError(429, 'Priveľa pokusov o overenie.', {
            code: 'OTP_RATE_LIMITED',
            details: { retryAfterSeconds: result.retryAfterSeconds },
          });
        case 'attempts_exhausted':
          throw new AppError(410, 'Vyčerpali ste počet pokusov. Vyžiadajte si nový kód.', {
            code: 'OTP_ATTEMPTS_EXHAUSTED',
          });
        case 'expired':
        case 'already_verified':
        case 'not_found':
          throw new AppError(410, 'Overovací kód vypršal. Vyžiadajte si nový.', { code: 'OTP_EXPIRED' });
      }
    }),
  );

  return router;
}
