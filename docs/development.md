# Development

## Start

`docker compose up -d --build` runs everything, `docker compose run --rm seed` fills an empty database
([README](../README.md#try-it-on-your-computer)). No settings are needed; [`.env.example`](../.env.example) shows what can be
changed, for example the ports.

To see changes of the code at once, run the part you work on outside Docker. You need Node.js 24.

```sh
docker compose up -d backend          # the database and the API
cd frontend
npm ci
npm run dev                           # the map, http://localhost:5173
npm run dev:admin                     # the administration, http://localhost:5174
```

For the backend: `docker compose up -d migrations`, then in `backend` `npm ci` and `npm run dev` with
`DB_PORT=5532 DB_NAME=myslava_dev PORT=5200`.

`docker compose down` stops it and keeps the data. With `-v` it also deletes the database.

Letters are not sent here. To see them, start a program that catches them on this computer, for example
[Mailpit](https://mailpit.axllent.org), and in `backend` with the same `DB_…`:

```sh
SMTP_HOST=127.0.0.1 SMTP_PORT=1025 MAIL_FROM=office@example.test PUBLIC_ORIGIN=http://localhost:5273 npx tsx src/scripts/mailer.ts
```

## Folders

```text
frontend/apps/public     the map, the form and the own report
frontend/apps/admin      the administration
frontend/shared          map, names, styles and helpers of both
frontend/nginx           the web server of production
frontend/tests           unit, component and browser tests
backend/src              the server, see architecture.md
backend/tests            unit tests and tests with a real database
database/production      roles, rights and copies of the database
database/import-examples example files for the import
scripts/deploy           release, restore, access link, mailbox
scripts/quality          checks of unused styles, secrets and images
```

## Checks

In the root of the project, after `npm ci` there and in both `backend` and `frontend`:

| Command | Does |
|---|---|
| `npm run format` | puts the code into the common style (Prettier) |
| `npm run check` | style, mistakes (ESLint), files over 300 lines (tests 800), unused code, packages and CSS |
| `scripts/quality/find-secrets.sh` | passwords and keys in the whole history (needs Docker) |
| `scripts/quality/scan-images.sh` | known vulnerabilities in the images (needs Docker) |

## Tests

| Level | Where | Run |
|---|---|---|
| Rules and components | `backend/tests/unit`, `frontend/tests/unit` | `npm run typecheck` (backend: `typecheck:tests`) and `npm test` in the folder |
| Queries, transactions, rights | `backend/tests/integration` | `npm test` with a database, below |
| Both sites in a browser | `frontend/tests/e2e` | `npx playwright install chromium` once, then `npm run test:e2e` |
| Release on an empty server | `scripts/deploy/smoke-test.sh` | on Linux with Docker |

Without a database the integration tests are skipped. They delete data, so they accept only a database on this computer whose
name ends with `_test`:

```sh
docker run -d --name myslava-tests -p 127.0.0.1:5433:5432 -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=myslava_test postgis/postgis:16-3.6
docker exec myslava-tests psql -U test -d myslava_test -c "CREATE EXTENSION IF NOT EXISTS pg_trgm"
export DB_HOST=127.0.0.1 DB_PORT=5433 DB_USER=test DB_PASSWORD=test DB_NAME=myslava_test DATABASE_TESTS=true
cd backend && npm run db:migrate && npm test
```

The browser tests use the same variables and create their own database `myslava_e2e_test`. No test contacts a map
server.

## On GitHub

[`ci.yml`](../.github/workflows/ci.yml) runs for every pull request: `quality`, `frontend`, `backend`, `browser`, `release`.
After a merge the same checks run again and `deploy` releases the version. [`security.yml`](../.github/workflows/security.yml)
looks for known vulnerabilities every Monday, and Dependabot offers updates once a month
([what to do with them](maintenance.md#regular-care)).

## How to

**Change the database.** Add `backend/src/db/migrations/<next number>_<name>.sql`. Add a new table or its rights to
`database/production/grant-application-roles.sql`, otherwise the server may not use it. Applied migrations are protected by a
checksum and must not change.

**Change a text of the public site.** `frontend/apps/public/src/i18n/sk.ts` and `en.ts`; TypeScript reports a missing one. For the
text about personal data see [security.md](security.md#before-the-site-opens).

**Change a letter.** `backend/src/services/emails/emailText.ts`, in both languages. Nothing written in the form may be in it.

**Add a kind of report.** The code in `backend/src/domain/reportRules.ts`, its names and picture in
`frontend/shared/reportNames.ts`. To remove one, move its reports to another in a migration, as `0002` does.

**Use it for another municipality.** Replace `backend/src/data/myslava.geojson` with one polygon in WGS 84; the map, the check of
places and the import follow it. Then the contact in `config/office.ts` of the public site and of the server, the texts, and the
names in `index.html` and the icons in `public` of both sites.
