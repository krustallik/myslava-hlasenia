[Slovenská verzia](../sk/architecture.md)

# Architecture

## System components

In production (`docker-compose.production.yml`), the application runs on a single Linux host behind an external reverse proxy:

```
Browser (HTTPS)
  -> External reverse proxy (TLS, X-Forwarded-For, external network: proxy)
       -> web (Nginx 1.30, port 8080, static IP WEB_IP on internal)
            ├── PUBLIC_HOST  -> static SPA (/usr/share/nginx/public)
            ├── ADMIN_HOST   -> static SPA (/usr/share/nginx/admin)
            └── /api/*       -> backend (Express 4, port 5000, internal network ONLY)
                                   ├── db (PostGIS 16, internal network ONLY)
                                   └── [outbox + LISTEN/NOTIFY] -> mailer (internal + outside)
                                                                      ├── SMTP server
                                                                      └── seven.io SMS API
       backup (PostGIS 16, internal network ONLY) -> /backups volume
```

### Container boundaries

- `web`: Runs unprivileged (`101:101`) with `cap_drop: [ALL]` and `256m` memory limit. Serves two isolated SPAs based on `Host`. Proxies `/api/*` to `backend:5000` with `client_max_body_size 17m`, forwarding `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto: https`. Access logs omit client IP and query strings (`no_address` log format). Unknown page paths return HTTP `404`.
- `backend`: Runs as `node` with `cap_drop: [ALL]` and `768m` memory limit. Attached only to the `internal: true` Docker network, so it has no outbound internet access and holds no SMTP or SMS credentials. On startup it verifies DB connectivity and exact migration checksums (`backend/src/db/migrate.ts`), then runs the HTTP server plus two in-process workers (personal-data retention cleanup and the lamp import queue).
- `mailer`: Uses the same image as `backend` (`node dist/scripts/mailer.js`, profile `mail`, `256m` limit). It is the only container attached to both `internal` and `outside` networks, exposes no ports, and accepts no incoming connections. It delivers queued report e-mails, sends real-time e-mail and SMS OTP codes, checks SMTP/SMS health, and prunes expired verification rows.
- `db`: PostGIS 16 on `internal` only. Production splits access across four roles: `postgres` (DBA/backup), `myslava_migrator` (schema owner), `myslava_runtime` (HTTP backend and mailer), and `myslava_bootstrap` (first-admin setup).
- `backup`: Runs `database/production/backup.sh watch` on `internal` only, writing daily custom-format dumps and per-change `lamps-*.csv` snapshots to `BACKUP_DIR`.
- One-shot `tools` profile containers: `migrations` (`myslava_migrator`) and `first-admin` (`myslava_bootstrap`).

### Frontend isolation

Public (`frontend/apps/public/`) and admin (`frontend/apps/admin/`) are built into separate bundles. A Vite plugin (`frontend/scripts/assertFrontendModuleGraph.ts`) fails the build if either app imports from the other. At runtime, `frontend/Dockerfile.production` scans compiled public assets for `{z}` tile URL origins and injects them into Nginx `Content-Security-Policy` (`img-src`).

## Typical request flow: submitting a report

1. The browser loads `GET /api/site` (Myslava boundary polygon, retention period, `contactChecks` OTP flags) and `GET /api/lamps` in `frontend/apps/public/src/pages/ReportPage/ReportPage.tsx`.
2. In `ReportForm.tsx`, the resident fills the form (`reportRules.ts` enforces phone and e-mail format regardless of OTP settings; `draft.ts` saves non-photo fields and a UUID `attemptId` in `sessionStorage`). If `contactChecks.phone` or `contactChecks.email` is enabled, `ContactVerificationBox.tsx` completes `POST /api/contact-verification/request` and `POST /api/contact-verification/verify`.
3. On submit, `frontend/apps/public/src/api/reports.ts` sends `multipart/form-data` to `POST /api/reports`.
4. Nginx checks the optional pre-launch cookie (`frontend/nginx/access.inc.template`) and proxies `/api/reports` to `backend:5000`.
5. `backend/src/app.ts` sets `Cache-Control: no-store` and runs `createHostBoundary` (`backend/src/middleware/productionRequestBoundary.ts`) to confirm `Host` matches `PUBLIC_ORIGIN` in production.
6. `backend/src/routes/publicReports.routes.ts` applies `createReportRateLimit` (`20` requests / `10 min` per IP) and `createReportUpload` (`backend/src/middleware/reportUpload.ts`, in-memory limit of 5 files, 10 MiB each, 16 MiB total).
7. `readReportInput` (`backend/src/domain/reportInput.ts`) normalizes text (NFC, strips control and bidi characters), normalizes phone to E.164, validates e-mail, checks `consentVersion`, and validates lamp ID or coordinates.
8. `submitReport` (`backend/src/services/reports/submitReport.ts`) derives the deterministic private tracking token (`HMAC-SHA256(JWT_SECRET, "report-link:" + attemptId)` in `services/reports/privateLink.ts`), checks for an existing `submission_attempt_id` (returning `200` with `duplicate: true` on retry), and re-encodes uploaded photos outside the DB transaction via `preparePhoto` (`services/reports/photos.ts` using Sharp: strips EXIF/metadata, allows only JPEG/PNG/WebP, outputs full <= 1600 px and thumbnail <= 480 px JPEGs).
9. Inside a PostgreSQL transaction (`db/transaction.ts`), `submitReport`:
   - Consumes required OTP verification tokens via `ContactVerificationService.consumeVerification` (`services/verification/contactVerification.service.ts`).
   - Checks that a disorder point lies inside `backend/src/data/myslava.geojson` (`domain/area.ts`) or locks the target lamp (`FOR KEY SHARE`).
   - Inserts rows into `reports`, `report_photos`, `report_events` (`action='submitted'`), and optionally `report_emails` (`services/emails/queueEmail.ts`, capped at 200/day globally and 10/day per address).
10. The API returns `201` with `{ number, token, duplicate: false }`. The browser navigates to `/moje#<token>` (the `#` fragment is never sent in HTTP requests; `MyReportPage.tsx` sends it in the `X-Report-Token` header).

## Database schema

Migrations live in `backend/src/db/migrations/` (`0001_initial.sql` through `0003_contact_verification.sql`) and are tracked with SHA-256 checksums in `schema_migrations`. Extensions installed: `postgis` and `pg_trgm`.

| Table | Purpose | Key relationships and constraints |
|---|---|---|
| `light_points` | Street lamp inventory (`id`, `inventory_number`, `geom`) | Unique `inventory_number` (`COLLATE "C"`), trigram GIN index, PostGIS GIST index, `CHECK` enforces `canonical_inventory_number()` |
| `reports` | Lamp and disorder reports (`kind`, `category`, `status`, `geom`, contacts, consent, `version`) | `light_point_id` FK -> `light_points.id` (`ON DELETE SET NULL`); unique `public_id`, `submission_attempt_id`, `tracking_token_hash`; `CHECK` enforces `closed_at` on `resolved`/`rejected` and nulls contacts when erased |
| `report_photos` | Re-encoded JPEG `image` (<= 8 MiB) and `thumbnail` (<= 1 MiB) + `is_public` | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`); unique `(report_id, position)` (`1..10`) |
| `report_events` | Immutable audit timeline of report changes | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`), `actor_admin_id` FK -> `admins.id` (`ON DELETE SET NULL`); runtime role has `SELECT, INSERT` only |
| `report_emails` | Outgoing e-mail queue (`received`, `resolved`, `rejected`, attempts, backoff, SMTP code) | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`); stores no PII |
| `admins` | Admin accounts (`username`, bcrypt `password_hash`, `full_name`, `is_active`) | Lowest `id` (`min(id)`) is the main administrator |
| `admin_refresh_sessions` | Rotating refresh sessions (`id` UUID = JWT `jti`, SHA-256 `token_hash`) | `admin_id` FK -> `admins.id` (`ON DELETE CASCADE`) |
| `admin_preferences` | Per-admin dashboard layout and default list/map view (`JSONB`) | `admin_id` PK/FK -> `admins.id` (`ON DELETE CASCADE`) |
| `admin_activity_logs` | Admin audit trail (`action`, `entity_type`, `entity_id`, `details`, username snapshot) | `admin_id` FK -> `admins.id` (`ON DELETE SET NULL`) |
| `app_settings` | Office-wide key-value settings (`personal_data_retention_days`, `contact_checks`, `mailer`, `sms`) | Primary key `key` (`TEXT`), `value` (`JSONB`) |
| `site_visits` | Daily anonymous visit counts (`day` in `Europe/Bratislava`, `visits`) | Primary key `day` (`DATE`) |
| `import_batches` | Bulk lamp import job state, counters, lease, and confirmation key | `uploaded_by_admin_id` FK -> `admins.id` (`ON DELETE SET NULL`); partial unique index allows at most one `processing` batch |
| `import_batch_rows` | Staged rows and per-row outcomes for each import batch | `batch_id` FK -> `import_batches.id` (`ON DELETE CASCADE`); unique `(batch_id, source_row_number)`; `payload` nulled once processed |
| `inventory_audit_events` | History of lamp creates, updates, and deletes | `actor_admin_id` -> `admins.id`, `import_batch_id` -> `import_batches.id` (`ON DELETE SET NULL`) |
| `contact_verification_challenges` | Active OTP challenges (`channel`, HMAC digests of target/OTP/token, attempt/send counts) | `intent_id` UUID PK; stores only 32-byte HMAC digests, never raw contacts or codes |
| `contact_verification_rate_limits` | Hourly fixed-window OTP rate counters | PK `(scope, key_digest)` using 32-byte HMAC digests |
| `contact_verification_deliveries` | Short-lived OTP outbox from `backend` to `mailer` | `recipient` and `code` are set to `NULL` as soon as `mailer` completes; row deleted by `backend` immediately |

## Non-obvious design decisions

- **Zero-egress backend with Postgres OTP bridge:** `backend` cannot reach the internet. For synchronous OTP delivery (`POST /api/contact-verification/request`), `backend/src/services/verification/verificationDelivery.ts` writes a row to `contact_verification_deliveries`, fires `NOTIFY verification_delivery`, polls every `150 ms` (15 s timeout), and deletes the row in `finally`. `mailer` uses `LISTEN verification_delivery` to deliver within milliseconds via SMTP or seven.io.
- **Password-bound stateless access JWTs:** Admin access tokens (`1 h`) embed `pwd = sha256(passwordHash).slice(0, 16)`. Changing a password immediately invalidates active access tokens without a denylist; refresh tokens (`30 d`) rotate on every use. The admin frontend serializes refresh across tabs with `navigator.locks`.
- **POST for admin report search, map, and export:** Filter payloads are sent in `POST` JSON bodies instead of `GET` query parameters so resident names, phone numbers, and e-mails never appear in proxy or server logs.
- **Timing-resistant login:** `backend/src/services/auth.service.ts` runs `bcrypt.compare` against a dummy hash when a username does not exist.
- **Optimistic concurrency:** `PATCH /api/admin/reports/:id` requires `version` (`409 REPORT_CHANGED` on mismatch). `PUT /api/admin/street-lights/:id` checks `updated_at` (`409 LAMP_CHANGED`).
- **Least-privilege DB grants:** `database/production/grant-application-roles.sql` runs on every release, strips all table privileges first, forbids role memberships (preventing `SET ROLE` escalation), and grants exact column-level permissions (e.g., `myslava_runtime` can only `UPDATE (is_public)` on `report_photos`).
- **GDPR-safe restores:** `database/production/backup.sh` (`forget_again`) re-applies any personal-data erasures that happened after a dump was taken before switching the restored database live.
- **Private links in e-mails:** Links are recomputed from `attemptId` + `JWT_SECRET` and verified against `tracking_token_hash` before sending. Rotating `JWT_SECRET` keeps existing links working (the hash still matches) while preventing old unsent e-mails from regenerating tokens.
