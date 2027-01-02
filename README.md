[Slovenská verzia](README.sk.md)

# Hlásenia Myslava

Web application for residents of the Košice-Myslava city district to report faulty street lamps and local disorders on a map. Residents submit reports without an account and track them through a private link or e-mail. Municipal office staff handle reports, manage the street-lamp inventory, and configure privacy and verification settings in a separate admin portal.

## Requirements

- Docker and Docker Compose (for running the full stack locally and running database tests)
- Node.js `24.24.0` (exact version used in Dockerfiles and CI) and npm (for running checks, tests, or apps outside Docker)
- PostgreSQL `16` with PostGIS `3.6` (or `3.7`) and `pg_trgm` if running the backend directly without Docker

## Run locally

### With Docker Compose

1. Clone the repository and enter the directory:
   ```sh
   git clone https://github.com/krustallik/myslava-hlasenia.git
   cd myslava-hlasenia
   ```
2. Start PostgreSQL, run migrations, and launch the backend plus both frontends:
   ```sh
   docker compose up -d --build
   ```
3. Optional: populate an empty database with sample lamps, reports, and an `admin` account (prints the generated password once):
   ```sh
   docker compose run --rm seed
   ```
4. Open the apps in a browser:
   - Public site: `http://localhost:5273`
   - Admin portal: `http://localhost:5274`
   - Backend API: `http://localhost:5200/api/health`
   - PostgreSQL: `127.0.0.1:5532` (database `myslava_dev`, user `postgres`, password `postgres`)

To stop and remove containers:

```sh
docker compose down
```

### Without Docker (database in Docker only)

1. Start only PostgreSQL:
   ```sh
   docker compose up -d db
   ```
2. Install dependencies in the root, backend, and frontend:
   ```sh
   npm ci
   npm ci --prefix backend
   npm ci --prefix frontend
   ```
3. Run database migrations:
   ```sh
   DB_HOST=127.0.0.1 DB_PORT=5532 DB_NAME=myslava_dev DB_USER=postgres DB_PASSWORD=postgres npm --prefix backend run db:migrate
   ```
4. Start the backend and both frontends in separate terminals:
   ```sh
   PORT=5200 DB_HOST=127.0.0.1 DB_PORT=5532 DB_NAME=myslava_dev DB_USER=postgres DB_PASSWORD=postgres npm --prefix backend run dev
   npm --prefix frontend run dev
   npm --prefix frontend run dev:admin
   ```
5. Open `http://localhost:5173` (public) and `http://localhost:5174` (admin). Both Vite dev servers proxy `/api` to `http://127.0.0.1:5200` by default.

## Environment variables

Copy `.env.example` for local port/map overrides, or `.env.production.example` for production. For secret variables marked `(or _FILE)`, you can set `<NAME>_FILE` pointing to a file instead of passing the value directly, but not both.

### Local development (`docker-compose.yml` and `.env.example`)

| Variable | Purpose | Required | Example |
|---|---|---|---|
| `FRONTEND_PORT` | Localhost port for the public Vite server | No | `5273` |
| `ADMIN_FRONTEND_PORT` | Localhost port for the admin Vite server | No | `5274` |
| `BACKEND_PORT` | Localhost port for the Express API | No | `5200` |
| `DB_PORT` | Localhost port for PostgreSQL | No | `5532` |
| `VITE_DEV_PROXY_TARGET` | Backend target for Vite `/api` proxy | No | `http://127.0.0.1:5200` |
| `CHOKIDAR_USEPOLLING` | Enables 1 s file polling inside Docker on Windows/macOS | No | `true` |
| `MAP_TILE_URL` | Light basemap tile URL template (`{z}/{x}/{y}`); defaults to OpenStreetMap | No | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |
| `MAP_TILE_URL_DARK` | Optional dark basemap tile URL template | No | `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png` |
| `MAP_ATTRIBUTION` | HTML attribution string shown on maps | No | `&copy; OpenStreetMap contributors` |
| `MAP_MAX_ZOOM` | Maximum map zoom level (defaults to `19`) | No | `18` |

### Backend runtime and production (`docker-compose.production.yml` and `.env.production.example`)

| Variable | Purpose | Required | Example |
|---|---|---|---|
| `NODE_ENV` | Runtime mode; `production` enables strict checks, host boundary, CSRF guard, and `__Host-` cookies | In production | `production` |
| `PORT` | Express HTTP port (defaults to `5000`) | No | `5000` |
| `COMPOSE_PROJECT_NAME` | Compose stack and image prefix (defaults to `myslava`) | No | `myslava` |
| `PUBLIC_HOST` | Public site hostname (builds `PUBLIC_ORIGIN=https://<PUBLIC_HOST>`) | In production | `hlasenia.example.sk` |
| `ADMIN_HOST` | Admin site hostname (must differ from `PUBLIC_HOST`) | In production | `hlasenia-admin.example.sk` |
| `PROXY_NETWORK` | External Docker network shared with the host reverse proxy | In production | `proxy` |
| `INTERNAL_SUBNET` | CIDR of the zero-egress internal Docker network | No | `172.30.1.0/24` |
| `WEB_IP` | Fixed IPv4 of the `web` container on `internal`; matched by `TRUST_PROXY_CIDRS` | No | `172.30.1.250` |
| `TRUST_PROXY_CIDRS` | Trusted reverse-proxy CIDRs (production requires one IPv4 `/32`) | In production | `172.30.1.250/32` |
| `DB_HOST` | PostgreSQL hostname (defaults to `localhost`) | In production | `db` |
| `DB_NAME` | PostgreSQL database name (defaults to `myslava`) | In production | `myslava` |
| `DB_USER` | Runtime database role (must be `myslava_runtime` in production) | In production | `myslava_runtime` |
| `DB_PASSWORD` (or `_FILE`) | Runtime role password (`DB_RUNTIME_PASSWORD` in Compose) | In production | `<32-byte-base64url>` |
| `DB_ADMIN_PASSWORD` | `postgres` superuser password for `db` and `backup` containers | In production | `<32-byte-base64url>` |
| `DB_MIGRATOR_PASSWORD` | `myslava_migrator` password for the `migrations` container | In production | `<32-byte-base64url>` |
| `DB_BOOTSTRAP_PASSWORD` | `myslava_bootstrap` password for the `first-admin` container | In production | `<32-byte-base64url>` |
| `JWT_SECRET` (or `_FILE`) | Unpadded base64url secret (>= 32 bytes) for admin JWTs, private links, and OTP digests | In production | `<32-byte-base64url>` |
| `ACCESS_KEY` | Optional pre-launch gate secret; visitors must open `/vstup/<ACCESS_KEY>` | No | `<random-key>` |
| `SMTP_HOST` | SMTP host for resident e-mails and e-mail OTP (used only by `mailer`) | No | `smtp.example.sk` |
| `SMTP_PORT` | SMTP port (defaults to `465`; TLS required in production) | No | `465` |
| `SMTP_USER` | SMTP username (must be paired with `SMTP_PASSWORD`) | No | `hlasenia@example.sk` |
| `SMTP_PASSWORD` (or `_FILE`) | SMTP password | If `SMTP_USER` set | `<smtp-password>` |
| `MAIL_FROM` | Sender e-mail address (defaults to `SMTP_USER`) | If `SMTP_HOST` set | `hlasenia@example.sk` |
| `SMTP_CA_FILE` | Path to a custom CA PEM file mounted into `mailer` | No | `/srv/myslava/mail-ca.pem` |
| `SMS_API_KEY` (or `_FILE`) | seven.io EU gateway API key for SMS OTP (used only by `mailer`) | No | `<seven-io-api-key>` |
| `SMS_FROM` | Alphanumeric SMS sender ID (defaults to `Myslava`) | No | `Myslava` |
| `SMS_API_URL` | Override SMS gateway endpoint (defaults to `https://gateway.seven.io/api/sms`) | No | `https://gateway.seven.io/api/sms` |
| `BACKUP_DIR` | Host directory mounted at `/backups` in `backup` | No | `/srv/myslava/backups` |
| `BACKUP_DAYS` | Retention days for `.dump` backups (`lamps-*.csv` are never deleted) | No | `30` |

In production, the backend refuses to start if any `MIGRATION_DB_*`, `BOOTSTRAP_DB_*`, or `DB_ADMIN_*` variable is present in the HTTP container environment. The `migrations` and `first-admin` one-shot containers read `MIGRATION_DB_*` and `BOOTSTRAP_DB_*` respectively.

## Tests, linting, and builds

Run from the repository root:

```sh
# Format check, ESLint (--max-warnings 0), Knip, and unused CSS check
npm run check

# Auto-format files with Prettier
npm run format

# Backend typecheck, unit tests, and build
npm --prefix backend run typecheck:tests
npm --prefix backend test
npm --prefix backend run build

# Frontend typecheck, unit tests, and production build
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
```

PostgreSQL integration tests in `backend/tests/integration/*.postgres.test.ts` are skipped unless `DATABASE_TESTS=true`, `DB_HOST=127.0.0.1`, and `DB_NAME` ends with `_test`.

Browser end-to-end tests require PostgreSQL with `pg_trgm` and Chromium (`npx --prefix frontend playwright install chromium`):

```sh
npm --prefix frontend run test:e2e
```

## Main directories

- `backend/` — Express API, domain validation, PostgreSQL migrations, OTP/e-mail/SMS worker, and unit/integration tests
- `frontend/apps/public/` — Resident-facing React SPA (map, report form, OTP verification, private tracking page, privacy info)
- `frontend/apps/admin/` — Separate React SPA for office staff (dashboard, reports, street lamps, import/export, statistics, logs, accounts, settings)
- `frontend/shared/` — Shared Leaflet map helpers, area utilities, report category labels, and base CSS tokens
- `frontend/nginx/` — Production Nginx templates, security headers, CSP placeholder, and pre-launch access gate
- `database/` — Development init SQL and production PostGIS Dockerfile, role init, least-privilege grants, and backup script
- `scripts/deploy/` — Server setup, release, rollback, database restore, access link, mailbox setup, and production smoke test
- `scripts/quality/` — Unused CSS check, Gitleaks secret scan, and Trivy Docker image scan
- `docs/` — Technical documentation (`docs/en/`, `docs/sk/`) and screenshots

## Documentation

- [Architecture](docs/en/architecture.md) — system components, request flow, database schema, and design decisions
- [API reference](docs/en/api.md) — authentication, error format, rate limits, and all endpoints
- [CI/CD and deployment](docs/en/ci-cd.md) — GitHub Actions pipelines, required secrets, server release flow, and rollback
- [Background jobs and data import](docs/en/background-jobs.md) — mailer/SMS worker, retention cleanup, lamp import/export, and backups
- [External services](docs/en/external-services.md) — map tiles, SMTP, and SMS gateway (provider-independent setup)
