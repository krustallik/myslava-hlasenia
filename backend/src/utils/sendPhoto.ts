import type { Response } from 'express';
import { AppError } from './AppError.js';

/** A photograph never changes under its address, but it may stop being public: hence a short memory for the public. */
export function sendPhoto(response: Response, image: Buffer | null, cacheControl: string): void {
  if (!image) throw new AppError(404, 'Fotografia sa nenašla');
  response.setHeader('Cache-Control', cacheControl);
  response.setHeader('Content-Type', 'image/jpeg');
  response.setHeader('Content-Disposition', 'inline');
  response.end(image);
}
