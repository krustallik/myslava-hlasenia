#!/usr/bin/env bash
# The mailbox that letters to residents leave from. Its password is typed here and stays on this server.
#   mail.sh on               asks for the mailbox and starts using it once a trial letter could be sent
#   mail.sh test <address>   sends one more trial letter
#   mail.sh off              no more letters; residents get the link to their report only on the page
set -euo pipefail
env_file="$(realpath "${ENV_FILE:-/srv/myslava/.env}")"
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

compose() { docker compose --env-file "$env_file" -f docker-compose.production.yml --profile mail "$@"; }
send_trial() { compose run --rm -T --no-deps mailer node dist/scripts/mailer.js test "$1" < /dev/null; }
quoted() { printf "'%s'" "${1//\'/\\\'}"; }
save() { # <NAME=value>... The other settings stay as they are.
  local others
  others="$(grep -vE '^(SMTP_(HOST|PORT|USER|PASSWORD)|MAIL_FROM)=' "$env_file")"
  printf '%s\n' "$others" "$@" > "$env_file"
}

case "${1:-}" in
  on)
    before="$(cat "$env_file")"
    read -r -p 'Mail server [smtp.gmail.com]: ' host
    read -r -p 'Port [465]: ' port
    read -r -p 'User name, usually the address of the mailbox: ' user
    read -r -s -p 'Password (it is not shown): ' password
    echo
    read -r -p "Address of the sender [$user]: " from
    read -r -p 'Where to send a trial letter: ' reader
    host="${host:-smtp.gmail.com}"
    # Google shows its app passwords in groups of four.
    if [[ "$host" == smtp.gmail.com ]]; then password="${password// /}"; fi
    save "SMTP_HOST=$host" "SMTP_PORT=${port:-465}" "SMTP_USER=$(quoted "$user")" "SMTP_PASSWORD=$(quoted "$password")" \
      "MAIL_FROM=${from:-$user}"
    if ! send_trial "$reader"; then
      printf '%s\n' "$before" > "$env_file"
      echo 'The settings stay as they were.' >&2
      exit 1
    fi
    compose up -d --no-deps mailer
    echo 'Residents get letters from now on. Look whether the trial letter has arrived, also among spam.'
    ;;
  test) send_trial "${2:?Usage: mail.sh test <address>}" ;;
  off)
    save SMTP_HOST= SMTP_PORT=465 SMTP_USER= SMTP_PASSWORD= MAIL_FROM=
    if grep -q '^SMS_API_KEY=.' "$env_file"; then
      compose up -d --no-deps --force-recreate mailer
    else
      compose rm -sf mailer
    fi
    # Letters that still wait would otherwise leave when somebody sets up a mailbox again.
    compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -q -U postgres -d "$POSTGRES_DB"' <<'SQL'
DELETE FROM app_settings WHERE key = 'mailer';
DELETE FROM report_emails WHERE sent_at IS NULL AND failed_at IS NULL;
SQL
    echo 'Residents get no letters from now on.'
    ;;
  *) echo 'Usage: mail.sh on | test <address> | off' >&2; exit 2 ;;
esac
