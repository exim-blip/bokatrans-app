#!/usr/bin/env bash
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
#
# Memulihkan database dari file backup hasil scripts/backup/backup-db.sh.
#
# Pemakaian:
#   bash scripts/backup/restore-db.sh --list
#   bash scripts/backup/restore-db.sh <file.sql.gz|terbaru>
#
# Skrip ini SELALU membuat backup pengaman sebelum menimpa database, sehingga
# kesalahan memilih file tidak berakibat kehilangan data permanen.

set -u

APP_DIR="${BOKATRANS_APP_DIR:-$HOME/bokatrans-app}"
HTACCESS="${BOKATRANS_HTACCESS:-$HOME/public_html/.htaccess}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/bokatrans-backups/database}"

CONF="${BOKATRANS_BACKUP_CONF:-$HOME/.bokatrans-backup.conf}"
if [ -f "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
fi

env_from_htaccess() {
  [ -f "$HTACCESS" ] || return 1
  sed -n "s/^[[:space:]]*SetEnv[[:space:]]\+$1[[:space:]]\+//p" "$HTACCESS" | head -n 1 | tr -d '\r'
}

MYSQL_HOST="${MYSQL_HOST:-$(env_from_htaccess MYSQL_HOST || true)}"
MYSQL_PORT="${MYSQL_PORT:-$(env_from_htaccess MYSQL_PORT || true)}"
MYSQL_USER="${MYSQL_USER:-$(env_from_htaccess MYSQL_USER || true)}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-$(env_from_htaccess MYSQL_PASSWORD || true)}"
MYSQL_DATABASE="${MYSQL_DATABASE:-$(env_from_htaccess MYSQL_DATABASE || true)}"

MYSQL_HOST="${MYSQL_HOST:-localhost}"
MYSQL_PORT="${MYSQL_PORT:-3306}"

if [ -z "$MYSQL_DATABASE" ] || [ -z "$MYSQL_USER" ]; then
  echo "GAGAL: kredensial MySQL tidak lengkap (lihat $HTACCESS)." >&2
  exit 1
fi

if [ "${1:-}" = "--list" ] || [ -z "${1:-}" ]; then
  echo "Backup tersedia di $BACKUP_DIR (terbaru di atas):"
  find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -printf '%T@ %TY-%Tm-%Td %TH:%TM  %s bytes  %p\n' 2>/dev/null \
    | sort -rn | cut -d' ' -f2- | sed 's/^/  /'
  echo
  echo "Pulihkan dengan: bash scripts/backup/restore-db.sh <nama-file>"
  exit 0
fi

SOURCE="$1"
if [ "$SOURCE" = "terbaru" ]; then
  SOURCE="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -n 1 | cut -d' ' -f2-)"
fi

if [ -z "$SOURCE" ] || [ ! -f "$SOURCE" ]; then
  echo "GAGAL: file backup '$1' tidak ditemukan." >&2
  exit 1
fi

if ! gzip -t "$SOURCE" 2>/dev/null; then
  echo "GAGAL: $SOURCE rusak (gzip -t tidak lolos)." >&2
  exit 1
fi

export MYSQL_PWD="$MYSQL_PASSWORD"

SAFETY="$BACKUP_DIR/${MYSQL_DATABASE}_SEBELUM-RESTORE_$(date '+%Y%m%d-%H%M%S').sql.gz"
echo "1/3 Membuat backup pengaman kondisi saat ini -> $SAFETY"
if ! mysqldump --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" \
  --single-transaction --quick --skip-lock-tables --default-character-set=utf8mb4 \
  --databases "$MYSQL_DATABASE" | gzip -9 >"$SAFETY"; then
  rm -f "$SAFETY"
  echo "GAGAL: backup pengaman tidak berhasil; restore dibatalkan." >&2
  exit 1
fi

echo "2/3 Memulihkan $SOURCE"
if ! gzip -dc "$SOURCE" | mysql --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER"; then
  echo "GAGAL: restore tidak selesai. Backup pengaman ada di $SAFETY" >&2
  exit 1
fi

echo "3/3 Menyegarkan aplikasi"
mkdir -p "$APP_DIR/tmp"
touch "$APP_DIR/tmp/restart.txt"

echo "Selesai. Database $MYSQL_DATABASE dipulihkan dari $SOURCE"
echo "Setelah aplikasi hidup kembali, jalankan pemeriksaan:"
echo "  bash $APP_DIR/scripts/backup/verify-db.sh"
