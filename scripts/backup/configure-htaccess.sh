#!/bin/bash
# Menambahkan SetEnv backup database ke ~/public_html/.htaccess tanpa duplikasi.
set -euo pipefail

HT="$HOME/public_html/.htaccess"
BACKUP_DIR="$HOME/bokatrans-backups/database"

if [ ! -f "$HT" ]; then
  echo "GAGAL: $HT tidak ditemukan"
  exit 1
fi

cp -f "$HT" "$HT.bak-$(date '+%Y%m%d-%H%M%S')"
echo "Cadangan .htaccess dibuat."

# Hapus baris lama untuk variabel ini supaya tidak menumpuk.
TMP="$(mktemp)"
grep -v -E '^[[:space:]]*SetEnv[[:space:]]+DB_BACKUP_(DIR|HOUR|MINUTE|KEEP_DAYS|ENABLED)([[:space:]]|$)' "$HT" > "$TMP" || true

{
  cat "$TMP"
  echo ''
  echo '# Backup database harian (dipakai server/backup.ts)'
  echo 'SetEnv DB_BACKUP_ENABLED true'
  echo 'SetEnv DB_BACKUP_HOUR 19'
  echo 'SetEnv DB_BACKUP_MINUTE 0'
  echo 'SetEnv DB_BACKUP_KEEP_DAYS 7'
  echo "SetEnv DB_BACKUP_DIR $BACKUP_DIR"
} > "$HT"

rm -f "$TMP"
mkdir -p "$BACKUP_DIR"

echo "--- Baris DB_BACKUP di .htaccess ---"
grep -n 'DB_BACKUP' "$HT"
