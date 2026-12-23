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
| `BACKUP_KEEP` | `5` | opsional — jumlah cadangan versi lama yang disimpan di server |

> `BACKUP_KEEP` dipakai oleh `scripts/deploy/remote-deploy.sh` **di server**. Kalau ingin
> diubah lewat GitHub Actions, tambahkan sebagai secret/variable dan teruskan di blok `env:`
> langkah deploy. Nilai default `5` sudah cukup untuk sebagian besar kasus.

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
scripts/deploy/remote-deploy.sh       dijalankan DI server cPanel (backup + ekstrak + restart)
.env.example                          contoh konfigurasi, untuk referensi lokal
.gitattributes                        memaksa skrip .sh berakhir LF (wajib untuk Linux)
DEPLOY.md                             panduan ini
```

## 9. Cadangan otomatis di server

Setiap kali deploy berjalan, `remote-deploy.sh` **membuat cadangan versi lama lebih dulu**
sebelum menimpa apa pun:

```text
~/bokatrans-backups/<APP_DIR>/<YYYYMMDD-HHMMSS>/
    server.js        versi yang sedang berjalan sebelum deploy
    dist/            seluruh folder hasil build
    package.json
```

- Waktu memakai **UTC** agar tidak bentrok antar zona waktu.
- Folder cadangan sengaja diletakkan **di luar** folder aplikasi supaya tidak
  tercampur paket rilis dan tidak ikut terhapus oleh pembersihan `tmp/`.
- Retensi default **5 cadangan terbaru** (`BACKUP_KEEP`); yang lebih lama dihapus otomatis.
- Cadangan ini **tidak** memuat `data/`, `.env`, atau `node_modules` — data Anda tidak digandakan
  dan tidak pernah ditimpa.

### Mengembalikan versi lama

Kalau rilis baru bermasalah, login SSH lalu:

```bash
ssh -i "$HOME\.ssh\bokatrans_deploy" cp0fnix8790@194.233.65.45

# lihat daftar cadangan, terbaru di atas
ls -1dt ~/bokatrans-backups/bokatrans-app/*/

# pilih satu, lalu kembalikan
BACKUP=~/bokatrans-backups/bokatrans-app/20251223-101500
cd ~/bokatrans-app
cp -f "$BACKUP/server.js" ./server.js
rm -rf dist && cp -R "$BACKUP/dist" ./dist
touch tmp/restart.txt
```

Aplikasi akan restart dengan versi tersebut. Tidak perlu `npm install` kecuali
`package.json` di cadangan itu berbeda dari yang sekarang.

## 10. ⚠️ Penting: jaga git tetap sinkron dengan server

Deploy ini **mengganti `server.js` dan `dist/` di hosting dengan hasil build dari git**.
Artinya: **apa pun yang hanya ada di hosting dan tidak ada di git akan hilang saat deploy.**

Pelajaran dari kejadian nyata: pernah ada versi yang di-upload langsung ke hosting (bukan lewat
git), sehingga hosting memuat fitur yang **tidak ada di repo**. Saat deploy pertama dijalankan,
fitur tersebut hilang dan aplikasi harus dipulihkan dari cadangan.

**Aturan praktis:**

1. **Semua perubahan harus masuk git.** Jangan pernah meng-upload `server.js`/`dist/` manual ke
   hosting tanpa menyalin sumbernya ke repo.
2. **Sebelum push, bandingkan dengan hosting** kalau Anda ragu apakah server lebih baru:

   ```powershell
   # hash server.js di server
   ssh -i "$HOME\.ssh\bokatrans_deploy" cp0fnix8790@194.233.65.45 `
     "cd bokatrans-app && (sha256sum server.js || md5sum server.js)"

   # hash server.js hasil build lokal
   Get-FileHash .\server.js -Algorithm SHA256
   ```

   Kalau hash server berbeda dari hasil build dari git, **jangan deploy dulu** — cari tahu dulu
   perbedaannya, atau buat cadangan versi server tersebut ke git.
3. **Setiap deploy tetap punya jaring pengaman**: cadangan otomatis di
   `~/bokatrans-backups/` (lihat bagian 9) bisa dipakai untuk kembali kapan saja.

> **Ringkasnya:** git adalah sumber kebenaran. Hosting hanya menerima hasil build dari git.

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
| Sebelum ditimpa | versi lama disalin ke `~/bokatrans-backups/` (lihat bagian 9) |

### Folder `data/` tidak boleh masuk git

Folder `data/` berisi `cms-db.json` (hash password, salt, dan seluruh data bisnis) serta
`.session-secret` (kunci HMAC penanda tangan token login). Keduanya **rahasia** dan sudah
didaftarkan di `.gitignore`.

> Jika `.session-secret` bocor, siapa pun bisa membuat token login admin palsu **tanpa perlu
> tahu password**, karena token hanya berupa `payload + HMAC-SHA256(payload, secret)`.
> Karena itu, bila file ini pernah ter-commit, **kunci harus dianggap sudah kompromi**.

Cara memulihkan setelah kebocoran:

1. Hapus dari pelacakan: `git rm --cached data/cms-db.json data/.session-secret`
2. Bersihkan riwayat: `git filter-branch --index-filter 'git rm -r --cached --ignore-unmatch data/' --prune-empty --tag-name-filter cat -- --all`, lalu hapus `refs/original/`, jalankan `git reflog expire --expire=now --all && git gc --prune=now`, dan `git push --force`.
3. **Wajib ganti kredensial**, karena commit lama masih bisa diakses lewat SHA di GitHub sampai GitHub membersihkan objek tak terjangkau:
   - `SESSION_SECRET` di `.htaccess` hosting → semua token lama otomatis tidak valid.
   - Password superadmin: isi `SUPER_ADMIN_PASSWORD` di `.htaccess`, restart aplikasi, lalu **hapus kembali** variabel itu dan restart lagi agar password tidak disimpan sebagai teks biasa.

## Jika terjadi masalah

| Gejala | Solusi |
|---|---|
| `Permission denied (publickey)` | Public key belum di-*Authorize* di cPanel |
| `Connection timed out` | Host/port SSH salah, atau IP GitHub diblokir firewall |
| Aplikasi tetap versi lama | Buka cPanel → **Setup Node.js App** → klik **Restart** |
| Halaman putih setelah deploy | Buka cPanel → **Setup Node.js App** → **Restart**; cek log stderr di sana |
| Error `dist/index.html tidak ada` | Build gagal — lihat log job *Build & verifikasi* di GitHub Actions |
| Fitur yang tadinya ada jadi hilang | Versi di hosting lebih baru dari git. Kembalikan dari `~/bokatrans-backups/` (bagian 9), lalu masukkan perubahannya ke git dulu (bagian 10) |
| Ingin kembali ke versi sebelumnya | Pakai cadangan di `~/bokatrans-backups/` — lihat bagian 9 |

## Cara kerja singkat

```mermaid
flowchart LR
    A[git push ke main] --> B[GitHub Actions: build]
    B --> C{Approve?}
    C -- Ya --> D[SSH: kirim rilis ke cPanel]
    C -- Tidak --> E[Batal, hosting tidak berubah]
    D --> F[Ekstrak ke tmp/release]
    F --> G[Validasi isi rilis]
    G --> H[Cadangkan server.js & dist lama]
    H --> I[Tukar server.js & dist/]
    I --> J[touch tmp/restart.txt]
    J --> K[Aplikasi restart dengan versi baru]
```

Skrip deploy sengaja dibuat **aman-gagal**: paket rilis diekstrak dan divalidasi di folder
`tmp/release` lebih dulu. Kalau `server.js` atau `dist/index.html` tidak ada di dalam paket,
skrip berhenti dan aplikasi lama di hosting **tidak diubah sama sekali**. Dependency juga
dipasang sebelum file ditukar, jadi kegagalan `npm install` tidak merusak aplikasi yang berjalan.
