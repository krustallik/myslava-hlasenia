# Hlásenia Myslava

Residents of Košice-Myslava click on a street lamp that does not work, or on a place with a disorder: a badly parked car, a
dump, a fallen tree. The local office handles the reports in its own administration, and the resident gets an e-mail when the
report has arrived and when it is closed. Everything is stored in one own database; no other system gets the reports.

**Not in operation yet.** It is being tested; the office does not read reports from it. Until it starts, contact the office directly.

*Slovensky: obyvateľ klikne na mape na lampu alebo na miesto s neporiadkom, pridá fotografiu a kontakt a odošle hlásenie.
Miestny úrad ho vybaví v administrácii a obyvateľ sa to dozvie e-mailom. Návod je v
[docs/administrator.sk.md](docs/administrator.sk.md).*

| Map of disorders | Report |
|---|---|
| ![Disorders on the map](docs/images/public-map.png) | ![Form of a report](docs/images/public-report.png) |
| **Reports in the administration** | **One report** |
| ![Map of reports](docs/images/admin-reports-map.png) | ![Detail of a report](docs/images/admin-report.png) |

The pictures show made-up lamps, reports and people.

## What it does

- **Map in two layers.** Lamps, and disorders of the last month, half a year, year or all time. A click on a lamp, or anywhere
  among the disorders, opens a window above that place and leads to the form. The map can also show where the visitor stands. A
  place outside Myslava cannot be chosen.
- **Report.** Kind, up to 5 photographs, telephone and e-mail. Slovak and English, light and dark, no account.
- **Letters with a private link.** One when the report has arrived, one when it is closed. The link shows how the report goes on
  and can delete the personal data.
- **Administration.** Leads from a new report to a closed one step by step. Reports and lamps in a list or on a map, statistics,
  settings, accounts, logs. A lamp is added by a click on the map, many lamps by an import.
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

The icon is a drawing of our own after the [arms of Myslava](https://www.myslava.eu/symboly-obce.html).

Boundary of Myslava: GKÚ Bratislava (ZBGIS), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map:
© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
