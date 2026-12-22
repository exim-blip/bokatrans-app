#!/usr/bin/env sh
# Mengirim paket rilis BOKATRANS ke hosting cPanel lewat SSH lalu me-restart aplikasi.
#
# Dipakai oleh .github/workflows/deploy-cpanel.yml, dan bisa juga dijalankan manual:
#   DEPLOY_HOST=... DEPLOY_USER=... sh scripts/deploy/deploy.sh
#
# Variabel lingkungan:
#   DEPLOY_HOST          (wajib) hostname/IP server cPanel
#   DEPLOY_USER          (wajib) user SSH cPanel
#   DEPLOY_PATH          folder aplikasi relatif terhadap home, default: bokatrans-cms
#   DEPLOY_PORT          port SSH, default: 22
#   DEPLOY_KEY_PATH      lokasi private key, default: $HOME/.ssh/deploy_key
#   DEPLOY_NODE_VERSION  versi Node.js di cPanel, default: 22
#   RELEASE_ARCHIVE      paket rilis siap kirim; jika tidak ada, dibuat dari file lokal
#
# Yang TIDAK pernah ditimpa: .env, data/, tmp/, node_modules/, dan file apa pun
# yang tidak ada di dalam paket rilis.

set -eu

: "${DEPLOY_HOST:?DEPLOY_HOST wajib diisi}"
: "${DEPLOY_USER:?DEPLOY_USER wajib diisi}"

DEPLOY_PATH="${DEPLOY_PATH:-bokatrans-cms}"
DEPLOY_PORT="${DEPLOY_PORT:-22}"
DEPLOY_KEY_PATH="${DEPLOY_KEY_PATH:-$HOME/.ssh/deploy_key}"
DEPLOY_NODE_VERSION="${DEPLOY_NODE_VERSION:-22}"
RELEASE_ARCHIVE="${RELEASE_ARCHIVE:-release.tar.gz}"

REMOTE="${DEPLOY_USER}@${DEPLOY_HOST}"
SSH_OPTS="-i ${DEPLOY_KEY_PATH} -p ${DEPLOY_PORT} -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20"

if [ ! -f "$RELEASE_ARCHIVE" ]; then
  echo "==> Membuat paket rilis dari file lokal"
  tar czf "$RELEASE_ARCHIVE" server.js package.json package-lock.json dist
fi

echo "==> Menyiapkan folder di ${REMOTE}:${DEPLOY_PATH}"
# shellcheck disable=SC2029
ssh $SSH_OPTS "$REMOTE" "mkdir -p '${DEPLOY_PATH}' '${DEPLOY_PATH}/tmp' '${DEPLOY_PATH}/data'"

echo "==> Mengirim paket rilis"
# shellcheck disable=SC2029
ssh $SSH_OPTS "$REMOTE" "cat > '${DEPLOY_PATH}/release.tar.gz'" < "$RELEASE_ARCHIVE"

echo "==> Mengekstrak & me-restart aplikasi"
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
# shellcheck disable=SC2029
ssh $SSH_OPTS "$REMOTE" "DEPLOY_PATH='${DEPLOY_PATH}' NODE_VERSION='${DEPLOY_NODE_VERSION}' sh -s" \
  < "${SCRIPT_DIR}/remote-deploy.sh"

echo "==> Deploy selesai. Aplikasi akan restart otomatis."
