# Database

PostgreSQL 16 with `postgis` (positions), `pgcrypto` (random ids) and `pg_trgm` (search inside a text).

```mermaid
erDiagram
  light_points |o--o{ reports : "reported lamp"
  reports ||--o{ report_photos : has
  reports ||--o{ report_events : "history"
  reports ||--o{ report_emails : "letters"
  admins |o--o{ report_events : does
  admins ||--o| admin_preferences : "own look"
  admins ||--o{ admin_refresh_sessions : has
  admins ||--o{ admin_activity_logs : does
  admins ||--o{ import_batches : uploads
  admins ||--o{ inventory_audit_events : changes
  import_batches ||--o{ import_batch_rows : contains
  import_batches ||--o{ inventory_audit_events : causes
```

| Table | One row is | Notes |
|---|---|---|
| `reports` | a report | kind, category, position, state, texts, contact, consent; `version` grows with each change |
| `report_photos` | a photograph and its small copy | JPEG made by the server; `is_public` says whether the map shows it |
| `report_events` | what happened to a report and who did it | without the content of texts |
| `report_emails` | a letter that waits, was sent or was given up | no address and no text: both are read from the report when the letter leaves |
| `light_points` | a lamp | unique `inventory_number`, position `geom` in WGS 84 |
| `admins` | an administrator | password as a bcrypt hash; the one with the lowest id is the first administrator |
| `admin_preferences` | how an administrator arranged the pages | |
| `admin_refresh_sessions` | a login | digest of the token |
| `admin_activity_logs` | a login, a change of an account or of a setting | |
| `inventory_audit_events` | a change of a lamp | who, old and new values |
| `import_batches`, `import_batch_rows` | an uploaded file and its rows | the content of a row is deleted once it is written |
| `app_settings` | something that holds for the whole office | time of deletion, checks of the form, whether the mailbox works |
| `site_visits` | a day | how many times the public site was opened |
| `schema_migrations` | an applied migration | with its checksum |

- A report has two numbers. People use `id`; the map gets only the random `public_id`, so nobody can go through the others.
- A report copies the number and position of its lamp: deleting a lamp does not change old reports.
- The database itself refuses a report that says its personal data was deleted but still holds a contact.
- Of the resident's private link only a digest is stored.
- Names of administrators and pole numbers are copied into the logs, so the logs stay readable after a deletion.

## Migrations

`backend/src/db/migrations`, applied in order, each in a transaction. The server starts only when all of them are applied. An
edited old migration is refused by its checksum. There are no steps back: a release copies the database first, and
[a copy can be restored](maintenance.md#restore-the-database).

## Roles

| Role | Used by | May |
|---|---|---|
| `postgres` | first start, granting of rights, copies | everything |
| `myslava_migrator` | migrations | own and change the tables |
| `myslava_runtime` | the server, the sending of letters | read and write data; histories and logs can only be added |
| `myslava_bootstrap` | the command `first-admin` | add the first administrator, replace a password |

`database/production/init-roles.sh` creates them on the first start. `grant-application-roles.sql` sets the rights again with every
release from a list, so a new table is closed until it is added there.

On a computer of a developer everything runs as `postgres`.
