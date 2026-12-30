#!/usr/bin/env bash
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
#
# Memeriksa kondisi backup database BOKATRANS: jadwal cron, file terbaru,
# umur backup, dan jumlah baris tiap tabel di database yang sedang aktif.
# Jalankan setelah deploy atau setelah restore untuk memastikan semuanya utuh.

set -u

APP_DIR="${BOKATRANS_APP_DIR:-$HOME/bokatrans-app}"
HTACCESS="${BOKATRANS_HTACCESS:-$HOME/public_html/.htaccess}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/bokatrans-backups/database}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
LOG_FILE="${BOKATRANS_BACKUP_LOG:-$HOME/bokatrans-backups/backup-db.log}"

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

echo "=== 1. Cron Job ==="
if command -v crontab >/dev/null 2>&1; then
  CRON_LINES="$(crontab -l 2>/dev/null | grep -F 'bokatrans-db-backup' || true)"
  if [ -n "$CRON_LINES" ]; then
    printf '%s\n' "$CRON_LINES" | sed 's/^/  /'
  else
    echo "  BELUM ADA. Pasang dengan: bash $APP_DIR/scripts/backup/install-cron.sh"
  fi
else
  echo "  crontab tidak tersedia; atur lewat cPanel -> Cron Jobs."
fi
echo "  Waktu server sekarang: $(date '+%Y-%m-%d %H:%M:%S %Z')"

echo
echo "=== 2. File backup ==="
if [ -d "$BACKUP_DIR" ]; then
  COUNT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" | wc -l | tr -d ' ')"
  echo "  Folder : $BACKUP_DIR"
  echo "  Jumlah : $COUNT file (retensi $KEEP_DAYS hari)"
  echo "  Terbaru:"
  find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -printf '    %TY-%Tm-%Td %TH:%TM  %8s bytes  %f\n' 2>/dev/null \
    | sort -r | head -n 5
  OLD="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -mtime "+$KEEP_DAYS" | wc -l | tr -d ' ')"
  if [ "$OLD" -gt 0 ]; then
    echo "  PERINGATAN: $OLD file sudah melewati $KEEP_DAYS hari dan belum terhapus."
  fi
  LEFT="$(df -h "$BACKUP_DIR" | tail -n 1 | awk '{print $4}')"
  echo "  Ruang disk tersisa: $LEFT"
else
  echo "  Folder $BACKUP_DIR belum ada."
fi

echo
echo "=== 3. Log backup terakhir ==="
if [ -f "$LOG_FILE" ]; then
  tail -n 6 "$LOG_FILE" | sed 's/^/  /'
else
  echo "  Belum ada log di $LOG_FILE."
fi

echo
echo "=== 4. Jumlah baris tabel di database aktif ==="
if [ -z "$MYSQL_DATABASE" ] || [ -z "$MYSQL_USER" ]; then
  echo "  Dilewati: kredensial MySQL tidak ditemukan."
  exit 0
fi
export MYSQL_PWD="$MYSQL_PASSWORD"
mysql --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" -N -B "$MYSQL_DATABASE" -e "
SELECT 'cms_users', COUNT(*) FROM cms_users
UNION ALL SELECT 'cms_plan_shipments', COUNT(*) FROM cms_plan_shipments
UNION ALL SELECT 'cms_shipments', COUNT(*) FROM cms_shipments
UNION ALL SELECT 'cms_shipment_containers', COUNT(*) FROM cms_shipment_containers
UNION ALL SELECT 'cms_shipment_items', COUNT(*) FROM cms_shipment_items
UNION ALL SELECT 'cms_kepabeanan', COUNT(*) FROM cms_kepabeanan
UNION ALL SELECT 'cms_surat_jalan', COUNT(*) FROM cms_surat_jalan
UNION ALL SELECT 'cms_invoices', COUNT(*) FROM cms_invoices
UNION ALL SELECT 'cms_alamat_gudang', COUNT(*) FROM cms_alamat_gudang
UNION ALL SELECT 'cms_alamat_penagihan', COUNT(*) FROM cms_alamat_penagihan
UNION ALL SELECT 'cms_activity_logs', COUNT(*) FROM cms_activity_logs
UNION ALL SELECT 'cms_accounting_accounts', COUNT(*) FROM cms_accounting_accounts
UNION ALL SELECT 'cms_accounting_entries', COUNT(*) FROM cms_accounting_entries;" 2>&1 | sed 's/^/  /'
