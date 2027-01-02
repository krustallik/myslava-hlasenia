[English version](../en/architecture.md)

# Architektúra

## Časti systému

V produkcii (`docker-compose.production.yml`) beží aplikácia na jednom Linux serveri za externým reverse proxy:

```
Prehliadač (HTTPS)
  -> Externý reverse proxy (TLS, X-Forwarded-For, externá sieť: proxy)
       -> web (Nginx 1.30, port 8080, pevná IP WEB_IP v sieti internal)
            ├── PUBLIC_HOST  -> statická SPA (/usr/share/nginx/public)
            ├── ADMIN_HOST   -> statická SPA (/usr/share/nginx/admin)
            └── /api/*       -> backend (Express 4, port 5000, IBA sieť internal)
                                   ├── db (PostGIS 16, IBA sieť internal)
                                   └── [outbox + LISTEN/NOTIFY] -> mailer (internal + outside)
                                                                      ├── SMTP server
                                                                      └── seven.io SMS API
       backup (PostGIS 16, IBA sieť internal) -> zväzok /backups
```

### Hranice medzi kontajnermi

- `web`: Beží bez root práv (`101:101`) s `cap_drop: [ALL]` a limitom pamäte `256m`. Podľa hlavičky `Host` servuje dve oddelené SPA. Požiadavky `/api/*` posiela na `backend:5000` s limitom tela `17m` a hlavičkami `Host`, `X-Forwarded-For` a `X-Forwarded-Proto: https`. Access logy neukladajú IP adresu ani query parametre (formát `no_address`). Neznáme cesty vracajú HTTP `404`.
- `backend`: Beží ako používateľ `node` s `cap_drop: [ALL]` a limitom `768m`. Je pripojený iba do siete `internal: true`, takže nemá prístup na internet a nepozná žiadne SMTP ani SMS heslá. Pri štarte overí pripojenie k databáze a kontrolné súčty migrácií (`backend/src/db/migrate.ts`), potom spustí HTTP server a dva interné procesy na pozadí (mazanie starých osobných údajov a front importu svietidiel).
- `mailer`: Používa rovnaký obraz ako `backend` (`node dist/scripts/mailer.js`, profil `mail`, limit `256m`). Ako jediný kontajner je v sieťach `internal` aj `outside`, neotvára žiadny port a neprijíma prichádzajúce spojenia. Odosiela e-maily k hláseniam, okamžité e-mailové a SMS OTP kódy, kontroluje zdravie SMTP/SMS a čistí expirované overenia.
- `db`: PostGIS 16 iba v sieti `internal`. V produkcii sú práva rozdelené medzi štyri roly: `postgres` (DBA/zálohy), `myslava_migrator` (vlastník schémy), `myslava_runtime` (HTTP backend a mailer) a `myslava_bootstrap` (vytvorenie prvého administrátora).
- `backup`: Spúšťa `database/production/backup.sh watch` iba v sieti `internal` a ukladá denné zálohy aj snímky svietidiel `lamps-*.csv` do `BACKUP_DIR`.
- Jednorazové kontajnery profilu `tools`: `migrations` (`myslava_migrator`) a `first-admin` (`myslava_bootstrap`).

### Oddelenie frontendov

Verejná časť (`frontend/apps/public/`) a administrácia (`frontend/apps/admin/`) sa kompilujú do samostatných balíkov. Vite plugin (`frontend/scripts/assertFrontendModuleGraph.ts`) zhodí build, ak jedna aplikácia importuje súbory druhej. Počas buildu `frontend/Dockerfile.production` vytiahne zo skompilovaného verejného kódu domény mapových dlaždíc s `{z}` a zapíše ich do Nginx `Content-Security-Policy` (`img-src`).

## Priebeh typickej požiadavky: odoslanie hlásenia

1. Prehliadač načíta `GET /api/site` (hranicu Myslavy, lehotu uchovávania údajov, prepínače OTP `contactChecks`) a `GET /api/lamps` v `frontend/apps/public/src/pages/ReportPage/ReportPage.tsx`.
2. V `ReportForm.tsx` obyvateľ vyplní formulár (`reportRules.ts` kontroluje tvar telefónu a e-mailu vždy bez ohľadu na OTP; `draft.ts` ukladá textové polia a UUID `attemptId` do `sessionStorage`). Ak je zapnuté `contactChecks.phone` alebo `contactChecks.email`, `ContactVerificationBox.tsx` zavolá `POST /api/contact-verification/request` a `POST /api/contact-verification/verify`.
3. Pri odoslaní `frontend/apps/public/src/api/reports.ts` pošle `multipart/form-data` na `POST /api/reports`.
4. Nginx overí voliteľnú cookie prístupu (`frontend/nginx/access.inc.template`) a presmeruje `/api/reports` na `backend:5000`.
5. `backend/src/app.ts` nastaví `Cache-Control: no-store` a `createHostBoundary` (`backend/src/middleware/productionRequestBoundary.ts`) overí, že v produkcii hlavička `Host` patrí `PUBLIC_ORIGIN`.
6. `backend/src/routes/publicReports.routes.ts` uplatní `createReportRateLimit` (`20` požiadaviek / `10 min` na IP) a `createReportUpload` (`backend/src/middleware/reportUpload.ts` drží fotky iba v pamäti: max 5 súborov, 10 MiB na súbor, 16 MiB spolu).
7. `readReportInput` (`backend/src/domain/reportInput.ts`) normalizuje text (NFC, odstráni riadiace a bidi znaky), prevedie telefón do E.164, overí e-mail, `consentVersion` a ID lampy alebo súradnice.
8. `submitReport` (`backend/src/services/reports/submitReport.ts`) vypočíta deterministický token súkromného odkazu (`HMAC-SHA256(JWT_SECRET, "report-link:" + attemptId)` v `services/reports/privateLink.ts`), skontroluje duplicitný `submission_attempt_id` (pri opakovaní vráti `200` s `duplicate: true`) a mimo DB transakcie prekóduje fotky cez `preparePhoto` (`services/reports/photos.ts` so Sharp: odstráni EXIF/metadáta, povolí len JPEG/PNG/WebP, vytvorí plnú verziu <= 1600 px a náhľad <= 480 px).
9. V jednej PostgreSQL transakcii (`db/transaction.ts`) `submitReport`:
   - Spotrebuje požadované OTP tokeny cez `ContactVerificationService.consumeVerification` (`services/verification/contactVerification.service.ts`).
   - Overí, že miesto neporiadku leží vnútri `backend/src/data/myslava.geojson` (`domain/area.ts`), alebo zamkne cieľovú lampu (`FOR KEY SHARE`).
   - Zapíše záznamy do `reports`, `report_photos`, `report_events` (`action='submitted'`) a prípadne do `report_emails` (`services/emails/queueEmail.ts`, limit 200/deň celkovo a 10/deň na adresu).
10. API vráti `201` s `{ number, token, duplicate: false }`. Prehliadač prejde na `/moje#<token>` (časť za `#` sa na server neposiela; `MyReportPage.tsx` posiela token v hlavičke `X-Report-Token`).

## Databázová schéma

Migrácie sú v `backend/src/db/migrations/` (`0001_initial.sql` až `0003_contact_verification.sql`) a ich SHA-256 kontrolné súčty sa ukladajú v `schema_migrations`. Nainštalované rozšírenia: `postgis` a `pg_trgm`.

| Tabuľka | Účel | Kľúčové väzby a obmedzenia |
|---|---|---|
| `light_points` | Evidencia svietidiel (`id`, `inventory_number`, `geom`) | Unikátne `inventory_number` (`COLLATE "C"`), trigram GIN index, PostGIS GIST index, `CHECK` vynucuje `canonical_inventory_number()` |
| `reports` | Hlásenia lámp a neporiadku (`kind`, `category`, `status`, `geom`, kontakty, súhlas, `version`) | `light_point_id` FK -> `light_points.id` (`ON DELETE SET NULL`); unikátne `public_id`, `submission_attempt_id`, `tracking_token_hash`; `CHECK` vynucuje `closed_at` pri `resolved`/`rejected` a prázdne kontakty po vymazaní |
| `report_photos` | Prekódovaný JPEG `image` (<= 8 MiB) a `thumbnail` (<= 1 MiB) + `is_public` | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`); unikátne `(report_id, position)` (`1..10`) |
| `report_events` | Nemenná história zmien stavu hlásenia | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`), `actor_admin_id` FK -> `admins.id` (`ON DELETE SET NULL`); runtime rola má iba `SELECT, INSERT` |
| `report_emails` | Front odchádzajúcich e-mailov (`received`, `resolved`, `rejected`, pokusy, backoff, SMTP kód) | `report_id` FK -> `reports.id` (`ON DELETE CASCADE`); neobsahuje osobné údaje |
| `admins` | Účty administrátorov (`username`, bcrypt `password_hash`, `full_name`, `is_active`) | Účet s najnižším `id` (`min(id)`) je hlavný administrátor |
| `admin_refresh_sessions` | Rotujúce refresh relácie (`id` UUID = JWT `jti`, SHA-256 `token_hash`) | `admin_id` FK -> `admins.id` (`ON DELETE CASCADE`) |
| `admin_preferences` | Vlastné rozloženie prehľadu a predvolené zobrazenie pre každého admina (`JSONB`) | `admin_id` PK/FK -> `admins.id` (`ON DELETE CASCADE`) |
| `admin_activity_logs` | Auditný log krokov administrátorov (`action`, `entity_type`, `entity_id`, `details`, snímka mena) | `admin_id` FK -> `admins.id` (`ON DELETE SET NULL`) |
| `app_settings` | Nastavenia pre celý úrad (`personal_data_retention_days`, `contact_checks`, `mailer`, `sms`) | Primárny kľúč `key` (`TEXT`), `value` (`JSONB`) |
| `site_visits` | Denné anonymné počty návštev (`day` v zóne `Europe/Bratislava`, `visits`) | Primárny kľúč `day` (`DATE`) |
| `import_batches` | Stav hromadného importu svietidiel, počítadlá, lease a potvrdzovací kľúč | `uploaded_by_admin_id` FK -> `admins.id` (`ON DELETE SET NULL`); čiastočný unikátny index povoľuje najviac jeden `processing` batch |
| `import_batch_rows` | Pripravené riadky a výsledky pre každý import | `batch_id` FK -> `import_batches.id` (`ON DELETE CASCADE`); unikátne `(batch_id, source_row_number)`; `payload` sa po spracovaní vynuluje |
| `inventory_audit_events` | História vytvorenia, úprav a mazania svietidiel | `actor_admin_id` -> `admins.id`, `import_batch_id` -> `import_batches.id` (`ON DELETE SET NULL`) |
| `contact_verification_challenges` | Aktívne OTP výzvy (`channel`, HMAC hashe kontaktu/OTP/tokenu, počty pokusov a odoslaní) | `intent_id` UUID PK; ukladá iba 32-bajtové HMAC hashe, nikdy nie surový kontakt alebo kód |
| `contact_verification_rate_limits` | Hodinové počítadlá limitov OTP požiadaviek | PK `(scope, key_digest)` s 32-bajtovými HMAC hashmi |
| `contact_verification_deliveries` | Krátkodobý outbox pre OTP medzi `backend` a `mailer` | `recipient` a `code` sa nastavia na `NULL` ihneď po doručení; riadok vzápätí zmaže `backend` |

## Neočakávané rozhodnutia a ich dôvody

- **Backend bez prístupu na internet a Postgres most pre OTP:** `backend` nemá prístup von. Aby vedel synchrónne odoslať OTP (`POST /api/contact-verification/request`), `backend/src/services/verification/verificationDelivery.ts` vloží riadok do `contact_verification_deliveries`, zavolá `NOTIFY verification_delivery`, každých `150 ms` čaká na výsledok (timeout 15 s) a vo `finally` riadok zmaže. `mailer` počúva `LISTEN verification_delivery` a kód odošle v milisekundách cez SMTP alebo seven.io.
- **Access JWT naviazaný na heslo:** Access token (`1 h`) nesie `pwd = sha256(passwordHash).slice(0, 16)`. Zmena hesla okamžite zneplatní existujúce access tokeny bez zoznamu odvolaných tokenov; refresh token (`30 d`) rotuje pri každom použití. Admin frontend serializuje obnovu medzi kartami cez `navigator.locks`.
- **POST pre vyhľadávanie, mapu a export hlásení v administrácii:** Filtre sa posielajú v tele `POST` namiesto query parametrov `GET`, aby sa mená, telefóny a e-maily obyvateľov nedostali do logov proxy a servera.
- **Ochrana prihlásenia proti časovým útokom:** `backend/src/services/auth.service.ts` spúšťa `bcrypt.compare` proti fiktívnemu hashu aj vtedy, keď meno neexistuje.
- **Optimistické zamykanie:** `PATCH /api/admin/reports/:id` vyžaduje `version` (`409 REPORT_CHANGED`), `PUT /api/admin/street-lights/:id` kontroluje `updated_at` (`409 LAMP_CHANGED`).
- **Oprávnenia v databáze na úrovni stĺpcov:** `database/production/grant-application-roles.sql` sa spúšťa pri každom release, najprv odoberie všetky práva, zakáže členstvo rolí (bráni eskalácii cez `SET ROLE`) a pridelí presné práva (napr. `myslava_runtime` môže na `report_photos` meniť len stĺpec `is_public`).
- **Obnova zálohy v súlade s GDPR:** `database/production/backup.sh` (`forget_again`) po obnove dumpu znova uplatní všetky výmazy osobných údajov, ktoré nastali po vytvorení zálohy.
- **Súkromné odkazy v e-mailoch:** Odkaz sa znova vypočíta z `attemptId` a `JWT_SECRET` a pred odoslaním sa overí voči `tracking_token_hash`. Výmena `JWT_SECRET` nezneplatní už odoslané odkazy, ale zabráni generovaniu nových zo starých neodoslaných e-mailov.
