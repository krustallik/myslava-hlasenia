import sharp, { type Sharp } from 'sharp';
import { AppError } from '../../utils/AppError.js';

export interface StoredPhoto {
  image: Buffer;
  thumbnail: Buffer;
  width: number;
  height: number;
}

const MAX_SIDE = 1600;
const THUMBNAIL_SIDE = 480;
/** More than any phone makes; a small file can unpack to far more and would fill the memory. */
const MAX_PIXELS = 64_000_000;
const MAX_PARALLEL = 2;

// The decoders for everything else (SVG, PDF, TIFF…) are switched off, whatever a file claims to be.
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: ['VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer', 'VipsForeignLoadWebpBuffer'] });
sharp.cache(false);

let running = 0;
const waiting: Array<() => void> = [];

/** Unpacked photographs are large, so only a few are in the memory at a time. */
async function inTurn<Result>(run: () => Promise<Result>): Promise<Result> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await run();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

const jpeg = (image: Sharp, side: number) =>
  image
    .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 80, mozjpeg: true });

/**
 * Turns whatever arrived into our own JPEG. Only the picture survives: the place, the time and the phone
 * written in the file are gone, and so is anything hidden behind the picture.
 */
export async function preparePhoto(upload: Buffer): Promise<StoredPhoto> {
  return inTurn(async () => {
    try {
      const upright = await jpeg(
        sharp(upload, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).rotate().timeout({ seconds: 20 }),
        MAX_SIDE,
      ).toBuffer({ resolveWithObject: true });
      return {
        image: upright.data,
        thumbnail: await jpeg(sharp(upright.data), THUMBNAIL_SIDE).toBuffer(),
        width: upright.info.width,
        height: upright.info.height,
      };
    } catch {
      throw new AppError(400, 'One of the files is not a photograph (JPEG, PNG or WebP).', {
        code: 'REPORT_PHOTO_UNREADABLE',
        details: { field: 'photos' },
      });
    }
  });
}
