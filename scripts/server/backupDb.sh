#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/booking}"
ENV_FILE="${ENV_FILE:-/etc/booking/booking.env}"
KEEP_DAYS="${KEEP_DAYS:-30}"

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

# Turn DATABASE_URL (mysql://user:pass@host:port/db) into a client config.
cnf="$(python3 - <<'PY'
import os
from urllib.parse import urlparse, unquote
u = urlparse(os.environ["DATABASE_URL"])
pw = unquote(u.password or "").replace("\\", "\\\\").replace('"', '\\"')
print("[client]")
print(f"user={unquote(u.username or '')}")
print(f'password="{pw}"')
print(f"host={u.hostname or 'localhost'}")
print(f"port={u.port or 3306}")
PY
)"
DATABASE="$(python3 -c 'import os;from urllib.parse import urlparse;print(urlparse(os.environ["DATABASE_URL"]).path.lstrip("/"))')"

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/$DATABASE-$(date +%F).sql.gz"

mysqldump --defaults-extra-file=<(printf '%s\n' "$cnf") \
  --single-transaction "$DATABASE" | gzip >"$file"

find "$BACKUP_DIR" -name '*.sql.gz' -mtime "+$KEEP_DAYS" -delete
printf 'Skrev sikkerhetskopi: %s\n' "$file"