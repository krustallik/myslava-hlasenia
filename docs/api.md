# API

Everything is under `/api`. The answer is `{"success": true, "data": …}` or `{"success": false, "message": …, "code"?, "details"?}`.

On a server the public addresses answer only on the public host and `/admin` only on the host of the administration; otherwise 403
`request_origin_rejected`. `/health` and `/site` answer on both.

## Public

| Address | Parameters | Answer |
|---|---|---|
| `GET /health` | | 200 when the server and the database work |
| `GET /site` | | `area`: boundary and extent of Myslava; `retention`: days until personal data is deleted; `contactChecks`: whether the form insists on a real `phone` and `email` |
| `GET /lamps` | | Lamps with number and position, and whether an open report exists |
| `GET /disorders` | `period`, normally `month` | Disorders with what the office published |
| `GET /photos/:id` | `size=small` | A published photograph |
| `POST /visits` | | 204; counts one opening of the site. At most 30 from one address in 10 minutes |
| `POST /reports` | a form, below | 201 with `number` and `token`, the secret of the private link; 200 with `duplicate: true` for a repeat |
| `GET /my-report` | header `X-Report-Token` | The own report with contact, history and photographs; `linkEmailed` says whether the link went by e-mail |
| `GET /my-report/photos/:id` | the same header, `size=small` | A photograph of the own report |
| `DELETE /my-report/personal-data` | the same header | Withdraws the consent and deletes the personal data |

### Fields of a report (`multipart/form-data`)

| Field | Required | Value |
|---|---|---|
| `kind` | yes | `lamp` or `disorder` |
| `category` | yes | [a code](reports.md) of this kind |
| `lightPointId` | for a lamp | id of the lamp |
| `latitude`, `longitude` | for a disorder | inside Myslava |
| `description` | for `other` | at most 2000 characters |
| `phone`, `email` | yes | the usual ways of writing a telephone are accepted. With the check switched off: any text or none |
| `name` | no | at most 120 characters |
| `consentVersion` | yes | version of the privacy text |
| `locale` | no | `sk` or `en` |
| `attemptId` | yes | UUID, the same when the report is repeated |
| `photos` | no | 5 files, 10 MiB each, 16 MiB together |

| Status | Code | Meaning |
|---|---|---|
| 400 | `REPORT_INVALID` | `details.field` names the wrong field |
| 400 | `REPORT_CONSENT_OUTDATED` | The privacy text has changed; reload the page |
| 404 | `REPORT_UNKNOWN` | No report for this link |
| 413 | `REPORT_TOO_LARGE` | |
| 429 | `TOO_MANY_REQUESTS` | See the header `RateLimit-Reset` |
| 4xx | `REPORT_OUTSIDE_AREA`, `REPORT_LAMP_UNKNOWN`, `REPORT_PHOTO_UNREADABLE` | The place, the lamp or a photograph was refused |

## Administration

Everything except the first four needs a session (401). Requests that change something must come from the site of the
administration (403).

| Address | Parameters | Notes |
|---|---|---|
| `POST /admin/auth/login` | `username`, `password` | Sets the cookies; 429 after 20 failed attempts with one name, or 100 from one address, in 15 minutes |
| `POST /admin/auth/refresh` | cookie | Renews the session |
| `POST /admin/auth/logout` | cookie | |
| `GET /admin/auth/me` | cookie | The administrator with `preferences`, or `null`; 401 when the session should be renewed |
| `GET /admin/accounts` | | First administrator only |
| `POST /admin/accounts` | `username`, `password`, `fullName` | 201, or 409 when the name is taken |
| `PUT /admin/accounts/:id/password` | `password` | First administrator only |
| `DELETE /admin/accounts/:id` | | First administrator only |
| `GET /admin/street-lights` | `page`, `limit`, `search`, `sortBy`, `sortOrder`, `period`, `reportedOnly` | List with counts of reports |
| `GET /admin/street-lights/map` | | All lamps, only what a map needs |
| `POST /admin/street-lights` | `inventory_number`, `latitude`, `longitude` | 201, or 409 when the number is taken |
| `GET`, `PUT`, `DELETE /admin/street-lights/:id` | as above; `PUT` also `updated_at` | 409 `LAMP_CHANGED` when somebody changed it meanwhile |
| `GET /admin/street-lights/export` | `format` = `csv`, `json`, `geojson`; `search` | A file |
| `POST /admin/street-lights/import/preview` | `file`; `columns=number,latitude,longitude` | 422 `IMPORT_COLUMNS_UNKNOWN` with the columns to choose from |
| `GET /admin/street-lights/import/preview/:previewId` | `page`, `limit`, `sortBy`, `sortOrder` | |
| `POST /admin/street-lights/import/confirm` | `previewId`, `allowUpdate` | 202 with `batchId` |
| `GET /admin/street-lights/imports/:id` | | State and counts |
| `GET /admin/street-lights/imports/:id/rows` | `outcome`, `limit`, `cursor`, `page` | Results of rows |
| `GET /admin/reports/overview` | | Counts, the newest reports and whether letters leave |
| `POST /admin/reports/search`, `/map`, `/export` | body: filters `search`, `status`, `kind`, `category`, `period`, `lightPointId`; search also `page`, `limit`, `sortBy`, `sortOrder` | In a body, so that names never get into a log. `export` gives CSV without contacts and texts of residents |
| `GET /admin/reports/:id` | | Everything about a report, with its history and letters |
| `PATCH /admin/reports/:id` | `version`, and any of `status`, `publicNote`, `internalNote`, `descriptionPublic`; `sameLamp` closes the other open reports of the lamp too | 409 `REPORT_CHANGED` when somebody changed it meanwhile; 400 for a [step that is not allowed](reports.md#states) |
| `DELETE /admin/reports/:id` | | The whole report |
| `GET`, `PUT /admin/reports/:id/photos/:photoId` | `size=small`; `isPublic` | Shows a photograph; publishes or hides it |
| `GET`, `DELETE /admin/reports/:id/personal-data` | | A JSON file for the person who asks; erasure |
| `GET /admin/statistics` | `period` | Openings and reports of the last twelve months; kinds, states and the usual time of solving in the period |
| `GET /admin/logs/activity`, `/inventory`, `/imports` | `page`, `limit` | |
| `GET /admin/settings` | | `retention`, `contactChecks`, `mail`: whether letters leave and why not |
| `PUT /admin/settings/retention` | `days`, 30 to 730 | |
| `PUT /admin/settings/contact-checks` | `phone`, `email`: true or false | |
| `PUT /admin/settings/preferences` | `hidden`, `reportsView`, `lampsView` | Only of the signed-in administrator |

`period` is everywhere `day`, `week`, `month`, `half-year`, `year` or `all`.
