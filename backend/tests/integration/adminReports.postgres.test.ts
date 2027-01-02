import { describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { REPORT_STATUSES } from '../../src/domain/reportRules.js';
import { applyRetention } from '../../src/services/reports/personalData.js';
import { baseUrl, cleanUpAfterEachTest, jsonOf, seedLamp, signedIn, startApi } from '../support/apiServer.js';
import { INSIDE, phonePhoto, reportForm } from '../support/reportForm.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

cleanUpAfterEachTest();

type Fields = Parameters<typeof reportForm>[0];

async function submitted(fields: Fields = {}, photos: Buffer[] = []): Promise<{ number: number; token: string }> {
  const response = await fetch(`${baseUrl}/api/reports`, { method: 'POST', body: reportForm(fields, photos) });
  expect(response.status).toBe(201);
  return (await jsonOf(response)).data;
}
const submit = async (fields?: Fields, photos?: Buffer[]) => (await submitted(fields, photos)).number;

const dataOf = async (response: Response) => {
  const body = await jsonOf(response);
  expect(response.status, JSON.stringify(body)).toBe(200);
  return body.data;
};
const publicDisorders = async () => (await jsonOf(fetch(`${baseUrl}/api/disorders?period=all`))).data;

describe.skipIf(!databaseTestsEnabled)('reports in the administration', () => {
  it('are closed to everybody who is not signed in', async () => {
    await startApi();
    const id = await submit();
    for (const [method, path] of [
      ['GET', '/reports/overview'],
      ['POST', '/reports/search'],
      ['POST', '/reports/map'],
      ['POST', '/reports/export'],
      ['GET', `/reports/${id}`],
      ['PATCH', `/reports/${id}`],
      ['DELETE', `/reports/${id}`],
      ['GET', `/reports/${id}/personal-data`],
      ['DELETE', `/reports/${id}/personal-data`],
      ['GET', '/settings'],
      ['PUT', '/settings/retention'],
      ['PUT', '/settings/contact-checks'],
      ['PUT', '/settings/preferences'],
      ['GET', '/street-lights/map'],
      ['GET', '/statistics'],
    ]) {
      expect((await fetch(`${baseUrl}/api/admin${path}`, { method })).status, `${method} ${path}`).toBe(401);
    }
    expect((await pool.query('SELECT 1 FROM reports')).rows).toHaveLength(1);
  });

  it('mark their lamp on the map of the office until the last of them is closed', async () => {
    await startApi();
    const { send } = await signedIn();
    const { latitude, longitude } = INSIDE;
    const lamp = await seedLamp('ADM-MAP', latitude, longitude);
    const onMap = async () =>
      (await dataOf(await send('GET', '/street-lights/map'))).find(({ id }: { id: number }) => id === lamp);
    expect(await onMap()).toEqual({ id: lamp, number: 'ADM-MAP', latitude, longitude, reportedAt: null });

    const id = await submit({ kind: 'lamp', category: 'not_lit', lightPointId: String(lamp) });
    expect((await onMap()).reportedAt).toBeTruthy();
    await dataOf(await send('PATCH', `/reports/${id}`, { version: 1, status: 'resolved' }));
    expect((await onMap()).reportedAt).toBeNull();
  });

  it('are found by kind, status, category, period, lamp and any contact', async () => {
    await startApi();
    const { send } = await signedIn();
    const lamp = await seedLamp('ADM-77', INSIDE.latitude, INSIDE.longitude);
    const dark = await submit({
      kind: 'lamp',
      category: 'not_lit',
      lightPointId: String(lamp),
      email: 'eva@example.test',
    });
    const dump = await submit({ description: '100 % plná_jama', name: 'Ján Nový', phone: '+421 911 222 333' });
    const old = await submit({ category: 'parking', name: undefined });
    await pool.query("UPDATE reports SET submitted_at = NOW() - INTERVAL '40 days' WHERE id = $1", [old]);
    await pool.query("UPDATE reports SET status = 'resolved', closed_at = NOW() WHERE id = $1", [old]);

    const find = async (body: object) =>
      (await dataOf(await send('POST', '/reports/search', body))).items.map(({ id }: { id: number }) => id);
    expect(await find({})).toEqual([old, dump, dark]);
    expect(await find({ sortBy: 'submittedAt', sortOrder: 'asc' })).toEqual([old, dark, dump]);
    expect(await find({ sortBy: 'constructor' })).toEqual([old, dump, dark]);
    expect(await find({ kind: 'lamp' })).toEqual([dark]);
    expect(await find({ status: 'open' })).toEqual([dump, dark]);
    expect(await find({ status: 'resolved' })).toEqual([old]);
    expect(await find({ kind: 'disorder', category: 'dump' })).toEqual([dump]);
    expect(await find({ period: 'month' })).toEqual([dump, dark]);
    expect(await find({ lightPointId: lamp })).toEqual([dark]);
    expect(await find({ search: 'adm-77' })).toEqual([dark]);
    expect(await find({ search: 'EVA@' })).toEqual([dark]);
    expect(await find({ search: 'nový' })).toEqual([dump]);
    expect(await find({ search: '0911 222 333' })).toEqual([dump]);
    expect(await find({ search: `#${old}` })).toContain(old);
    expect(await find({ search: '100 %' })).toEqual([dump]);
    expect(await find({ search: '%' })).toEqual([dump]);
    expect(await find({ search: "'; DROP TABLE reports; --" })).toEqual([]);
    expect(await find({ page: 2, limit: 2 })).toEqual([dark]);
    for (const wrong of [{ kind: 'x' }, { status: ['new'] }, { category: 'dump' }, { period: 'x' }]) {
      expect((await send('POST', '/reports/search', wrong)).status, JSON.stringify(wrong)).toBe(400);
    }

    const points = await dataOf(await send('POST', '/reports/map', { status: 'open' }));
    expect(points).toHaveLength(2);
    expect(JSON.stringify(points)).not.toMatch(/example|jama|911/);
    expect(await dataOf(await send('GET', '/reports/overview'))).toMatchObject({
      newReports: 2,
      inProgress: 0,
      lampMonth: 1,
      disorderMonth: 1,
      recent: [{ id: old }, { id: dump }, { id: dark }],
    });
  });

  it('are worked on: status, notes and what the public may see', async () => {
    await startApi();
    const { send, username } = await signedIn();
    const { number: id, token } = await submitted({}, [await phonePhoto(300, 200)]);
    const report = await dataOf(await send('GET', `/reports/${id}`));
    expect(report).toMatchObject({ contactName: 'Skúšobný Obyvateľ', version: 1, photos: [{ isPublic: false }] });

    const changed = await dataOf(
      await send('PATCH', `/reports/${id}`, {
        version: 1,
        status: 'in_progress',
        publicNote: ' Objednali sme odvoz. ',
        internalNote: 'Volať firme',
        descriptionPublic: true,
      }),
    );
    expect(changed).toMatchObject({ version: 2, status: 'in_progress', publicNote: 'Objednali sme odvoz.' });
    const photoPath = `/reports/${id}/photos/${report.photos[0].id}`;
    expect((await send('GET', photoPath)).headers.get('content-type')).toBe('image/jpeg');
    expect((await fetch(`${baseUrl}/api/photos/${report.photos[0].id}`)).status).toBe(404);
    await dataOf(await send('PUT', photoPath, { isPublic: true }));
    expect((await fetch(`${baseUrl}/api/photos/${report.photos[0].id}?size=small`)).status).toBe(200);
    expect(await publicDisorders()).toMatchObject([
      {
        status: 'in_progress',
        publicNote: 'Objednali sme odvoz.',
        description: 'Pohodený nábytok',
        photos: [{ width: 200 }],
      },
    ]);
    const mine = await fetch(`${baseUrl}/api/my-report`, { headers: { 'x-report-token': token } });
    expect(await mine.text()).not.toContain('Volať firme');

    const closed = await dataOf(await send('PATCH', `/reports/${id}`, { version: 2, status: 'resolved' }));
    expect(closed.closedAt).toEqual(expect.any(String));
    const reopened = await dataOf(await send('PATCH', `/reports/${id}`, { version: 3, status: 'in_progress' }));
    expect(reopened).toMatchObject({ closedAt: null, publicNote: 'Objednali sme odvoz.' });
    expect(
      reopened.events.map(({ action, status, admin }: Record<string, unknown>) => [action, status, admin]),
    ).toEqual([
      ['submitted', 'new', null],
      ['status_changed', 'in_progress', username],
      ['public_note_changed', null, username],
      ['description_published', null, username],
      ['photo_published', null, username],
      ['status_changed', 'resolved', username],
      ['status_changed', 'in_progress', username],
    ]);
    const activity = await pool.query<{ action: string }>(
      `SELECT action FROM admin_activity_logs
        WHERE entity_type = 'report' AND entity_id = $1 AND actor_username_snapshot = $2 ORDER BY id`,
      [id, username],
    );
    expect(activity.rows.map((row) => row.action)).toEqual([
      'report_status_changed',
      'report_note_changed',
      'report_description_published',
      'report_photo_published',
      'report_status_changed',
      'report_status_changed',
    ]);
  });

  it('go from step to step: never back to the beginning, and out of the end only by opening them again', async () => {
    await startApi();
    const { send } = await signedIn();
    const id = await submit();
    const reached: Record<string, string[]> = {};
    for (const from of REPORT_STATUSES) {
      reached[from] = [];
      for (const to of REPORT_STATUSES.filter((status) => status !== from)) {
        await pool.query(
          `UPDATE reports SET status = $2::varchar, version = 1,
                  closed_at = CASE WHEN $2::varchar IN ('resolved', 'rejected') THEN NOW() END WHERE id = $1`,
          [id, from],
        );
        const { status } = await send('PATCH', `/reports/${id}`, { version: 1, status: to, publicNote: 'Vysvetlenie' });
        if (status === 200) reached[from].push(to);
        else expect(status).toBe(400);
      }
    }
    expect(reached).toEqual({
      new: ['in_progress', 'resolved', 'rejected'],
      in_progress: ['resolved', 'rejected'],
      resolved: ['in_progress'],
      rejected: ['in_progress'],
    });
  });

  it('keep what the resident has said: the office cannot change what happened', async () => {
    await startApi();
    const { send } = await signedIn();
    const id = await submit();
    const change = { version: 1, status: 'in_progress', category: 'parking', description: 'Iné' };
    expect(await dataOf(await send('PATCH', `/reports/${id}`, change))).toMatchObject({
      status: 'in_progress',
      category: 'dump',
      description: 'Pohodený nábytok',
    });
  });

  it('are declined only with a reason, which then stays', async () => {
    await startApi();
    const { send } = await signedIn();
    const id = await submit();
    const refused = await send('PATCH', `/reports/${id}`, { version: 1, status: 'rejected', publicNote: '  ' });
    expect([refused.status, (await jsonOf(refused)).message]).toEqual([
      400,
      'Napíšte obyvateľovi, prečo hlásenie zamietate.',
    ]);
    const reason = 'Pozemok nepatrí mestskej časti.';
    await dataOf(await send('PATCH', `/reports/${id}`, { version: 1, status: 'rejected', publicNote: reason }));
    expect((await send('PATCH', `/reports/${id}`, { version: 2, publicNote: '' })).status).toBe(400);
    await dataOf(await send('PATCH', `/reports/${id}`, { version: 2, internalNote: 'Preveril kolega' }));
  });

  it('of one lamp can be closed together, and only then the lamp looks as the others again', async () => {
    await startApi();
    const { send, username } = await signedIn();
    const [lamp, otherLamp] = [await seedLamp('ADM-81', 48.7126, 21.1986), await seedLamp('ADM-82', 48.7127, 21.1987)];
    const about = (id: number) => submit({ kind: 'lamp', category: 'not_lit', lightPointId: String(id) });
    const [first, second, third, elsewhere] = [
      await about(lamp),
      await about(lamp),
      await about(lamp),
      await about(otherLamp),
    ];
    const reported = async () =>
      (await jsonOf(fetch(`${baseUrl}/api/lamps`))).data
        .filter((row: { reportedAt: string | null }) => row.reportedAt)
        .map(({ id }: { id: number }) => id);
    const report = async (id: number) => dataOf(await send('GET', `/reports/${id}`));

    await dataOf(await send('PATCH', `/reports/${first}`, { version: 1, status: 'resolved' }));
    expect(await reported()).toEqual([lamp, otherLamp]);
    expect((await report(second)).status).toBe('new');

    const publicNote = 'Vymenili sme svietidlo.';
    await dataOf(
      await send('PATCH', `/reports/${second}`, { version: 1, status: 'resolved', publicNote, sameLamp: true }),
    );
    expect(await reported()).toEqual([otherLamp]);
    const taken = await report(third);
    expect(taken).toMatchObject({ status: 'resolved', publicNote, version: 2, closedAt: expect.any(String) });
    expect(taken.events.at(-2)).toMatchObject({ action: 'status_changed', status: 'resolved', admin: username });
    expect(await report(first)).toMatchObject({ publicNote: null, version: 2 });
    expect(await report(elsewhere)).toMatchObject({ status: 'new', version: 1 });
  });

  it('are not overwritten by a colleague who opened them earlier', async () => {
    await startApi();
    const [first, second] = [await signedIn(), await signedIn()];
    const id = await submit();
    expect((await first.send('PATCH', `/reports/${id}`, { version: 1, internalNote: 'Prvá' })).status).toBe(200);
    const late = await second.send('PATCH', `/reports/${id}`, { version: 1, internalNote: 'Druhá' });
    expect([late.status, (await jsonOf(late)).code]).toEqual([409, 'REPORT_CHANGED']);
    expect((await dataOf(await first.send('GET', `/reports/${id}`))).internalNote).toBe('Prvá');
  });

  it('refuse changes that make no sense', async () => {
    await startApi();
    const { send } = await signedIn();
    const id = await submit({ description: undefined });
    for (const wrong of [
      { status: 'done' },
      { descriptionPublic: true },
      { descriptionPublic: 'yes' },
      { internalNote: 'x'.repeat(2001) },
    ]) {
      expect((await send('PATCH', `/reports/${id}`, { version: 1, ...wrong })).status, JSON.stringify(wrong)).toBe(400);
    }
    expect((await send('PATCH', `/reports/${id}`, {})).status).toBe(409);
    expect((await send('PUT', `/reports/${id}/photos/x`, { isPublic: true })).status).toBe(404);
    expect(
      (await send('PUT', `/reports/${id}/photos/00000000-0000-0000-0000-000000000000`, { isPublic: true })).status,
    ).toBe(404);
    for (const unknown of ['0', 'x', '99999999999', String(id + 1000)]) {
      expect((await send('GET', `/reports/${unknown}`)).status, unknown).toBe(404);
      expect((await send('DELETE', `/reports/${unknown}`)).status, unknown).toBe(404);
    }
  });

  it('give a person a copy of their data, delete it, and note who did it', async () => {
    await startApi();
    const { send, username } = await signedIn();
    const id = await submit({}, [await phonePhoto(300, 200)]);
    const file = await send('GET', `/reports/${id}/personal-data`);
    expect(file.headers.get('content-disposition')).toContain(`hlasenie-${id}.json`);
    const copy = await jsonOf(file);
    expect(copy).toMatchObject({ contactEmail: 'obyvatel@example.test', contactPhone: '+421905123456' });
    expect(Buffer.from(copy.photos[0].jpegBase64, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));

    const erased = await dataOf(await send('DELETE', `/reports/${id}/personal-data`));
    expect(erased).toMatchObject({ contactEmail: null, description: null, photos: [], personalDataRemovedBy: 'admin' });
    const note = await send('PATCH', `/reports/${id}`, { version: erased.version, internalNote: 'Bol to Ján' });
    expect(note.status).toBe(409);

    await dataOf(await send('DELETE', `/reports/${id}`));
    expect((await pool.query('SELECT 1 FROM report_events')).rows).toEqual([]);
    const { rows } = await pool.query(
      `SELECT action, entity_id, details FROM admin_activity_logs
        WHERE entity_type = 'report' AND actor_username_snapshot = $1 ORDER BY id`,
      [username],
    );
    expect(rows).toEqual([
      { action: 'report_data_exported', entity_id: id, details: {} },
      { action: 'report_personal_data_removed', entity_id: id, details: {} },
      { action: 'report_deleted', entity_id: id, details: {} },
    ]);
  });

  it('go to a table without personal data and without formulas', async () => {
    await startApi();
    const { send } = await signedIn();
    const id = await submit({ description: 'Volajte 0905' });
    await submit({ category: 'parking' });
    await pool.query(`UPDATE reports SET public_note = '=HYPERLINK("x";"y")' WHERE id = $1`, [id]);
    const response = await send('POST', '/reports/export', { kind: 'disorder', category: 'dump' });
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    const text = Buffer.from(await response.arrayBuffer()).toString('utf8');
    expect(text.startsWith('\ufeffid;kind;category;status;')).toBe(true);
    const lines = text.trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`${id};disorder;dump;new;`);
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"";""y"")"`);
    expect(text).not.toMatch(/0905|example|Obyvate/);
  });

  it('lose personal data by themselves after the time the office has set', async () => {
    await startApi();
    const { send } = await signedIn();
    expect((await dataOf(await send('GET', '/settings'))).retention).toEqual({
      days: 730,
      min: 30,
      max: 730,
      limitDays: 730,
    });
    for (const days of [29, 731, 30.5, '60', null]) {
      expect((await send('PUT', '/settings/retention', { days })).status, String(days)).toBe(400);
    }
    expect((await dataOf(await send('PUT', '/settings/retention', { days: 60 }))).days).toBe(60);
    expect((await jsonOf(fetch(`${baseUrl}/api/site`))).data.retention.days).toBe(60);

    const [open, closedLongAgo, closedRecently, forgotten] = [
      await submit(),
      await submit({}, [await phonePhoto(99, 99)]),
      await submit(),
      await submit(),
    ];
    const close = (id: number, days: number) =>
      pool.query(
        `UPDATE reports SET status = 'resolved', submitted_at = NOW() - INTERVAL '100 days',
                closed_at = NOW() - $2 * INTERVAL '1 day' WHERE id = $1`,
        [id, days],
      );
    await close(closedLongAgo, 61);
    await close(closedRecently, 59);
    await pool.query("UPDATE reports SET submitted_at = NOW() - INTERVAL '731 days' WHERE id = $1", [forgotten]);
    await pool.query('UPDATE reports SET description_public = TRUE');
    await pool.query('UPDATE report_photos SET is_public = TRUE');

    expect(await applyRetention(60)).toBe(2);
    expect(await applyRetention(60)).toBe(0);
    const { rows } = await pool.query('SELECT id, contact_email, description FROM reports ORDER BY id');
    const text = 'Pohodený nábytok';
    expect(rows).toEqual([
      { id: open, contact_email: 'obyvatel@example.test', description: text },
      // What the office has published stays on the map.
      { id: closedLongAgo, contact_email: null, description: text },
      { id: closedRecently, contact_email: 'obyvatel@example.test', description: text },
      { id: forgotten, contact_email: null, description: text },
    ]);
    expect((await pool.query('SELECT 1 FROM report_photos')).rows).toHaveLength(1);
  });

  it('stay when the lamp is deleted from the list', async () => {
    await startApi();
    const { send } = await signedIn();
    const lamp = await seedLamp('ADM-GONE', INSIDE.latitude, INSIDE.longitude);
    const id = await submit({ kind: 'lamp', category: 'tilted', lightPointId: String(lamp) });
    expect((await send('DELETE', `/street-lights/${lamp}`)).status).toBe(200);
    expect(await dataOf(await send('GET', `/reports/${id}`))).toMatchObject({
      lightPointId: null,
      inventoryNumber: 'ADM-GONE',
      ...INSIDE,
    });
  });
});
