# Backup Database Harian

Backup otomatis **seluruh database** `cp0fnix8790_bokatrans` setiap hari pukul
**19:00 waktu server (WIB)**, dengan retensi **7 hari**. File yang lebih tua
dihapus otomatis pada setiap kali backup berjalan.

## ⚠️ Penting: `crond` tidak berjalan di server ini

Pada 31 Des 2026 diuji dengan probe cron `* * * * *` selama 150 detik: **tidak
ada satu pun baris cron yang dieksekusi**, meskipun `crontab` berhasil menulis
ke `/var/spool/cron/cp0fnix8790`. Artinya Cron Job cPanel **tidak bisa dipakai**
di akun hosting ini.

Karena itu backup harian dijalankan oleh **penjadwal di dalam proses aplikasi**
(`server/backup.ts`), yang dipanggil dari `initializeStorage()`. Passenger
menjaga proses Node tetap hidup, jadi penjadwal ini selalu ikut berjalan dan
tidak bergantung pada `crond`. Penjadwal tersebut juga yang membuat file backup
di folder yang sama dengan skrip di sini.

Skrip bash di folder ini **tetap berguna** sebagai:

- alat **backup manual** (`backup-db.sh`),
- alat **pemulihan** (`restore-db.sh`),
- alat **pemeriksaan** (`verify-db.sh`),
- lapisan cadangan bila suatu saat `crond` diaktifkan kembali oleh penyedia hosting.

Ringkasan siapa mengerjakan apa:

| Mekanisme | Penjadwalan | Isi dump | Status |
| --- | --- | --- | --- |
| `server/backup.ts` (in-app) | Aktif sendiri tiap menit, eksekusi jam 19:00 | `mysqldump` **16 tabel**; fallback 13 tabel | **Mekanisme utama** |
| Cron Job + `backup-db.sh` | Bergantung `crond` | `mysqldump` **16 tabel** | Tidak jalan (crond mati) |

Keduanya menulis ke folder yang sama dan memakai pola nama yang sama
(`<nama-database>_YYYYMMDD-HHMMSS.sql.gz`), sehingga tidak akan membuat backup
ganda pada hari yang sama dan bisa dipulihkan dengan satu skrip restore.

Semua skrip di folder ini dijalankan **di server cPanel**, bukan di komputer Anda.

| Skrip | Kegunaan |
| --- | --- |
| `backup-db.sh` | Membuat 1 file backup + membersihkan backup yang kedaluwarsa |
| `install-cron.sh` | Memasang/memperbarui Cron Job harian 19:00 (cadangan) |
| `verify-db.sh` | Memeriksa jadwal, file backup, log, dan isi database |
| `restore-db.sh` | Memulihkan database dari file backup (selalu backup pengaman dulu) |

## 0. Konfigurasi penjadwal in-app

Penjadwal membaca variabel berikut dari environment aplikasi (`.htaccess`
`SetEnv` atau `.env`):

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `DB_BACKUP_ENABLED` | `true` | `false` untuk mematikan backup harian |
| `DB_BACKUP_HOUR` | `19` | Jam backup (waktu server) |
| `DB_BACKUP_MINUTE` | `0` | Menit backup |
| `DB_BACKUP_KEEP_DAYS` | `7` | Umur maksimal file backup (hari) |
| `DB_BACKUP_DIR` | `<cwd>/backups/database` | Folder penyimpanan backup |

Disarankan menambahkan baris berikut ke `~/public_html/.htaccess` agar folder
backup sama dengan skrip bash:

```apache
SetEnv DB_BACKUP_DIR /home/cp0fnix8790/bokatrans-backups/database
```

Status dan pemicu manual tersedia untuk Super Admin:

```bash
GET    /api/database/backup              # status, daftar file, jadwal berikutnya
POST   /api/database/backup              # jalankan backup sekarang
GET    /api/database/backup/download?file=<nama>   # unduh satu file backup
DELETE /api/database/backup?file=<nama>  # hapus satu file backup
```

Keempat endpoint memakai parameter `file` berupa **nama file saja** (bukan
jalur) dan divalidasi terhadap pola `<prefix>_YYYYMMDD-HHMMSS.sql.gz`, sehingga
tidak bisa dipakai membaca atau menghapus berkas lain di server.

### Panel di antarmuka aplikasi

Super Admin dapat menjalankan dan mengunduh backup tanpa SSH, lewat
**Pengaturan CMS → tab cPanel & MySQL → panel "Cadangan Database (Backup)"**:

- Tombol **Backup Database** — membuat file `.sql.gz` sekarang juga.
- **Jadwal otomatis**, **backup berikutnya**, **retensi**, dan **total ukuran**.
- Tabel file backup: nama, ukuran, waktu dibuat, umur, tombol **Unduh** dan **Hapus**.
- Hasil percobaan terakhir (berhasil/gagal, jumlah tabel, sumber dump, file lama
  yang dibersihkan).

Backup manual dari panel ini memakai perlakuan yang sama dengan backup
terjadwal: file ditulis ke folder yang sama, ikut hitungan retensi, dan membuat
jadwal harian hari itu terlewat karena backup hari tersebut sudah ada.

---

## 1. Pemasangan (sekali saja)

```bash
ssh -i ~/.ssh/bokatrans_deploy -p 22 cp0fnix8790@194.233.65.45

# 1) (Opsional) Pasang Cron Job harian 19:00 sebagai cadangan.
#    Tidak berpengaruh bila crond mati — penjadwal in-app tetap bekerja.
bash ~/bokatrans-app/scripts/backup/install-cron.sh

# 2) Uji jalankan sekali sekarang, jangan tunggu jam 19:00
bash ~/bokatrans-app/scripts/backup/backup-db.sh

# 3) Periksa hasilnya
bash ~/bokatrans-app/scripts/backup/verify-db.sh
```

Ubah jam backup:

```bash
BACKUP_CRON_HOUR=2 BACKUP_CRON_MINUTE=30 bash ~/bokatrans-app/scripts/backup/install-cron.sh
```

Hapus Cron Job:

```bash
bash ~/bokatrans-app/scripts/backup/install-cron.sh --uninstall
```

> **Jika `crontab` tidak tersedia** (beberapa paket cPanel mematikannya), pasang
> lewat **cPanel → Cron Jobs** dengan perintah:
>
> ```bash
> /bin/bash "$HOME/bokatrans-app/scripts/backup/backup-db.sh" >> "$HOME/bokatrans-backups/backup-db.log" 2>&1
> ```
>
> Pilih *Once Per Day* pada menit `0` dan jam `19`.
>
> Ingat: pada server ini `crond` tidak berjalan, jadi langkah di atas **tidak
> akan berefek**. Backup harian tetap berjalan dari penjadwal in-app — lihat
> bagian "Penting" di atas.

## 2. Konfigurasi

Semua nilai punya default yang aman, jadi biasanya tidak perlu diubah. Untuk
menyesuaikan, buat file `~/.bokatrans-backup.conf`:

```bash
BACKUP_DIR="$HOME/bokatrans-backups/database"
BACKUP_KEEP_DAYS=7
MYSQL_HOST="localhost"
MYSQL_PORT="3306"
MYSQL_USER="cp0fnix8790_superadmin"
MYSQL_PASSWORD="..."
MYSQL_DATABASE="cp0fnix8790_bokatrans"
```

Variabel lain yang dikenali `backup-db.sh`:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `BACKUP_DIR` | `~/bokatrans-backups/database` | Folder penyimpanan backup |
| `BACKUP_KEEP_DAYS` | `7` | Umur maksimal file backup (hari) |
| `MYSQL_*` | dibaca dari `~/public_html/.htaccess` | Kredensial koneksi |
| `BOKATRANS_HTACCESS` | `~/public_html/.htaccess` | Sumber `SetEnv` |

**Kredensial tidak pernah ditulis di dalam skrip.** Bila variabel `MYSQL_*` tidak
diset, skrip membacanya dari baris `SetEnv` di `.htaccess` aplikasi. Jadi
mengubah kata sandi database cukup di `.htaccess`, tanpa menyentuh skrip ini.

## 3. Hasil backup

```
~/bokatrans-backups/database/cp0fnix8790_bokatrans_20261231-190000.sql.gz
~/bokatrans-backups/database/cp0fnix8790_bokatrans_20270101-190000.sql.gz
...
~/bokatrans-backups/backup-db.log
```

Nama file memuat tanggal dan jam, jadi satu folder bisa menampung banyak hari
tanpa saling menimpa. Isi file sudah **kompresi gzip** dan mencakup
`CREATE TABLE` + `INSERT` seluruh tabel, sehingga bisa dipakai untuk membangun
ulang database dari nol.

Perkiraan ukuran: sekitar 100–200 KB per file (database saat ini ± 90 KB
sebelum kompresi), jadi 7 file hanya memakai kurang dari 2 MB.

## 4. Cara kerja retensi 7 hari

Setiap kali backup selesai, skrip menghapus file dengan pola
`<nama-database>_*.sql.gz` yang **umur berkasnya melewati 7 hari**:

```bash
find "$BACKUP_DIR" -maxdepth 1 -type f -name "${MYSQL_DATABASE}_*.sql.gz" \
  -mtime "+$BACKUP_KEEP_DAYS" -print
```

Karena dihitung dari umur berkas (bukan selisih hari kalender), backup yang
sempat terlewat beberapa hari tetap terhapus pada waktunya. File `.part` dari
proses yang gagal juga dibersihkan otomatis setelah 1 hari.

## 5. Pengamanan yang sudah dipasang

- **Tanpa mengunci tabel.** Memakai `--single-transaction --quick
  --skip-lock-tables`, jadi pengguna tetap bisa memakai aplikasi saat backup
  berjalan.
- **File tidak pernah setengah jadi.** Hasil ditulis ke `.part` lalu diverifikasi
  (`gzip -t` dan pemeriksaan ada/tidaknya `CREATE TABLE`) sebelum diubah menjadi
  nama akhir.
- **Kata sandi tidak bocor.** Dikirim lewat variabel `MYSQL_PWD`, bukan argumen
  `-p`, sehingga tidak muncul di daftar proses server.
- **Log terpisah dari galat.** Pesan normal ke stdout, pesan gagal ke stderr —
  cron hanya mengirim email saat benar-benar ada masalah.
- **`install-cron.sh` tidak merusak cron lain.** Hanya baris bertanda
  `# bokatrans-db-backup` yang diganti.

## 6. Memulihkan database

```bash
# Lihat daftar backup
bash ~/bokatrans-app/scripts/backup/restore-db.sh --list

# Pulihkan dari file tertentu
bash ~/bokatrans-app/scripts/backup/restore-db.sh ~/bokatrans-backups/database/cp0fnix8790_bokatrans_20261231-190000.sql.gz

# Pulihkan dari yang terbaru
bash ~/bokatrans-app/scripts/backup/restore-db.sh terbaru
```

`restore-db.sh` selalu membuat backup pengaman (`*_SEBELUM-RESTORE_*.sql.gz`)
lebih dulu, lalu me-restart aplikasi otomatis.

> **Penting setelah restore.** Aplikasi menyimpan sebagian data
> (`accountingAccounts`, `accountingEntries`, alamat gudang yang menang saat
> skor seri, dan surat jalan) lewat snapshot `data/cms-db.json`, bukan langsung
> dari MySQL. Karena itu **setelah restore, bandingkan jumlah baris dengan
> `verify-db.sh`** dan pastikan nilai-nilainya sesuai. Bila ada yang kembali ke
> nilai lama, snapshot JSON juga perlu disesuaikan — lihat riwayat pemulihan
> 31 Des 2026.

## 7. Kalau ada masalah

| Gejala | Penyebab & solusi |
| --- | --- |
| Tidak ada file baru di folder backup | Jalankan `verify-db.sh`. Cek baris cron ada, lalu cek isi `~/bokatrans-backups/backup-db.log` |
| `Kredensial MySQL tidak lengkap` | `SetEnv MYSQL_*` tidak ada di `.htaccess`; isi `~/.bokatrans-backup.conf` |
| `mysqldump gagal` | MySQL sedang mati. Backup otomatis gagal, tetapi **tidak** menghapus backup lama — data 7 hari terakhir tetap aman |
| File `.part` menumpuk | Proses pernah terputus; file dibersihkan otomatis setelah 1 hari |
| `crontab tidak tersedia` | Pasang lewat **cPanel → Cron Jobs** (lihat bagian 1) |
| Backup lebih dari 7 hari masih ada | Cek `BACKUP_KEEP_DAYS`/`DB_BACKUP_KEEP_DAYS`; jalankan `verify-db.sh` untuk melihat peringatannya |
| Tidak ada file baru padahal crond sudah dipasang | Normal di server ini — `crond` mati. Cek log aplikasi untuk baris `[Backup]` |
