#!/bin/sh
# Saves the database and the uploaded photos, then removes copies older than KEEP_DAYS.
#   DATABASE_URL  the database to save
#   DATA_DIR      the folder with "uploads" in it
#   BACKUP_DIR    where the copies go. Copy this folder to another place too: a copy on the same server is lost with the server.
set -eu
: "${DATABASE_URL:?}" "${DATA_DIR:?}" "${BACKUP_DIR:?}"
KEEP_DAYS="${KEEP_DAYS:-14}"
name="$(date +%Y-%m-%d-%H%M%S)"
mkdir -p "$BACKUP_DIR" "$DATA_DIR/uploads"
# written under another name first, so a half-finished copy never looks like a good one
pg_dump --format=custom --no-owner --file="$BACKUP_DIR/.part-$name.dump" "$DATABASE_URL"
pg_restore --list "$BACKUP_DIR/.part-$name.dump" > /dev/null
tar -czf "$BACKUP_DIR/.part-$name.photos.tgz" -C "$DATA_DIR" uploads
mv "$BACKUP_DIR/.part-$name.photos.tgz" "$BACKUP_DIR/hub-$name.photos.tgz"
mv "$BACKUP_DIR/.part-$name.dump" "$BACKUP_DIR/hub-$name.dump"
find "$BACKUP_DIR" -maxdepth 1 -name 'hub-*' -mtime "+$KEEP_DAYS" -exec rm -f {} +
find "$BACKUP_DIR" -maxdepth 1 -name '.part-*' -mtime +1 -exec rm -f {} +
echo "saved $BACKUP_DIR/hub-$name.dump"
