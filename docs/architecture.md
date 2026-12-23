# Architecture

| User | Can do | Needs an account |
|---|---|---|
| Resident | See the map, report a lamp or a disorder, follow the own report and delete the own data by a private link | No |
| Administrator | Handle reports, keep, import and export lamps, see statistics and logs, change settings, for example how long personal data is kept | Yes |
| First administrator | Also change passwords and delete accounts | Yes |

A report is about a lamp of the list, or about any point inside Myslava.

## Parts

```mermaid
flowchart LR
  R[Resident's browser] -->|HTTPS| P[Reverse proxy]
  A[Administrator's browser] -->|HTTPS| P
  R -->|map tiles| T[OpenStreetMap or another map]
  A -->|map tiles| T
  subgraph Compose[Docker Compose]
    W[web: Nginx, both sites]
    B[backend: Express API]
    D[(db: PostgreSQL + PostGIS)]
    K[backup: daily copies, lamps after each change]
    L[mailer: letters to residents]
    W -->|/api| B
    B --> D
    K --> D
    L --> D
  end
  P --> W
  L -->|encrypted| M[Mail server]
```

The map and the administration are two separate applications on two addresses. Residents never download the code of the
administration, and its login cookie never reaches the public site.

The network of the containers has no connection to the internet, so the application cannot send data anywhere, not even by mistake.
The one exception is `mailer`: it takes waiting letters from the database and brings them to the mail server. Visitors cannot reach
it, and only it knows the password of the mailbox. It runs only [when a mailbox is set up](deployment.md#6-letters-to-residents).

## Path of a request

1. The reverse proxy ends HTTPS and adds the visitor's address.
2. Nginx picks the site by host name; an unknown host gets 404. If the site is closed by a secret link, everybody without it
   gets 404 too. Files come from the image, `/api` goes to the backend. It knows the addresses of the pages: a new page has to be
   added to `$page` in `frontend/nginx/default.conf.template`, otherwise it answers 404.
3. The backend checks that this host may use the address, then the session, then the input.
4. A service does the work in a transaction. The answer is JSON; an error has a text and sometimes a `code`.

## Backend: `backend/src`

| Folder | Contents |
|---|---|
| `index.ts`, `app.ts` | Start with background work; building of the API |
| `config` | Settings from the environment, checked at start: with a wrong value the server refuses to run. The address of the office for letters |
| `routes`, `controllers` | Addresses, reading of input, answers |
| `middleware` | Session, hosts, limits, uploads, errors |
| `services` | The work itself. Larger parts have a folder: `reports`, `emails` (writing and sending of letters), `importSource` (reading a file), `streetLightsImport` (preview and writing) |
| `domain` | Rules without a database: kinds and states of reports, reading of the form, lamp, account, area, own look of an administrator |
| `data` | The boundary of Myslava |
| `db` | Connection, transactions, migrations |
| `scripts` | Commands: migrations, first administrator, sending of letters, demo data |

Every 15 minutes the server deletes personal data whose time has come. A worker writes confirmed imports.

## Frontend: `frontend`

| Folder | Contents |
|---|---|
| `apps/public`, `apps/admin` | The two sites. `pages` with one folder for a page, `components`, `hooks`, `api` or `services` with calls of the API |
| `apps/public/src/i18n` | Texts in Slovak and English |
| `apps/public/src/config/office.ts` | Contact of the office and the version of the privacy text |
| `shared/map` | The map of both sites: tiles, border, markers, the window above a place |
| `shared/reportNames.ts` | Names and pictures of kinds and states |
| `shared/styles` | Colours, fonts and common parts of the look |

Points close to each other are drawn as one circle that opens when zoomed. The form keeps a draft in the tab of the browser, so a
reload or a lost connection does not delete what was filled in. It is gone after sending or when the tab is closed.
