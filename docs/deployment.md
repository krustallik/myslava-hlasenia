# New server

Everything runs on one Linux server with Docker Compose: the database, the backend, one Nginx for both sites, daily copies of the
database, and a small process that sends letters to residents. In front of them stands a reverse proxy that takes care of HTTPS.

You need: a Linux server with 2 GB of memory or more, Git, Docker with Compose, and two host names that point to the server, one for
the map and one for the administration.

## 1. Prepare the server

Put the project into a GitHub repository. On the server, as root:

```sh
git clone https://github.com/<you>/<repository>.git /root/myslava-setup
ssh-keygen -t ed25519 -N "" -f /root/myslava-deploy-key
cd /root/myslava-setup
scripts/deploy/prepare-server.sh /root/myslava-deploy-key.pub
```

The script clones the application to `/srv/myslava/app`, writes `/srv/myslava/.env` with generated passwords, and creates the
user `myslava-deploy`. The key made above can do a single thing on the server: release a commit of `master`.

The server only reads the repository. If it is private, the address must contain a way in, for example a read-only deploy key.

The application of the city of Košice may run on the same server: folders, user, containers, images and networks have other names.

## 2. Settings

Fill in `PUBLIC_HOST`, `ADMIN_HOST` and `PROXY_NETWORK` in `/srv/myslava/.env`. The rest can stay as it is; each line is
explained in [`.env.production.example`](../.env.production.example). Keep a copy of this file in a safe place.

## 3. Reverse proxy

Skip this if the server already has one: connect it to the network from `PROXY_NETWORK` and send both hosts to
`myslava-web:8080`. It must pass the visitor's address in `X-Forwarded-For`, because the limits of attempts count by it.

Otherwise Caddy is enough. It gets the HTTPS certificates by itself. `/srv/caddy/Caddyfile`:

```
hlasenia.example.sk, hlasenia-admin.example.sk {
	encode zstd gzip
	reverse_proxy myslava-web:8080
}
```

```sh
docker network create proxy
docker run -d --name caddy --restart unless-stopped --network proxy -p 80:80 -p 443:443 \
  -v /srv/caddy/Caddyfile:/etc/caddy/Caddyfile:ro -v caddy_data:/data caddy:2-alpine
```

## 4. First release

```sh
myslava-deploy "$(git -C /srv/myslava/app rev-parse origin/master)"
cd /srv/myslava/app
scripts/deploy/access-link.sh on
docker compose --env-file /srv/myslava/.env -f docker-compose.production.yml run --rm first-admin
```

The second command closes both sites to everybody without the printed secret link, until you are ready. `access-link.sh off`
opens them, `show` prints the links again. While the sites are closed, the link in a letter to a resident lets its reader in too,
until the next `access-link.sh on`. The third command asks for the name and password of the first administrator.

Then sign in and import the lamps.

## 5. Releases from GitHub

Without this step a new version is released by the first command above, after `git -C /srv/myslava/app fetch`.

In the settings of your repository:

| Where | Name | Value |
|---|---|---|
| Environments → `production` | deployment branches | only `master`, so that no other branch can use the key |
| Environments → `production` → secret | `DEPLOY_SSH_KEY` | the content of `/root/myslava-deploy-key`; then delete the file |
| Actions → variables | `DEPLOY_HOST` | address of the server |
| | `DEPLOY_USER` | `myslava-deploy` |
| | `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <address>`; compare it with `/etc/ssh/ssh_host_ed25519_key.pub` on the server |
| Branches | rule for `master` | require a pull request and the checks `quality`, `frontend`, `backend`, `browser`, `release` |

From now on every merge into `master` is released. How it went is shown by the job `deploy` under Actions → CI; when it fails, the
previous version keeps running.

## 6. Letters to residents

Residents get the link to their report, and later the news that it is closed, by e-mail. The letters need a mailbox to leave from:

| Mailbox | Server and port | Password |
|---|---|---|
| of the municipality | its provider calls them "SMTP" | the one of the mailbox |
| Gmail, best a new one only for this | `smtp.gmail.com`, 465 | an [app password](https://support.google.com/accounts/answer/185833); the account must have two-step verification |

```sh
scripts/deploy/mail.sh on
```

It asks for these data, sends a trial letter, and starts using the mailbox only when the mail server has taken it. The password stays
in `/srv/myslava/.env`. `mail.sh test <address>` sends another trial letter, `mail.sh off` stops the letters.

Without a mailbox everything else works. The page after sending then offers the link itself.

## 7. Before you open the site

- Copy `/srv/myslava/backups` to another machine regularly, above all the files `lamps-….csv`. They are on the same disk as
  the database, so a broken disk would take both. The other files contain contacts of residents: keep them encrypted and
  delete them after 30 days, as the site promises.
- Watch both addresses with any monitoring service. `https://<host>/api/health` answers 200 when the server works.
- Let the municipality approve [the text about personal data](security.md#before-the-site-opens).
- Agree who looks into the administration and how often: the office gets no e-mail about a new report.
- Add the public address to Google Search Console and link to it from the pages of the municipality.

## What a release does

`scripts/deploy/release.sh /srv/myslava/.env` builds the images, copies the database, applies new migrations, starts the
application and waits until it answers. Run it by hand from `/srv/myslava/app` after a change of `.env`. The site is not
available for a few seconds. Letters that wait meanwhile are sent afterwards.

`myslava-deploy <commit>` does the same with a chosen commit of `master`. If it does not start, the previous version is started
again, and the database returns to the copy when its structure has already changed.

`server-deploy.sh` is installed as `/usr/local/sbin/myslava-deploy` and does not update itself. After a change of that file run
`prepare-server.sh` again; it keeps `.env` and the data.

## Moving to another server

Prepare the new server by steps 1 to 4, with the old `.env`. Put the newest file from the old `/srv/myslava/backups` to the same
folder on the new server and run `scripts/deploy/restore.sh <file>`. With the old `.env` the private links in letters keep working
and the mailbox is set up already; stop the old server, so that no letter leaves twice.
