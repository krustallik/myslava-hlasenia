[English version](README.md)

# Hlásenia Myslava

Webová aplikácia pre obyvateľov mestskej časti Košice-Myslava na nahlasovanie porúch verejného osvetlenia a neporiadku na mape. Obyvatelia posielajú hlásenia bez účtu a sledujú ich cez súkromný odkaz alebo e-mail. Zamestnanci miestneho úradu vybavujú hlásenia, spravujú zoznam svietidiel a nastavujú ochranu údajov aj overovanie kontaktov v samostatnej administrácii.

## Požiadavky

- Docker a Docker Compose (na spustenie celého projektu lokálne a na databázové testy)
- Node.js `24.24.0` (presná verzia z Dockerfile a CI) a npm (na kontrolu kódu, testy alebo spustenie mimo Dockera)
- PostgreSQL `16` s rozšíreniami PostGIS `3.6` (alebo `3.7`) a `pg_trgm`, ak spúšťate backend priamo bez Dockera

## Lokálne spustenie

### Cez Docker Compose

1. Naklonujte repozitár a prejdite do priečinka:
   ```sh
   git clone https://github.com/krustallik/myslava-hlasenia.git
   cd myslava-hlasenia
   ```
2. Spustite PostgreSQL, databázové migrácie, backend a oba frontendy:
   ```sh
   docker compose up -d --build
   ```
3. Voliteľne naplňte prázdnu databázu ukážkovými lampami, hláseniami a účtom `admin` (vygenerované heslo sa vypíše raz do terminálu):
   ```sh
   docker compose run --rm seed
   ```
4. Otvorte aplikácie v prehliadači:
   - Verejná stránka: `http://localhost:5273`
   - Administrácia: `http://localhost:5274`
   - Backend API: `http://localhost:5200/api/health`
   - PostgreSQL: `127.0.0.1:5532` (databáza `myslava_dev`, používateľ `postgres`, heslo `postgres`)

Zastavenie a odstránenie kontajnerov:

```sh
docker compose down
```

### Bez Dockera (v Dockeri beží len databáza)

1. Spustite iba PostgreSQL:
   ```sh
   docker compose up -d db
   ```
2. Nainštalujte závislosti v koreňovom priečinku, backende a frontende:
   ```sh
   npm ci
   npm ci --prefix backend
   npm ci --prefix frontend
   ```
3. Spustite databázové migrácie:
   ```sh
   DB_HOST=127.0.0.1 DB_PORT=5532 DB_NAME=myslava_dev DB_USER=postgres DB_PASSWORD=postgres npm --prefix backend run db:migrate
   ```
4. Spustite backend a oba frontendy v samostatných termináloch:
   ```sh
   PORT=5200 DB_HOST=127.0.0.1 DB_PORT=5532 DB_NAME=myslava_dev DB_USER=postgres DB_PASSWORD=postgres npm --prefix backend run dev
   npm --prefix frontend run dev
   npm --prefix frontend run dev:admin
   ```
5. Otvorte `http://localhost:5173` (verejná stránka) a `http://localhost:5174` (administrácia). Oba Vite dev servery štandardne presmerujú `/api` na `http://127.0.0.1:5200`.

## Premenné prostredia

Pre lokálne úpravy portov alebo mapy použite `.env.example`, pre produkciu `.env.production.example`. Pri tajných premenných označených `(alebo _FILE)` môžete namiesto priamej hodnoty zadať `<NAZOV>_FILE` s cestou k súboru, ale nie oboje naraz.

### Lokálny vývoj (`docker-compose.yml` a `.env.example`)

| Premenná | Účel | Povinná | Príklad |
|---|---|---|---|
| `FRONTEND_PORT` | Localhost port verejného Vite servera | Nie | `5273` |
| `ADMIN_FRONTEND_PORT` | Localhost port administračného Vite servera | Nie | `5274` |
| `BACKEND_PORT` | Localhost port Express API | Nie | `5200` |
| `DB_PORT` | Localhost port pre PostgreSQL | Nie | `5532` |
| `VITE_DEV_PROXY_TARGET` | Cieľ backendu pre Vite proxy na `/api` | Nie | `http://127.0.0.1:5200` |
| `CHOKIDAR_USEPOLLING` | Zapne 1 s polling súborov v Dockeri na Windows/macOS | Nie | `true` |
| `MAP_TILE_URL` | Šablóna URL dlaždíc svetlej mapy (`{z}/{x}/{y}`); predvolene OpenStreetMap | Nie | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |
| `MAP_TILE_URL_DARK` | Voliteľná šablóna URL dlaždíc tmavej mapy | Nie | `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png` |
| `MAP_ATTRIBUTION` | HTML text autorstva zobrazený na mape | Nie | `&copy; OpenStreetMap contributors` |
| `MAP_MAX_ZOOM` | Maximálne priblíženie mapy (predvolene `19`) | Nie | `18` |

### Runtime backendu a produkcia (`docker-compose.production.yml` a `.env.production.example`)

| Premenná | Účel | Povinná | Príklad |
|---|---|---|---|
| `NODE_ENV` | Režim behu; `production` zapína prísne kontroly, kontrolu `Host`, CSRF ochranu a `__Host-` cookies | V produkcii | `production` |
| `PORT` | HTTP port Express servera (predvolene `5000`) | Nie | `5000` |
| `COMPOSE_PROJECT_NAME` | Prefix Compose stacku a obrazov (predvolene `myslava`) | Nie | `myslava` |
| `PUBLIC_HOST` | Doména verejnej stránky (vytvára `PUBLIC_ORIGIN=https://<PUBLIC_HOST>`) | V produkcii | `hlasenia.example.sk` |
| `ADMIN_HOST` | Doména administrácie (musí sa líšiť od `PUBLIC_HOST`) | V produkcii | `hlasenia-admin.example.sk` |
| `PROXY_NETWORK` | Externá Docker sieť zdieľaná s reverse proxy na serveri | V produkcii | `proxy` |
| `INTERNAL_SUBNET` | CIDR podsiete internej Docker siete bez prístupu na internet | Nie | `172.30.1.0/24` |
| `WEB_IP` | Pevná IPv4 adresa kontajnera `web` v sieti `internal`; zodpovedá `TRUST_PROXY_CIDRS` | Nie | `172.30.1.250` |
| `TRUST_PROXY_CIDRS` | Dôveryhodné CIDR reverse proxy (v produkcii presne jedna IPv4 `/32`) | V produkcii | `172.30.1.250/32` |
| `DB_HOST` | Adresa PostgreSQL servera (predvolene `localhost`) | V produkcii | `db` |
| `DB_NAME` | Názov databázy (predvolene `myslava`) | V produkcii | `myslava` |
| `DB_USER` | Databázová rola pre runtime (v produkcii musí byť `myslava_runtime`) | V produkcii | `myslava_runtime` |
| `DB_PASSWORD` (alebo `_FILE`) | Heslo runtime roly (v Compose `DB_RUNTIME_PASSWORD`) | V produkcii | `<32-byte-base64url>` |
| `DB_ADMIN_PASSWORD` | Heslo superpoužívateľa `postgres` pre kontajnery `db` a `backup` | V produkcii | `<32-byte-base64url>` |
| `DB_MIGRATOR_PASSWORD` | Heslo roly `myslava_migrator` pre kontajner `migrations` | V produkcii | `<32-byte-base64url>` |
| `DB_BOOTSTRAP_PASSWORD` | Heslo roly `myslava_bootstrap` pre kontajner `first-admin` | V produkcii | `<32-byte-base64url>` |
| `JWT_SECRET` (alebo `_FILE`) | Base64url tajomstvo bez `=` (>= 32 bajtov) na JWT, súkromné odkazy a OTP hashe | V produkcii | `<32-byte-base64url>` |
| `ACCESS_KEY` | Voliteľný kľúč na uzamknutie webu pred spustením cez `/vstup/<ACCESS_KEY>` | Nie | `<nahodny-kluc>` |
| `SMTP_HOST` | SMTP server na e-maily obyvateľom a e-mailové OTP (číta iba `mailer`) | Nie | `smtp.example.sk` |
| `SMTP_PORT` | SMTP port (predvolene `465`; v produkcii povinné TLS) | Nie | `465` |
| `SMTP_USER` | Prihlasovacie meno k SMTP (musí byť v páre s `SMTP_PASSWORD`) | Nie | `hlasenia@example.sk` |
| `SMTP_PASSWORD` (alebo `_FILE`) | Heslo k SMTP | Ak je `SMTP_USER` | `<smtp-heslo>` |
| `MAIL_FROM` | Adresa odosielateľa (predvolene `SMTP_USER`) | Ak je `SMTP_HOST` | `hlasenia@example.sk` |
| `SMTP_CA_FILE` | Cesta k vlastnému CA PEM súboru pripojenému do `mailer` | Nie | `/srv/myslava/mail-ca.pem` |
| `SMS_API_KEY` (alebo `_FILE`) | API kľúč EÚ brány seven.io na SMS OTP (číta iba `mailer`) | Nie | `<seven-io-api-kluc>` |
| `SMS_FROM` | Textový odosielateľ SMS (predvolene `Myslava`) | Nie | `Myslava` |
| `SMS_API_URL` | Prepísanie URL SMS brány (predvolene `https://gateway.seven.io/api/sms`) | Nie | `https://gateway.seven.io/api/sms` |
| `BACKUP_DIR` | Priečinok na hostiteľovi pripojený ako `/backups` v kontajneri `backup` | Nie | `/srv/myslava/backups` |
| `BACKUP_DAYS` | Počet dní uchovávania `.dump` záloh (`lamps-*.csv` sa nikdy nemažú) | Nie | `30` |

V produkcii sa HTTP backend nespustí, ak je v jeho prostredí prítomná akákoľvek premenná `MIGRATION_DB_*`, `BOOTSTRAP_DB_*` alebo `DB_ADMIN_*`. Jednorazové kontajnery `migrations` a `first-admin` používajú vlastné premenné `MIGRATION_DB_*` a `BOOTSTRAP_DB_*`.

## Testy, linter a build

Spúšťajte z koreňového priečinka repozitára:

```sh
# Kontrola formátovania, ESLint (--max-warnings 0), Knip a nepoužívané CSS
npm run check

# Automatické formátovanie cez Prettier
npm run format

# Typecheck, unit testy a build backendu
npm --prefix backend run typecheck:tests
npm --prefix backend test
npm --prefix backend run build

# Typecheck, unit testy a produkčný build frontendu
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
```

PostgreSQL integračné testy v `backend/tests/integration/*.postgres.test.ts` sa preskočia, kým nie je nastavené `DATABASE_TESTS=true`, `DB_HOST=127.0.0.1` a `DB_NAME` končiace na `_test`.

End-to-end testy v prehliadači vyžadujú PostgreSQL s `pg_trgm` a Chromium (`npx --prefix frontend playwright install chromium`):

```sh
npm --prefix frontend run test:e2e
```

## Hlavné priečinky

- `backend/` — Express API, doménová validácia, PostgreSQL migrácie, OTP/e-mail/SMS worker a unit/integračné testy
- `frontend/apps/public/` — verejná React SPA pre obyvateľov (mapa, formulár hlásenia, OTP overenie, sledovanie hlásenia, ochrana údajov)
- `frontend/apps/admin/` — samostatná React SPA pre úrad (prehľad, hlásenia, svietidlá, import/export, štatistiky, logy, účty, nastavenia)
- `frontend/shared/` — zdieľané mapové komponenty pre Leaflet, práca s územím, názvy kategórií a základné CSS premenné
- `frontend/nginx/` — produkčné Nginx šablóny, bezpečnostné hlavičky, CSP a voliteľné zamknutie webu
- `database/` — vývojový init SQL a produkčný PostGIS Dockerfile, skripty na roly, minimálne oprávnenia a zálohovanie
- `scripts/deploy/` — príprava servera, release, rollback, obnova databázy, prístupový odkaz, nastavenie pošty a produkčný smoke test
- `scripts/quality/` — kontrola nepoužívaného CSS, skenovanie tajomstiev (Gitleaks) a Docker obrazov (Trivy)
- `docs/` — technická dokumentácia (`docs/en/`, `docs/sk/`) a ukážky obrazoviek

## Dokumentácia

- [Architektúra](docs/sk/architecture.md) — časti systému, tok požiadavky, databázová schéma a kľúčové rozhodnutia
- [API dokumentácia](docs/sk/api.md) — autentifikácia, formát chýb, limity a všetky endpointy
- [CI/CD a deploy](docs/sk/ci-cd.md) — GitHub Actions pipelines, potrebné secrets, nasadenie na server a rollback
- [Procesy na pozadí a import dát](docs/sk/background-jobs.md) — mailer/SMS worker, mazanie údajov, import/export svietidiel a zálohy
- [Externé služby](docs/sk/external-services.md) — mapové dlaždice, SMTP a SMS brána (nezávislosť od poskytovateľa)
