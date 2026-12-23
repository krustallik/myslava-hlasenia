# Reports

![The form](images/public-report.png)

| Report of | Place, clicked on the map | Kinds |
|---|---|---|
| a lamp | a lamp of the list | does not shine, goes out, more lamps, wires, damaged pole, leaning, overgrown, other |
| a disorder | any point inside Myslava | parking, dump, full bin, fallen tree, road, vandalism, animals, other |

The codes are in `backend/src/domain/reportRules.ts`, their names and pictures in `frontend/shared/reportNames.ts`. "Other" needs a
description. With any other kind the form does not ask for one at a lamp, and at a disorder it is optional.

## From the form to the database

`routes/publicReports.routes.ts` and `services/reports/submitReport.ts`:

1. At most 20 reports from one address in 10 minutes.
2. Files are counted while they arrive: 5 photographs, 10 MiB each, 16 MiB together. They stay only in memory.
3. Every field is checked again on the server. The position of a lamp is read from the database; a point must lie inside the
   boundary of Myslava (`backend/src/data/myslava.geojson`).
4. The form must name the current version of the privacy text. This catches a form opened before the text was changed.
5. Each photograph is opened and saved again as JPEG in two sizes. The position, time and device written by the camera are lost on
   purpose. A file that is not a picture is refused.
6. The report, its photographs, the first line of its history and the letter to the resident are stored in one transaction.

The browser gives every report an id. If the answer gets lost and the resident sends the report again, the server recognises it,
stores nothing twice and answers with the same link.

The office can switch off the check of the telephone and of the e-mail in the settings. The field then takes any text or none, and
without a real address no letter is sent.

## The private link

The server makes a secret of 32 bytes from the id of the form and its own `JWT_SECRET` (`services/reports/privateLink.ts`). The
database keeps only its digest, so a copy of the database opens nobody's page. The link is `/moje#<secret>`. The part after `#`
is never sent by a browser, so it is in no log; the page passes it in the header `X-Report-Token`. Who has the link sees the
report with the contact and photographs, and can delete the personal data.

The link comes by e-mail, and the page after sending says so. When no letter can leave, that page offers the link itself.

## Letters

| Letter | When |
|---|---|
| The report has arrived, with the private link | at once |
| It is solved, with the message of the office | when the office closes it |
| It is closed, with the reason | when the office declines it |

Nothing is sent when the work starts. A letter is in the language of the form. It never repeats what was written there, because
anybody can type the address of somebody else. For the same reason one address gets at most 10 confirmations a day and all together
200, so that the provider does not take the mailbox for a sender of spam. Above that, the page after sending offers the link itself.

`services/emails/queueEmail.ts` writes a letter to the table `report_emails` together with the change that caused it. A separate
process, `scripts/mailer.ts`, sends it within seconds:

| Trouble | What happens |
|---|---|
| The mailbox does not work | All letters wait. The administration says so on its first page, with the reason in the settings |
| The address was refused for good | The letter is given up at once |
| The address was refused for now | 12 attempts in about a day |
| A letter is older than 7 days | It is given up; it would only confuse people |
| The state changed before the letter left | The old letter is dropped |

What became of each letter is in the history of the report.

## States

| From | To |
|---|---|
| new | in progress, solved, declined |
| in progress | solved, declined |
| solved, declined | in progress |

The administration leads through them: it says where the report is, offers only the buttons that make sense, and before closing it
says who gets a letter and what the public map will show. The server refuses any other move (`NEXT_STATUSES` in
`domain/reportRules.ts`), and a decline without words for the resident. When a closed report is opened again, the time of closing,
from which the deletion of personal data is counted, starts anew.

The office cannot change what the resident wrote: kind, place, description and contact.

A lamp is marked as reported while any of its reports is open. After the last one is closed it looks like the others again, by
itself. Whoever solves one report of a lamp can close its other open reports with the same message.

| Visible on the map | When |
|---|---|
| kind, place, date, state of a disorder | at once; a declined one disappears |
| "already reported" at a lamp, without details | while a report of it is open |
| message of the office at a disorder | once written |
| description, each photograph of a disorder | only after an administrator publishes it |
| contact, internal note | never |

Every change carries the version the administrator was looking at. If somebody else changed the report meanwhile, the server answers
409 `REPORT_CHANGED`, nothing is overwritten and the page offers the current state.

## Statistics

`services/statistics.service.ts` counts the reports as they are in the database, with days and months by the clocks in Slovakia. The
usual time of solving is the middle one, so a single forgotten report does not spoil it.

The public page tells the server that somebody opened it (`POST /visits`), but not when it is only loaded again. The table
`site_visits` holds one number for a day and nothing about who it was.

## Deleting personal data

`services/reports/personalData.ts` is the only place that does it.

| Who starts it | What stays |
|---|---|
| time: 730 days after sending; the administration can set less, 30 to 730 days after closing | kind, place, dates, state, message of the office, and the description and photographs that were published |
| the resident by the private link, or an administrator when asked | the same without any description or photograph |

Deleting a whole report removes everything including its history; only its number stays in the log. When the database is restored
from a copy, personal data erased since the copy was made is erased again before the copy is used (`database/production/backup.sh`).
