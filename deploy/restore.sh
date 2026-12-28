#!/bin/sh
# Puts a saved copy back. It replaces everything in the database, so stop the app first.
#   restore.sh /backups/hub-2026-12-28-030000
set -eu
: "${DATABASE_URL:?}" "${DATA_DIR:?}"
copy="${1:?Which copy? Give its path without .dump at the end}"
test -f "$copy.dump" && test -f "$copy.photos.tgz"
# all or nothing: when something goes wrong, the database stays as it was
pg_restore --clean --if-exists --no-owner --single-transaction --exit-on-error --dbname="$DATABASE_URL" "$copy.dump"
tar -xzf "$copy.photos.tgz" -C "$DATA_DIR"
echo "restored $copy"
