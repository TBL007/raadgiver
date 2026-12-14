#!/usr/bin/env bash
#
# Deploys the latest main branch to the Ubuntu server.
#
# Run as the app user from the app directory:
#   ./scripts/deploy.sh
#
# Override APP_DIR or ENV_FILE only if the server layout differs:
#   APP_DIR=/srv/booking ENV_FILE=/etc/booking/booking.env ./scripts/deploy.sh
#
# The script never prints the contents of the environment file.

set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
ENV_FILE="${ENV_FILE:-/etc/booking/booking.env}"
SERVICE="${SERVICE:-booking}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"

step() {
  printf '\n==> %s\n' "$1"
}

fail() {
  printf '\nFEIL: %s\n' "$1" >&2
  exit 1
}

[ -f "$ENV_FILE" ] || fail "mangler miljøfilen $ENV_FILE"
[ -f "$APP_DIR/package.json" ] || fail "finner ikke appen i $APP_DIR"

cd "$APP_DIR"

step "Henter siste kode fra git"
git pull --ff-only

step "Installerer avhengigheter (npm ci)"
npm ci

step "Laster miljøvariabler fra $ENV_FILE"
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

step "Bygger produksjonsbygget"
npm run build

step "Kjører databasemigreringer"
npm run db:migrate

step "Restarter tjenesten $SERVICE"
sudo systemctl restart "$SERVICE"

step "Sjekker helsetilstand på $HEALTH_URL"
for attempt in $(seq 1 30); do
  if body="$(curl -fsS "$HEALTH_URL" 2>/dev/null)" && printf '%s' "$body" | grep -q '"status":"ok"'; then
    printf 'Appen svarer: %s\n' "$body"
    printf '\nDeploy fullført.\n'
    exit 0
  fi
  sleep 2
done

fail "helsesjekken svarte ikke ok etter 60 sekunder. Se: journalctl -u $SERVICE -n 100"
