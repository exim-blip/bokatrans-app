export interface SqlSheetSchemaTable {
  sheetName: string;
  sqlTable: string;
  primaryKey: string;
  foreignKeys: string[];
  description: string;
  columns: { name: string; type: string; note: string }[];
}

export const RELATIONAL_SCHEMA: SqlSheetSchemaTable[] = [
  {
    sheetName: 'Shipments',
    sqlTable: 'shipments',
    primaryKey: 'id',
    foreignKeys: ['no_inv -> Plan_Shipment.no_invoice'],
    description: 'Tabel induk seluruh transaksi pengiriman (dipisah/difilter per tahun)',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Shipment' },
      { name: 'no_order', type: 'VARCHAR(10) UNIQUE', note: 'Auto YY001 (e.g. 26001)' },
      { name: 'tahun', type: 'INT', note: 'Tahun operasional untuk pemisahan tahun' },
      { name: 'bulan', type: 'VARCHAR(20)', note: 'Auto dari tgl DELIVERY (Januari-Desember)' },
      { name: 'user_pemberi_kerja', type: 'VARCHAR(100)', note: 'USER pemberi kerja' },
      { name: 'cnee', type: 'VARCHAR(150)', note: 'Importir / Consignee' },
      { name: 'no_inv', type: 'VARCHAR(60)', note: 'Referensi dari Plan_Shipment' },
      { name: 'no_bl', type: 'VARCHAR(60)', note: 'Nomor Bill of Lading' },
      { name: 'tgl_bl', type: 'DATE', note: 'Tanggal BL Issued' },
      { name: 'eta', type: 'DATE', note: 'ETA Kapal (Footer alert jika < 4 hari)' },
      { name: 'status', type: 'ENUM', note: 'DRAFT, SPJM, SPJK, SPPB, DELIVERY, INVOICE, SELESAI' },
      { name: 'no_aju', type: 'VARCHAR(40)', note: 'Nomor Pengajuan PIB' },
      { name: 'do_status', type: 'ENUM', note: 'On Proses / Release' },
      { name: 'ppjk', type: 'VARCHAR(120)', note: 'Nama PPJK' },
      { name: 'vessel', type: 'VARCHAR(120)', note: 'Nama & No Kapal' },
      { name: 'pol', type: 'VARCHAR(100)', note: 'Pelabuhan Muat & Negara' },
      { name: 'pod', type: 'VARCHAR(50)', note: 'Pelabuhan Bongkar' },
      { name: 'accept_doc', type: 'DATE', note: 'Tgl terima dokumen dari pemberi kerja' },
      { name: 'received_doc', type: 'DATE', note: 'Tgl dokumen diterima vendor' },
      { name: 'delivery_date', type: 'DATE', note: 'Tgl Delivery (memicu auto BULAN)' },
      { name: 'work_type', type: 'VARCHAR(80)', note: 'Tipe pekerjaan' },
      { name: 'vendor', type: 'VARCHAR(120)', note: 'Vendor pelaksana pelabuhan' },
      { name: 'custom_fields_json', type: 'TEXT', note: 'Kolom dinamis kustom' },
    ],
  },
  {
    sheetName: 'Shipment_Containers',
    sqlTable: 'shipment_containers',
    primaryKey: 'id',
    foreignKeys: ['shipment_id -> Shipments.id (1:N)'],
    description: 'Relasi 1-ke-Banyak container tanpa batas per shipment (No. Cont, Seal, PKGS, GW, CBM)',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Container' },
      { name: 'shipment_id', type: 'VARCHAR(36) FK', note: 'Relasi ke Shipments.id' },
      { name: 'no_container', type: 'VARCHAR(30)', note: 'Nomor Container' },
      { name: 'ukuran', type: 'ENUM', note: '20ft, 40ft, LCL' },
      { name: 'no_seal', type: 'VARCHAR(30)', note: 'Nomor Seal Container' },
      { name: 'pkgs_count', type: 'DECIMAL(12,2)', note: 'Jumlah kemasan' },
      { name: 'pkgs_unit', type: 'VARCHAR(30)', note: 'Satuan (Cartons, Pallet, Roll, dll)' },
      { name: 'kgs', type: 'DECIMAL(12,2)', note: 'Gross Weight per container' },
      { name: 'cbm', type: 'DECIMAL(12,2)', note: 'Kubikasi per container' },
      { name: 'qty', type: 'INT', note: 'Jumlah unit container' },
    ],
  },
  {
    sheetName: 'Shipment_Items',
    sqlTable: 'shipment_items',
    primaryKey: 'id',
    foreignKeys: ['shipment_id -> Shipments.id (1:5)'],
    description: 'Maksimal 5 item barang & HS Code per shipment',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Item' },
      { name: 'shipment_id', type: 'VARCHAR(36) FK', note: 'Relasi ke Shipments.id' },
      { name: 'urutan', type: 'INT', note: '1 s/d 5' },
      { name: 'description', type: 'VARCHAR(255)', note: 'Deskripsi Barang' },
      { name: 'hs_code', type: 'VARCHAR(20)', note: 'HS Code Barang' },
      { name: 'pkgs', type: 'VARCHAR(60)', note: 'Jumlah PKGS per item' },
      { name: 'gross_weight', type: 'DECIMAL(12,2)', note: 'GW per item' },
      { name: 'cbm', type: 'DECIMAL(12,2)', note: 'CBM per item' },
      { name: 'keterangan', type: 'VARCHAR(255)', note: 'Catatan barang' },
    ],
  },
  {
    sheetName: 'Kepabeanan_PIB',
    sqlTable: 'kepabeanan_pib',
    primaryKey: 'id',
    foreignKeys: ['shipment_id -> Shipments.id (1:1)'],
    description: 'Tabel terpisah proses Kepabeanan dari RESPON sampai tanggal SPPB',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID PIB' },
      { name: 'shipment_id', type: 'VARCHAR(36) FK', note: 'Relasi ke Shipments.id' },
      { name: 'no_order', type: 'VARCHAR(10)', note: 'Referensi No. Order' },
      { name: 'respon', type: 'VARCHAR(20)', note: 'SPJH, SPJM, SPJK, SPPB' },
      { name: 'tgl_nhi', type: 'DATE', note: 'Tanggal NHI' },
      { name: 'nopen_pib', type: 'VARCHAR(30)', note: 'Nomor Pendaftaran PIB' },
      { name: 'tgl_pib', type: 'DATE', note: 'Tanggal Pendaftaran PIB' },
      { name: 'tgl_respon_pib', type: 'DATE', note: 'Tanggal Respon SPJM/K/H' },
      { name: 'tgl_pemeriksaan', type: 'DATE', note: 'Tanggal Pemeriksaan Fisik' },
      { name: 'tgl_npd_dnp', type: 'DATE', note: 'Tanggal Respon NPD/DNP' },
      { name: 'tgl_submit_npd_dnp', type: 'DATE', note: 'Tanggal Submit NPD/DNP' },
      { name: 'tgl_sptnp', type: 'DATE', note: 'Tanggal Respon SPTNP' },
      { name: 'tgl_sppb', type: 'DATE', note: 'Tanggal SPPB' },
    ],
  },
  {
    sheetName: 'Plan_Shipment',
    sqlTable: 'plan_shipment',
    primaryKey: 'no_invoice',
    foreignKeys: [],
    description: 'Pra-shipment dengan No. Invoice sebagai ID referensi ke dropdown Data Shipment',
    columns: [
      { name: 'id', type: 'VARCHAR(36)', note: 'UUID' },
      { name: 'no_urut', type: 'INT', note: 'Nomor Urut' },
      { name: 'tgl_email_diterima', type: 'DATE', note: 'Tgl email request masuk' },
      { name: 'nama_importir', type: 'VARCHAR(150)', note: 'Importir' },
      { name: 'no_invoice', type: 'VARCHAR(60) PK', note: 'ID Unik untuk dropdown Data Shipment' },
      { name: 'tgl_invoice', type: 'DATE', note: 'Tanggal Invoice' },
      { name: 'party', type: 'VARCHAR(40)', note: 'Jumlah & ukuran container' },
      { name: 'no_bl', type: 'VARCHAR(60)', note: 'No. BL' },
      { name: 'tgl_bl', type: 'DATE', note: 'Tanggal BL' },
      { name: 'pod', type: 'ENUM', note: 'JAKARTA, SEMARANG, SURABAYA' },
      { name: 'eta', type: 'DATE', note: 'ETA Kapal' },
      { name: 'doc_checked / doc_date', type: 'BOOL + DATE', note: 'Tahap 1 (Rendah)' },
      { name: 'pabean_checked / pabean_date', type: 'BOOL + DATE', note: 'Tahap 2 (Sedang)' },
      { name: 'req_pib_checked / req_pib_date', type: 'BOOL + DATE', note: 'Tahap 3 (Tinggi)' },
      { name: 'pengiriman_checked / pengiriman_date', type: 'BOOL + DATE', note: 'Tahap 4 (Selesai)' },
    ],
  },
  {
    sheetName: 'Surat_Jalan',
    sqlTable: 'surat_jalan',
    primaryKey: 'id',
    foreignKeys: ['shipment_id -> Shipments.id', 'container_id -> Shipment_Containers.id', 'warehouse_id -> Alamat_Gudang.id'],
    description: 'Arsip surat jalan per container (format SJ/{order}(-A)/BOKAMT/{Romawi}/{Tahun})',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Surat Jalan' },
      { name: 'no_surat', type: 'VARCHAR(60) UNIQUE', note: 'Nomor Surat Jalan' },
      { name: 'tanggal_surat', type: 'DATE', note: 'Tanggal Pembuatan Surat' },
      { name: 'shipment_id', type: 'VARCHAR(36) FK', note: 'Relasi Shipments' },
      { name: 'container_id', type: 'VARCHAR(36) FK', note: 'Relasi Shipment_Containers' },
      { name: 'warehouse_id', type: 'VARCHAR(36) FK', note: 'Relasi Alamat_Gudang' },
      { name: 'no_polisi_truck', type: 'VARCHAR(20)', note: 'Plat Nomor Truck' },
      { name: 'pengirim / supir / penerima', type: 'VARCHAR', note: 'Penandatangan Surat Jalan' },
    ],
  },
  {
    sheetName: 'Invoices',
    sqlTable: 'invoices',
    primaryKey: 'id',
    foreignKeys: ['shipment_id -> Shipments.id', 'billing_id -> Alamat_Penagihan.id'],
    description: 'Tagihan Jasa Import terhubung ke Data Shipment & Alamat Penagihan',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Invoice' },
      { name: 'no_invoice', type: 'VARCHAR(60) UNIQUE', note: 'Nomor Invoice Jasa' },
      { name: 'shipment_id', type: 'VARCHAR(36) FK', note: 'Relasi Shipments' },
      { name: 'billing_id', type: 'VARCHAR(36) FK', note: 'Relasi Alamat_Penagihan' },
      { name: 'subtotal / ppn / pph23 / grand_total', type: 'DECIMAL', note: 'Kalkulasi pajak & total' },
      { name: 'status', type: 'ENUM', note: 'DRAFT, UNPAID, PAID' },
    ],
  },
  {
    sheetName: 'Invoice_Items',
    sqlTable: 'invoice_items',
    primaryKey: 'id',
    foreignKeys: ['invoice_id -> Invoices.id (1:N)'],
    description: 'Rincian biaya jasa import per invoice',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Baris' },
      { name: 'invoice_id', type: 'VARCHAR(36) FK', note: 'Relasi Invoices' },
      { name: 'deskripsi / kategori / qty / harga_satuan / jumlah', type: 'MIXED', note: 'Detail biaya jasa' },
    ],
  },
  {
    sheetName: 'Alamat_Gudang',
    sqlTable: 'alamat_gudang',
    primaryKey: 'id',
    foreignKeys: [],
    description: 'Master alamat tujuan bongkar untuk Generator Surat Jalan',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Gudang' },
      { name: 'no_urut', type: 'INT', note: 'Urutan' },
      { name: 'nama_gudang', type: 'VARCHAR(150)', note: 'Nama Gudang' },
      { name: 'alamat_lengkap', type: 'TEXT', note: 'Alamat Tujuan Bongkar' },
      { name: 'pic', type: 'VARCHAR(100)', note: 'Nama PIC' },
      { name: 'no_tlp', type: 'VARCHAR(40)', note: 'Nomor Telepon' },
    ],
  },
  {
    sheetName: 'Alamat_Penagihan',
    sqlTable: 'alamat_penagihan',
    primaryKey: 'id',
    foreignKeys: [],
    description: 'Master data CNEE & NPWP untuk modul Finance Invoice',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Penagihan' },
      { name: 'no_urut', type: 'INT', note: 'Urutan' },
      { name: 'cnee', type: 'VARCHAR(150)', note: 'Nama Perusahaan / CNEE' },
      { name: 'npwp', type: 'VARCHAR(40)', note: 'Nomor NPWP' },
      { name: 'alamat_cnee', type: 'TEXT', note: 'Alamat Penagihan Resmi' },
    ],
  },
  {
    sheetName: 'Users',
    sqlTable: 'users',
    primaryKey: 'id',
    foreignKeys: [],
    description: 'Manajemen Akun Super Admin, Admin, & 4 User beserta hak akses modul',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID User' },
      { name: 'name', type: 'VARCHAR(100)', note: 'Nama User' },
      { name: 'username', type: 'VARCHAR(50) UNIQUE', note: 'User Login' },
      { name: 'password_hash', type: 'VARCHAR(255)', note: 'Hash Password' },
      { name: 'role', type: 'ENUM', note: 'super_admin / admin / user' },
      { name: 'permissions_json', type: 'TEXT', note: 'Array hak akses modul' },
    ],
  },
  {
    sheetName: 'CMS_Settings',
    sqlTable: 'cms_settings',
    primaryKey: 'key',
    foreignKeys: [],
    description: 'Pengaturan judul aplikasi, logo, kop surat, dan kolom kustom',
    columns: [
      { name: 'key', type: 'VARCHAR(80) PK', note: 'Nama Pengaturan' },
      { name: 'value', type: 'TEXT', note: 'Nilai Pengaturan / JSON' },
    ],
  },
  {
    sheetName: 'Activity_Log',
    sqlTable: 'activity_log',
    primaryKey: 'id',
    foreignKeys: [],
    description: 'Audit log perubahan database lengkap dengan tanggal, waktu, user, dan aksi',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Log' },
      { name: 'timestamp / date_str / time_str', type: 'DATETIME', note: 'Waktu perubahan' },
      { name: 'username / user_name / role', type: 'VARCHAR', note: 'Pelaku perubahan' },
      { name: 'module / action / details', type: 'TEXT', note: 'Detail perubahan database' },
    ],
  },
  {
    sheetName: 'Pembukuan_Akun',
    sqlTable: 'pembukuan_akun',
    primaryKey: 'id',
    foreignKeys: [],
    description: 'Master akun Kas & Bank untuk modul Pembukuan beserta saldo awal',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Akun' },
      { name: 'kode_akun', type: 'VARCHAR(20)', note: 'Kode Akun (mis. 1101)' },
      { name: 'nama_akun', type: 'VARCHAR(120)', note: 'Nama Kas / Bank' },
      { name: 'tipe', type: 'ENUM', note: 'KAS / BANK' },
      { name: 'nomor_rekening', type: 'VARCHAR(60)', note: 'No. Rekening Bank' },
      { name: 'saldo_awal', type: 'DECIMAL(15,2)', note: 'Saldo Awal (IDR)' },
      { name: 'aktif', type: 'BOOL', note: 'Status aktif akun' },
    ],
  },
  {
    sheetName: 'Pembukuan_Transaksi',
    sqlTable: 'pembukuan_transaksi',
    primaryKey: 'id',
    foreignKeys: ['akun_id -> Pembukuan_Akun.id', 'shipment_id -> Shipments.id', 'invoice_id -> Invoices.id'],
    description: 'Jurnal transaksi Pemasukan, Pengeluaran, Mutasi Kas/Bank, Piutang & Hutang',
    columns: [
      { name: 'id', type: 'VARCHAR(36) PK', note: 'UUID Transaksi' },
      { name: 'no_bukti', type: 'VARCHAR(40) UNIQUE', note: 'BKM / BKK / BMT' },
      { name: 'tanggal', type: 'DATE', note: 'Tanggal transaksi' },
      { name: 'tipe', type: 'ENUM', note: 'PEMASUKAN, PENGELUARAN, MUTASI' },
      { name: 'kategori', type: 'VARCHAR(120)', note: 'Kategori pos pembukuan' },
      { name: 'nominal', type: 'DECIMAL(15,2)', note: 'Nominal IDR' },
      { name: 'status_pembayaran', type: 'ENUM', note: 'LUNAS, PIUTANG, HUTANG' },
      { name: 'no_order / no_invoice', type: 'VARCHAR', note: 'Referensi Shipment & Invoice' },
    ],
  },
];

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * BOKATRANS CMS - Google Sheets Relational Database & REST API
 * Cara pakai:
 * 1. Buka Google Sheet baru -> Ekstensi -> Apps Script
 * 2. Paste seluruh kode ini ke Code.gs lalu Simpan (Ctrl+S)
 * 3. Pilih fungsi "setupDatabase" di toolbar atas dan klik Jalankan (Run)
 *    untuk membuat 13 tabel relasional secara otomatis!
 * 4. Klik Terapkan (Deploy) -> Deployment Baru -> Aplikasi Web (Web App)
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 5. Salin URL Web App yang muncul dan masukkan ke Pengaturan CMS -> Google Sheet Connector.
 */

const SCHEMA = {
  Shipments: [
    'id', 'no_order', 'tahun', 'bulan', 'user_pemberi_kerja', 'cnee', 'no_inv',
    'no_bl', 'tgl_bl', 'eta', 'status', 'no_aju', 'do_status', 'ppjk', 'vessel',
    'pol', 'pod', 'accept_doc', 'received_doc', 'delivery_date', 'work_type',
    'vendor', 'custom_fields_json', 'created_at', 'updated_at'
  ],
  Shipment_Containers: [
    'id', 'shipment_id', 'no_container', 'ukuran', 'no_seal',
    'pkgs_count', 'pkgs_unit', 'kgs', 'cbm', 'qty'
  ],
  Shipment_Items: [
    'id', 'shipment_id', 'urutan', 'description', 'hs_code',
    'pkgs', 'gross_weight', 'cbm', 'keterangan'
  ],
  Kepabeanan_PIB: [
    'id', 'shipment_id', 'no_order', 'cnee', 'no_aju', 'respon', 'tgl_nhi', 'nopen_pib',
    'tgl_pib', 'tgl_respon_pib', 'tgl_pemeriksaan', 'tgl_npd_dnp',
    'tgl_submit_npd_dnp', 'tgl_sptnp', 'tgl_sppb', 'updated_at'
  ],
  Plan_Shipment: [
    'id', 'no_urut', 'tgl_email_diterima', 'nama_importir', 'no_invoice',
    'tgl_invoice', 'party', 'no_bl', 'tgl_bl', 'pod', 'eta',
    'doc_checked', 'doc_date', 'pabean_checked', 'pabean_date',
    'req_pib_checked', 'req_pib_date', 'pengiriman_checked', 'pengiriman_date', 'created_at'
  ],
  Surat_Jalan: [
    'id', 'no_surat', 'tanggal_surat', 'shipment_id', 'no_order', 'container_id',
    'importir', 'pol', 'vessel', 'eta', 'no_polisi_truck', 'no_container',
    'no_seal', 'no_bl', 'party', 'pkgs_summary', 'gw_summary', 'cbm_summary',
    'warehouse_id', 'tujuan_bongkar_nama', 'tujuan_bongkar_alamat', 'tujuan_bongkar_pic',
    'items_json', 'pengirim', 'supir_truck', 'penerima', 'created_by', 'created_at'
  ],
  Invoices: [
    'id', 'no_invoice', 'tanggal_invoice', 'jatuh_tempo', 'shipment_id',
    'no_order', 'no_bl', 'no_aju', 'vessel', 'party', 'billing_id', 'cnee',
    'npwp', 'alamat_cnee', 'currency', 'subtotal', 'ppn_rate', 'ppn_amount',
    'pph23_rate', 'pph23_amount', 'grand_total', 'status', 'catatan', 'created_by', 'created_at'
  ],
  Invoice_Items: [
    'id', 'invoice_id', 'deskripsi', 'kategori', 'qty', 'satuan', 'harga_satuan', 'jumlah'
  ],
  Alamat_Gudang: [
    'id', 'no_urut', 'nama_gudang', 'alamat_lengkap', 'pic', 'no_tlp'
  ],
  Alamat_Penagihan: [
    'id', 'no_urut', 'cnee', 'npwp', 'alamat_cnee'
  ],
  Users: [
    'id', 'name', 'username', 'role', 'active', 'permissions_json', 'created_at'
  ],
  CMS_Settings: [
    'key', 'value'
  ],
  Activity_Log: [
    'id', 'timestamp', 'date_str', 'time_str', 'username', 'user_name', 'role', 'module', 'action', 'details'
  ],
  Pembukuan_Akun: [
    'id', 'kode_akun', 'nama_akun', 'tipe', 'nomor_rekening', 'saldo_awal', 'mata_uang', 'aktif', 'catatan', 'updated_at'
  ],
  Pembukuan_Transaksi: [
    'id', 'no_bukti', 'tanggal', 'tipe', 'kategori', 'akun_id', 'akun_nama',
    'akun_tujuan_id', 'akun_tujuan_nama', 'nominal', 'status_pembayaran',
    'tanggal_jatuh_tempo', 'tanggal_lunas', 'shipment_id', 'no_order',
    'invoice_id', 'no_invoice', 'pihak_terkait', 'metode_pembayaran',
    'referensi', 'uraian', 'catatan', 'created_by', 'created_at', 'updated_at'
  ]
};

/**
 * Jalankan fungsi ini SEKALI saja dari Editor Apps Script untuk membuat seluruh struktur database.
 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach((sheetName) => {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SCHEMA[sheetName];
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#0F172A');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  });

  // Hapus Sheet1 bawaan jika kosong dan tabel lain sudah ada
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }
  Logger.log('Database relasional BOKATRANS CMS berhasil dibuat (15 tabel).');
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'pull') {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const payload = {};
    Object.keys(SCHEMA).forEach((sheetName) => {
      payload[sheetName] = readSheetObjects_(ss, sheetName);
    });
    return jsonResponse_({ ok: true, data: payload, syncedAt: new Date().toISOString() });
  }
  return jsonResponse_({
    ok: true,
    service: 'BOKATRANS CMS Google Sheet Bridge',
    tables: Object.keys(SCHEMA)
  });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'sync_snapshot' && body.snapshot) {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      setupDatabase();
      writeSnapshotToSheets_(ss, body.snapshot);
      return jsonResponse_({ ok: true, message: 'Snapshot berhasil disinkronkan ke Google Sheet.', syncedAt: new Date().toISOString() });
    }
    return jsonResponse_({ ok: false, error: 'Action tidak dikenal' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function writeSnapshotToSheets_(ss, snap) {
  // 1. Shipments + Relational Containers + Relational Items
  const shipmentRows = [];
  const containerRows = [];
  const itemRows = [];
  (snap.shipments || []).forEach((s) => {
    shipmentRows.push([
      s.id, s.noOrder, s.tahun, s.bulan, s.userPemberiKerja, s.cnee, s.noInv,
      s.noBl, s.tglBl, s.eta, s.status, s.noAju, s.doStatus, s.ppjk, s.vessel,
      s.pol, s.pod, s.acceptDocDate, s.receivedDocDate, s.deliveryDate, s.workType,
      s.vendor, JSON.stringify(s.customFields || {}), s.createdAt, s.updatedAt
    ]);
    (s.containers || []).forEach((c) => {
      containerRows.push([
        c.id, s.id, c.noContainer, c.ukuran, c.noSeal,
        c.pkgsCount, c.pkgsUnit, c.kgs, c.cbm, c.qty
      ]);
    });
    (s.items || []).forEach((it) => {
      itemRows.push([
        it.id, s.id, it.urutan, it.description, it.hsCode,
        it.pkgs, it.grossWeight, it.cbm, it.keterangan
      ]);
    });
  });

  overwriteSheet_(ss, 'Shipments', shipmentRows);
  overwriteSheet_(ss, 'Shipment_Containers', containerRows);
  overwriteSheet_(ss, 'Shipment_Items', itemRows);

  overwriteSheet_(ss, 'Kepabeanan_PIB', (snap.kepabeanan || []).map((k) => [
    k.id, k.shipmentId, k.noOrder, k.cnee, k.noAju, k.respon, k.tglNhi || '', k.nopenPib,
    k.tglPib, k.tglResponPib, k.tglPemeriksaan, k.tglNpdDnp,
    k.tglSubmitNpdDnp, k.tglSptnp, k.tglSppb, k.updatedAt
  ]));

  overwriteSheet_(ss, 'Plan_Shipment', (snap.planShipments || []).map((p) => [
    p.id, p.noUrut, p.tglEmailDiterima, p.namaImportir, p.noInvoice,
    p.tglInvoice, p.party, p.noBl, p.tglBl, p.pod, p.eta,
    p.docChecked, p.docDate, p.pabeanChecked, p.pabeanDate,
    p.reqPibChecked, p.reqPibDate, p.pengirimanChecked, p.pengirimanDate, p.createdAt
  ]));

  overwriteSheet_(ss, 'Surat_Jalan', (snap.suratJalanList || []).map((sj) => [
    sj.id, sj.noSurat, sj.tanggalSurat, sj.shipmentId, sj.noOrder, sj.containerId,
    sj.importir, sj.pol, sj.vessel, sj.eta, sj.noPolisiTruck, sj.noContainer,
    sj.noSeal, sj.noBl, sj.party, sj.pkgsSummary, sj.gwSummary, sj.cbmSummary,
    sj.warehouseId, sj.tujuanBongkarNama, sj.tujuanBongkarAlamat, sj.tujuanBongkarPic,
    JSON.stringify(sj.items || []), sj.pengirim, sj.supirTruck, sj.penerima, sj.createdBy, sj.createdAt
  ]));

  const invRows = [];
  const invItemRows = [];
  (snap.invoices || []).forEach((inv) => {
    invRows.push([
      inv.id, inv.noInvoice, inv.tanggalInvoice, inv.jatuhTempo, inv.shipmentId,
      inv.noOrder, inv.noBl, inv.noAju, inv.vessel, inv.party, inv.billingId, inv.cnee,
      inv.npwp, inv.alamatCnee, inv.currency, inv.subtotal, inv.ppnRate, inv.ppnAmount,
      inv.pph23Rate, inv.pph23Amount, inv.grandTotal, inv.status, inv.catatan, inv.createdBy, inv.createdAt
    ]);
    (inv.items || []).forEach((it) => {
      invItemRows.push([
        it.id, inv.id, it.deskripsi, it.kategori, it.qty, it.satuan, it.hargaSatuan, it.jumlah
      ]);
    });
  });
  overwriteSheet_(ss, 'Invoices', invRows);
  overwriteSheet_(ss, 'Invoice_Items', invItemRows);

  overwriteSheet_(ss, 'Alamat_Gudang', (snap.alamatGudang || []).map((g) => [
    g.id, g.noUrut, g.namaGudang, g.alamatLengkap, g.pic, g.noTlp
  ]));

  overwriteSheet_(ss, 'Alamat_Penagihan', (snap.alamatPenagihan || []).map((a) => [
    a.id, a.noUrut, a.cnee, a.npwp, a.alamatCnee
  ]));

  overwriteSheet_(ss, 'Activity_Log', (snap.activityLogs || []).map((l) => [
    l.id, l.timestamp, l.dateStr, l.timeStr, l.username, l.userName, l.role, l.module, l.action, l.details
  ]));

  overwriteSheet_(ss, 'Pembukuan_Akun', (snap.accountingAccounts || []).map((acc) => [
    acc.id, acc.kodeAkun, acc.namaAkun, acc.tipe, acc.nomorRekening || '',
    acc.saldoAwal, acc.mataUang, acc.aktif, acc.catatan || '', acc.updatedAt
  ]));

  overwriteSheet_(ss, 'Pembukuan_Transaksi', (snap.accountingEntries || []).map((ent) => [
    ent.id, ent.noBukti, ent.tanggal, ent.tipe, ent.kategori, ent.akunId, ent.akunNama,
    ent.akunTujuanId || '', ent.akunTujuanNama || '', ent.nominal, ent.statusPembayaran,
    ent.tanggalJatuhTempo || '', ent.tanggalLunas || '', ent.shipmentId || '', ent.noOrder || '',
    ent.invoiceId || '', ent.noInvoice || '', ent.pihakTerkait, ent.metodePembayaran,
    ent.referensi || '', ent.uraian, ent.catatan || '', ent.createdBy, ent.createdAt, ent.updatedAt
  ]));

  if (snap.settings) {
    overwriteSheet_(ss, 'CMS_Settings', Object.entries(snap.settings).map(([k, v]) => [
      k, typeof v === 'string' ? v : JSON.stringify(v)
    ]));
  }
}

function overwriteSheet_(ss, sheetName, rows) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
}

function readSheetObjects_(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  return values.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
