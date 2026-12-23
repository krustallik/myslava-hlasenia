# Decisions and limits

| Question | Chosen | Instead of | Why |
|---|---|---|---|
| Relation to the application of the city | A separate repository, database and server | Two branches, or one code with switches | Branches drift apart and block each other; now a change here cannot break the city |
| Personal data | Stored here, deleted automatically | Passed on, as the city does | The office has no other system, and must be able to call the resident |
| Choosing a place | A click on the map opens a window above it | A form with a number of the lamp, a panel at the side | Nobody knows the number of a lamp, and the eyes stay on the place |
| Contact | Telephone and e-mail required; the office can switch either check off | Optional | The office wants to be able to ask, and it discourages false reports |
| What is public at once | Kind, place, date and state of a disorder | The whole report | Photographs may show faces and number plates, a text may name somebody. The office publishes them |
| Refused reports | Not on the map | Shown as refused | A false accusation should disappear |
| Following a report | A secret link, sent by e-mail | Account with a password | One more password for a report once a year is too much |
| E-mails | When a report arrives and when it is closed | None, or one for each change | The resident needs the link and wants to know the end; what is between can be seen by the link |
| Sending of e-mails | A process of its own | The server that answers visitors | The part strangers can reach still has no way to the internet and no password |
| States of a report | One way, with a button for each step | Any state at any time | The administrator does not have to think what comes next, and sees who will be told |
| Statistics of visits | The server counts openings, one number for a day | A service such as Google Analytics | No cookies, no question about consent, nothing leaves the server |
| Look of the administration | Everybody chooses for themself | The same for all | Some prefer a map, some a list |
| Icon | A drawing after the arms of Myslava | The arms | Using the arms of a municipality needs its permission |
| Photographs | In the database, re-encoded | Files on a disk | One copy holds everything, and deleting a report deletes them. Re-encoding removes the position and the device |
| Two administrators at once | The later one is told and sees the new state | The last one wins | Nobody loses a note |
| Two sites | Two applications on two addresses | One with a hidden part | Residents do not get the code or the cookie of the administration |
| Oldest browsers | From the autumn of 2022 | The choice of the build tool | The tool leaves out more of them with every big version, and an older iPhone would get the page of a computer |
| Lamps behind the border | Taken up to 100 m from it | Only lamps inside | The lighting of a road goes on a little behind the border, and a measured place is not exact |
| Import | Recognises the format, asks only when unsure | A fixed template | An official should not have to rewrite a file |
| Database access | SQL by hand | ORM | Spatial queries, locks and the import in one statement |
| Server | Docker Compose, all differences in one `.env` | Kubernetes, a hosting service | One server is enough, and moving is simple |

## Limits

- The office is not told about a new report. Somebody has to look into the administration.
- A resident who loses the letter with the private link has to ask the office.
- Whether a letter was delivered is known only as far as the mail server of the resident says so at once. One that ends among spam or
  comes back later looks like a delivered one.
- The text about personal data was written with the project. The municipality, as the controller, has to approve it before the site
  opens ([what to check](security.md#before-the-site-opens)).
- A contact is checked only for its form; nobody proves that the telephone or e-mail belongs to the sender.
- The browser tests run in Chromium only. Safari and Firefox are not tested.
- The administration is only in Slovak.
- The copies of the database are on the same server and are not encrypted. Copying them elsewhere is up to its owner.
