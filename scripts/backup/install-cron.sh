#!/usr/bin/env bash
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
#
# Memasang (atau memperbarui) Cron Job harian untuk backup database BOKATRANS.
# Aman dijalankan berulang kali: baris cron lama untuk skrip ini akan diganti,
# baris cron lain milik Anda tidak pernah disentuh.
#
# Pemakaian:
#   bash scripts/backup/install-cron.sh              # default: setiap hari 19:00
#   BACKUP_CRON_HOUR=2 bash scripts/backup/install-cron.sh
#   bash scripts/backup/install-cron.sh --uninstall  # hapus cron backup

set -u

APP_DIR="${BOKATRANS_APP_DIR:-$HOME/bokatrans-app}"
SCRIPT="$APP_DIR/scripts/backup/backup-db.sh"
LOG_FILE="${BOKATRANS_BACKUP_LOG:-$HOME/bokatrans-backups/backup-db.log}"
CRON_HOUR="${BACKUP_CRON_HOUR:-19}"
CRON_MINUTE="${BACKUP_CRON_MINUTE:-0}"
MARKER="# bokatrans-db-backup"

if [ "${1:-}" = "--uninstall" ]; then
  if ! command -v crontab >/dev/null 2>&1; then
    echo "crontab tidak tersedia di server ini." >&2
    exit 1
  fi
  crontab -l 2>/dev/null | grep -vF "$MARKER" | crontab -
  echo "Cron backup database dihapus."
  exit 0
fi

if [ ! -f "$SCRIPT" ]; then
  echo "GAGAL: $SCRIPT tidak ditemukan. Pastikan aplikasi sudah ter-deploy." >&2
  exit 1
fi

if ! command -v crontab >/dev/null 2>&1; then
  echo "GAGAL: crontab tidak tersedia. Pasang lewat cPanel -> Cron Jobs, atau minta" >&2
  echo "       penyedia hosting mengaktifkan cron untuk akun ini." >&2
  exit 1
fi

if ! [[ "$CRON_HOUR" =~ ^[0-9]{1,2}$ ]] || [ "$CRON_HOUR" -gt 23 ]; then
  echo "GAGAL: BACKUP_CRON_HOUR harus 0-23, saat ini: $CRON_HOUR" >&2
  exit 1
fi
if ! [[ "$CRON_MINUTE" =~ ^[0-9]{1,2}$ ]] || [ "$CRON_MINUTE" -gt 59 ]; then
  echo "GAGAL: BACKUP_CRON_MINUTE harus 0-59, saat ini: $CRON_MINUTE" >&2
  exit 1
fi

mkdir -p "$(dirname "$LOG_FILE")"
chmod +x "$SCRIPT" 2>/dev/null || true

LINE="$CRON_MINUTE $CRON_HOUR * * * /bin/bash \"$SCRIPT\" >> \"$LOG_FILE\" 2>&1 $MARKER"

CURRENT="$(crontab -l 2>/dev/null || true)"
# Buang baris backup lama, lalu tambahkan baris baru di akhir.
FILTERED="$(printf '%s\n' "$CURRENT" | grep -vF "$MARKER" | sed '/^[[:space:]]*$/d' || true)"
{
  [ -n "$FILTERED" ] && printf '%s\n' "$FILTERED"
  printf '%s\n' "$LINE"
} | crontab -

echo "Cron backup database terpasang:"
echo "  $LINE"
echo
echo "Daftar cron saat ini:"
crontab -l 2>/dev/null | sed 's/^/  /'
