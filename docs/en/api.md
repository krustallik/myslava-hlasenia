[Slovenská verzia](../sk/api.md)

# API reference

## Authentication and security boundaries

- **Base URL:** All endpoints are mounted under `/api`. Default response header is `Cache-Control: no-store` unless noted otherwise.
- **Host boundary (production only):** When `NODE_ENV=production`, requests with a mismatched `Host` header fail with `403`:
  ```json
  { "success": false, "code": "request_origin_rejected", "message": "Request origin is not allowed." }
  ```
  `/api/health` and `/api/site` accept both `PUBLIC_HOST` and `ADMIN_HOST`. `/api/admin/*` accepts `ADMIN_HOST` only. All other endpoints accept `PUBLIC_HOST` only.
- **Admin authentication:** Cookie-based. `POST /api/admin/auth/login` sets `access_token` (1 h) and `refresh_token` (30 d) cookies (`__Host-access_token` and `__Host-refresh_token` in production, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production). Protected admin routes return `401` when the access token is missing, invalid, or invalidated by a password change.
- **Admin CSRF guard (production only):** All `POST`, `PUT`, `PATCH`, and `DELETE` requests under `/api/admin/*` require `Sec-Fetch-Site: same-origin` (when header is present) and `Origin` matching `ADMIN_ORIGIN` (or an HTTPS `Referer` with matching origin). Failure returns `403 request_origin_rejected`.
- **Resident tracking token:** Private report routes read a 43-character base64url token from the `X-Report-Token` header.

## Common rules

### Response and error format

Most JSON endpoints return `{ "success": true, "data": ... }`. Errors use `backend/src/middleware/errorHandler.ts`:

```json
{
  "success": false,
  "message": "Human-readable error message",
  "code": "OPTIONAL_ERROR_CODE",
  "details": {}
}
```

- Unknown route: `404 { "success": false, "message": "Route not found" }`.
- File limit exceeded (`MulterError` `LIMIT_FILE_SIZE` or body too large): `413`.
- Malformed JSON or PostgreSQL null-byte/encoding error (`22021`, `22P05`): `400`.
- Any unhandled error with status `>= 500` has its message replaced with `"Internal server error"` and `code`/`details` stripped.

### Pagination and periods

- Standard paginated lists accept `page` (`1`..`1000000`, default `1`) or `offset` (`0`..), and `limit` (`1`..`100`, default `20` for lamps, `25` for reports/logs).
- Shared `period` enum: `day`, `week`, `month`, `half-year`, `year`, `all`.

---

## Shared endpoints

### `GET /api/health`
- **Access:** Public or admin host, no auth.
- **Purpose:** Database connectivity check (`SELECT 1`).
- **Response (`200`):** `{ "status": "ok" }`
- **Errors:** `500` if the database is unreachable.

### `GET /api/site`
- **Access:** Public or admin host, no auth. `Cache-Control: no-cache`.
- **Purpose:** Returns Myslava boundary polygon, personal-data retention settings, and OTP verification flags.
- **Response (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "area": { "boundary": [[48.7, 21.19]], "bounds": { "west": 21.17, "south": 48.69, "east": 21.23, "north": 48.72 } },
      "retention": { "days": 365, "limitDays": 730 },
      "contactChecks": { "phone": false, "email": false }
    }
  }
  ```

---

## Public map and reports

All endpoints below require `PUBLIC_HOST` in production and no login.

### `GET /api/lamps`
- **Purpose:** Lists all registered street lamps with their latest open report timestamp. `Cache-Control: no-cache`.
- **Response (`200`):** `{ "success": true, "data": [{ "id": 1, "number": "M-101", "latitude": 48.7125, "longitude": 21.1985, "reportedAt": "2026-12-20T10:00:00.000Z" }] }`

### `GET /api/disorders`
- **Purpose:** Lists non-rejected disorder reports for the public map (up to 5,000 rows). `Cache-Control: no-cache`.
- **Query:** `period` (optional, default `month`).
- **Response (`200`):** `{ "success": true, "data": [{ "id": "<uuid>", "category": "dump", "status": "new", "submittedAt": "...", "closedAt": null, "latitude": 48.71, "longitude": 21.2, "publicNote": null, "description": null, "photos": [{ "id": "<uuid>", "width": 1200, "height": 900 }] }] }`
- **Errors:** `400` invalid `period`.

### `GET /api/photos/:photoId`
- **Purpose:** Returns a published (`is_public = true`) photo of a non-rejected report. `Cache-Control: public, max-age=300`.
- **Params / Query:** `photoId` (UUID), optional `size=small` for thumbnail.
- **Response (`200`):** `image/jpeg`.
- **Errors:** `404` unknown or unpublished photo.

### `POST /api/visits`
- **Purpose:** Increments daily anonymous visit counter. Rate limit: `30` requests / `10 min` per IP.
- **Response:** `204` (empty body).
- **Errors:** `429 TOO_MANY_REQUESTS`.

### `POST /api/reports`
- **Purpose:** Submits a lamp or disorder report with 0–5 photos. Rate limit: `20` requests / `10 min` per IP.
- **Request:** `multipart/form-data` (max 5 `photos` files, 10 MiB each, 16 MiB total; JPEG/PNG/WebP).

| Field | Required | Notes |
|---|---|---|
| `kind` | Yes | `lamp` or `disorder` |
| `category` | Yes | Lamp: `not_lit`, `goes_out`, `group_not_lit`, `damaged_pole`, `exposed_wires`, `tilted`, `overgrown`, `other`. Disorder: `parking`, `dump`, `full_bin`, `fallen_tree`, `road`, `vandalism`, `animals`, `other` |
| `lightPointId` | If `kind=lamp` | Positive integer ID from `/api/lamps` |
| `latitude`, `longitude` | If `kind=disorder` | Decimal coordinates inside Myslava boundary |
| `description` | If `category=other` | Up to 2,000 characters |
| `phone` | Yes | Always validated and normalized to E.164 (e.g. `0905 123 456` -> `+421905123456`) |
| `email` | Yes | Always validated by e-mail regex (<= 254 chars) |
| `name` | No | Up to 120 characters |
| `consentVersion` | Yes | Must match current version (`2026-12-24`) |
| `locale` | No | `sk` (default) or `en` |
| `attemptId` | Yes | UUIDv4 for idempotency |
| `phoneVerificationIntentId`, `phoneVerificationToken` | If `contactChecks.phone` is `true` | Returned by `/api/contact-verification/*` |
| `emailVerificationIntentId`, `emailVerificationToken` | If `contactChecks.email` is `true` | Returned by `/api/contact-verification/*` |
| `photos` | No | 0–5 image files |

- **Response (`201`, or `200` on idempotent retry):**
  ```json
  { "success": true, "data": { "number": 42, "token": "<43-char-base64url>", "duplicate": false } }
  ```
- **Errors:** `400 REPORT_INVALID` (`details.field`), `400 REPORT_CONSENT_OUTDATED`, `400 REPORT_PHOTO_UNREADABLE`, `400 PHONE_VERIFICATION_REQUIRED`, `400 EMAIL_VERIFICATION_REQUIRED`, `404 REPORT_LAMP_UNKNOWN`, `413 REPORT_TOO_LARGE`, `422 REPORT_OUTSIDE_AREA`, `429 TOO_MANY_REQUESTS`.

### `GET /api/my-report`
- **Purpose:** Fetches full details of the resident's own report. Rate limit: `200` requests / `10 min` per IP (shared across `/api/my-report/*`).
- **Headers:** `X-Report-Token: <43-char-token>`.
- **Response (`200`):** `{ "success": true, "data": { "number": 42, "kind": "disorder", "category": "dump", "status": "new", "submittedAt": "...", "closedAt": null, "inventoryNumber": null, "latitude": 48.71, "longitude": 21.2, "description": "...", "publicNote": null, "name": null, "phone": "+421...", "email": "...", "consentVersion": "2026-12-24", "consentAt": "...", "personalDataRemovedAt": null, "linkEmailed": true, "photos": ["<uuid>"], "history": [{ "at": "...", "status": "new" }] } }`
- **Errors:** `404 REPORT_UNKNOWN`, `429 TOO_MANY_REQUESTS`.

### `GET /api/my-report/photos/:photoId`
- **Purpose:** Fetches any photo attached to the resident's report (even if unpublished). `Cache-Control: no-store`.
- **Headers / Query:** `X-Report-Token`, optional `size=small`.
- **Response (`200`):** `image/jpeg`. **Errors:** `404`, `429`.

### `DELETE /api/my-report/personal-data`
- **Purpose:** Withdraws consent and erases contact fields, description, internal note, and all photos (idempotent).
- **Headers:** `X-Report-Token`.
- **Response (`200`):** `{ "success": true, "data": null }`. **Errors:** `404 REPORT_UNKNOWN`, `429`.

---

## Contact OTP verification

Requires `PUBLIC_HOST` in production, no login.

### `POST /api/contact-verification/request`
- **Purpose:** Generates and sends a 6-digit OTP code (valid 10 min) via e-mail or SMS.
- **Rate limits (1 h window):** `3` sends/target, `15` sends/IP for e-mail, `5` sends/IP for SMS; `60 s` resend cooldown; max `3` sends per `intentId`.
- **Request:**
  ```json
  { "channel": "phone", "target": "0905 123 456", "intentId": "<optional-uuid-for-resend>", "locale": "sk" }
  ```
- **Response (`200`):**
  ```json
  { "success": true, "data": { "intentId": "<uuid>", "expiresInSeconds": 600, "retryAfterSeconds": 60 } }
  ```
- **Errors:** `400 INVALID_CHANNEL`, `400 INVALID_TARGET` (`details.field`), `409 VERIFICATION_DISABLED`, `410 OTP_EXPIRED`, `429 OTP_COOLDOWN` (`Retry-After`), `429 OTP_RATE_LIMITED` (`Retry-After`), `429 OTP_SEND_LIMIT`, `503 OTP_DELIVERY_FAILED`.

### `POST /api/contact-verification/verify`
- **Purpose:** Verifies a 6-digit code and returns a single-use verification token for `POST /api/reports`.
- **Rate limits (1 h window):** `15` attempts/target, `30` attempts/IP; max `5` attempts per challenge.
- **Request:**
  ```json
  { "channel": "phone", "target": "0905 123 456", "intentId": "<uuid>", "code": "123456" }
  ```
- **Response (`200`):**
  ```json
  { "success": true, "data": { "verificationToken": "<43-char-base64url>", "expiresInSeconds": 540 } }
  ```
- **Errors:** `400 INVALID_CHANNEL`, `400 INVALID_TARGET`, `400 OTP_INVALID` (`details.attemptsRemaining`), `410 OTP_ATTEMPTS_EXHAUSTED`, `410 OTP_EXPIRED`, `429 OTP_RATE_LIMITED` (`Retry-After`).

---

## Admin authentication

Requires `ADMIN_HOST` in production. Write routes require CSRF headers.

### `POST /api/admin/auth/login`
- **Purpose:** Authenticates an admin and sets session cookies. Rate limit (failed attempts, 15 min): `20` per IP+username, `100` per IP.
- **Request:** `{ "username": "admin", "password": "..." }`
- **Response (`200`):** `{ "success": true, "data": { "id": 1, "username": "admin", "fullName": "...", "isMain": true, "preferences": { "hidden": ["visits_month"], "reportsView": "list", "lampsView": "list" } } }`
- **Errors:** `400`, `401`, `429`.

### `POST /api/admin/auth/refresh`
- **Purpose:** Rotates the refresh cookie and issues fresh access and refresh cookies.
- **Response (`200`):** `{ "success": true, "data": <AdminUser> }`. **Errors:** `401`.

### `POST /api/admin/auth/logout`
- **Purpose:** Revokes the current refresh session (if any) and clears both cookies.
- **Response (`200`):** `{ "success": true, "message": "Logged out" }`.

### `GET /api/admin/auth/me`
- **Purpose:** Returns the signed-in admin or `null` if unauthenticated.
- **Response (`200`):** `{ "success": true, "data": <AdminUser | null> }`
- **Errors:** `401` (`"Access token expired"`) when access cookie is absent/expired but refresh cookie exists.

---

## Admin accounts

Requires `ADMIN_HOST` and admin session.

| Method & path | Access | Request body | Response | Errors |
|---|---|---|---|---|
| `POST /api/admin/accounts` | Any admin | `{ username (3–80 [A-Za-z0-9._-]), password (12+ chars, <=72 bytes), fullName? (<=200) }` | `201 { success: true, data: { id, username } }` | `400`, `409` |
| `GET /api/admin/accounts` | Main admin (`isMain`) | — | `200 { success: true, data: [{ id, username, fullName, createdAt, isMain }] }` | `403` |
| `PUT /api/admin/accounts/:id/password` | Main admin | `{ password }` (revokes all sessions of target admin) | `200 { success: true, data: null }` | `400`, `403`, `404` |
| `DELETE /api/admin/accounts/:id` | Main admin | — (cannot delete main admin) | `200 { success: true, data: null }` | `403`, `404`, `409` |

---

## Admin street lights and import/export

Requires `ADMIN_HOST` and admin session.

| Method & path | Purpose | Parameters / Body | Response | Errors |
|---|---|---|---|---|
| `GET /api/admin/street-lights` | Paginated lamp list with report counts | Query: `page`, `limit` (<=100, default 20), `search`, `sortBy` (`id\|inventory_number\|created_at\|updated_at\|report_count\|last_report`), `sortOrder` (`asc\|desc`), `period`, `reportedOnly=true` | `200 { success: true, data: { items, pagination } }` | `400` |
| `GET /api/admin/street-lights/map` | All lamps for the admin map | — | `200 { success: true, data: [{ id, number, latitude, longitude, reportedAt }] }` | — |
| `GET /api/admin/street-lights/export` | Streamed export (`street-lights-YYYY-MM-DD.<fmt>`) | Query: `format` (`csv` default, `json`, `geojson`), `search` | `200` file stream | `400` |
| `GET /api/admin/street-lights/:id` | Single lamp detail | Param: `id` | `200 { success: true, data: { id, inventory_number, latitude, longitude, created_at, updated_at } }` | `400`, `404` |
| `POST /api/admin/street-lights` | Create lamp | `{ inventory_number (or inventoryNumber), latitude, longitude }` | `201 { success: true, data: <Lamp> }` | `400`, `409` |
| `PUT /api/admin/street-lights/:id` | Update lamp (optimistic lock via `updated_at`) | Partial `{ inventory_number, latitude, longitude, updated_at? }` | `200 { success: true, data: <Lamp> }` | `400`, `404`, `409` (`LAMP_CHANGED` or duplicate) |
| `DELETE /api/admin/street-lights/:id` | Delete lamp | Param: `id` | `200 { success: true, message: "Svetelný bod bol odstránený" }` | `400`, `404` |
| `POST /api/admin/street-lights/import/preview` | Upload file and create 15-min preview batch | Multipart `file` (<=16 MiB CSV/TSV/TXT/JSON/GeoJSON); Query: `columns=n,lat,lon`, `page`, `limit` | `200 { success: true, data: { previewId, filename, totalRows, results, summary, pagination, detected } }` | `400`, `413`, `422 IMPORT_COLUMNS_UNKNOWN` |
| `GET /api/admin/street-lights/import/preview/:previewId` | Page/sort preview rows (uploading admin only) | Query: `page`, `limit`, `sortBy` (`rowIndex\|inventoryNumber\|action\|message`), `sortOrder` | `200 { success: true, data: <ImportPreview> }` | `400`, `404` |
| `POST /api/admin/street-lights/import/confirm` | Enqueue previewed batch (idempotent) | `{ previewId, allowUpdate }` | `202 { success: true, data: { batchId, status, totalRows } }` | `400` |
| `GET /api/admin/street-lights/imports/:id` | Import batch status and counters | Param: `id` | `200 { success: true, data: <ImportBatch> }` | `400`, `404` |
| `GET /api/admin/street-lights/imports/:id/rows` | Inspect rows of an import batch | Query: `outcome`, `limit` (default 50, <=100), `cursor`, `page` | `200 { success: true, data: { items, nextCursor } }` | `400`, `404` |

---

## Admin reports

Requires `ADMIN_HOST` and admin session. Search, map, and export use `POST` to keep resident PII out of URLs.

Shared filter body: `{ kind?, status? ("open"|"new"|"in_progress"|"resolved"|"rejected"), category? (requires kind), period? (default "all"), lightPointId?, search? (<=100 chars) }`.

| Method & path | Purpose | Request / Query | Response | Errors |
|---|---|---|---|---|
| `GET /api/admin/reports/overview` | Dashboard counts, latest 8 reports, and `mail` state | — | `200 { success: true, data: { lamps, newReports, inProgress, lampMonth, disorderMonth, visitsMonth, recent, mail } }` | — |
| `POST /api/admin/reports/search` | Filtered paginated reports | Filter body + `{ page, limit (<=100, default 25), sortBy ("id"\|"submittedAt"\|"category"\|"status"), sortOrder ("asc"\|"desc") }` | `200 { success: true, data: { items, total, page, limit } }` | `400` |
| `POST /api/admin/reports/map` | Filtered map markers (max 5,000) | Filter body | `200 { success: true, data: [{ id, kind, category, status, submittedAt, inventoryNumber, latitude, longitude }] }` | `400` |
| `POST /api/admin/reports/export` | Semicolon UTF-8 BOM CSV without PII | Filter body | `200` `text/csv` (`hlasenia-YYYY-MM-DD.csv`) | `400` |
| `GET /api/admin/reports/:id` | Full report with contacts, photos, events, e-mails, `otherOpenForLamp`, `mail` readiness | Param: `id` | `200 { success: true, data: <ReportDetail> }` | `404` |
| `PATCH /api/admin/reports/:id` | Update status/notes/public description; optional `sameLamp` closes other open reports on same lamp | `{ version (required), status?, publicNote? (required when rejecting), internalNote?, descriptionPublic?, sameLamp? }` | `200 { success: true, data: <ReportDetail> }` | `400`, `404`, `409 REPORT_CHANGED` |
| `GET /api/admin/reports/:id/photos/:photoId` | Download report photo (`Cache-Control: private, no-store`) | Query: `size=small` | `200 image/jpeg` | `404` |
| `PUT /api/admin/reports/:id/photos/:photoId` | Toggle photo visibility on public map | `{ isPublic: boolean }` | `200 { success: true, data: <ReportDetail> }` | `400`, `404` |
| `GET /api/admin/reports/:id/personal-data` | GDPR data-subject JSON export (`hlasenie-<id>.json`, includes base64 photos) | Param: `id` | `200 application/json` (raw, no `{ success, data }` wrapper) | `404` |
| `DELETE /api/admin/reports/:id/personal-data` | Erase contacts, description, internal note, and photos (`removedBy='admin'`) | Param: `id` | `200 { success: true, data: <ReportDetail> }` | `404` |
| `DELETE /api/admin/reports/:id` | Permanently delete report and all related rows | Param: `id` | `200 { success: true, data: null }` | `404` |

Allowed status transitions (`PATCH /api/admin/reports/:id`): `new` -> `in_progress` | `resolved` | `rejected`; `in_progress` -> `resolved` | `rejected`; `resolved` or `rejected` -> `in_progress`.

---

## Admin statistics, logs, and settings

Requires `ADMIN_HOST` and admin session.

| Method & path | Purpose | Parameters / Body | Response | Errors |
|---|---|---|---|---|
| `GET /api/admin/statistics` | 12-month visits/reports series, category counts, and median resolution days | Query: `period` (default `year`) | `200 { success: true, data: { months, visitsSince, kinds, reports } }` | `400` |
| `GET /api/admin/logs/activity` | Admin activity log | Query: `limit` (1–100, default 25), `page` or `offset` | `200 { success: true, data: { items, total, limit, offset } }` | `400` |
| `GET /api/admin/logs/inventory` | Manual lamp CRUD audit log (`import_batch_id IS NULL`) | Same | `200 { success: true, data: { items, total, limit, offset } }` | `400` |
| `GET /api/admin/logs/imports` | Bulk import batch log | Same | `200 { success: true, data: { items, total, limit, offset, page, totalPages } }` | `400` |
| `GET /api/admin/settings` | Retention, OTP flags, live `mail` and `sms` health | — | `200 { success: true, data: { retention, contactChecks, mail, sms } }` | — |
| `PUT /api/admin/settings/retention` | Change post-closure retention period | `{ days: 30..730 }` | `200 { success: true, data: { days, min, max, limitDays } }` | `400` |
| `PUT /api/admin/settings/contact-checks` | Toggle SMS and e-mail OTP verification | `{ phone: boolean, email: boolean }` | `200 { success: true, data: { phone, email } }` | `400` |
| `PUT /api/admin/settings/preferences` | Save signed-in admin's dashboard layout and default views | `{ hidden?, reportsView?, lampsView? }` | `200 { success: true, data: { hidden, reportsView, lampsView } }` | — |
