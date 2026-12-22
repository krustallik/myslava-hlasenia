# Reports

![The form](images/public-report.png)

| Report of | Place | Kinds |
|---|---|---|
| a lamp | a lamp of the list | does not shine, goes out, more lamps, damaged pole, wires, base, tilted, overgrown, other |
| a disorder | any point inside Myslava | parking, dump, full bin, fallen tree, road, vandalism, animals, other |

The codes are in `backend/src/domain/reportRules.ts`, their names and pictures in `frontend/shared/reportNames.ts`. "Other" needs a
description.

## From the form to the database

`routes/publicReports.routes.ts` and `services/reports/submitReport.ts`:

1. At most 20 reports from one address in 10 minutes.
2. Files are counted while they arrive: 5 photographs, 10 MiB each, 16 MiB together. They stay only in memory.
3. Every field is checked again on the server. The position of a lamp is read from the database; a point must lie inside the
   boundary of Myslava (`backend/src/data/myslava.geojson`).
4. The form must name the current version of the privacy text. This catches a form opened before the text was changed.
5. Each photograph is opened and saved again as JPEG in two sizes. The position, time and device written by the camera are lost on
   purpose. A file that is not a picture is refused.
6. The report, its photographs and the first line of its history are stored in one transaction.

The browser gives every report an id. If the answer gets lost and the resident sends the report again, the server recognises it and
stores nothing twice.

## The private link

The browser makes a random token of 32 bytes and sends it with the report; the server keeps only its digest. The link is
`/moje#<token>`. The part after `#` is never sent by a browser, so it is in no log; the page passes it in the header
`X-Report-Token`. Who has the link sees the report with the contact and photographs, and can delete the personal data.

## States

`new` → `in_progress` → `resolved` or `rejected`, in any order. A closed report can be opened again; the time of closing, from which
the deletion of personal data is counted, then starts anew.

| Visible on the map | When |
|---|---|
| kind, place, date, state of a disorder | at once; a refused one disappears |
| "already reported" at a lamp, without details | while the report is open |
| statement of the office | once written |
| description, each photograph | only after an administrator publishes it |
| contact, internal note | never |

Every change carries the version the administrator was looking at. If somebody else changed the report meanwhile, the server answers
409 `REPORT_CHANGED`, nothing is overwritten and the page offers the current state.

## Deleting personal data

`services/reports/personalData.ts` is the only place that does it.

| Who starts it | What stays |
|---|---|
| time: 180 days after closing (30 to 365, set in the administration), at the latest 730 days after sending | kind, place, dates, state, statement of the office, and the description and photographs that were published |
| the resident by the private link, or an administrator when asked | the same without any description or photograph |

Deleting a whole report removes everything including its history; only its number stays in the log. When the database is restored from a copy, personal data erased
since the copy was made is erased again before the copy is used (`database/production/backup.sh`).
