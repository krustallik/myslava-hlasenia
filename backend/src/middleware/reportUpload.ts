import type { Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export interface ReportUploadLimits {
  maxFileBytes: number;
  maxFiles: number;
  maxTotalBytes: number;
}

/** The public form promises these limits. The total stays below the 17 MiB request cap of Nginx. */
export const REPORT_UPLOAD_LIMITS: ReportUploadLimits = {
  maxFileBytes: 10 * 1024 * 1024,
  maxFiles: 5,
  maxTotalBytes: 16 * 1024 * 1024,
};

const PHOTOS_FIELD = 'photos';
const MAX_FIELD_BYTES = 16 * 1024;

const tooLarge = () => new AppError(413, 'The photographs are too large.', { code: 'REPORT_TOO_LARGE' });
const TOO_LARGE_CODES = new Set<string>(['LIMIT_FILE_SIZE', 'LIMIT_FILE_COUNT', 'LIMIT_FIELD_VALUE']);

function explain(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const isTooLarge =
    error instanceof multer.MulterError &&
    (TOO_LARGE_CODES.has(error.code) || (error.code === 'LIMIT_UNEXPECTED_FILE' && error.field === PHOTOS_FIELD));
  return isTooLarge ? tooLarge() : new AppError(400, 'The request is not a valid form.', { code: 'REPORT_INVALID' });
}

/** Multer limits each file; the sum over all files is counted here, while they are still arriving. */
class LimitedMemory implements multer.StorageEngine {
  private readonly received = new WeakMap<Request, number>();

  constructor(private readonly limits: ReportUploadLimits) {}

  _handleFile(
    request: Request,
    file: Express.Multer.File,
    done: (error?: unknown, info?: Partial<Express.Multer.File>) => void,
  ): void {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const settle = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (error) {
        file.stream.resume();
        done(error);
      } else {
        done(null, { size, buffer: Buffer.concat(chunks) });
      }
    };

    file.stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      const total = (this.received.get(request) ?? 0) + chunk.length;
      this.received.set(request, total);
      if (size > this.limits.maxFileBytes || total > this.limits.maxTotalBytes) settle(tooLarge());
      else chunks.push(chunk);
    });
    file.stream.once('error', settle);
    file.stream.once('end', () => settle());
  }

  _removeFile(_request: Request, _file: Express.Multer.File, done: (error: Error | null) => void): void {
    done(null);
  }
}

export type ReportUpload = (request: Request, response: Response) => Promise<Buffer[]>;

/** Reads the form: text goes to `request.body`, the photographs are returned. Nothing touches the disk. */
export function createReportUpload(limits: ReportUploadLimits = REPORT_UPLOAD_LIMITS): ReportUpload {
  const parse = multer({
    storage: new LimitedMemory(limits),
    limits: { files: limits.maxFiles, fields: 20, fieldSize: MAX_FIELD_BYTES, fieldNameSize: 100 },
  }).array(PHOTOS_FIELD, limits.maxFiles);

  return (request, response) =>
    new Promise((resolve, reject) => {
      parse(request, response, (error?: unknown) => {
        if (error) reject(explain(error));
        else resolve(((request.files as Express.Multer.File[] | undefined) ?? []).map(({ buffer }) => buffer));
      });
    });
}
