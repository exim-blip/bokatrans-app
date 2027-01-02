# Deploy otomatis BOKATRANS ke bokamuaratransco.web-id.id

Setiap kali Anda `git push` ke branch `main`, GitHub akan:

1. **Build** aplikasi (`npm ci` → type-check → `npm run build:cpanel`)
2. **Menunggu persetujuan Anda** (tombol *Approve* di GitHub)
3. **Mengirim** hasil build ke cPanel lewat SSH
4. **Restart** aplikasi otomatis

Tidak ada lagi backup manual + upload ulang.

> **Sebelum push**, jalankan `npm test` (Node test runner lewat `tsx`) dan `npm run lint`
> (`tsc --noEmit`) di komputer Anda. Pipeline CI hanya menjalankan type-check + build.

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

### Environment Variables aplikasi (bukan Secrets GitHub)

Nilai runtime aplikasi (`MYSQL_*`, `SESSION_SECRET`, `NODE_ENV`) **tidak** diisi di GitHub.
Isi semuanya di cPanel:

**Setup Node.js App** → pilih aplikasi `bokatrans-app` → **Environment Variables**

| Name | Contoh nilai |
|---|---|
| `MYSQL_HOST` | `localhost` |
| `MYSQL_PORT` | `3306` |
| `MYSQL_DATABASE` | `cp0fnix8790_bokatrans` |
| `MYSQL_USER` | `cp0fnix8790_superadmin` |
| `MYSQL_PASSWORD` | password user MySQL (sama dengan yang di **MySQL Databases → Change Password**) |
| `MYSQL_SSL` | `false` |
| `SESSION_SECRET` | string acak ≥32 karakter, mis. hasil `openssl rand -hex 32` |
| `DOC_SIGNING_SECRET` | string acak ≥32 karakter untuk tanda tangan QR dokumen (opsional, lihat di bawah) |
| `NODE_ENV` | `production` | 
| `TELEGRAM_BOT_TOKEN` | token bot dari @BotFather, mis. `123456789:AA...` |
| `TELEGRAM_CHAT_ID` | ID grup tujuan, mis. `-1001234567890` (lihat catatan di bawah) |

Nilai-nilai ini disimpan di `~/.cl.selector/node-selector.json` dan **inilah** yang dibaca proses
Node. Blok `SetEnv` di `~/public_html/.htaccess` hanya salinan untuk Apache/LiteSpeed — jangan
mengandalkan `.htaccess` saja (lihat bagian "Satu variabel, dua tempat" di bawah).

> `SUPER_ADMIN_PASSWORD` sebaiknya **tidak** dipakai: variabel itu menimpa password superadmin
> setiap aplikasi start, sehingga password tersimpan sebagai teks biasa dan perubahan dari UI
> akan selalu dikembalikan. Ganti password superadmin dari UI **Manajemen User**.

### QR verifikasi dokumen (Surat Jalan & Invoice)

Setiap Surat Jalan dan Invoice yang dicetak memuat **QR code** yang bila dipindai membuka halaman
verifikasi publik berisi metadata dokumen (jenis, nomor, tanggal, pihak, status tanda tangan)
beserta **gambar tanda tangan & stempel** dokumen tersebut.

Gambar tanda tangan & stempel **hanya tampil di halaman verifikasi**, tidak ikut tercetak di lembar
Surat Jalan maupun Invoice. QR tetap tercetak agar keaslian dokumen dapat diverifikasi lewat
pemindaian.

Isi QR adalah **tautan pendek** `/v/q1_<kode>_<id>` (mis. `/v/q1_sj_sj-1767300000000`), bukan lagi
token panjang. Alasannya: token HMAC berukuran ±520 karakter memaksa QR naik ke versi 23
(109×109 modul) sehingga pada ukuran cetak ±12 mm tiap modul hanya ±0,11 mm dan **tidak terbaca
kamera ponsel**. Dengan tautan pendek, QR turun ke versi 3 (29×29 modul) sehingga tiap modul
±1,6 px pada ukuran cetak yang sama.

Karena tautan pendek tidak memuat tanda tangan, **server** yang menyusun ulang payload bertanda
tangan dari id dokumen. Ini tetap aman: pengguna tidak bisa memalsukan isi QR karena payload
selalu dibangun dari arsip di server, dan `id` yang tidak ada akan dijawab `404`.

- **Halaman publik:** `GET /v/q1_<kode>_<id>` — **tidak perlu login**, hanya menampilkan data yang
  sudah tercetak pada dokumen (tanpa data pelanggan tambahan). `<kode>` adalah `sj` (Surat Jalan)
  atau `inv` (Invoice).
- **API metadata:** `GET /api/qr/<kode>/<id>` →
  `{ valid: true, payload: {...}, hasSignature: true|false, hasStamp: true|false }`, atau `404`
  dengan `{ valid: false, reason: "NOT_FOUND" }`.
- **API gambar:** `GET /api/qr-image/<kode>/<id>/sig` dan `.../stamp` — mengalirkan gambar tanda
  tangan / stempel dari arsip. Hanya melayani nilai yang tersimpan sebagai data URL gambar; bila
  dokumen belum punya gambar, dijawab `404`.
- **Judul & logo halaman verifikasi:** `GET /api/public-settings` → `{ appTitle, appLogoUrl,
  companyName }`. Endpoint ini publik karena halaman verifikasi dirender sebelum gerbang login,
  sehingga tanpa endpoint ini judul yang tampil di ponsel akan tetap judul bawaan aplikasi.
- **Kompatibilitas QR lama:** rute `GET /verify/<token>` dan `GET /api/verify/<token>` **tetap
  dilayani** supaya QR yang sudah tercetak sebelum pembaruan ini tidak mati. Halaman verifikasi
  versi lama hanya menampilkan metadata, tanpa gambar tanda tangan (gambar tidak ikut tersimpan di
  dalam token).
- Kunci rahasia diambil dari `DOC_SIGNING_SECRET`. Bila kosong, aplikasi memakai
  `cms_app_meta.doc_signing_secret` di MySQL, lalu berkas `<dataDir>/.doc-signing-secret`,
  dan membuat nilai baru bila belum ada. Kunci **tidak pernah** dikirim ke browser.
- Pengaturan CMS → **QR Dokumen** mengelola gambar default tanda tangan dan stempel secara terpisah
  untuk Surat Jalan dan Invoice. Kolom upload di generator kedua dokumen tidak diperlukan lagi;
  aset CMS digunakan untuk halaman verifikasi. Arsip gambar per dokumen yang tersimpan sebelumnya
  tetap menjadi fallback bila aset CMS belum diatur. Gambar hanya tampil di halaman verifikasi dan
  **tidak dicetak**.
- Label halaman verifikasi mengikuti istilah lembar cetak: baris pengirim berlabel **Pengirim** untuk
  Surat Jalan (nilainya sama dengan kolom Pengirim di lembar) dan **Ditandatangani Oleh** untuk
  Invoice.

> ⚠️ **Kunci harus tetap sama antar deploy.** Jika `DOC_SIGNING_SECRET` berubah (atau berkas
> `.doc-signing-secret` dan baris `cms_app_meta` ikut terhapus saat pindah server), seluruh QR
> yang sudah tercetak akan ditolak sebagai `INVALID_SIGNATURE`. Isi `DOC_SIGNING_SECRET` secara
> eksplisit di cPanel agar nilainya tidak bergantung pada berkas lokal.

#### Cara mengisi `DOC_SIGNING_SECRET` di cPanel

Variabel ini **opsional**. Bila dikosongkan, aplikasi membuat kunci sendiri dan menyimpannya di
MySQL (`cms_app_meta.doc_signing_secret`). Isi hanya bila Anda ingin nilainya pasti tetap sama
walaupun database atau `data/` dipindahkan.

**1. Buat nilai acak 64 karakter (hex).** Pilih salah satu:

```bash
# di cPanel → Terminal, atau SSH
openssl rand -hex 32
```

```powershell
# di PowerShell komputer Anda
$b = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
($b | ForEach-Object { $_.ToString('x2') }) -join ''
```

Salin hasilnya (contoh bentuk: `bbc80004f196d0a1...d8614b9`). Minimal 16 karakter; 64 lebih aman.

**2. Tambahkan sebagai Environment Variable aplikasi.**

cPanel → **Setup Node.js App** → pilih aplikasi `bokatrans-app` → bagian **Environment Variables**
→ isi baris baru:

| Name | Value |
|---|---|
| `DOC_SIGNING_SECRET` | hasil langkah 1 |

→ klik **Save**.

> Jika tidak menemukan kolom Environment Variables di versi cPanel Anda, tambahkan lewat
> **File Manager** ke `~/public_html/.htaccess` di dalam blok `CLOUDLINUX ENV VARS`:
> `SetEnv DOC_SIGNING_SECRET <nilai>`. Namun ingat: **yang benar-benar dibaca proses Node adalah
> `~/.cl.selector/node-selector.json`**, bukan `.htaccess` (lihat "Satu variabel, dua tempat").
> Cara paling andal tetap lewat **Setup Node.js App**.

**3. Restart aplikasi.**

cPanel → **Setup Node.js App** → tombol **Restart**.

**4. Verifikasi.**

Buka halaman Surat Jalan yang sudah ada, lalu scan QR di kolom **PENGIRIM**. Harus terbuka
halaman verifikasi hijau dengan metadata dokumen (dan gambar tanda tangan bila dokumen tersebut
memang menyimpannya). Bila muncul merah `INVALID_SIGNATURE`, berarti Anda memindai QR lama yang
tokennya ditandatangani dengan kunci sebelumnya — cetak ulang dokumennya.

Lewat curl, dokumen yang tidak ada harus ditolak dengan format yang benar:

```bash
curl -s https://bokamuaratransco.web-id.id/api/qr/sj/tidak-ada
# → {"valid":false,"reason":"NOT_FOUND"}
```

Bila Anda masih memakai QR lama, token yang salah tetap ditolak seperti sebelumnya:

```bash
curl -s https://bokamuaratransco.web-id.id/api/verify/token-palsu
# → {"valid":false,"reason":"MALFORMED"}
```
> ⚠️ **Jangan mengisi `DOC_SIGNING_SECRET` untuk pertama kali setelah dokumen mulai dicetak.**
> Mengisinya setelah aplikasi sudah memakai kunci otomatis akan **mengganti** kunci tersebut dan
> membatalkan semua QR yang sudah tercetak. Bila kunci otomatis sudah terlanjur dipakai, salin
> nilai yang ada (dari `cms_app_meta.doc_signing_secret` atau `data/.doc-signing-secret`) ke
> variabel ini, bukan menggantinya dengan nilai acak baru.

### Notifikasi Telegram (Alert ETA &amp; peristiwa operasional)

Fitur notifikasi Telegram memerlukan dua variabel di atas. Langkah singkat:

1. Chat **@BotFather** di Telegram → `/newbot` → salin **token** ke `TELEGRAM_BOT_TOKEN`.
2. Tambahkan bot ke grup tujuan, lalu kirim satu pesan apa pun di grup tersebut.
3. Buka `https://api.telegram.org/bot<TOKEN>/getUpdates` dan salin nilai `chat.id`
   (untuk grup biasanya negatif, mis. `-1001234567890`) ke `TELEGRAM_CHAT_ID`.
4. **Setup Node.js App → Restart** aplikasi.
5. Buka aplikasi → **Pengaturan CMS → Notifikasi Telegram** → **Kirim Pesan Uji** untuk
   memastikan integrasi berjalan.

Jika kedua variabel kosong, tab Notifikasi tetap tampil namun menampilkan peringatan bahwa bot
belum dikonfigurasi, dan pengiriman tidak akan dilakukan. Pengaturan peristiwa (jenis pemicu,
ambang hari, template pesan, jam kirim, mode real-time) disimpan di database aplikasi, bukan di
environment variable.

#### Troubleshooting: "group chat was upgraded to a supergroup chat"

Jika panel Notifikasi menampilkan error di atas, grup tujuan sudah di-upgrade Telegram menjadi
**supergroup**. Telegram mengganti `chat_id` grup saat upgrade (ID supergroup berawalan `-100`),
sehingga `TELEGRAM_CHAT_ID` lama tidak lagi valid. Aplikasi otomatis menampilkan `chat_id` baru
pada pesan error bila Telegram mengirimkannya. Langkah perbaikan:

1. Kirim satu pesan apa pun di grup tujuan.
2. Buka `https://api.telegram.org/bot<TOKEN>/getUpdates` → salin nilai `chat.id` yang baru
   (atau `migrate_to_chat_id` bila ada).
3. Perbarui `TELEGRAM_CHAT_ID` di **kedua** tempat (`~/.cl.selector/node-selector.json` dan blok
   `SetEnv` di `~/public_html/.htaccess`).
4. **Setup Node.js App → Restart**, lalu **Kirim Pesan Uji**.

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

## 9b. Cadangan database harian

Data MySQL punya pengaman sendiri, terpisah dari cadangan versi aplikasi di atas.

- **Jadwal:** setiap hari pukul **19:00 waktu server (WIB)**.
- **Isi:** seluruh database `cp0fnix8790_bokatrans` (16 tabel) lewat `mysqldump`.
- **Retensi:** file yang berumur lebih dari **7 hari** dihapus otomatis setiap kali backup berjalan.
- **Lokasi:** `~/bokatrans-backups/database/<nama-database>_YYYYMMDD-HHMMSS.sql.gz`

Yang menjalankannya adalah **penjadwal di dalam proses aplikasi**
(`server/backup.ts`, dipanggil dari `initializeStorage()`), **bukan** Cron Job cPanel.
Alasannya: `crond` terbukti tidak berjalan di akun hosting ini — probe cron
`* * * * *` selama 150 detik tidak pernah dieksekusi, meskipun `crontab` berhasil
menulis jadwalnya. Passenger selalu menjaga proses Node tetap hidup, sehingga
penjadwal in-app lebih dapat diandalkan.

Konfigurasi lewat environment (`.htaccess` `SetEnv` atau `.env`):

```apache
SetEnv DB_BACKUP_ENABLED true
SetEnv DB_BACKUP_HOUR 19
SetEnv DB_BACKUP_MINUTE 0
SetEnv DB_BACKUP_KEEP_DAYS 7
SetEnv DB_BACKUP_DIR /home/cp0fnix8790/bokatrans-backups/database
```

Endpoint Super Admin:

```text
GET    /api/database/backup                        status, daftar file, jadwal berikutnya
POST   /api/database/backup                        jalankan backup sekarang
GET    /api/database/backup/download?file=<nama>   unduh satu file backup
DELETE /api/database/backup?file=<nama>            hapus satu file backup
```

Parameter `file` berisi **nama file saja** dan divalidasi terhadap pola
`<prefix>_YYYYMMDD-HHMMSS.sql.gz`, sehingga tidak bisa dipakai membaca berkas
lain di server.

### Panel backup di antarmuka

Super Admin tidak perlu SSH untuk backup manual: buka
**Pengaturan CMS → tab cPanel & MySQL → panel "Cadangan Database (Backup)"**.

- Tombol **Backup Database** membuat file `.sql.gz` saat itu juga.
- Ringkasan jadwal otomatis, waktu backup berikutnya, retensi, dan total ukuran.
- Tabel file backup dengan tombol **Unduh** dan **Hapus** per file.
- Hasil percobaan terakhir beserta jumlah tabel dan sumber dump.

Backup manual memakai perlakuan yang sama dengan backup terjadwal: masuk folder
yang sama, ikut hitungan retensi 7 hari, dan membuat jadwal harian hari itu
terlewat karena backup bertanggal hari ini sudah ada.

Panduan lengkap (termasuk restore dan pemeriksaan): [scripts/backup/README.md](scripts/backup/README.md).

> **Setelah restore database**, snapshot `data/cms-db.json` juga perlu
> disesuaikan. Aplikasi menulis sebagian data (akun/entri akuntansi, alamat
> gudang, surat jalan) dari JSON, bukan langsung dari MySQL. Lihat bagian
> "Memulihkan database" di README backup.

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
   - `DOC_SIGNING_SECRET` → seluruh QR dokumen yang sudah tercetak tidak lagi bisa diverifikasi
     (`INVALID_SIGNATURE`). Jangan mengosongkan variabel ini tanpa alasan.
   - Password superadmin: login ke aplikasi → **Administrasi Super Admin → Manajemen User → Edit** pada baris superadmin → isi *Password Baru* → Simpan.
   - **Jangan** memakai `SUPER_ADMIN_PASSWORD` untuk mengganti password: variabel itu menimpa password setiap kali aplikasi start, sehingga password tersimpan sebagai teks biasa dan perubahan dari UI akan selalu dikembalikan.

### Satu variabel, dua tempat: `.htaccess` dan Setup Node.js App

Nilai `MYSQL_PASSWORD` / `SESSION_SECRET` / `DOC_SIGNING_SECRET` bisa tersimpan di **dua** lokasi di hosting:

| Lokasi | Dipakai oleh | Cara mengubah |
|---|---|---|
| `~/public_html/.htaccess` (`SetEnv ...`) | Apache/LiteSpeed saat melayani request | Edit File di File Manager cPanel |
| `~/.cl.selector/node-selector.json` (`env_vars`) | **Setup Node.js App → Environment Variables** — inilah yang benar-benar di-inject ke proses Node | cPanel → **Setup Node.js App** → ubah Environment Variables → **Save** |

Aplikasi menerima nilai dari **`node-selector.json`**, bukan dari `.htaccess`. Jadi bila password
MySQL diganti di **MySQL Databases → Change Password**, password harus diperbarui di
**Setup Node.js App → Environment Variables**. Kalau tidak, aplikasi gagal konek dengan pesan
`ER_ACCESS_DENIED_ERROR` walaupun nilai di `.htaccess` sudah benar.

Setelah mengubah Environment Variables:

1. cPanel → **Setup Node.js App** → **Restart**.
2. Jika masih memakai nilai lama, hentikan proses Passenger lama (worker dengan PID kecil dan
   `ETIME` berhari-hari) supaya tidak ada worker yang menyajikan konfigurasi usang:
   `ps -u <user> -o pid,etime,cmd | grep lsnode` lalu `kill -TERM <pid>` untuk worker lama.
3. Verifikasi: `curl https://<domain>/api/auth/status` harus membalas
   `{"needsBootstrap":false,"envControlled":false}` (bukan error penyiapan database).

> Bila MySQL sehat, seluruh data dibaca dari MySQL dan `data/cms-db.json` hanya menjadi cadangan
> darurat. Jangan biarkan file itu punya isi berbeda jauh dari MySQL, karena file itu yang dipakai
> saat koneksi MySQL gagal.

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
| Log memuat `ER_ACCESS_DENIED_ERROR` | `MYSQL_PASSWORD` di **Setup Node.js App → Environment Variables** tidak sama dengan password user MySQL di cPanel. Samakan, lalu Restart dan hentikan worker Passenger yang lama (lihat bagian di atas) |
| `/api/auth/status` membalas error penyiapan database, atau halaman login menyuruh *Bootstrap* padahal superadmin sudah ada | Aplikasi sedang jalan di mode file JSON dengan `data/cms-db.json` yang isinya kosong. Perbaiki koneksi MySQL lebih dulu; file JSON hanya cadangan darurat |
| Log memuat `ER_DUP_ENTRY` pada `cms_shipment_containers` | Ada baris container yatim (shipment-nya sudah tidak ada) yang id-nya bentrok. Hapus baris yatim: `DELETE x FROM cms_shipment_containers x LEFT JOIN cms_shipments s ON s.id = x.shipment_id WHERE s.id IS NULL;` |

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
