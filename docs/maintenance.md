# Problems and care

All commands run on the server as root, in `/srv/myslava/app`. To type less:

```sh
cd /srv/myslava/app
alias myslava='docker compose --env-file /srv/myslava/.env -f docker-compose.production.yml'
```

## The site does not work

```sh
myslava ps                            # all of db, backend, web, backup should be "healthy"
myslava logs --tail 100 backend       # or web, db, backup
df -h                                  # is the disk full?
```

| What you see | What to do |
|---|---|
| A part is stopped or unhealthy | `myslava restart backend` (or `web`, `db`) |
| Everything is healthy, the site does not open | The problem is in front: the reverse proxy, the certificate, or DNS |
| Every page answers 404 | The site is closed by a secret link. `scripts/deploy/access-link.sh show` prints it, `off` opens the site |
| It stopped after a release | [Return to the previous version](#return-to-the-previous-version) |
| The disk is full | `docker system df`; `docker builder prune` removes old build data. Then lower `BACKUP_DAYS`. Keep the files `lamps-….csv` |

## Letters do not leave

The settings in the administration say whether residents get their letters and why not. On the server:

```sh
docker logs --tail 20 myslava-mailer-1
scripts/deploy/mail.sh test <your address>
```

| What you see | What to do |
|---|---|
| `Letters wait: EAUTH` | The mail server refuses the name or the password: somebody changed it, or removed the app password at Google. Give the new one to `scripts/deploy/mail.sh on` |
| `Letters wait: ESOCKET`, `EDNS`, `ETIMEDOUT`, `ECONNECTION` | The mail server does not answer. Every 15 minutes at the latest it is tried again |
| `Letters wait: EENVELOPE` | The mail server does not let this mailbox send from the address in `MAIL_FROM`. Run `scripts/deploy/mail.sh on` again |
| There is no such container | No mailbox is set up: `scripts/deploy/mail.sh on` |
| It works, but a resident got nothing | The history of the report says what became of the letter. If it was sent, it is among spam or the address is of somebody else |

Letters that wait leave by themselves once the mailbox works again, unless they are older than 7 days.

## Return to the previous version

```sh
git log --oneline -10 origin/master
myslava-deploy <full id of the commit>
```

Data stay as they are. The next merge into `master` releases the newest version again, so also revert the mistake on GitHub.
If the newer version changed the structure of the database, the old one may refuse to start; use the copy made before the
release, with its version:

```sh
scripts/deploy/restore.sh                              # lists the copies
scripts/deploy/restore.sh before-update-….dump --with-version
```

## Restore the database

```sh
scripts/deploy/restore.sh                              # lists the copies
scripts/deploy/restore.sh daily-….dump
```

Everything written after the copy disappears. The present state is copied first as `before-restore-…`, so a mistake can be undone
in the same way. A copy is made every day and before every release, and kept for `BACKUP_DAYS` days.

Personal data erased since the copy was made is erased again before the copy is used. A report that was deleted as a whole comes
back, because it may be the reason for the restore; the command prints its number, so it can be deleted again.

## Restore the lamps only

A few seconds after any change of the lamps, the whole list is written to `/srv/myslava/backups` as `lamps-<time in UTC>.csv`: number,
latitude, longitude. An import makes one file, when it is finished. These files are never deleted automatically, and an emptied
list does not make a new one.

To return deleted or moved lamps, download the file from the time before the mistake and import it in the administration, with
updates allowed. Reports and accounts stay as they are. Lamps added after the copy stay too, because an import never deletes.

## A forgotten password

The first administrator changes the passwords of the others in the administration. For the first administrator:

```sh
myslava run --rm first-admin
```

## Replace a password or a key

Change it in `/srv/myslava/.env`, then run `scripts/deploy/release.sh /srv/myslava/.env`.

| Setting | Note |
|---|---|
| `JWT_SECRET` | Generate with `openssl rand -base64 32 \| tr '+/' '-_' \| tr -d '='`. Everybody signs in again. Private links that residents have keep working, but letters about older reports come without one |
| `SMTP_*`, `MAIL_FROM` | Not by hand: `scripts/deploy/mail.sh on` tries the new ones first |
| `MAP_*` | Nothing else to do |
| `DB_…_PASSWORD` | Change it in the database first: `myslava exec db psql -U postgres -c '\password myslava_runtime'` (`myslava_migrator`, `myslava_bootstrap`, `postgres`) |
| Key for releases | `ssh-keygen` a new one, run `scripts/deploy/prepare-server.sh <new public key>`, replace `DEPLOY_SSH_KEY` on GitHub |

## Regular care

| When | What |
|---|---|
| Every week | Look at an e-mail from GitHub if the check `Security` failed. It names the package or image |
| Every month | Dependabot opens pull requests with updates. If all checks are green, merge them |
| Every month | Update the system of the server (`apt upgrade`) and restart it |
| Every half year | Try to restore a copy on another computer |
| Every half year | Look whether the mailbox keeps copies of sent letters, as Gmail does, and delete the old ones: they hold addresses of residents and their private links |
| Every year | Look at the updates that [`dependabot.yml`](../.github/dependabot.yml) leaves out; the reasons stand there |
| By December 2027 | Move to Express 5; version 4 stops getting fixes |
| By April 2028 | Move to a newer Node.js; version 24 stops getting fixes |
| By November 2028 | Move to a newer PostgreSQL; the same for version 16 |

A fix that Dependabot does not offer: `npm audit fix` in `backend` or `frontend`; for an image, the newest digest in the `FROM`
line of its `Dockerfile`.

**PostgreSQL 17 or newer** cannot read the files of version 16. Copy the database, change the image, start with an empty volume
and restore the copy. Try it on another computer first.
