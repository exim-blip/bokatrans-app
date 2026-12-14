# Project memory

## Product intent & audience

- BOKATRANS Operational CMS — aplikasi web manajemen operasional perusahaan logistik/ekspedisi.
- Seluruh UI berbahasa Indonesia; audiens: staf operasional, keuangan, dan admin internal.
- Modul utama: operasional (dashboard, Plan Shipment, Data Shipment), keuangan (Finance/Invoice dengan opsi pajak, dashboard akunting, Pembukuan), dokumen (Surat Jalan, Kepabeanan/PIB), master data (Alamat Gudang, Alamat Penagihan), manajemen pengguna.
- Fitur pendukung: ekspor HTML, template surat jalan, skema MySQL, sinkronisasi ke Google Sheets, data seed awal.
- Peringatan ETA: pengiriman jatuh tempo < 4 hari ditampilkan sebagai teks berjalan di footer dashboard.

## Brand personality & voice

- Tone profesional-operasional, bahasa Indonesia yang jelas dan lugas untuk pengguna internal.

## Visual design & UX direction

- CMS operasional berbasis modul dengan navigasi per peran; layout dashboard untuk monitoring shipment dan keuangan.
- Login dengan manajemen sesi dan kontrol akses berbasis peran (mis. super admin) yang menentukan modul yang terlihat/dapat diubah.

## Decisions, constraints & rationale

- Struktur project: file utama berada di folder `remix-bokatrans-operational-cms`, bukan root — menyebabkan error "package.json tidak ditemukan" di terminal; bukan kerusakan aplikasi.
- Data awal disediakan sebagai seed agar aplikasi tidak kosong saat pertama dibuka.
- Autentikasi/session dikelola secara aman; kredensial tidak pernah disimpan dalam memori atau file project yang terekspos.

## Open questions & assumptions

- Asumsi: peran selain super admin ada, tapi detail matriks izin per modul belum dikonfirmasi.
- Belum dikonfirmasi: prioritas pengembangan berikutnya (perubahan/fitur baru) dan detail koneksi Google Sheets/MySQL di environment produksi.