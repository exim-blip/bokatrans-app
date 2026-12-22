#!/usr/bin/env bash
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
# Dipanggil oleh deploy.sh / deploy.ps1 setelah paket rilis diunggah.
#
# Variabel lingkungan:
#   DEPLOY_PATH          folder aplikasi relatif terhadap home, default: bokatrans-app
#   DEPLOY_NODE_VERSION  versi Node.js di cPanel, default: 24
#   BACKUP_KEEP          jumlah cadangan versi lama yang disimpan, default: 5
#                        (disimpan di ~/bokatrans-backups/<DEPLOY_PATH>/<tanggal-jam>)
#
# Yang TIDAK pernah ditimpa: .env, data/, tmp/, node_modules/, dan file apa pun
# yang tidak ada di dalam paket rilis.

set -eu

DEPLOY_PATH="${DEPLOY_PATH:-bokatrans-app}"
DEPLOY_NODE_VERSION="${DEPLOY_NODE_VERSION:-24}"

mkdir -p "$DEPLOY_PATH"
cd "$DEPLOY_PATH"

# Aktifkan environment Node.js milik cPanel (dibuat oleh menu "Setup Node.js App").
ACTIVATE=""
for candidate in "$HOME/nodevenv/$DEPLOY_PATH/$DEPLOY_NODE_VERSION/bin/activate" \
                 "$HOME"/nodevenv/*/*/bin/activate; do
  if [ -f "$candidate" ]; then
    ACTIVATE="$candidate"
    break
  fi
done
if [ -n "$ACTIVATE" ]; then
  echo "    memakai Node env: $ACTIVATE"
  # Skrip activate bawaan cPanel membaca variabel yang belum tentu ada
  # (CL_VIRTUAL_ENV), jadi "set -u" dimatikan sementara agar tidak dianggap error.
  set +u
  # shellcheck disable=SC1090
  . "$ACTIVATE"
  set -u
else
  echo "    PERINGATAN: environment Node.js cPanel tidak ditemukan" >&2
fi

# 1) Ekstrak ke folder sementara, jangan sentuh aplikasi yang sedang jalan.
rm -rf tmp/release
mkdir -p tmp/release
tar -xzf release.tar.gz -C tmp/release
rm -f release.tar.gz

if [ ! -f tmp/release/server.js ]; then
  echo "    GAGAL: server.js tidak ada di dalam paket rilis" >&2
  exit 1
fi
if [ ! -f tmp/release/dist/index.html ]; then
  echo "    GAGAL: dist/index.html tidak ada di dalam paket rilis" >&2
  exit 1
fi

# 2) Pasang dependency lebih dulu (sebelum menukar file aplikasi), supaya bila
#    npm gagal, aplikasi lama tetap berjalan. npm install hanya menambah paket,
#    tidak pernah menyentuh data/ atau .env.
file_hash() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    md5sum "$1" | cut -d' ' -f1
  fi
}
NEW_HASH="$(file_hash tmp/release/package.json)"
OLD_HASH="$(cat .deploy-package-hash 2>/dev/null || echo '')"

if [ "$NEW_HASH" != "$OLD_HASH" ]; then
  if command -v npm >/dev/null 2>&1; then
    echo "    package.json berubah -> menjalankan npm install"
    cp -f package.json tmp/package.json.old 2>/dev/null || true
    cp -f tmp/release/package.json ./package.json
    cp -f tmp/release/package-lock.json ./package-lock.json
    if ! npm install --omit=dev --no-audit --no-fund; then
      echo "    GAGAL: npm install tidak berhasil, mengembalikan package.json lama" >&2
      if [ -f tmp/package.json.old ]; then
        cp -f tmp/package.json.old ./package.json
      fi
      rm -f tmp/package.json.old
      exit 1
    fi
    rm -f tmp/package.json.old
    printf '%s' "$NEW_HASH" > .deploy-package-hash
  else
    echo "    PERINGATAN: npm tidak ditemukan, dependency tidak diperbarui" >&2
  fi
else
  echo "    package.json tidak berubah -> dependency dilewati"
fi

# 3) Backup versi yang sedang berjalan sebelum ditimpa, supaya bisa dikembalikan
#    bila rilis baru bermasalah. Disimpan di luar folder aplikasi agar tidak
#    tercampur paket rilis. Simpan BACKUP_KEEP versi terakhir.
BACKUP_KEEP="${BACKUP_KEEP:-5}"
BACKUP_ROOT="$HOME/bokatrans-backups/$DEPLOY_PATH"
BACKUP_DIR="$BACKUP_ROOT/$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
if [ -f server.js ]; then
  cp -p server.js "$BACKUP_DIR/server.js"
fi
if [ -d dist ]; then
  cp -Rp dist "$BACKUP_DIR/dist"
fi
if [ -f package.json ]; then
  cp -p package.json "$BACKUP_DIR/package.json"
fi
echo "    cadangan versi lama -> $BACKUP_DIR"

# Retensi: hapus cadangan paling lama, sisakan $BACKUP_KEEP terbaru.
if [ -d "$BACKUP_ROOT" ]; then
  ls -1dt "$BACKUP_ROOT"/*/ 2>/dev/null | tail -n "+$((BACKUP_KEEP + 1))" | while IFS= read -r old; do
    rm -rf "$old"
  done
fi

# 4) Tukar file aplikasi. dist lama dipindah dulu (bukan langsung dihapus),
#    supaya masih bisa dikembalikan bila terjadi kegagalan di tengah jalan.
cp -f tmp/release/server.js ./server.js
rm -rf tmp/dist-old
if [ -d dist ]; then
  mv dist tmp/dist-old
fi
mv tmp/release/dist ./dist
rm -rf tmp/dist-old
rm -rf tmp/release

# 5) Sentuh restart.txt supaya Passenger/cPanel memuat ulang aplikasi.
mkdir -p tmp data
touch tmp/restart.txt
echo "    selesai pada $(date -u +%Y-%m-%dT%H:%M:%SZ)"
