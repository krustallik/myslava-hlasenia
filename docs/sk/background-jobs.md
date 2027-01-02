[English version](../en/background-jobs.md)

# Procesy na pozadí a import dát

## Procesy na pozadí

### 1. Automatické mazanie osobných údajov (`backend`)

Beží priamo v procese `backend` (`backend/src/index.ts`, `backend/src/services/reports/personalData.ts`) pri štarte a každých `15 minút`.

- Spracuje najviac `500` hlásení za cyklus pomocou `FOR UPDATE SKIP LOCKED`.
- Vyberá hlásenia s `personal_data_removed_at IS NULL`, kde je `closed_at` staršie než `personal_data_retention_days` (nastaviteľné `30..730` dní, predvolene `730`) alebo `submitted_at` staršie než `730` dní.
- Zmaže kontakty (`contact_name`, `contact_phone`, `contact_email`) a `internal_note` a nastaví `personal_data_removed_by = 'retention'`. Na rozdiel od výmazu obyvateľom alebo administrátorom ponecháva zverejnený opis (`description_public = true`) a verejné fotografie (`is_public = true`).

### 2. Front hromadného importu svietidiel (`backend`)

Beží v procese `backend` (`backend/src/services/streetLightsImport/importQueueWorker.ts`) pod PostgreSQL advisory zámkom `812771039`, aby importy spracovávala vždy iba jedna inštancia.

- Kontroluje front každú `1 s` (`2 s` po chybe), maže expirované `preview` dávky (> 15 min) a uvoľňuje zaseknuté `processing` zámky (`lease_until < NOW()`, lease 30 s).
- Zapisuje riadky v atomických 100-riadkových CTE dávkach (`applyRowsSql.ts`). Ak dávka narazí na chybu obmedzenia, prepne sa na spracovanie po jednom riadku, aby platné riadky prešli.
- **Podporované formáty importu:** CSV, TSV, TXT (oddeľovače `;`, `,`, `\t`, `|` plus hlavička `sep=`), JSON (pole, `{ items }`, `{ data }` alebo jeden objekt) a GeoJSON (`FeatureCollection` bodov `Point`). Dekóduje UTF-16LE/BE, striktné UTF-8 alebo Windows-1250. Súbory `.xls`/`.xlsx` odmietne.
- **Limity a pravidlá:** Max `16 MiB`, `50 000` riadkov, `500` stĺpcov, `10 000` znakov na bunku, hĺbka vnorenia JSON `50`, počet JSON kontajnerov `500 000`. Odbalí Excel zápis `="00123"`, odmietne vzorce (`= + - @`) a vedecký zápis, preskočí lampy vzdialené viac ako `100 m` od `myslava.geojson` a existujúce lampy nikdy nemaže. Ak sa stĺpce nepodarí rozpoznať, `POST /api/admin/street-lights/import/preview` vráti `422 IMPORT_COLUMNS_UNKNOWN` s ukážkou 3 riadkov na ručné priradenie.

### 3. Mailer a doručovanie OTP kódov (`mailer`)

Beží v samostatnom kontajneri (`backend/src/scripts/mailer.ts`), ktorý sa spúšťa, ak je neprázdne `SMTP_HOST` alebo `SMS_API_KEY`. Detaily externých služieb sú v [Externé služby](external-services.md).

- **Okamžité OTP doručenie (`verificationWorker.ts`):** Počúva PostgreSQL kanál `LISTEN verification_delivery` (so záložným 5 s pollingom), preberá riadky v `contact_verification_deliveries`, odošle e-mailové alebo SMS OTP kódy a ihneď vynuluje `recipient` aj `code`.
- **E-maily k hláseniam (`services/emails/mailer.ts`):** Každých `5 s` číta `report_emails` pre správy `received`, `resolved` a `rejected`. Pri chybe jednotlivého e-mailu opakuje s exponenciálnym čakaním (`2^attempts` min po max `360 min`, max `12` pokusov; trvalé 5xx zlyhajú ihneď; správy staršie než 7 dní sa označia `LATE`). Pri výpadku celej schránky (napr. `EAUTH`) predlžuje pauzu až na `15 min`. Šablóny (`emailText.ts`) nikdy neopakujú text napísaný obyvateľom.
- **Kontroly zdravia (`app_settings`):** Zapisuje stav `mailer` každých `60 s` (overený cez SMTP `transport.verify()`). Stav SMS brány kontroluje pri štarte, každých `5 min` a po každej SMS, pričom stav `sms` zapisuje každých `60 s`. Administrácia berie záznam starší než `3 min` ako `silent` a starší než `7 dní` ako `off`.
- **Čistenie:** Každých `5 min` maže OTP výzvy vypršané > `1 h`, počítadlá staršie než `2 dni` a doručovacie riadky staršie než `10 min`.

### 4. Zálohovanie databázy a zoznamu svietidiel (`backup`)

Spúšťa `database/production/backup.sh watch`:

- Každých `5 s`: Kontroluje `count(*)` a `sum(xmin::text::bigint)` tabuľky `light_points`. Po dvoch zhodných čítaniach, ktoré sa líšia od poslednej snímky, exportuje `lamps-<utc>.csv` (tieto súbory sa nikdy automaticky nemažú).
- Každých `10 min`: Ak neexistuje `daily-*.dump` novší než `1430 min`, spustí `pg_dump --format=custom`, overí ho cez `pg_restore --list`, atomicky ho presunie a zmaže `.dump` súbory staršie než `BACKUP_DAYS` (predvolene `30`). Healthcheck kontajnera overuje prítomnosť dennej zálohy za posledných `26 h`.
