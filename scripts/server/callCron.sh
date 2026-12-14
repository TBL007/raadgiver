#!/usr/bin/env bash
#
# Calls one of the /api/cron/* endpoints from the server's crontab. Installed
# as a copy outside the repo, for example /usr/local/bin/callCron.sh, and used
# like this in crontab:
#
#   * * * * * /usr/local/bin/callCron.sh send-outbox
#   */5 * * * * /usr/local/bin/callCron.sh queue-reminders
#   15 3 * * 0 /usr/local/bin/callCron.sh cleanup
#
# The shared secret is read from /etc/booking/cron.env (mode 600), which only
# contains CRON_SECRET. It is never written in the crontab or in this file.

set -euo pipefail

JOB="${1:?bruk: callCron.sh <send-outbox|queue-reminders|cleanup>}"
BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
CRON_ENV="${CRON_ENV:-/etc/booking/booking.env}"

set -a
# shellcheck disable=SC1090
. "$CRON_ENV"
set +a

curl -fsS -X POST \
  -H "x-cron-secret: ${CRON_SECRET:?CRON_SECRET mangler}" \
  "$BASE_URL/api/cron/$JOB"
printf '\n'
