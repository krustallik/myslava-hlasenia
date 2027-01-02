[Slovenská verzia](../sk/external-services.md)

# External services

The HTTP `backend` container has no outbound internet access. All server-side external calls happen exclusively from the `mailer` container; map tiles are fetched directly by the visitor's browser.

| Service | Caller | Provider dependency | Configuration | Required? |
|---|---|---|---|---|
| Map tiles | Visitor's browser | Provider-independent (any `{z}/{x}/{y}` tile URL; defaults to OpenStreetMap) | `MAP_TILE_URL`, `MAP_TILE_URL_DARK`, `MAP_ATTRIBUTION`, `MAP_MAX_ZOOM` (build-time) | Optional (defaults to OpenStreetMap) |
| Outgoing e-mail (SMTP) | `mailer` container only | Provider-independent (any standard SMTP server) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `SMTP_CA_FILE` | Optional (required for resident e-mails and e-mail OTP) |
| SMS OTP gateway | `mailer` container only | Uses seven.io HTTP API contract (`backend/src/services/verification/verificationDelivery.ts`) | `SMS_API_KEY`, `SMS_FROM`, `SMS_API_URL` | Optional (required only when SMS OTP is enabled in admin) |

## Map tiles

- Fetched directly by the browser; the backend never requests tiles.
- Defaults to OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, max zoom `19`).
- A municipality can switch to any commercial or self-hosted `{z}/{x}/{y}` tile service (for example CARTO) via `MAP_TILE_URL*` before building the frontend image. `frontend/Dockerfile.production` extracts tile origins automatically and adds them to Nginx `Content-Security-Policy` (`img-src`).
- No third-party geocoding service is used.

## Outgoing e-mail (SMTP)

- Uses standard SMTP via `nodemailer` (`backend/src/services/emails/mailer.ts`), so the municipality can connect its own mail server or any transactional SMTP provider without code changes.
- In production, TLS is enforced (`secure: true` on port `465`, `requireTLS: true` on other ports), file and URL access in `nodemailer` are disabled, and automatic replies are suppressed (`Auto-Submitted: auto-generated`, `X-Auto-Response-Suppress: All`).
- Configured interactively with `scripts/deploy/mail.sh on` or by setting `SMTP_*` and `MAIL_FROM` in `/srv/myslava/.env`.

## SMS OTP gateway

- Implemented for the seven.io EU HTTP gateway (`backend/src/services/verification/verificationDelivery.ts`):
  - Sending: `POST ${SMS_API_URL:-https://gateway.seven.io/api/sms}` with header `X-Api-Key: <SMS_API_KEY>` and JSON body `{ to, text, from }`, expecting `{ success: "100" }`.
  - Health and credit check: free `GET /balance` (derived by replacing `/sms` with `/balance`) with `Accept: application/json`, expecting `{ amount, currency }`.
- SMS text is pure ASCII/GSM-7 without diacritics so each code fits into one 160-character SMS segment.
- To replace seven.io with a different SMS provider, only `sendSevenSms` and `checkSevenSmsHealth` in `backend/src/services/verification/verificationDelivery.ts` need to be adapted.
