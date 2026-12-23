import { randomBytes, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { CONSENT_VERSIONS } from '../../src/domain/reportRules.js';

/** In the middle of Myslava, and a place in the centre of Košice. */
export const INSIDE = { latitude: 48.7125, longitude: 21.1985 };
export const OUTSIDE = { latitude: 48.7208, longitude: 21.2577 };

/** Looks like the secret of a private link, but belongs to no report. */
export const strangeToken = () => randomBytes(32).toString('base64url');

export function reportFields(fields: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    kind: 'disorder',
    category: 'dump',
    latitude: String(INSIDE.latitude),
    longitude: String(INSIDE.longitude),
    description: 'Pohodený nábytok',
    name: 'Skúšobný Obyvateľ',
    phone: '0905 123 456',
    email: 'obyvatel@example.test',
    consentVersion: CONSENT_VERSIONS[0],
    locale: 'sk',
    attemptId: randomUUID(),
    ...fields,
  };
}

/** A valid report; `undefined` leaves the field out. */
export function reportForm(fields: Record<string, string | undefined> = {}, photos: readonly Buffer[] = []): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(reportFields(fields))) if (value !== undefined) form.append(key, value);
  photos.forEach((photo, index) => form.append('photos', new Blob([new Uint8Array(photo)]), `photo-${index}.jpg`));
  return form;
}

/** A photograph with the place and the phone written in it, lying on its side as phones save it. */
export function phonePhoto(width = 2400, height = 1200): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#446688' } })
    .withExif({ IFD0: { Make: 'SecretPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 42/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
}
