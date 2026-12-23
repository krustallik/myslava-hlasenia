import { request } from 'node:http';
import { describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { baseUrl, cleanUpAfterEachTest, jsonOf, seedLamp, startApi } from '../support/apiServer.js';
import { behindTheBorder } from '../support/area.js';
import { INSIDE, OUTSIDE, phonePhoto, reportFields, reportForm, strangeToken } from '../support/reportForm.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

cleanUpAfterEachTest();

type Fields = Parameters<typeof reportForm>[0];

const JUST_OUTSIDE = behindTheBorder(10);

const send = (fields: Fields = {}, photos: readonly Buffer[] = []) =>
  fetch(`${baseUrl}/api/reports`, { method: 'POST', body: reportForm(fields, photos) });
const get = async (path: string, headers: Record<string, string> = {}) => {
  const response = await fetch(`${baseUrl}/api${path}`, { headers });
  return { status: response.status, body: await jsonOf(response), headers: response.headers };
};
const countReports = async () =>
  (await pool.query<{ total: number }>('SELECT COUNT(*)::int AS total FROM reports')).rows[0].total;

describe.skipIf(!databaseTestsEnabled)('what a resident can do', () => {
  it('gets the area, and lamps without anything private', async () => {
    await startApi();
    const lamp = await seedLamp('PUB-1', INSIDE.latitude, INSIDE.longitude);
    const site = await get('/site');
    expect(site.body.data).toMatchObject({
      retention: { days: 730, limitDays: 730 },
      area: { bounds: { west: 21.1688012 } },
    });
    expect(site.body.data.area.boundary.length).toBeGreaterThan(900);

    expect((await get('/lamps')).body.data).toContainEqual({ id: lamp, number: 'PUB-1', ...INSIDE, reportedAt: null });
    expect((await send({ kind: 'lamp', category: 'not_lit', lightPointId: String(lamp) })).status).toBe(201);
    const reported = (await get('/lamps')).body.data.find(({ id }: { id: number }) => id === lamp);
    expect(Object.keys(reported).sort()).toEqual(['id', 'latitude', 'longitude', 'number', 'reportedAt']);
    expect(reported.reportedAt).toEqual(expect.any(String));
    // A reported lamp is shown on the layer of lamps only.
    expect((await get('/disorders?period=all')).body.data).toEqual([]);
  });

  it('lets the browser skip downloading what has not changed', async () => {
    await startApi();
    const first = await fetch(`${baseUrl}/api/lamps`);
    expect(first.headers.get('cache-control')).toBe('no-cache');
    // fetch() would add "do not use any memory" to such a request; a browser does not.
    const again = await new Promise((resolve, reject) => {
      request(`${baseUrl}/api/lamps`, { headers: { 'if-none-match': first.headers.get('etag')! } }, (response) => {
        response.resume();
        resolve(response.statusCode);
      })
        .on('error', reject)
        .end();
    });
    expect(again).toBe(304);
  });

  it('sends a disorder with photographs; the public sees only what, where and when', async () => {
    await startApi();
    const response = await send({}, [await phonePhoto(), await phonePhoto(300, 200)]);
    expect(response.status).toBe(201);
    const { number, duplicate } = (await jsonOf(response)).data;
    expect({ number, duplicate }).toEqual({ number: expect.any(Number), duplicate: false });

    const { body } = await get('/disorders');
    expect(body.data).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        category: 'dump',
        status: 'new',
        submittedAt: expect.any(String),
        closedAt: null,
        ...INSIDE,
        publicNote: null,
        description: null,
        photos: [],
      },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/Obyvate|905|example|nábytok/);

    const { rows } = await pool.query('SELECT id FROM report_photos ORDER BY position');
    expect(rows).toHaveLength(2);
    expect((await get(`/photos/${rows[0].id}`)).status).toBe(404);
    const { rows: stored } = await pool.query('SELECT contact_phone, contact_name, consent_version FROM reports');
    expect(stored).toEqual([
      {
        contact_phone: '+421905123456',
        contact_name: 'Skúšobný Obyvateľ',
        consent_version: reportFields().consentVersion,
      },
    ]);
  });

  it('stores the same form once, however many times it arrives', async () => {
    await startApi();
    const fields = reportFields();
    const answers = await Promise.all([send(fields), send(fields), send(fields)]);
    const receipts = await Promise.all(answers.map(async (answer) => (await jsonOf(answer)).data));
    const [{ number, token }] = receipts;
    expect(new Set(receipts.map((receipt) => `${receipt.number} ${receipt.token}`)).size).toBe(1);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 200, 201]);
    // The first answer got lost on the way, so the second one brings the private link again.
    expect((await jsonOf(send(fields))).data).toEqual({ number, token, duplicate: true });
    expect(await countReports()).toBe(1);
    expect((await get('/my-report', { 'x-report-token': token })).body.data.number).toBe(number);
    expect((await jsonOf(send())).data.token).not.toBe(token);
  });

  it.each<[string, Fields, number, object]>([
    ['a place outside Myslava', { latitude: '48.7208', longitude: '21.2577' }, 422, { code: 'REPORT_OUTSIDE_AREA' }],
    // A lamp may stand there, a disorder is not the matter of Myslava.
    [
      'a place just behind the border',
      { latitude: String(JUST_OUTSIDE.latitude), longitude: String(JUST_OUTSIDE.longitude) },
      422,
      { code: 'REPORT_OUTSIDE_AREA' },
    ],
    [
      'a lamp that is gone',
      { kind: 'lamp', category: 'not_lit', lightPointId: '999999' },
      404,
      { code: 'REPORT_LAMP_UNKNOWN' },
    ],
    ['no consent', { consentVersion: '' }, 400, { code: 'REPORT_INVALID', details: { field: 'consent' } }],
    ['no phone', { phone: '' }, 400, { code: 'REPORT_INVALID', details: { field: 'phone' } }],
  ])('refuses %s and stores nothing', async (_name, fields, status, body) => {
    await startApi();
    const response = await send(fields);
    expect(response.status).toBe(status);
    expect(await jsonOf(response)).toMatchObject({ success: false, ...body });
    expect(await countReports()).toBe(0);
  });

  it('refuses files that are no photographs, too large or too many, and stores nothing', async () => {
    await startApi({ reportUploadLimits: { maxFileBytes: 60_000, maxFiles: 2, maxTotalBytes: 80_000 } });
    const small = await phonePhoto(100, 100);
    const answer = async (photos: Buffer[]) => {
      const response = await send({}, photos);
      return [response.status, (await jsonOf(response)).code];
    };
    expect(await answer([small, Buffer.from('text')])).toEqual([400, 'REPORT_PHOTO_UNREADABLE']);
    expect(await answer([Buffer.alloc(60_001)])).toEqual([413, 'REPORT_TOO_LARGE']);
    expect(await answer([Buffer.alloc(50_000), Buffer.alloc(50_000)])).toEqual([413, 'REPORT_TOO_LARGE']);
    expect((await answer([small, small, small]))[0]).toBeGreaterThanOrEqual(400);
    expect(await countReports()).toBe(0);
  });

  it('refuses something other than a form', async () => {
    await startApi();
    const json = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reportFields()),
    });
    expect(json.status).toBeLessThan(500);
    expect((await fetch(`${baseUrl}/api/reports`, { method: 'POST' })).status).toBe(400);
    const wrongField = reportForm();
    wrongField.append('anything', new Blob(['x']), 'x.jpg');
    expect((await fetch(`${baseUrl}/api/reports`, { method: 'POST', body: wrongField })).status).toBe(400);
  });

  it('shows disorders of the chosen period and never the rejected ones', async () => {
    await startApi();
    for (const age of ['1 day', '40 days', '200 days', '400 days']) {
      const { number } = (await jsonOf(send())).data;
      await pool.query('UPDATE reports SET submitted_at = NOW() - $2::interval WHERE id = $1', [number, age]);
    }
    const count = async (query: string) => (await get(`/disorders${query}`)).body.data.length;
    expect(await count('')).toBe(1);
    expect(await count('?period=month')).toBe(1);
    expect(await count('?period=half-year')).toBe(2);
    expect(await count('?period=year')).toBe(3);
    expect(await count('?period=all')).toBe(4);
    expect((await get('/disorders?period=century')).status).toBe(400);
    expect((await get('/disorders?period=all&period=year')).status).toBe(400);
    await pool.query("UPDATE reports SET status = 'rejected', closed_at = NOW()");
    expect(await count('?period=all')).toBe(0);
  });

  it('follows the report by the private link, and nobody else can', async () => {
    await startApi();
    const { number, token } = (await jsonOf(send({}, [await phonePhoto(300, 200)]))).data;
    const mine = await get('/my-report', { 'x-report-token': token });
    expect(mine.headers.get('cache-control')).toBe('no-store');
    expect(mine.body.data).toMatchObject({
      number,
      status: 'new',
      description: 'Pohodený nábytok',
      phone: '+421905123456',
      email: 'obyvatel@example.test',
      photos: [expect.any(String)],
      history: [{ status: 'new', at: expect.any(String) }],
    });
    expect(mine.body.data).not.toHaveProperty('internalNote');

    const photoUrl = `${baseUrl}/api/my-report/photos/${mine.body.data.photos[0]}?size=small`;
    const photo = await fetch(photoUrl, { headers: { 'x-report-token': token } });
    expect([photo.status, photo.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
    expect((await fetch(photoUrl, { headers: { 'x-report-token': strangeToken() } })).status).toBe(404);
    for (const wrong of [{}, { 'x-report-token': strangeToken() }, { 'x-report-token': 'x' }]) {
      expect(await get('/my-report', wrong as Record<string, string>)).toMatchObject({
        status: 404,
        body: { code: 'REPORT_UNKNOWN' },
      });
    }
  });

  it('takes the consent back: everything personal is gone, the bare fact stays', async () => {
    await startApi();
    const { token } = (await jsonOf(send({}, [await phonePhoto(300, 200)]))).data;
    await pool.query('UPDATE reports SET description_public = TRUE');
    await pool.query('UPDATE report_photos SET is_public = TRUE');
    const withdraw = () =>
      fetch(`${baseUrl}/api/my-report/personal-data`, { method: 'DELETE', headers: { 'x-report-token': token } });
    expect((await withdraw()).status).toBe(200);
    expect((await withdraw()).status).toBe(200);

    const { rows } = await pool.query('SELECT * FROM reports');
    expect(rows[0]).toMatchObject({
      contact_name: null,
      contact_email: null,
      contact_phone: null,
      description: null,
      description_public: false,
      personal_data_removed_by: 'resident',
    });
    expect(JSON.stringify(rows[0])).not.toMatch(/Obyvate|905123|example|nábytok/);
    expect((await pool.query('SELECT 1 FROM report_photos')).rows).toEqual([]);
    expect((await pool.query("SELECT 1 FROM report_events WHERE action = 'personal_data_removed'")).rows).toHaveLength(
      1,
    );
    expect((await get('/disorders')).body.data).toHaveLength(1);
  });

  it('stops a script that sends reports without end', async () => {
    await startApi();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i += 1)
      statuses.push((await send({ latitude: String(OUTSIDE.latitude), longitude: String(OUTSIDE.longitude) })).status);
    expect(statuses.slice(0, 20).every((status) => status === 422)).toBe(true);
    expect(statuses[20]).toBe(429);
  });

  it('answers unknown addresses with 404', async () => {
    await startApi();
    for (const path of ['/nothing', '/photos/x', '/photos/00000000-0000-4000-8000-000000000000', '/light-points']) {
      expect((await get(path)).status, path).toBe(404);
    }
  });
});
