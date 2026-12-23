import type {
  AccountingConfig,
  AccountingDefaultAccounts,
  AccountingParty,
  CoaAccount,
  CoaAccountType,
  CoaNormalBalance,
  FiscalAdjustment,
  HppMappingRule,
  TaxProfile,
} from '../types.ts';

export const COA_TYPE_ORDER: CoaAccountType[] = [
  'ASET',
  'KEWAJIBAN',
  'EKUITAS',
  'PENDAPATAN',
  'HPP',
  'BIAYA',
  'PENDAPATAN_LAIN',
  'BIAYA_LAIN',
];

export const COA_TYPE_LABEL: Record<CoaAccountType, string> = {
  ASET: 'ASET',
  KEWAJIBAN: 'KEWAJIBAN',
  EKUITAS: 'EKUITAS',
  PENDAPATAN: 'PENDAPATAN',
  HPP: 'HPP / BIAYA LANGSUNG',
  BIAYA: 'BIAYA OPERASIONAL',
  PENDAPATAN_LAIN: 'PENDAPATAN LAIN-LAIN',
  BIAYA_LAIN: 'BIAYA LAIN-LAIN',
};

export const DEFAULT_NORMAL_BALANCE: Record<CoaAccountType, CoaNormalBalance> = {
  ASET: 'DEBIT',
  KEWAJIBAN: 'KREDIT',
  EKUITAS: 'KREDIT',
  PENDAPATAN: 'KREDIT',
  HPP: 'DEBIT',
  BIAYA: 'DEBIT',
  PENDAPATAN_LAIN: 'KREDIT',
  BIAYA_LAIN: 'DEBIT',
};

export const COA_TYPE_IS_LABA_RUGI: Record<CoaAccountType, boolean> = {
  ASET: false,
  KEWAJIBAN: false,
  EKUITAS: false,
  PENDAPATAN: true,
  HPP: true,
  BIAYA: true,
  PENDAPATAN_LAIN: true,
  BIAYA_LAIN: true,
};

export const COA_TYPE_IS_NERACA: Record<CoaAccountType, boolean> = {
  ASET: true,
  KEWAJIBAN: true,
  EKUITAS: true,
  PENDAPATAN: false,
  HPP: false,
  BIAYA: false,
  PENDAPATAN_LAIN: false,
  BIAYA_LAIN: false,
};

function coa(
  kode: string,
  nama: string,
  tipe: CoaAccountType,
  kelompok: string,
  saldoAwal = 0,
  kasBank = false
): CoaAccount {
  return {
    id: `coa-${kode}`,
    kode,
    nama,
    tipe,
    kelompok,
    saldoNormal: DEFAULT_NORMAL_BALANCE[tipe],
    saldoAwal,
    kasBank,
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

// ---------------------------------------------------------------------------
// 01. MASTER COA — bagan akun standar EMKL yang dapat dikostumisasi penuh
// ---------------------------------------------------------------------------
export const DEFAULT_COA: CoaAccount[] = [
  coa('1101', 'Kas Kecil Operasional', 'ASET', 'Aset Lancar', 25000000, true),
  coa('1102', 'Bank Mandiri KCP Sunter', 'ASET', 'Aset Lancar', 185000000, true),
  coa('1103', 'Bank BCA Operasional', 'ASET', 'Aset Lancar', 64500000, true),
  coa('1201', 'Piutang Usaha — Jasa EMKL', 'ASET', 'Piutang', 0),
  coa('1202', 'Piutang Karyawan', 'ASET', 'Piutang', 0),
  coa('1301', 'Uang Muka Vendor', 'ASET', 'Uang Muka', 0),
  coa('1302', 'PPN Masukan', 'ASET', 'Pajak Dibayar Dimuka', 0),
  coa('1303', 'PPh 23 Dibayar Dimuka', 'ASET', 'Pajak Dibayar Dimuka', 0),
  coa('1304', 'PPh 25 Dibayar Dimuka', 'ASET', 'Pajak Dibayar Dimuka', 0),
  coa('1401', 'Perlengkapan Kantor', 'ASET', 'Aset Lancar Lainnya', 0),
  coa('1501', 'Peralatan Operasional', 'ASET', 'Aset Tetap', 0),
  coa('1502', 'Akumulasi Penyusutan Peralatan', 'ASET', 'Akumulasi Penyusutan', 0),
  coa('1503', 'Kendaraan Operasional', 'ASET', 'Aset Tetap', 0),
  coa('1504', 'Akumulasi Penyusutan Kendaraan', 'ASET', 'Akumulasi Penyusutan', 0),

  coa('2101', 'Hutang Usaha — Vendor', 'KEWAJIBAN', 'Hutang Lancar', 0),
  coa('2102', 'Hutang Pelayaran & DO', 'KEWAJIBAN', 'Hutang Lancar', 0),
  coa('2103', 'Hutang Gaji & Tunjangan', 'KEWAJIBAN', 'Hutang Lancar', 0),
  coa('2201', 'PPN Keluaran', 'KEWAJIBAN', 'Hutang Pajak', 0),
  coa('2202', 'PPh 23 Dipungut', 'KEWAJIBAN', 'Hutang Pajak', 0),
  coa('2203', 'PPh 21 Karyawan', 'KEWAJIBAN', 'Hutang Pajak', 0),
  coa('2204', 'PPh 29 Badan', 'KEWAJIBAN', 'Hutang Pajak', 0),
  coa('2301', 'Pendapatan Diterima Dimuka', 'KEWAJIBAN', 'Pendapatan Diterima Dimuka', 0),

  coa('3101', 'Modal Disetor', 'EKUITAS', 'Modal', 0),
  coa('3201', 'Laba Ditahan', 'EKUITAS', 'Laba Ditahan', 0),
  coa('3301', 'Ikhtisar Laba Rugi', 'EKUITAS', 'Laba Ditahan', 0),
  coa('3401', 'Prive / Penarikan Pemilik', 'EKUITAS', 'Prive', 0),

  coa('4101', 'Pendapatan Jasa Customs Clearance (PPJK)', 'PENDAPATAN', 'Pendapatan Jasa EMKL', 0),
  coa('4102', 'Pendapatan Trucking & Handling', 'PENDAPATAN', 'Pendapatan Jasa EMKL', 0),
  coa('4103', 'Pendapatan Reimbursement', 'PENDAPATAN', 'Pendapatan Jasa EMKL', 0),
  coa('4104', 'Pendapatan Lain-lain', 'PENDAPATAN', 'Pendapatan Jasa EMKL', 0),

  coa('5101', 'HPP — Biaya Pelayaran, DO & Port Charges', 'HPP', 'Biaya Langsung Jasa', 0),
  coa('5102', 'HPP — Biaya Trucking & Armada', 'HPP', 'Biaya Langsung Jasa', 0),
  coa('5103', 'HPP — Biaya Handling & Dokumentasi', 'HPP', 'Biaya Langsung Jasa', 0),
  coa('5104', 'HPP — Biaya Storage & Penumpukan', 'HPP', 'Biaya Langsung Jasa', 0),
  coa('5105', 'HPP — Bea Masuk, PDRI & Pajak Impor', 'HPP', 'Biaya Langsung Jasa', 0),
  coa('5106', 'HPP — Reimbursement ke Vendor', 'HPP', 'Biaya Langsung Jasa', 0),

  coa('6101', 'Beban Gaji & Tunjangan', 'BIAYA', 'Beban Operasional', 0),
  coa('6102', 'Beban Sewa Kantor & Gudang', 'BIAYA', 'Beban Operasional', 0),
  coa('6103', 'Beban Listrik, Air & Internet', 'BIAYA', 'Beban Operasional', 0),
  coa('6104', 'Beban Telekomunikasi & Komunikasi', 'BIAYA', 'Beban Operasional', 0),
  coa('6105', 'Beban Transportasi & Perjalanan Dinas', 'BIAYA', 'Beban Operasional', 0),
  coa('6106', 'Beban Perlengkapan & ATK', 'BIAYA', 'Beban Operasional', 0),
  coa('6107', 'Beban Penyusutan', 'BIAYA', 'Beban Operasional', 0),
  coa('6108', 'Beban Jasa Profesional & Perizinan', 'BIAYA', 'Beban Operasional', 0),
  coa('6109', 'Beban Pelatihan & Sertifikasi', 'BIAYA', 'Beban Operasional', 0),
  coa('6110', 'Beban Asuransi', 'BIAYA', 'Beban Operasional', 0),

  coa('7101', 'Pendapatan Bunga Bank', 'PENDAPATAN_LAIN', 'Pendapatan Lain-lain', 0),
  coa('7102', 'Laba Selisih Kurs', 'PENDAPATAN_LAIN', 'Pendapatan Lain-lain', 0),
  coa('8101', 'Beban Bunga & Administrasi Bank', 'BIAYA_LAIN', 'Biaya Lain-lain', 0),
  coa('8102', 'Beban Pajak Final & Denda Pajak', 'BIAYA_LAIN', 'Biaya Lain-lain', 0),
  coa('8103', 'Rugi Selisih Kurs', 'BIAYA_LAIN', 'Biaya Lain-lain', 0),
];

// ---------------------------------------------------------------------------
// 02/03. MASTER CUSTOMER & VENDOR
// ---------------------------------------------------------------------------
function party(
  kode: string,
  nama: string,
  npwp: string,
  alamat: string,
  kota: string,
  terminHari: number,
  akunKode: string
): AccountingParty {
  return {
    id: `party-${kode}`,
    kode,
    nama,
    npwp,
    alamat,
    kota,
    kontak: '',
    telepon: '',
    email: '',
    terminHari,
    akunKode,
    saldoAwal: 0,
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

export const DEFAULT_CUSTOMERS: AccountingParty[] = [
  party(
    'C-0001',
    'PT. NUSANTARA ELEKTRONIK MAJU',
    '01.432.891.2-054.000',
    'Jl. Industri Selatan Blok GG No. 5, Kawasan Industri Jababeka',
    'Cikarang',
    30,
    '1201'
  ),
  party(
    'C-0002',
    'PT. JAVA MESIN INDUSTRI',
    '03.671.228.5-614.000',
    'Jl. Rungkut Industri III No. 62, SIER',
    'Surabaya',
    45,
    '1201'
  ),
  party(
    'C-0003',
    'PT. SINAR TEKSTIL MANDIRI',
    '02.119.540.8-503.000',
    'Jl. Raya Semarang - Kendal KM 12, Kawasan Industri Kendal',
    'Semarang',
    30,
    '1201'
  ),
];

export const DEFAULT_VENDORS: AccountingParty[] = [
  party(
    'V-0001',
    'PT. ARTHA LOGISTIK PRIMA',
    '04.221.776.3-017.000',
    'Jl. Raya Cakung Cilincing No. 88',
    'Jakarta Utara',
    30,
    '2101'
  ),
  party(
    'V-0002',
    'CV. SURYA TRANS NUSANTARA',
    '05.883.410.7-608.000',
    'Jl. Tambak Osowilangun No. 21',
    'Surabaya',
    30,
    '2101'
  ),
  party(
    'V-0003',
    'COSCO SHIPPING LINES INDONESIA',
    '06.117.884.9-041.000',
    'Menara Global Lantai 12, Jl. Jend. Gatot Subroto Kav. 27',
    'Jakarta Selatan',
    14,
    '2102'
  ),
  party(
    'V-0004',
    'MAERSK INDONESIA',
    '07.334.209.1-042.000',
    'Jakarta International Container Terminal Building',
    'Jakarta Utara',
    14,
    '2102'
  ),
];

// ---------------------------------------------------------------------------
// 09. REKAP HPP — aturan pemetaan biaya langsung per nomor JO
// ---------------------------------------------------------------------------
export const DEFAULT_HPP_RULES: HppMappingRule[] = [
  {
    id: 'hpp-rule-1',
    nama: 'Pelayaran, DO & Port Charges',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Pelayaran',
    coaKode: '5101',
    coaNama: 'HPP — Biaya Pelayaran, DO & Port Charges',
    prioritas: 1,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-2',
    nama: 'Trucking & Armada',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Trucking',
    coaKode: '5102',
    coaNama: 'HPP — Biaya Trucking & Armada',
    prioritas: 2,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-3',
    nama: 'Handling & Dokumentasi',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Handling',
    coaKode: '5103',
    coaNama: 'HPP — Biaya Handling & Dokumentasi',
    prioritas: 3,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-4',
    nama: 'Storage & Penumpukan',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Storage',
    coaKode: '5104',
    coaNama: 'HPP — Biaya Storage & Penumpukan',
    prioritas: 4,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-5',
    nama: 'Bea Masuk & PDRI',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Bea Masuk',
    coaKode: '5105',
    coaNama: 'HPP — Bea Masuk, PDRI & Pajak Impor',
    prioritas: 5,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-6',
    nama: 'Reimbursement',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Reimbursement',
    coaKode: '5106',
    coaNama: 'HPP — Reimbursement ke Vendor',
    prioritas: 6,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-7',
    nama: 'Gaji & Tunjangan (bukan HPP)',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Gaji',
    coaKode: '6101',
    coaNama: 'Beban Gaji & Tunjangan',
    prioritas: 7,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'hpp-rule-8',
    nama: 'Operasional Lapangan',
    aktif: true,
    matchField: 'kategori',
    matchOperator: 'MENGANDUNG',
    matchValue: 'Operasional',
    coaKode: '6106',
    coaNama: 'Beban Perlengkapan & ATK',
    prioritas: 8,
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

export const DEFAULT_HPP_FALLBACK_COA = '5106';

// ---------------------------------------------------------------------------
// 14. LAPORAN PAJAK — profil pajak yang dapat dikostumisasi
// ---------------------------------------------------------------------------
export const DEFAULT_TAX_PROFILES: TaxProfile[] = [
  {
    id: 'tax-1',
    kode: 'PPN-OUT',
    nama: 'PPN Keluaran 11%',
    jenis: 'PPN_KELUARAN',
    tarif: 11,
    coaKode: '2201',
    coaNama: 'PPN Keluaran',
    deskripsi: 'PPN atas penyerahan jasa EMKL kepada customer',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-2',
    kode: 'PPN-IN',
    nama: 'PPN Masukan 11%',
    jenis: 'PPN_MASUKAN',
    tarif: 11,
    coaKode: '1302',
    coaNama: 'PPN Masukan',
    deskripsi: 'PPN atas perolehan barang/jasa dari vendor',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-3',
    kode: 'PPH23-POT',
    nama: 'PPh 23 Dipotong Customer (2%)',
    jenis: 'PPH_23_DIPOTONG',
    tarif: 2,
    coaKode: '1303',
    coaNama: 'PPh 23 Dibayar Dimuka',
    deskripsi: 'PPh 23 yang dipotong customer atas jasa kita',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-4',
    kode: 'PPH23-PUNG',
    nama: 'PPh 23 Dipungut dari Vendor (2%)',
    jenis: 'PPH_23_DIPUNGUT',
    tarif: 2,
    coaKode: '2202',
    coaNama: 'PPh 23 Dipungut',
    deskripsi: 'PPh 23 yang kita potong atas jasa vendor',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-5',
    kode: 'PPH21',
    nama: 'PPh 21 Karyawan',
    jenis: 'PPH_21',
    tarif: 5,
    coaKode: '2203',
    coaNama: 'PPh 21 Karyawan',
    deskripsi: 'Pemotongan PPh 21 atas penghasilan karyawan',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-6',
    kode: 'PPH42',
    nama: 'PPh 4 ayat (2) Final',
    jenis: 'PPH_4_2',
    tarif: 10,
    coaKode: '8102',
    coaNama: 'Beban Pajak Final & Denda Pajak',
    deskripsi: 'PPh final atas sewa/pengalihan hak atas tanah & bangunan',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-7',
    kode: 'PPH25',
    nama: 'PPh 25 Angsuran Bulanan',
    jenis: 'PPH_25',
    tarif: 22,
    coaKode: '1304',
    coaNama: 'PPh 25 Dibayar Dimuka',
    deskripsi: 'Angsuran PPh 25 bulanan',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'tax-8',
    kode: 'PPH29',
    nama: 'PPh 29 Badan Kurang Bayar',
    jenis: 'PPH_29',
    tarif: 22,
    coaKode: '2204',
    coaNama: 'PPh 29 Badan',
    deskripsi: 'PPh badan kurang bayar akhir tahun',
    aktif: true,
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

export const DEFAULT_FISCAL_ADJUSTMENTS: FiscalAdjustment[] = [
  {
    id: 'fiskal-1',
    nama: 'Beban Jamuan & Entertain Tanpa Daftar Nominatif',
    jenis: 'KOREKSI_POSITIF',
    coaKode: '6105',
    coaNama: 'Beban Transportasi & Perjalanan Dinas',
    nominal: 0,
    keterangan: 'Koreksi positif sesuai Pasal 6 & 9 UU PPh',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'fiskal-2',
    nama: 'Penyusutan Kendaraan Non-Komersial',
    jenis: 'KOREKSI_POSITIF',
    coaKode: '6107',
    coaNama: 'Beban Penyusutan',
    nominal: 0,
    keterangan: 'Pembebanan penyusutan di atas tarif fiskal',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'fiskal-3',
    nama: 'Penghasilan Bunga Bank (PPh Final)',
    jenis: 'KOREKSI_NEGATIF',
    coaKode: '7101',
    coaNama: 'Pendapatan Bunga Bank',
    nominal: 0,
    keterangan: 'Penghasilan yang sudah dikenakan PPh final dikeluarkan dari DPP',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

export const DEFAULT_ACCOUNTING_DEFAULT_ACCOUNTS: AccountingDefaultAccounts = {
  piutangUsaha: '1201',
  hutangUsaha: '2101',
  ppnKeluaran: '2201',
  ppnMasukan: '1302',
  pph23Dipungut: '2202',
  pendapatanJasa: '4101',
  hppJasa: '5101',
  kas: '1101',
  bank: '1102',
  labaDitahan: '3201',
  modal: '3101',
  biayaOperasional: '6101',
};

export function createDefaultAccountingConfig(): AccountingConfig {
  return {
    coa: DEFAULT_COA.map((a) => ({ ...a })),
    customers: DEFAULT_CUSTOMERS.map((p) => ({ ...p })),
    vendors: DEFAULT_VENDORS.map((p) => ({ ...p })),
    cashBank: [],
    journals: [],
    hppRules: DEFAULT_HPP_RULES.map((r) => ({ ...r })),
    taxProfiles: DEFAULT_TAX_PROFILES.map((t) => ({ ...t })),
    fiscalAdjustments: DEFAULT_FISCAL_ADJUSTMENTS.map((f) => ({ ...f })),
    defaultAccounts: { ...DEFAULT_ACCOUNTING_DEFAULT_ACCOUNTS },
    fiscal: {
      tahunPajak: new Date().getFullYear(),
      tarifPphBadan: 22,
      ppnTarif: 11,
      metodeHpp: 'FULL_COSTING',
    },
    updatedAt: '2026-01-01T00:00:00Z',
  };
}
