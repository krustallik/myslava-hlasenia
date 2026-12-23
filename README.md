# Hlásenia Myslava

Residents of Košice-Myslava show a place on the map and report a street lamp that does not work, or a disorder: a badly parked
car, a dump, a fallen tree. The local office handles the reports in its own administration. Everything is stored in one own
database and nothing is sent to any other system.

**Not in operation yet.** It is being tested; the office does not read reports from it. Until it starts, contact the office directly.

*Slovensky: obyvateľ ukáže na mape lampu alebo miesto s neporiadkom, pridá fotografiu a kontakt a odošle hlásenie. Miestny
úrad ho vybaví v administrácii. Návod je v [docs/administrator.sk.md](docs/administrator.sk.md).*

| Map of disorders | Report |
|---|---|
| ![Disorders on the map](docs/images/public-map.png) | ![Form of a report](docs/images/public-report.png) |
| **Reports in the administration** | **One report** |
| ![Map of reports](docs/images/admin-reports-map.png) | ![Detail of a report](docs/images/admin-report.png) |

The pictures show made-up lamps, reports and people.

## What it does

- **Map in two layers.** Lamps, and disorders of the last month, half a year, year or all time. A place outside Myslava cannot
  be chosen.
- **Report.** Kind, description, up to 5 photographs, telephone and e-mail. Slovak and English, light and dark, no account.
- **Private link.** After sending, the resident gets a link that shows the state of the report and can delete the personal data.
- **Administration.** Reports in a list, on a map and by lamp; states, notes, a history, export; what of the description and
  photographs the public may see. Lamps with import and export, accounts, logs.
- **Personal data.** Consent with the version of the text, automatic deletion after a set time, export and erasure for a person
  who asks. See [security and personal data](docs/security.md).

## Try it on your computer

You need Docker.

```sh
docker compose up -d --build
docker compose run --rm seed
```

The second command creates made-up lamps and reports and an administrator, and prints the password. The map is on
<http://localhost:5273>, the administration on <http://localhost:5274>.

## Documentation

| I want to | Page |
|---|---|
| use the administration | [Príručka administrátora](docs/administrator.sk.md) (Slovak) |
| run it on a server | [New server](docs/deployment.md) |
| solve a problem on the server | [Problems and care](docs/maintenance.md) |
| change the code | [Development](docs/development.md) |
| understand the whole | [Architecture](docs/architecture.md), [decisions and limits](docs/decisions.md) |
| understand one part | [Reports](docs/reports.md), [import and export](docs/import-export.md), [security and personal data](docs/security.md) |
| look something up | [API](docs/api.md), [database](docs/database.md), [settings](.env.production.example) |

## Built with

React, TypeScript and Leaflet; Node.js with Express; PostgreSQL with PostGIS; Nginx and Docker Compose.

## Origin

It grew out of the application for street lamps of the city of Košice, a diploma project at the Technical University of Košice
(TUKE). Since then the two are independent: separate code, database, server and releases.

Boundary of Myslava: GKÚ Bratislava (ZBGIS), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map:
© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
