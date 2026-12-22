import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { preparePhoto } from '../../src/services/reports/photos.js';
import { phonePhoto } from '../support/reportForm.js';

const unreadable = expect.objectContaining({ status: 400, code: 'REPORT_PHOTO_UNREADABLE' });

describe('photographs of residents', () => {
  it('turns the photograph upright, makes it smaller and forgets where and with what it was taken', async () => {
    const original = await phonePhoto();
    expect(original.includes('SecretPhone')).toBe(true);
    const photo = await preparePhoto(original);

    expect([photo.width, photo.height]).toEqual([800, 1600]);
    const { exif, orientation, format } = await sharp(photo.image).metadata();
    expect({ exif, orientation, format }).toEqual({ exif: undefined, orientation: undefined, format: 'jpeg' });
    expect(photo.image.includes('SecretPhone')).toBe(false);
    expect((await sharp(photo.thumbnail).metadata()).height).toBe(480);
  });

  it('accepts a transparent PNG and does not enlarge it', async () => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 4, background: '#00000000' } })
      .png()
      .toBuffer();
    expect(await preparePhoto(png)).toMatchObject({ width: 40, height: 30 });
  });

  it.each([
    ['text', Buffer.from('hello')],
    ['an empty file', Buffer.alloc(0)],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')],
    ['a page pretending to be a picture', Buffer.from('\xff\xd8\xff<script>alert(1)</script>', 'latin1')],
  ])('refuses %s', async (_name, file) => {
    await expect(preparePhoto(file)).rejects.toEqual(unreadable);
  });

  it('refuses a small file that would unpack to a huge picture', async () => {
    const huge = await sharp({ create: { width: 9000, height: 8000, channels: 3, background: '#fff' } })
      .png()
      .toBuffer();
    expect(huge.length).toBeLessThan(1_000_000);
    await expect(preparePhoto(huge)).rejects.toEqual(unreadable);
  });

  it('prepares many at once in turns', async () => {
    const photos = await Promise.all(Array.from({ length: 7 }, async () => preparePhoto(await phonePhoto(300, 200))));
    expect(photos).toHaveLength(7);
  });
});
