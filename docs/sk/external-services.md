[English version](../en/external-services.md)

# Externé služby

HTTP kontajner `backend` nemá odchádzajúci prístup na internet. Všetky serverové volania externých služieb idú výhradne z kontajnera `mailer`; mapové dlaždice sťahuje priamo prehliadač návštevníka.

| Služba | Kto volá | Závislosť od poskytovateľa | Konfigurácia | Povinná? |
|---|---|---|---|---|
| Mapové dlaždice | Prehliadač návštevníka | Nezávislá od poskytovateľa (ľubovoľná URL `{z}/{x}/{y}`; predvolene OpenStreetMap) | `MAP_TILE_URL`, `MAP_TILE_URL_DARK`, `MAP_ATTRIBUTION`, `MAP_MAX_ZOOM` (pri builde) | Nie (predvolene OpenStreetMap) |
| Odchádzajúci e-mail (SMTP) | Iba kontajner `mailer` | Nezávislá od poskytovateľa (ľubovoľný štandardný SMTP server) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `SMTP_CA_FILE` | Nie (potrebná pre e-maily obyvateľom a e-mailové OTP) |
| SMS OTP brána | Iba kontajner `mailer` | Používa HTTP API kontrakt seven.io (`backend/src/services/verification/verificationDelivery.ts`) | `SMS_API_KEY`, `SMS_FROM`, `SMS_API_URL` | Nie (potrebná iba pri zapnutom SMS OTP v administrácii) |

## Mapové dlaždice

- Sťahuje ich priamo prehliadač; backend dlaždice nikdy nevyžiadava.
- Predvolene sa používa OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, max zoom `19`).
- Mestská časť si môže zvoliť ľubovoľného komerčného alebo vlastného `{z}/{x}/{y}` poskytovateľa (napr. CARTO) cez `MAP_TILE_URL*` pred buildom frontend obrazu. `frontend/Dockerfile.production` automaticky doplní domény dlaždíc do Nginx `Content-Security-Policy` (`img-src`).
- Nepoužíva sa žiadna externá geokódovacia služba.

## Odchádzajúci e-mail (SMTP)

- Používa štandardné SMTP cez `nodemailer` (`backend/src/services/emails/mailer.ts`), takže mestská časť môže pripojiť vlastný poštový server alebo ľubovoľného SMTP poskytovateľa bez zmeny kódu.
- V produkcii je vynútené TLS (`secure: true` na porte `465`, `requireTLS: true` na iných portoch), v `nodemailer` je zakázaný prístup k súborom a URL a odosielajú sa hlavičky proti automatickým odpovediam (`Auto-Submitted: auto-generated`, `X-Auto-Response-Suppress: All`).
- Nastavuje sa interaktívne cez `scripts/deploy/mail.sh on` alebo zapísaním `SMTP_*` a `MAIL_FROM` do `/srv/myslava/.env`.

## SMS OTP brána

- Implementovaná pre európsku HTTP bránu seven.io (`backend/src/services/verification/verificationDelivery.ts`):
  - Odoslanie: `POST ${SMS_API_URL:-https://gateway.seven.io/api/sms}` s hlavičkou `X-Api-Key: <SMS_API_KEY>` a JSON telom `{ to, text, from }`, očakáva `{ success: "100" }`.
  - Kontrola zdravia a kreditu: bezplatný `GET /balance` (odvodený nahradením `/sms` za `/balance`) s `Accept: application/json`, očakáva `{ amount, currency }`.
- Text SMS je čisto ASCII/GSM-7 bez diakritiky, aby sa každý kód zmestil do jedného 160-znakového SMS segmentu.
- Pri prechode na iného SMS poskytovateľa stačí upraviť iba funkcie `sendSevenSms` a `checkSevenSmsHealth` v `backend/src/services/verification/verificationDelivery.ts`.
