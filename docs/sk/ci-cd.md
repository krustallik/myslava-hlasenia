[English version](../en/ci-cd.md)

# CI/CD a deploy

## Pipelines a spúšťače

### 1. CI (`.github/workflows/ci.yml`)

Spúšťa sa pri každom `pull_request` do `master` a pri každom `push` do `master`. Súbežné behy pre rovnakú PR vetvu sa rušia, behy na `master` nikdy. Beží na `ubuntu-24.04` s Node `24.24.0`.

Prvých päť jobov beží paralelne:

1. **`quality`** (10 min): Stiahne celú git históriu (`fetch-depth: 0`), nainštaluje závislosti (`npm ci` v koreni, backende aj frontende), spustí `npm run check` (Prettier, ESLint s `--max-warnings 0`, Knip, nepoužívané CSS) a `scripts/quality/find-secrets.sh` (Gitleaks cez celú históriu).
2. **`frontend`** (10 min): Spustí `npm ci`, `npm run typecheck` a `npm test` (Vitest) v `frontend/`.
3. **`backend`** (10 min): Spustí službu PostGIS 16 (`myslava_test`), `npm ci`, `npm run typecheck:tests`, pridá `pg_trgm`, spustí `npm run db:migrate` a `npm test` s `DATABASE_TESTS=true`.
4. **`browser`** (15 min): Spustí PostGIS 16, nainštaluje Chromium cez Playwright a spustí `npm --prefix frontend run test:e2e`. Pri zlyhaní nahrá artefakt `browser-report` (`frontend/playwright-report/` a `frontend/test-results/`, 7 dní).
5. **`release`** (15 min): Spustí `scripts/deploy/smoke-test.sh`. Postaví a spustí celý produkčný Compose stack (`myslava-smoke`) z `.env.production.example`, overí smerovanie domén, canonical/robots/gzip hlavičky, odoslanie hlásenia, súkromný odkaz, TLS SMTP doručenie (`smoke-mail-server.mjs`), nulový prístup `backend` na internet, zálohu `before-update` a obnovu s GDPR výmazom, snímky `lamps-*.csv` a `access-link.sh`.

Ak ktorýkoľvek z týchto piatich jobov zlyhá, PR nemožno zlúčiť (pri ochrane vetvy) a job `deploy` sa nespustí.

6. **`deploy`** (30 min): Beží iba pri `push` do `master`, ak je nastavené `vars.DEPLOY_HOST != ''` a prešlo všetkých päť jobov vyššie. Používa GitHub Environment `production` so skupinou súbežnosti `production` (beží sériovo, neruší sa). Pripojí sa cez SSH s `StrictHostKeyChecking=yes` a odovzdá `$GITHUB_SHA` ako vzdialený príkaz.

### 2. Security (`.github/workflows/security.yml`)

Spúšťa sa každý pondelok o `05:00 UTC` (`0 5 * * 1`), ručne cez `workflow_dispatch` a pri PR, ktoré menia `**/package-lock.json`, `**/Dockerfile*`, `scripts/quality/**` alebo `security.yml`. Neblokuje release.

- **`packages`** (5 min, matica `.`, `backend`, `frontend`): Spustí `npm audit --audit-level=high`.
- **`images`** (20 min): Spustí `scripts/quality/scan-images.sh` (postaví produkčné obrazy `db`, `backend`, `web` a skenuje ich cez Trivy na `HIGH,CRITICAL` s `--ignore-unfixed`).

### 3. Dependabot (`.github/dependabot.yml`)

Beží mesačne so 7-dňovým čakaním a otvára zoskupené PR pre `npm` (`packages`, `build`, `quality`), `docker` (`images`) a `github-actions` (`actions`). Ignoruje major aktualizácie `node`, `postgis/postgis`, `express`, `react`, `react-dom`, `leaflet.markercluster`, `typescript >=6.1.0` a nepárne vývojové verzie `nginx`.

## GitHub secrets a premenné

| Kde | Typ | Názov | Účel |
|---|---|---|---|
| Environment `production` | Secret | `DEPLOY_SSH_KEY` | Súkromný Ed25519 kľúč pre obmedzeného deploy používateľa na serveri |
| Repository Actions | Variable | `DEPLOY_HOST` | Doména alebo IP servera (ak je prázdna, auto-deploy sa preskočí) |
| Repository Actions | Variable | `DEPLOY_USER` | Obmedzený SSH používateľ (vytvorený ako `myslava-deploy`) |
| Repository Actions | Variable | `DEPLOY_KNOWN_HOSTS` | Overený Ed25519 kľúč hostiteľa z `ssh-keyscan` |

## Ako sa kód dostáva na server

1. **Jednorazová príprava servera (`scripts/deploy/prepare-server.sh <pubkey>` ako root):** Naklonuje repozitár do `/srv/myslava/app`, nainštaluje `scripts/deploy/server-deploy.sh` do `/usr/local/sbin/myslava-deploy`, vygeneruje `/srv/myslava/.env` (`0600`) s náhodnými heslami databázy a JWT, vytvorí používateľa `myslava-deploy` s `NOPASSWD` sudo výhradne na `/usr/local/sbin/myslava-deploy` a v `~/.ssh/authorized_keys` pripne `restrict,command="sudo /usr/local/sbin/myslava-deploy \"$SSH_ORIGINAL_COMMAND\""`.
2. **Spustenie deployu (`/usr/local/sbin/myslava-deploy <40-hex-sha>`):**
   - Získa exkluzívny zámok (`/srv/myslava/deploy.lock`, čakanie max 600 s).
   - Stiahne `origin/master` a overí, že `<sha>` je predchodcom `origin/master`.
   - Prepne repozitár do detached HEAD a spustí `scripts/deploy/release.sh /srv/myslava/.env`.
   - Zapíše `<sha>` do `/srv/myslava/released` až po úspechu `release.sh`.
3. **Kroky v `scripts/deploy/release.sh`:**
   1. Postaví produkčné obrazy (`compose build`).
   2. Spustí `db` a počká na stav `healthy`.
   3. Ak už existujú migrácie, vytvorí zálohu `before-update-<utc>-<sha12>.dump`.
   4. Spustí `database/production/after-image-update.sql` (kontrola collation + `ALTER EXTENSION postgis/pg_trgm UPDATE`).
   5. Spustí `migrations` (`myslava_migrator`).
   6. Znova uplatní `database/production/grant-application-roles.sql` ako `postgres`.
   7. Spustí `backend` a `web` (`--wait --remove-orphans`).
   8. Spustí `backup` a ak je v `.env` neprázdne `SMTP_HOST` alebo `SMS_API_KEY`, spustí aj `mailer`.
   9. Vymaže staré obrazy so štítkom `org.myslava.application`.

Poznámka: `server-deploy.sh` sa kopíruje do `/usr/local/sbin/myslava-deploy` počas `prepare-server.sh` a sám sa neaktualizuje. Po jeho zmene spustite `prepare-server.sh` znova (existujúce `.env` aj dáta ostanú zachované).

## Ručný deploy a rollback

### Ručný deploy

Na serveri ako root:

```sh
# Nasadenie najnovšieho origin/master
git -C /srv/myslava/app fetch origin master
myslava-deploy "$(git -C /srv/myslava/app rev-parse origin/master)"

# Uplatnenie zmien v /srv/myslava/.env bez zmeny commitu
cd /srv/myslava/app && scripts/deploy/release.sh /srv/myslava/.env
```

Ďalšie prevádzkové skripty na serveri:

- `scripts/deploy/access-link.sh on | show | off` — zapína/vypína predspúšťací zámok `/vstup/<ACCESS_KEY>`.
- `scripts/deploy/mail.sh on | test <adresa> | off` — interaktívne nastaví SMTP a pred uložením odošle skúšobný e-mail.

### Automatický rollback pri zlyhaní

- Ak `release.sh` zlyhá po uplatnení nových migrácií, jeho `EXIT` trap zastaví `backend` a automaticky obnoví zálohu `before-update`.
- `server-deploy.sh` potom vráti predchádzajúci commit uložený v `/srv/myslava/released` a znova spustí `release.sh`.

### Ručný rollback

- **Iba kód** (ak je databázová schéma spätne kompatibilná):
  ```sh
  myslava-deploy <predchadzajuci-40-znakovy-commit-sha>
  ```
- **Databáza (a voliteľne aj kód):**
  ```sh
  cd /srv/myslava/app
  scripts/deploy/restore.sh                              # výpis dostupných záloh
  scripts/deploy/restore.sh <subor-zalohy>               # obnova iba databázy
  scripts/deploy/restore.sh <subor-zalohy> --with-version # obnova databázy aj pôvodného commitu
  ```
  `restore.sh` najprv spraví zálohu `before-restore`, zastaví `backend`, obnoví dump do dočasnej databázy, znova vykoná výmazy osobných údajov podľa GDPR spravené po zálohe (`forget_again`), atomicky vymení databázu a spustí `release.sh`.
