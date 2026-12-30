#!/usr/bin/env bash
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
#
# Backup seluruh database MySQL aplikasi BOKATRANS sekali jalan, lalu hapus
# file backup yang umurnya sudah melewati batas retensi. Dirancang untuk
# dipanggil Cron Job harian dari cPanel (lihat scripts/backup/README.md).
#
# Variabel lingkungan (opsional, semuanya punya nilai default):
#   BACKUP_DIR        folder penyimpanan backup, default: ~/bokatrans-backups/database
#   BACKUP_KEEP_DAYS  umur maksimal file backup dalam hari, default: 7
#   MYSQL_HOST        default: localhost
#   MYSQL_PORT        default: 3306
#   MYSQL_USER        default: dibaca dari ~/public_html/.htaccess
#   MYSQL_PASSWORD    default: dibaca dari ~/public_html/.htaccess
#   MYSQL_DATABASE    default: dibaca dari ~/public_html/.htaccess
#
# Contoh cron (setiap hari 19:00 waktu server):
#   0 19 * * * /bin/bash "$HOME/bokatrans-app/scripts/backup/backup-db.sh" >> "$HOME/bokatrans-backups/backup-db.log" 2>&1

set -u

# Nilai default dapat ditimpa dari file konfigurasi agar tidak perlu menyunting
# skrip ini dan baris cron tetap ringkas.
CONF="${BOKATRANS_BACKUP_CONF:-$HOME/.bokatrans-backup.conf}"
if [ -f "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
fi

HTACCESS="${BOKATRANS_HTACCESS:-$HOME/public_html/.htaccess}"

# Membaca SetEnv dari .htaccess. Dipakai sebagai sumber kredensial default
# supaya tidak ada kata sandi yang tertulis di dalam skrip ini.
env_from_htaccess() {
  [ -f "$HTACCESS" ] || return 1
  sed -n "s/^[[:space:]]*SetEnv[[:space:]]\+$1[[:space:]]\+//p" "$HTACCESS" | head -n 1 | tr -d '\r'
}

resolve_env() {
  local name="$1" value
  eval "value=\"\${$name:-}\""
  if [ -z "$value" ]; then
    value="$(env_from_htaccess "$name" || true)"
  fi
  printf '%s' "$value"
}

MYSQL_HOST="${MYSQL_HOST:-$(resolve_env MYSQL_HOST)}"
MYSQL_PORT="${MYSQL_PORT:-$(resolve_env MYSQL_PORT)}"
MYSQL_USER="${MYSQL_USER:-$(resolve_env MYSQL_USER)}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-$(resolve_env MYSQL_PASSWORD)}"
MYSQL_DATABASE="${MYSQL_DATABASE:-$(resolve_env MYSQL_DATABASE)}"

MYSQL_HOST="${MYSQL_HOST:-localhost}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/bokatrans-backups/database}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1"
}

# Semua pesan galat dikirim ke stderr supaya cron mengirim email hanya saat ada
# masalah, sementara stdout tetap berisi catatan operasi yang normal.
fail() {
  printf '[%s] GAGAL: %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >&2
  exit 1
}

if [ -z "$MYSQL_DATABASE" ] || [ -z "$MYSQL_USER" ]; then
  fail "Kredensial MySQL tidak lengkap. Isi MYSQL_DATABASE/MYSQL_USER di $CONF atau pastikan $HTACCESS memuat SetEnv keduanya."
fi

if ! command -v mysqldump >/dev/null 2>&1; then
  fail "mysqldump tidak ditemukan di PATH."
fi

if ! [[ "$BACKUP_KEEP_DAYS" =~ ^[0-9]+$ ]]; then
  fail "BACKUP_KEEP_DAYS harus berupa angka, saat ini: $BACKUP_KEEP_DAYS"
fi

mkdir -p "$BACKUP_DIR" || fail "Tidak bisa membuat folder $BACKUP_DIR"

# Kredensial lewat MYSQL_PWD, bukan argumen -p, supaya kata sandi tidak muncul
# di daftar proses yang bisa dibaca pengguna lain di server.
export MYSQL_PWD="$MYSQL_PASSWORD"

# --single-transaction: konsisten untuk InnoDB tanpa mengunci tabel, jadi
# aplikasi tetap bisa melayani pengguna selama proses backup.
DUMP_ARGS=(
  --host="$MYSQL_HOST"
  --port="$MYSQL_PORT"
  --user="$MYSQL_USER"
  --single-transaction
  --quick
  --skip-lock-tables
  --routines
  --events
  --triggers
  --default-character-set=utf8mb4
  --databases "$MYSQL_DATABASE"
)

STAMP="$(date '+%Y%m%d-%H%M%S')"
TARGET="$BACKUP_DIR/${MYSQL_DATABASE}_${STAMP}.sql.gz"
TEMP="$TARGET.part"

log "Mulai backup $MYSQL_DATABASE ke $TARGET"

# Tulis ke file .part lebih dulu; nama akhir hanya muncul setelah gzip selesai
# dan dump-nya valid, sehingga file setengah jadi tidak pernah dianggap backup.
ERRFILE="$TEMP.err"
if ! mysqldump "${DUMP_ARGS[@]}" 2>"$ERRFILE" | gzip -9 >"$TEMP"; then
  ERRM="$(head -n 3 "$ERRFILE" 2>/dev/null | tr '\n' ' ')"
  rm -f "$TEMP" "$ERRFILE"
  fail "mysqldump gagal. ${ERRM}"
fi
rm -f "$ERRFILE"

# gzip -t memastikan arsip tidak terpotong, dan pola CREATE TABLE memastikan
# dump benar-benar berisi skema — dua penjaga terhadap backup yang tampak ada
# tetapi tidak bisa dipakai saat dibutuhkan.
if ! gzip -t "$TEMP" 2>/dev/null; then
  rm -f "$TEMP"
  fail "Hasil backup rusak (gzip -t tidak lolos)."
fi

TABLE_COUNT="$(gzip -dc "$TEMP" | grep -c '^CREATE TABLE' || true)"
if [ "${TABLE_COUNT:-0}" -lt 1 ]; then
  rm -f "$TEMP"
  fail "Hasil backup tidak memuat satu pun CREATE TABLE; backup dibatalkan."
fi

mv -f "$TEMP" "$TARGET"
SIZE="$(du -h "$TARGET" | cut -f1)"
log "Backup selesai: $TARGET ($SIZE, $TABLE_COUNT tabel)"

# Retensi dihitung dari umur berkas (mtime), bukan selisih hari kalender,
# sehingga backup yang sempat terlewat tetap dihapus pada waktunya.
# Sengaja tidak memakai process substitution (`< <(...)`) karena CageFS di
# sebagian server cPanel tidak menyediakan /dev/fd sehingga gagal.
OLD_LIST="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" -mtime "+$BACKUP_KEEP_DAYS" -print)"
DELETED=0
if [ -n "$OLD_LIST" ]; then
  DELETED="$(printf '%s\n' "$OLD_LIST" | grep -c . || true)"
  printf '%s\n' "$OLD_LIST" | while IFS= read -r old; do
    [ -n "$old" ] && rm -f "$old"
  done
fi

if [ "${DELETED:-0}" -gt 0 ]; then
  log "Retensi: $DELETED backup lebih tua dari $BACKUP_KEEP_DAYS hari dihapus."
else
  log "Retensi: tidak ada backup yang melewati $BACKUP_KEEP_DAYS hari."
fi

# Bersihkan sisa file .part dari percobaan yang gagal sebelumnya (misal server
# mati di tengah proses) agar tidak menumpuk tanpa batas.
find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.part' -mtime +1 -delete 2>/dev/null || true

log "Selesai. Total backup tersimpan: $(find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" | wc -l | tr -d ' ')"
