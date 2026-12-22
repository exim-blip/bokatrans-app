#!/usr/bin/env sh
# DIJALANKAN DI SERVER cPanel (bukan di komputer Anda).
# Dipanggil oleh deploy.sh / deploy.ps1 setelah paket rilis diunggah.
#
# Variabel lingkungan:
#   DEPLOY_PATH          folder aplikasi relatif terhadap home, default: bokatrans-cms
#   DEPLOY_NODE_VERSION  versi Node.js di cPanel, default: 22
#
# Yang TIDAK pernah ditimpa: .env, data/, tmp/, node_modules/, dan file apa pun
# yang tidak ada di dalam paket rilis.

set -eu

DEPLOY_PATH="${DEPLOY_PATH:-bokatrans-cms}"
DEPLOY_NODE_VERSION="${DEPLOY_NODE_VERSION:-22}"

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
  . "$ACTIVATE"
fi

# 1) Ekstrak ke folder sementara, jangan sentuh aplikasi yang sedang jalan.
rm -rf tmp/release
mkdir -p tmp/release
tar xzf release.tar.gz -C tmp/release
rm -f release.tar.gz

if [ ! -f tmp/release/server.js ]; then
  echo "    GAGAL: server.js tidak ada di dalam paket rilis" >&2
  exit 1
fi
if [ ! -f tmp/release/dist/index.html ]; then
  echo "    GAGAL: dist/index.html tidak ada di dalam paket rilis" >&2
  exit 1
fi

# 2) Pasang dependency hanya bila daftar paket berubah, agar deploy tetap cepat.
file_hash() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    md5sum "$1" | cut -d' ' -f1
  fi
}
NEW_HASH="$(file_hash tmp/release/package.json)"
OLD_HASH="$(cat .deploy-package-hash 2>/dev/null || echo '')"

# 3) Tukar file (aplikasi hanya berhenti saat restart di akhir).
cp -f tmp/release/server.js ./server.js
cp -f tmp/release/package.json ./package.json
cp -f tmp/release/package-lock.json ./package-lock.json
rm -rf dist
mv tmp/release/dist ./dist
rm -rf tmp/release

if [ "$NEW_HASH" != "$OLD_HASH" ]; then
  if command -v npm >/dev/null 2>&1; then
    echo "    package.json berubah -> menjalankan npm install"
    npm install --omit=dev --no-audit --no-fund
    printf '%s' "$NEW_HASH" > .deploy-package-hash
  else
    echo "    PERINGATAN: npm tidak ditemukan, dependency tidak diperbarui" >&2
  fi
else
  echo "    package.json tidak berubah -> dependency dilewati"
fi

# 4) Sentuh restart.txt supaya Passenger/cPanel memuat ulang aplikasi.
mkdir -p tmp data
touch tmp/restart.txt
echo "    selesai pada $(date -u +%Y-%m-%dT%H:%M:%SZ)"
