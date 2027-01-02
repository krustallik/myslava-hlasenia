[English version](../en/api.md)

# API dokumentácia

## Autentifikácia a bezpečnostné hranice

- **Základná adresa:** Všetky endpointy sú pod `/api`. Predvolená hlavička odpovede je `Cache-Control: no-store`, ak nie je uvedené inak.
- **Kontrola hostiteľa (iba v produkcii):** Pri `NODE_ENV=production` požiadavka s nesprávnou hlavičkou `Host` vráti `403`:
  ```json
  { "success": false, "code": "request_origin_rejected", "message": "Request origin is not allowed." }
  ```
  `/api/health` a `/api/site` prijímajú `PUBLIC_HOST` aj `ADMIN_HOST`. `/api/admin/*` prijíma iba `ADMIN_HOST`. Všetky ostatné endpointy prijímajú iba `PUBLIC_HOST`.
- **Prihlásenie administrátora:** Cez cookies. `POST /api/admin/auth/login` nastaví cookies `access_token` (1 h) a `refresh_token` (30 d) — v produkcii s prefixom `__Host-` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure`). Chránené endpointy vracajú `401`, ak token chýba, je neplatný alebo bolo zmenené heslo.
- **CSRF ochrana administrácie (iba v produkcii):** Každý `POST`, `PUT`, `PATCH` a `DELETE` pod `/api/admin/*` vyžaduje `Sec-Fetch-Site: same-origin` (ak je hlavička prítomná) a `Origin` zhodný s `ADMIN_ORIGIN` (alebo HTTPS `Referer` s rovnakým originom). Inak vráti `403 request_origin_rejected`.
- **Token obyvateľa:** Endpointy pre vlastné hlásenie čítajú 43-znakový base64url token z hlavičky `X-Report-Token`.

## Spoločné pravidlá

### Formát odpovedí a chýb

Väčšina JSON endpointov vracia `{ "success": true, "data": ... }`. Chyby spracúva `backend/src/middleware/errorHandler.ts`:

```json
{
  "success": false,
  "message": "Čitateľný popis chyby",
  "code": "VOLITELNY_KOD_CHYBY",
  "details": {}
}
```

- Neexistujúca cesta: `404 { "success": false, "message": "Route not found" }`.
- Prekročená veľkosť súboru (`MulterError` `LIMIT_FILE_SIZE` alebo veľké telo): `413`.
- Neplatný JSON alebo PostgreSQL chyba nulového bajtu/kódovania (`22021`, `22P05`): `400`.
- Pri každej nespracovanej chybe so statusom `>= 500` sa správa prepíše na `"Internal server error"` a polia `code`/`details` sa odstránia.

### Stránkovanie a obdobia

- Stránkované zoznamy prijímajú `page` (`1`..`1000000`, predvolene `1`) alebo `offset` (`0`..) a `limit` (`1`..`100`, predvolene `20` pre lampy, `25` pre hlásenia a logy).
- Spoločné hodnoty `period`: `day`, `week`, `month`, `half-year`, `year`, `all`.

---

## Zdieľané endpointy

### `GET /api/health`
- **Prístup:** Verejný alebo administračný host, bez prihlásenia.
- **Účel:** Kontrola pripojenia k databáze (`SELECT 1`).
- **Odpoveď (`200`):** `{ "status": "ok" }`
- **Chyby:** `500` pri nedostupnej databáze.

### `GET /api/site`
- **Prístup:** Verejný alebo administračný host, bez prihlásenia. `Cache-Control: no-cache`.
- **Účel:** Vráti hranicu Myslavy, nastavenie uchovávania údajov a prepínače OTP overenia.
- **Odpoveď (`200`):**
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

## Verejná mapa a hlásenia

Všetky endpointy nižšie vyžadujú v produkcii `PUBLIC_HOST` a nevyžadujú prihlásenie.

### `GET /api/lamps`
- **Účel:** Zoznam registrovaných svietidiel s dátumom posledného otvoreného hlásenia. `Cache-Control: no-cache`.
- **Odpoveď (`200`):** `{ "success": true, "data": [{ "id": 1, "number": "M-101", "latitude": 48.7125, "longitude": 21.1985, "reportedAt": "2026-12-20T10:00:00.000Z" }] }`

### `GET /api/disorders`
- **Účel:** Nezamietnuté hlásenia neporiadku pre verejnú mapu (najviac 5 000 riadkov). `Cache-Control: no-cache`.
- **Query:** `period` (voliteľné, predvolene `month`).
- **Odpoveď (`200`):** `{ "success": true, "data": [{ "id": "<uuid>", "category": "dump", "status": "new", "submittedAt": "...", "closedAt": null, "latitude": 48.71, "longitude": 21.2, "publicNote": null, "description": null, "photos": [{ "id": "<uuid>", "width": 1200, "height": 900 }] }] }`
- **Chyby:** `400` neplatné `period`.

### `GET /api/photos/:photoId`
- **Účel:** Vráti zverejnenú (`is_public = true`) fotografiu nezamietnutého hlásenia. `Cache-Control: public, max-age=300`.
- **Parametre / Query:** `photoId` (UUID), voliteľne `size=small` pre náhľad.
- **Odpoveď (`200`):** `image/jpeg`.
- **Chyby:** `404` neznáma alebo nezverejnená fotografia.

### `POST /api/visits`
- **Účel:** Zvýši denné anonymné počítadlo návštev. Limit: `30` požiadaviek / `10 min` na IP.
- **Odpoveď:** `204` (prázdne telo).
- **Chyby:** `429 TOO_MANY_REQUESTS`.

### `POST /api/reports`
- **Účel:** Odošle hlásenie poruchy lampy alebo neporiadku s 0–5 fotkami. Limit: `20` požiadaviek / `10 min` na IP.
- **Požiadavka:** `multipart/form-data` (max 5 súborov `photos`, 10 MiB na súbor, 16 MiB spolu; JPEG/PNG/WebP).

| Pole | Povinné | Poznámky |
|---|---|---|
| `kind` | Áno | `lamp` alebo `disorder` |
| `category` | Áno | Lampa: `not_lit`, `goes_out`, `group_not_lit`, `damaged_pole`, `exposed_wires`, `tilted`, `overgrown`, `other`. Neporiadok: `parking`, `dump`, `full_bin`, `fallen_tree`, `road`, `vandalism`, `animals`, `other` |
| `lightPointId` | Ak `kind=lamp` | Kladné celé číslo ID z `/api/lamps` |
| `latitude`, `longitude` | Ak `kind=disorder` | Desatinné súradnice vnútri hranice Myslavy |
| `description` | Ak `category=other` | Najviac 2 000 znakov |
| `phone` | Áno | Vždy kontrolované a prevedené do E.164 (napr. `0905 123 456` -> `+421905123456`) |
| `email` | Áno | Vždy kontrolované regexom (<= 254 znakov) |
| `name` | Nie | Najviac 120 znakov |
| `consentVersion` | Áno | Musí zodpovedať aktuálnej verzii (`2026-12-24`) |
| `locale` | Nie | `sk` (predvolene) alebo `en` |
| `attemptId` | Áno | UUIDv4 pre idempotenciu |
| `phoneVerificationIntentId`, `phoneVerificationToken` | Ak je `contactChecks.phone` zapnuté | Z `/api/contact-verification/*` |
| `emailVerificationIntentId`, `emailVerificationToken` | Ak je `contactChecks.email` zapnuté | Z `/api/contact-verification/*` |
| `photos` | Nie | 0–5 obrázkov |

- **Odpoveď (`201`, alebo `200` pri opakovanom pokuse):**
  ```json
  { "success": true, "data": { "number": 42, "token": "<43-znakovy-base64url>", "duplicate": false } }
  ```
- **Chyby:** `400 REPORT_INVALID` (`details.field`), `400 REPORT_CONSENT_OUTDATED`, `400 REPORT_PHOTO_UNREADABLE`, `400 PHONE_VERIFICATION_REQUIRED`, `400 EMAIL_VERIFICATION_REQUIRED`, `404 REPORT_LAMP_UNKNOWN`, `413 REPORT_TOO_LARGE`, `422 REPORT_OUTSIDE_AREA`, `429 TOO_MANY_REQUESTS`.

### `GET /api/my-report`
- **Účel:** Vráti detail vlastného hlásenia obyvateľa. Limit: `200` požiadaviek / `10 min` na IP (zdieľaný pre `/api/my-report/*`).
- **Hlavičky:** `X-Report-Token: <43-znakovy-token>`.
- **Odpoveď (`200`):** `{ "success": true, "data": { "number": 42, "kind": "disorder", "category": "dump", "status": "new", "submittedAt": "...", "closedAt": null, "inventoryNumber": null, "latitude": 48.71, "longitude": 21.2, "description": "...", "publicNote": null, "name": null, "phone": "+421...", "email": "...", "consentVersion": "2026-12-24", "consentAt": "...", "personalDataRemovedAt": null, "linkEmailed": true, "photos": ["<uuid>"], "history": [{ "at": "...", "status": "new" }] } }`
- **Chyby:** `404 REPORT_UNKNOWN`, `429 TOO_MANY_REQUESTS`.

### `GET /api/my-report/photos/:photoId`
- **Účel:** Vráti ľubovoľnú fotografiu vlastného hlásenia (aj nezverejnenú). `Cache-Control: no-store`.
- **Hlavičky / Query:** `X-Report-Token`, voliteľne `size=small`.
- **Odpoveď (`200`):** `image/jpeg`. **Chyby:** `404`, `429`.

### `DELETE /api/my-report/personal-data`
- **Účel:** Odvolá súhlas a zmaže kontaktné údaje, opis, internú poznámku a všetky fotografie (idempotentné).
- **Hlavičky:** `X-Report-Token`.
- **Odpoveď (`200`):** `{ "success": true, "data": null }`. **Chyby:** `404 REPORT_UNKNOWN`, `429`.

---

## Overovanie kontaktov (OTP)

V produkcii vyžaduje `PUBLIC_HOST`, bez prihlásenia.

### `POST /api/contact-verification/request`
- **Účel:** Vygeneruje a odošle 6-miestny OTP kód (platnosť 10 min) na e-mail alebo cez SMS.
- **Limity (1 h okno):** `3` odoslania na kontakt, `15` na IP pre e-mail, `5` na IP pre SMS; pauza `60 s` medzi opakovaným odoslaním; max `3` odoslania na jeden `intentId`.
- **Požiadavka:**
  ```json
  { "channel": "phone", "target": "0905 123 456", "intentId": "<volitelne-uuid-pre-opakovanie>", "locale": "sk" }
  ```
- **Odpoveď (`200`):**
  ```json
  { "success": true, "data": { "intentId": "<uuid>", "expiresInSeconds": 600, "retryAfterSeconds": 60 } }
  ```
- **Chyby:** `400 INVALID_CHANNEL`, `400 INVALID_TARGET` (`details.field`), `409 VERIFICATION_DISABLED`, `410 OTP_EXPIRED`, `429 OTP_COOLDOWN` (`Retry-After`), `429 OTP_RATE_LIMITED` (`Retry-After`), `429 OTP_SEND_LIMIT`, `503 OTP_DELIVERY_FAILED`.

### `POST /api/contact-verification/verify`
- **Účel:** Overí 6-miestny kód a vráti jednorazový token pre `POST /api/reports`.
- **Limity (1 h okno):** `15` pokusov na kontakt, `30` na IP; max `5` pokusov na jednu výzvu.
- **Požiadavka:**
  ```json
  { "channel": "phone", "target": "0905 123 456", "intentId": "<uuid>", "code": "123456" }
  ```
- **Odpoveď (`200`):**
  ```json
  { "success": true, "data": { "verificationToken": "<43-znakovy-base64url>", "expiresInSeconds": 540 } }
  ```
- **Chyby:** `400 INVALID_CHANNEL`, `400 INVALID_TARGET`, `400 OTP_INVALID` (`details.attemptsRemaining`), `410 OTP_ATTEMPTS_EXHAUSTED`, `410 OTP_EXPIRED`, `429 OTP_RATE_LIMITED` (`Retry-After`).

---

## Prihlásenie administrátora

V produkcii vyžaduje `ADMIN_HOST`. Zapisovacie endpointy vyžadujú CSRF hlavičky.

### `POST /api/admin/auth/login`
- **Účel:** Prihlási administrátora a nastaví cookies. Limit (neúspešné pokusy za 15 min): `20` na IP+meno, `100` na IP.
- **Požiadavka:** `{ "username": "admin", "password": "..." }`
- **Odpoveď (`200`):** `{ "success": true, "data": { "id": 1, "username": "admin", "fullName": "...", "isMain": true, "preferences": { "hidden": ["visits_month"], "reportsView": "list", "lampsView": "list" } } }`
- **Chyby:** `400`, `401`, `429`.

### `POST /api/admin/auth/refresh`
- **Účel:** Zrotuje refresh cookie a vydá nové access aj refresh cookies.
- **Odpoveď (`200`):** `{ "success": true, "data": <AdminUser> }`. **Chyby:** `401`.

### `POST /api/admin/auth/logout`
- **Účel:** Zneplatní aktuálnu refresh reláciu (ak existuje) a vymaže obe cookies.
- **Odpoveď (`200`):** `{ "success": true, "message": "Logged out" }`.

### `GET /api/admin/auth/me`
- **Účel:** Vráti prihláseného administrátora alebo `null`.
- **Odpoveď (`200`):** `{ "success": true, "data": <AdminUser | null> }`
- **Chyby:** `401` (`"Access token expired"`), ak access cookie chýba/vypršala, ale refresh cookie existuje.

---

## Účty administrátorov

Vyžaduje `ADMIN_HOST` a prihlásenie.

| Metóda a cesta | Prístup | Telo požiadavky | Odpoveď | Chyby |
|---|---|---|---|---|
| `POST /api/admin/accounts` | Ľubovoľný admin | `{ username (3–80 [A-Za-z0-9._-]), password (12+ znakov, <=72 bajtov), fullName? (<=200) }` | `201 { success: true, data: { id, username } }` | `400`, `409` |
| `GET /api/admin/accounts` | Hlavný admin (`isMain`) | — | `200 { success: true, data: [{ id, username, fullName, createdAt, isMain }] }` | `403` |
| `PUT /api/admin/accounts/:id/password` | Hlavný admin | `{ password }` (zruší všetky relácie účtu) | `200 { success: true, data: null }` | `400`, `403`, `404` |
| `DELETE /api/admin/accounts/:id` | Hlavný admin | — (hlavného admina nemožno zmazať) | `200 { success: true, data: null }` | `403`, `404`, `409` |

---

## Svietidlá a import/export (administrácia)

Vyžaduje `ADMIN_HOST` a prihlásenie.

| Metóda a cesta | Účel | Parametre / Telo | Odpoveď | Chyby |
|---|---|---|---|---|
| `GET /api/admin/street-lights` | Stránkovaný zoznam lámp s počtami hlásení | Query: `page`, `limit` (<=100, predvolene 20), `search`, `sortBy` (`id\|inventory_number\|created_at\|updated_at\|report_count\|last_report`), `sortOrder` (`asc\|desc`), `period`, `reportedOnly=true` | `200 { success: true, data: { items, pagination } }` | `400` |
| `GET /api/admin/street-lights/map` | Všetky lampy pre mapu v administrácii | — | `200 { success: true, data: [{ id, number, latitude, longitude, reportedAt }] }` | — |
| `GET /api/admin/street-lights/export` | Streamovaný export (`street-lights-YYYY-MM-DD.<fmt>`) | Query: `format` (`csv` predvolene, `json`, `geojson`), `search` | `200` stream súboru | `400` |
| `GET /api/admin/street-lights/:id` | Detail jednej lampy | Parameter: `id` | `200 { success: true, data: { id, inventory_number, latitude, longitude, created_at, updated_at } }` | `400`, `404` |
| `POST /api/admin/street-lights` | Vytvorenie lampy | `{ inventory_number (alebo inventoryNumber), latitude, longitude }` | `201 { success: true, data: <Lamp> }` | `400`, `409` |
| `PUT /api/admin/street-lights/:id` | Úprava lampy (optimistický zámok cez `updated_at`) | Čiastočne `{ inventory_number, latitude, longitude, updated_at? }` | `200 { success: true, data: <Lamp> }` | `400`, `404`, `409` (`LAMP_CHANGED` alebo duplicita) |
| `DELETE /api/admin/street-lights/:id` | Zmazanie lampy | Parameter: `id` | `200 { success: true, message: "Svetelný bod bol odstránený" }` | `400`, `404` |
| `POST /api/admin/street-lights/import/preview` | Nahratie súboru a 15-min náhľad importu | Multipart `file` (<=16 MiB CSV/TSV/TXT/JSON/GeoJSON); Query: `columns=n,lat,lon`, `page`, `limit` | `200 { success: true, data: { previewId, filename, totalRows, results, summary, pagination, detected } }` | `400`, `413`, `422 IMPORT_COLUMNS_UNKNOWN` |
| `GET /api/admin/street-lights/import/preview/:previewId` | Stránkovanie a triedenie náhľadu (iba vlastník náhľadu) | Query: `page`, `limit`, `sortBy` (`rowIndex\|inventoryNumber\|action\|message`), `sortOrder` | `200 { success: true, data: <ImportPreview> }` | `400`, `404` |
| `POST /api/admin/street-lights/import/confirm` | Zaradenie náhľadu do frontu (idempotentné) | `{ previewId, allowUpdate }` | `202 { success: true, data: { batchId, status, totalRows } }` | `400` |
| `GET /api/admin/street-lights/imports/:id` | Stav a počítadlá importu | Parameter: `id` | `200 { success: true, data: <ImportBatch> }` | `400`, `404` |
| `GET /api/admin/street-lights/imports/:id/rows` | Riadky importu podľa výsledku | Query: `outcome`, `limit` (predvolene 50, <=100), `cursor`, `page` | `200 { success: true, data: { items, nextCursor } }` | `400`, `404` |

---

## Hlásenia (administrácia)

Vyžaduje `ADMIN_HOST` a prihlásenie. Vyhľadávanie, mapa a export používajú `POST`, aby sa osobné údaje nedostali do URL.

Spoločné telo filtra: `{ kind?, status? ("open"|"new"|"in_progress"|"resolved"|"rejected"), category? (vyžaduje kind), period? (predvolene "all"), lightPointId?, search? (<=100 znakov) }`.

| Metóda a cesta | Účel | Požiadavka / Query | Odpoveď | Chyby |
|---|---|---|---|---|
| `GET /api/admin/reports/overview` | Počítadlá prehľadu, posledných 8 hlásení a stav `mail` | — | `200 { success: true, data: { lamps, newReports, inProgress, lampMonth, disorderMonth, visitsMonth, recent, mail } }` | — |
| `POST /api/admin/reports/search` | Filtrovaný a stránkovaný zoznam hlásení | Filter + `{ page, limit (<=100, predvolene 25), sortBy ("id"\|"submittedAt"\|"category"\|"status"), sortOrder ("asc"\|"desc") }` | `200 { success: true, data: { items, total, page, limit } }` | `400` |
| `POST /api/admin/reports/map` | Filtrované body na mape (max 5 000) | Filter | `200 { success: true, data: [{ id, kind, category, status, submittedAt, inventoryNumber, latitude, longitude }] }` | `400` |
| `POST /api/admin/reports/export` | CSV s bodkočiarkou a UTF-8 BOM bez osobných údajov | Filter | `200` `text/csv` (`hlasenia-YYYY-MM-DD.csv`) | `400` |
| `GET /api/admin/reports/:id` | Kompletný detail hlásenia s kontaktmi, fotkami, históriou, e-mailami, `otherOpenForLamp`, `mail` | Parameter: `id` | `200 { success: true, data: <ReportDetail> }` | `404` |
| `PATCH /api/admin/reports/:id` | Zmena stavu, poznámok, zverejnenia opisu; `sameLamp` uzavrie ďalšie otvorené hlásenia tej istej lampy | `{ version (povinné), status?, publicNote? (povinné pri zamietnutí), internalNote?, descriptionPublic?, sameLamp? }` | `200 { success: true, data: <ReportDetail> }` | `400`, `404`, `409 REPORT_CHANGED` |
| `GET /api/admin/reports/:id/photos/:photoId` | Stiahnutie fotografie hlásenia (`Cache-Control: private, no-store`) | Query: `size=small` | `200 image/jpeg` | `404` |
| `PUT /api/admin/reports/:id/photos/:photoId` | Prepnutie zverejnenia fotografie na verejnej mape | `{ isPublic: boolean }` | `200 { success: true, data: <ReportDetail> }` | `400`, `404` |
| `GET /api/admin/reports/:id/personal-data` | GDPR export osobných údajov (`hlasenie-<id>.json`, vrátane base64 fotiek) | Parameter: `id` | `200 application/json` (surový JSON bez obálky `{ success, data }`) | `404` |
| `DELETE /api/admin/reports/:id/personal-data` | Zmazanie kontaktov, opisu, internej poznámky a fotiek (`removedBy='admin'`) | Parameter: `id` | `200 { success: true, data: <ReportDetail> }` | `404` |
| `DELETE /api/admin/reports/:id` | Trvalé zmazanie celého hlásenia aj súvisiacich záznamov | Parameter: `id` | `200 { success: true, data: null }` | `404` |

Povolené prechody stavu (`PATCH /api/admin/reports/:id`): `new` -> `in_progress` | `resolved` | `rejected`; `in_progress` -> `resolved` | `rejected`; `resolved` alebo `rejected` -> `in_progress`.

---

## Štatistiky, logy a nastavenia (administrácia)

Vyžaduje `ADMIN_HOST` a prihlásenie.

| Metóda a cesta | Účel | Parametre / Telo | Odpoveď | Chyby |
|---|---|---|---|---|
| `GET /api/admin/statistics` | 12-mesačný prehľad návštev a hlásení, počty podľa kategórií a medián dní vybavenia | Query: `period` (predvolene `year`) | `200 { success: true, data: { months, visitsSince, kinds, reports } }` | `400` |
| `GET /api/admin/logs/activity` | Log aktivít administrátorov | Query: `limit` (1–100, predvolene 25), `page` alebo `offset` | `200 { success: true, data: { items, total, limit, offset } }` | `400` |
| `GET /api/admin/logs/inventory` | Auditný log ručných úprav svietidiel (`import_batch_id IS NULL`) | Rovnaké | `200 { success: true, data: { items, total, limit, offset } }` | `400` |
| `GET /api/admin/logs/imports` | História hromadných importov | Rovnaké | `200 { success: true, data: { items, total, limit, offset, page, totalPages } }` | `400` |
| `GET /api/admin/settings` | Lehota uchovávania, OTP prepínače, stav `mail` a `sms` | — | `200 { success: true, data: { retention, contactChecks, mail, sms } }` | — |
| `PUT /api/admin/settings/retention` | Zmena lehoty uchovávania po uzavretí | `{ days: 30..730 }` | `200 { success: true, data: { days, min, max, limitDays } }` | `400` |
| `PUT /api/admin/settings/contact-checks` | Zapnutie/vypnutie SMS a e-mail OTP overenia | `{ phone: boolean, email: boolean }` | `200 { success: true, data: { phone, email } }` | `400` |
| `PUT /api/admin/settings/preferences` | Uloženie rozloženia prehľadu a predvolených zobrazení pre aktuálneho admina | `{ hidden?, reportsView?, lampsView? }` | `200 { success: true, data: { hidden, reportsView, lampsView } }` | — |
