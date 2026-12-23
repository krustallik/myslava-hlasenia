# Security and personal data

## Accounts

- Passwords have at least 12 characters and are stored as bcrypt hashes.
- The session is in two cookies that scripts cannot read: one for an hour, one that renews it for 30 days. The renewal token works
  once and the database holds only its digest.
- A changed password or a deleted account ends all its sessions at once.
- Only the first administrator changes passwords and deletes accounts; any administrator may add one. A forgotten password of the
  first one is replaced [on the server](maintenance.md#a-forgotten-password).

## Protection

| Against | How |
|---|---|
| Strangers before the opening | Both sites can be [closed by a secret link](deployment.md#4-first-release) |
| Administration through the public site | Every route checks the host |
| Another site using the administrator's cookie | `SameSite`, and a changing request must come from the administration itself |
| Guessing passwords | 20 failed attempts in 15 minutes for one name from one address, 100 for all names; an unknown name takes as long as a wrong password |
| Guessing a private link | 32 random bytes, 200 questions in 10 minutes per address |
| False reports by a script | 20 in 10 minutes per address |
| Dangerous files | Only a picture is accepted, and the server stores its own new JPEG, never the uploaded file |
| Injected scripts | Content-Security-Policy allows only own files and map pictures; React escapes texts |
| SQL injection | Parameters only |
| Formulas in an exported file | Cells that begin like a formula are written as text; a pole number cannot begin so |
| A false visitor address | `X-Forwarded-For` is believed only from our Nginx |
| Data leaving the server | The network of the containers has no way out |
| Access to the database | No open port, a private network, [separate roles](database.md#roles) |
| A stolen key for releases | It can only release a commit that is already in `master` |
| Old packages | A check every Monday and monthly updates |

Containers run without root where possible and without extra privileges. All secrets are in `/srv/myslava/.env`, readable by root.

## Personal data

The controller is Mestská časť Košice-Myslava. The legal basis is the consent of the resident, Article 6(1)(a) GDPR. The text
residents agree to is on the page `/info`; its version and the time of the consent are stored with each report.

| Data | Where | How long |
|---|---|---|
| Telephone, e-mail, name, description, photographs, internal note | Database | [Until deleted](reports.md#deleting-personal-data): at most 730 days after sending |
| The same | Copies of the database | 30 more days (`BACKUP_DAYS`) |
| A draft without photographs | The tab of the resident's browser | Until sent or closed |
| Kind, place, dates, state | Database | No limit; without the contact it is not about a person |
| Address of a visitor | Memory of the server, for the limits | Up to 15 minutes. The logs of our Nginx do not contain it; a reverse proxy in front may keep its own |

The map pictures come straight from the map server, which therefore sees the visitor's address. The privacy text says so.

| Right of a resident | How |
|---|---|
| to withdraw consent, erasure | by the private link, or an administrator: *Vymazať osobné údaje* |
| access and transfer | the private link shows everything; an administrator can save a JSON file |
| correction, restriction | the resident asks the office |

Administrators must check that a request really comes from the person in the report, for example by calling the stored number.

### Before the site opens

These are decisions of the municipality, not of a programmer:

- approve the privacy text (`frontend/apps/public/src/i18n/sk.ts` and `en.ts`, part `info`) and the contact
  (`config/office.ts`), and add the data protection officer if there is one;
- confirm that consent is the right legal basis; a task in the public interest may suit a municipality better;
- confirm the times of deletion and add this processing to the records of processing activities;
- sign a contract with whoever runs the server, if it is not the municipality.

A change of the meaning of the text needs a new version: add it as the first one to `CONSENT_VERSIONS` in
`backend/src/domain/reportRules.ts` and set `CONSENT_VERSION` in `office.ts`.

## Known limits

- The limit of reports counts by address, so many addresses together can still create false ones.
- There is no second step at login (a code from a phone).
- Copies of the database are not encrypted and hold contacts of residents. Keep any copy outside the server encrypted, and delete it
  after 30 days too.
- The JSON file made for a person who asks for the own data is on the computer of the administrator, who has to delete it. The CSV
  export holds no contacts and no texts of residents.

Report a security problem to the owner of the repository privately, not in a public issue.
