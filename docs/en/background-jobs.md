[Slovenská verzia](../sk/background-jobs.md)

# Background jobs and data import

## Background workers

### 1. Personal-data retention cleanup (`backend`)

Runs inside the `backend` process (`backend/src/index.ts`, `backend/src/services/reports/personalData.ts`) on startup and every `15 minutes`.

- Processes up to `500` reports per cycle using `FOR UPDATE SKIP LOCKED`.
- Targets reports where `personal_data_removed_at IS NULL` and either `closed_at` is older than `personal_data_retention_days` (configurable `30..730` days, default `730`) or `submitted_at` is older than `730` days.
- Clears contacts (`contact_name`, `contact_phone`, `contact_email`) and `internal_note`, and sets `personal_data_removed_by = 'retention'`. Unlike resident or admin erasure, retention keeps published descriptions (`description_public = true`) and public photos (`is_public = true`).

### 2. Street-lamp import queue (`backend`)

Runs inside `backend` (`backend/src/services/streetLightsImport/importQueueWorker.ts`) under PostgreSQL advisory lock `812771039`, so only one instance processes imports at a time.

- Polls every `1 s` (`2 s` on error), deletes expired `preview` batches (> 15 min old), and recovers stale `processing` leases (`lease_until < NOW()`, 30 s lease).
- Applies rows in atomic 100-row CTE batches (`applyRowsSql.ts`). If a batch hits a constraint error, it falls back row-by-row so valid rows still succeed.
- **Supported import formats:** CSV, TSV, TXT (delimiters `;`, `,`, `\t`, `|`, plus `sep=` header), JSON (array, `{ items }`, `{ data }`, or single object), and GeoJSON (`FeatureCollection` of `Point`). Decodes UTF-16LE/BE, strict UTF-8, or Windows-1250. Rejects `.xls`/`.xlsx`.
- **Limits and rules:** Max `16 MiB`, `50,000` rows, `500` columns, `10,000` chars/cell, JSON nesting depth `50`, JSON containers `500,000`. Unwraps Excel `="00123"`, rejects formula prefixes (`= + - @`) and scientific notation, skips lamps > `100 m` outside `myslava.geojson`, and never deletes existing lamps. If columns cannot be auto-detected, `POST /api/admin/street-lights/import/preview` returns `422 IMPORT_COLUMNS_UNKNOWN` with a 3-row sample for manual column mapping.

### 3. Mailer and OTP delivery worker (`mailer`)

Runs in its own container (`backend/src/scripts/mailer.ts`), started when `SMTP_HOST` or `SMS_API_KEY` is non-empty. For external provider details, see [External services](external-services.md).

- **Real-time OTP delivery (`verificationWorker.ts`):** Listens on PostgreSQL `LISTEN verification_delivery` (with a 5 s poll fallback), claims pending rows in `contact_verification_deliveries`, dispatches e-mail or SMS OTP codes, and immediately clears `recipient` and `code`.
- **Report e-mails (`services/emails/mailer.ts`):** Polls `report_emails` every `5 s` for `received`, `resolved`, and `rejected` notifications. Retries per-message errors with exponential backoff (`2^attempts` min up to `360 min`, max `12` attempts; permanent 5xx fails immediately; messages older than 7 days fail as `LATE`). On mailbox-level failures (e.g. `EAUTH`), backs off up to `15 min`. E-mail templates (`emailText.ts`) never include resident-written text.
- **Health heartbeats (`app_settings`):** Writes `mailer` status every `60 s` (checked via SMTP `transport.verify()`). Checks SMS gateway health on startup, every `5 min`, and after each SMS send, writing `sms` status every `60 s`. Admin UI treats updates older than `3 min` as `silent` and older than `7 days` as `off`.
- **Cleanup:** Every `5 min`, deletes OTP challenges expired > `1 h`, rate-limit rows older than `2 days`, and delivery rows older than `10 min`.

### 4. Database and lamp backup watcher (`backup`)

Runs `database/production/backup.sh watch`:

- Every `5 s`: Checks `count(*)` and `sum(xmin::text::bigint)` of `light_points`. After two identical consecutive readings that differ from the last snapshot, exports `lamps-<utc>.csv` (never auto-deleted).
- Every `10 min`: If no `daily-*.dump` is newer than `1430 min`, runs `pg_dump --format=custom`, verifies with `pg_restore --list`, swaps atomically, and deletes `.dump` files older than `BACKUP_DAYS` (default `30`). Container healthcheck checks that a `daily-*.dump` exists within the last `26 h`.
