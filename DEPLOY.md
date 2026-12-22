# Deploy otomatis BOKATRANS ke bokamuaratransco.web-id.id

Setiap kali Anda `git push` ke branch `main`, GitHub akan:

1. **Build** aplikasi (`npm ci` → type-check → `npm run build:cpanel`)
2. **Menunggu persetujuan Anda** (tombol *Approve* di GitHub)
3. **Mengirim** hasil build ke cPanel lewat SSH
4. **Restart** aplikasi otomatis

Tidak ada lagi backup manual + upload ulang.

---

## 1. Buat kunci SSH khusus deploy

Jalankan di PowerShell (Windows) pada komputer Anda:

```powershell
# Folder .ssh harus ada lebih dulu, kalau tidak ssh-keygen akan gagal.
New-Item -ItemType Directory -Force -Path "$HOME\.ssh" | Out-Null
ssh-keygen -t ed25519 -C "bokatrans-deploy" -f "$HOME\.ssh\bokatrans_deploy" -N '""'
```

Akan terbentuk dua file:

- `C:\Users\<Anda>\.ssh\bokatrans_deploy` → **private key** (untuk GitHub, rahasia)
- `C:\Users\<Anda>\.ssh\bokatrans_deploy.pub` → **public key** (untuk cPanel)

> Biarkan **passphrase kosong** saat membuat kunci. GitHub Actions berjalan otomatis
> tanpa manusia, jadi kunci ber-passphrase tidak bisa dipakai.

## 2. Pasang public key di cPanel

1. Login cPanel → menu **SSH Access** (atau **Terminal** / **Manage SSH Keys**)
2. **Import Key** → isi:
   - **Name**: `bokatrans_deploy`
   - **Public Key**: tempel isi file `bokatrans_deploy.pub`
   - **Private Key**: **kosongkan**
   - **Passphrase**: **kosongkan**
3. Kembali ke **Manage SSH Keys** → klik **Manage** → **Authorize** untuk key tersebut

> Jika cPanel Anda tidak punya menu SSH Access, berarti SSH belum aktif — hubungi penyedia hosting Anda (`web-id.id`).

## 3. Catat informasi server

| Yang dibutuhkan | Nilai untuk akun Anda | Cara tahu |
|---|---|---|
| Host SSH | `194.233.65.45` | Dari menu SSH Access / email hosting |
| User SSH | `cp0fnix8790` | Username login cPanel |
| Port SSH | `22` | Dari menu SSH Access |
| Folder aplikasi | `bokatrans-app` | Nama Application root di *Setup Node.js App* |
| Versi Node | `24` | Versi di *Setup Node.js App* |

Tes koneksi (harus muncul `BERHASIL`):

```powershell
ssh -i "$HOME\.ssh\bokatrans_deploy" -p 22 cp0fnix8790@194.233.65.45 "echo BERHASIL"
```

## 4. Isi Secrets di GitHub

Buka repo **exim-blip/bokatrans-app** → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Name | Value | Wajib |
|---|---|---|
| `SSH_HOST` | `194.233.65.45` | ✅ |
| `SSH_USER` | `cp0fnix8790` | ✅ |
| `SSH_PRIVATE_KEY` | **seluruh isi** file `bokatrans_deploy` (termasuk baris `-----BEGIN...` dan `...END-----`) | ✅ |
| `SSH_PORT` | `22` | opsional (default 22) |
| `APP_DIR` | `bokatrans-app` | opsional (default `bokatrans-app`) |
| `NODE_VERSION` | `24` | opsional (default `24`) |

## 5. Buat Environment "production" dengan persetujuan

**Settings** → **Environments** → **New environment** → nama: `production` → **Configure environment**

- Centang **Required reviewers** → tambahkan akun Anda sendiri
- (Opsional) centang **Deployment branches** → pilih `main`

Setelah ini, setiap deploy **berhenti menunggu** sampai Anda klik:

**Actions** → pilih workflow yang berjalan → **Review deployments** → centang `production` → **Approve and deploy**

## 6. Jalankan deploy pertama

```powershell
git add .
git commit -m "Tambah deploy otomatis ke cPanel"
git push origin main
```

Lalu buka tab **Actions** di GitHub dan setujui deploy-nya.

## 7. Deploy manual dari komputer (opsional)

Cara paling mudah di Windows — satu perintah, otomatis build + kirim + restart:

```powershell
cd "D:\BOKA MUARA TRANSCO\bokatrans-app\bokatrans-app"
.\scripts\deploy\deploy.ps1 -ServerHost 194.233.65.45 -User cp0fnix8790
```

Parameter lain yang bisa ditambah:

```powershell
.\scripts\deploy\deploy.ps1 `
  -ServerHost 194.233.65.45 `
  -User cp0fnix8790 `
  -Port 22 `
  -AppDir bokatrans-app `
  -NodeVersion 24 `
  -KeyPath "$HOME\.ssh\bokatrans_deploy" `
  -SkipBuild          # lewati build, pakai dist/ yang sudah ada
```

Kalau ingin memakai Git Bash / Linux / macOS:

```bash
DEPLOY_HOST=194.233.65.45 \
DEPLOY_USER=cp0fnix8790 \
DEPLOY_PATH=bokatrans-app \
DEPLOY_NODE_VERSION=24 \
bash scripts/deploy/deploy.sh
```

## 8. Isi folder deploy

```text
.github/workflows/deploy-cpanel.yml   alur otomatis di GitHub (build -> approve -> deploy)
scripts/deploy/deploy.sh              pengirim dari Linux/macOS/Git Bash
scripts/deploy/deploy.ps1             pengirim dari Windows PowerShell
scripts/deploy/remote-deploy.sh       dijalankan DI server cPanel (ekstrak + restart)
.env.example                          contoh konfigurasi, untuk referensi lokal
.gitattributes                        memaksa skrip .sh berakhir LF (wajib untuk Linux)
DEPLOY.md                             panduan ini
```

---

## Keamanan & data Anda

| Hal | Status |
|---|---|
| File `.env` di hosting | **Tidak pernah** ditimpa |
| Folder `data/` (database JSON) | **Tidak pernah** ditimpa |
| Database MySQL | Tidak tersentuh sama sekali |
| File lain di folder aplikasi | Dibiarkan |
| Yang diganti | hanya `server.js`, `dist/`, `package.json`, `package-lock.json` |
| `node_modules` | Di-install ulang **hanya** bila `package.json` berubah |

## Jika terjadi masalah

| Gejala | Solusi |
|---|---|
| `Permission denied (publickey)` | Public key belum di-*Authorize* di cPanel |
| `Connection timed out` | Host/port SSH salah, atau IP GitHub diblokir firewall |
| Aplikasi tetap versi lama | Buka cPanel → **Setup Node.js App** → klik **Restart** |
| Halaman putih setelah deploy | Buka cPanel → **Setup Node.js App** → **Restart**; cek log stderr di sana |
| Error `dist/index.html tidak ada` | Build gagal — lihat log job *Build & verifikasi* di GitHub Actions |

## Cara kerja singkat

```mermaid
flowchart LR
    A[git push ke main] --> B[GitHub Actions: build]
    B --> C{Approve?}
    C -- Ya --> D[SSH: kirim rilis ke cPanel]
    C -- Tidak --> E[Batal, hosting tidak berubah]
    D --> F[Ekstrak ke tmp/release]
    F --> G[Validasi isi rilis]
    G --> H[Tukar server.js & dist/]
    H --> I[touch tmp/restart.txt]
    I --> J[Aplikasi restart dengan versi baru]
```

Skrip deploy sengaja dibuat **aman-gagal**: paket rilis diekstrak dan divalidasi di folder
`tmp/release` lebih dulu. Kalau `server.js` atau `dist/index.html` tidak ada di dalam paket,
skrip berhenti dan aplikasi lama di hosting **tidak diubah sama sekali**.
