import { describe, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { baseUrl, cleanUpAfterEachTest, jsonOf, signedIn, startApi } from '../support/apiServer.js';
import { databaseTestsEnabled } from '../support/testDatabase.js';

cleanUpAfterEachTest();

const openSite = async () => (await fetch(`${baseUrl}/api/visits`, { method: 'POST' })).status;
const dataOf = async (answer: Promise<Response>) => (await jsonOf(answer)).data;

/** The beginning of this month as the clocks in Slovakia show it. */
const THIS_MONTH = "date_trunc('month', NOW() AT TIME ZONE 'Europe/Bratislava')";
const slovakTime = (time: string) => `(${time}) AT TIME ZONE 'Europe/Bratislava'`;
const ago = (age: string) => `NOW() - INTERVAL '${age}'`;

/** The times are written in SQL, so that they are counted from the clock of the database. */
async function report(kind: 'lamp' | 'disorder', category: string, sent: string, closed?: string, status = 'resolved') {
  await pool.query(
    `INSERT INTO reports (kind, category, inventory_number_snapshot, geom, status, submitted_at, closed_at, contact_phone,
                          contact_email, consent_version, locale, submission_attempt_id, tracking_token_hash)
     VALUES ($1::varchar, $2, CASE WHEN $1::varchar = 'lamp' THEN '7' END, ST_SetSRID(ST_MakePoint(21.1985, 48.7125), 4326), $3, ${sent},
             ${closed ?? 'NULL'}, '+421900000000', 'a@example.test', 'v', 'sk', gen_random_uuid(),
             sha256(gen_random_uuid()::text::bytea))`,
    [kind, category, closed ? status : 'new'],
  );
}

describe.skipIf(!databaseTestsEnabled)('the openings of the site', () => {
  it('are counted by days, with nothing about who it was', async () => {
    await startApi();
    expect(await Promise.all(Array.from({ length: 5 }, openSite))).toEqual(Array(5).fill(204));
    const { rows } = await pool.query(
      `SELECT to_jsonb(v) - 'day' AS rest, day = (NOW() AT TIME ZONE 'Europe/Bratislava')::date AS today
         FROM site_visits v`,
    );
    expect(rows).toEqual([{ rest: { visits: 5 }, today: true }]);

    await pool.query(
      `INSERT INTO site_visits (day, visits) VALUES ((${ago('20 days')})::date, 30), ((${ago('40 days')})::date, 900)`,
    );
    const { send } = await signedIn();
    expect((await dataOf(send('GET', '/reports/overview'))).visitsMonth).toBe(35);
  });

  it('cannot be raised without end by a script', async () => {
    await startApi();
    const statuses = await Promise.all(Array.from({ length: 31 }, openSite));
    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
    expect((await pool.query('SELECT visits FROM site_visits')).rows).toEqual([{ visits: 30 }]);
  });
});

describe.skipIf(!databaseTestsEnabled)('the statistics', () => {
  it('show the last twelve months by the calendar of Slovakia', async () => {
    await startApi();
    const { send } = await signedIn();
    const months = async () => (await dataOf(send('GET', '/statistics'))).months;
    const empty = await months();
    expect(empty).toHaveLength(12);
    const { rows } = await pool.query(
      `SELECT to_char(${THIS_MONTH} - INTERVAL '11 months', 'YYYY-MM') AS first, to_char(${THIS_MONTH}, 'YYYY-MM') AS last`,
    );
    expect([empty[0], empty[11]]).toEqual([
      { month: rows[0].first, visits: 0, lamps: 0, disorders: 0 },
      { month: rows[0].last, visits: 0, lamps: 0, disorders: 0 },
    ]);

    await pool.query(
      `INSERT INTO site_visits (day, visits)
       SELECT (${THIS_MONTH} - months * INTERVAL '1 month' + days * INTERVAL '1 day')::date, visits
         FROM (VALUES (0, 0, 4), (2, 0, 10), (2, 5, 3), (11, 0, 7), (12, 0, 100)) AS v (months, days, visits)`,
    );
    // Half past midnight on the first is still the month before in Greenwich.
    await report('lamp', 'not_lit', slovakTime(`${THIS_MONTH} + INTERVAL '30 minutes'`));
    await report('disorder', 'dump', slovakTime(`${THIS_MONTH} - INTERVAL '1 minute'`));
    await report('disorder', 'road', slovakTime(`${THIS_MONTH} - INTERVAL '3 days'`));
    await report('disorder', 'road', slovakTime(`${THIS_MONTH} - INTERVAL '12 months'`));
    const filled = await months();
    expect(filled).toHaveLength(12);
    expect(filled.map(({ visits }: { visits: number }) => visits)).toEqual([7, 0, 0, 0, 0, 0, 0, 0, 0, 13, 0, 4]);
    expect(filled[11]).toMatchObject({ lamps: 1, disorders: 0 });
    expect(filled[10]).toMatchObject({ lamps: 0, disorders: 2 });
    expect(filled[0]).toMatchObject({ lamps: 0, disorders: 0 });
  });

  it('say since when the openings are counted', async () => {
    await startApi();
    const { send } = await signedIn();
    const since = async () => (await dataOf(send('GET', '/statistics'))).visitsSince;
    expect(await since()).toBeNull();
    await pool.query("INSERT INTO site_visits (day, visits) VALUES ('2026-12-24', 1), ('2027-01-02', 5)");
    expect(await since()).toBe('2026-12-24');
  });

  it('count what is reported and how fast it is solved, in the chosen period', async () => {
    await startApi();
    const { send } = await signedIn();
    const none = await dataOf(send('GET', '/statistics'));
    expect(none.kinds).toEqual([]);
    expect(none.reports).toEqual({ sent: 0, open: 0, resolved: 0, rejected: 0, daysToSolve: null });

    await report('disorder', 'dump', ago('2 days'));
    await report('disorder', 'dump', ago('10 days'), ago('9 days'));
    await report('lamp', 'other', ago('20 days'), ago('16 days'));
    await report('disorder', 'other', ago('25 days'), ago('5 days'), 'rejected');
    await report('disorder', 'road', ago('200 days'), ago('110 days'));
    await report('disorder', 'road', ago('400 days'), ago('399 days'));
    const of = async (query: string) => {
      const { kinds, reports } = await dataOf(send('GET', `/statistics${query}`));
      return { kinds: kinds.map((row: object) => Object.values(row).join(' ')), reports };
    };
    expect(await of('?period=month')).toEqual({
      kinds: ['disorder dump 2', 'disorder other 1', 'lamp other 1'],
      reports: { sent: 4, open: 1, resolved: 2, rejected: 1, daysToSolve: 2.5 },
    });
    const year = {
      kinds: ['disorder dump 2', 'disorder other 1', 'disorder road 1', 'lamp other 1'],
      reports: { sent: 5, open: 1, resolved: 3, rejected: 1, daysToSolve: 4 },
    };
    expect(await of('?period=year')).toEqual(year);
    expect(await of('')).toEqual(year);
    expect(await of('?period=all')).toEqual({
      kinds: ['disorder dump 2', 'disorder road 2', 'disorder other 1', 'lamp other 1'],
      reports: { sent: 6, open: 1, resolved: 4, rejected: 1, daysToSolve: 2.5 },
    });
    for (const wrong of ['?period=century', '?period=', '?period=all&period=year']) {
      expect((await send('GET', `/statistics${wrong}`)).status, wrong).toBe(400);
    }
  });
});
