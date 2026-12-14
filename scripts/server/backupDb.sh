#!/usr/bin/env bash
#
# Nightly database backup. Installed on the server as a copy outside the repo,
# for example /usr/local/bin/backupDb.sh, and run from root's crontab:
#
#   30 2 * * * /usr/local/bin/backupDb.sh
#
# Credentials live in /etc/booking/backup.cnf (mode 600), never here.

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/booking}"
DUMP_CNF="${DUMP_CNF:-/etc/booking/backup.cnf}"
DATABASE="${DATABASE:-raadgiver}"
KEEP_DAYS="${KEEP_DAYS:-30}"

mkdir -p "$BACKUP_DIR"

file="$BACKUP_DIR/$DATABASE-$(date +%F).sql.gz"

mysqldump --single-transaction --defaults-extra-file="$DUMP_CNF" "$DATABASE" |
  gzip >"$file"

# Rotate old files so the disk does not fill up.
find "$BACKUP_DIR" -name '*.sql.gz' -mtime "+$KEEP_DAYS" -delete

printf 'Skrev sikkerhetskopi: %s\n' "$file"
