export type UserRole = 'super_admin' | 'admin' | 'user';

export type ModulePermission =
  | 'dashboard'
  | 'plan_shipment'
  | 'data_shipment'
  | 'kepabeanan'
  | 'penjualan'
  | 'rekap_penjualan'
  | 'pembelian'
  | 'rekap_pembelian'
  | 'generator_surat_jalan'
  | 'list_surat_jalan'
  | 'alamat_gudang'
  | 'excel_import_export'
  | 'acc_coa'
  | 'acc_customer'
  | 'acc_vendor'
  | 'acc_sales_invoice'
  | 'acc_purchase_invoice'
  | 'acc_kas_bank'
  | 'acc_jurnal_umum'
  | 'acc_buku_besar'
  | 'acc_rekap_hpp'
  | 'acc_neraca_lajur'
  | 'acc_laba_rugi'
  | 'acc_neraca'
  | 'acc_rekonsiliasi_fiskal'
  | 'acc_laporan_pajak'
  | 'acc_pengaturan'
  | 'dashboard_pembukuan'
  | 'pembukuan'
  | 'manajemen_user'
  | 'pengaturan_cms';

export type CrudAction = 'create' | 'read' | 'update' | 'delete';

export interface CrudPermission {
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
}

export type ModuleCrudMap = Partial<Record<ModulePermission, CrudPermission>>;

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
  permissions: ModulePermission[];
  crudPermissions?: ModuleCrudMap;
  createdAt: string;
}

export interface CustomColumnDef {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'date';
}

export interface ShipmentFieldOptions {
  users: string[];
  ppjk: string[];
  pods: string[];
  workTypes: string[];
  vendors: string[];
}

export interface InvoiceTaxOption {
  id: string;
  rate: number;
  label: string;
}

export interface InvoiceTaxOptions {
  ppnOptions: InvoiceTaxOption[];
  pph23Options: InvoiceTaxOption[];
}

export interface InvoiceNoteOptions {
  billingNoteOptions: string[];
  catatanOptions: string[];
}

export interface InvoiceServiceOptions {
  salesOptions: string[];
  purchaseOptions: string[];
}

export interface ShipmentTrackingLink {
  id: string;
  name: string;
  url: string;
}

export type HeaderQuickLinkCategory =
  | 'storage'
  | 'depo-jakarta'
  | 'depo-semarang'
  | 'depo-surabaya';

export interface HeaderQuickLink {
  id: string;
  name: string;
  url: string;
  category: HeaderQuickLinkCategory;
}

// ===========================================================================
// NOTIFIKASI TELEGRAM — ALERT ETA & peristiwa operasional
// ===========================================================================

/**
 * Jenis pemicu notifikasi:
 * - ETA_LESS_THAN    : ETA tersisa kurang dari N hari
 * - ETA_OVERDUE      : ETA sudah terlewat (kapal delay)
 * - STATUS_IS        : shipment mencapai status tertentu
 * - RESPON_IS        : dokumen kepabeanan memperoleh respon tertentu (mis. SPPB)
 * - DAYS_SINCE_STATUS_OVER : sudah lebih dari N hari pada status tertentu
 */
export type NotifTriggerKind =
  | 'ETA_LESS_THAN'
  | 'ETA_OVERDUE'
  | 'STATUS_IS'
  | 'RESPON_IS'
  | 'DAYS_SINCE_STATUS_OVER';

export interface NotifEventConfig {
  id: string;
  label: string;
  enabled: boolean;
  trigger: NotifTriggerKind;
  /** Ambang hari untuk ETA_LESS_THAN dan DAYS_SINCE_STATUS_OVER. */
  thresholdDays?: number;
  /** Status acuan untuk STATUS_IS dan DAYS_SINCE_STATUS_OVER. */
  status?: ShipmentStatus;
  /** Respon kepabeanan acuan untuk RESPON_IS. */
  respon?: string;
  /** Template pesan; mendukung placeholder {{noOrder}}, {{cnee}}, {{eta}}, dll. */
  template: string;
  /** Peristiwa bawaan sistem tidak dapat dihapus. */
  builtIn?: boolean;
}

export interface NotifConfig {
  enabled: boolean;
  /** Jam pengiriman otomatis harian dalam WIB (0-23). */
  sendHour: number;
  /** Kirim notifikasi ketika pengguna menyimpan perubahan data (real-time). */
  realtimeOnSave: boolean;
  events: NotifEventConfig[];
  /** Kunci dedupe yang sudah pernah dikirim: "YYYY-MM-DD|eventId|shipmentId". */
  sentLog: string[];
  lastRunAt?: string;
  lastRunSummary?: string;
  lastError?: string;
}

export interface CmsSettings {
  appTitle: string;
  appLogoUrl: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyNpwp: string;
  companyCity?: string;
  kopLogoUrl: string;
  bankCompanyName?: string;
  bankName?: string;
  bankAddress?: string;
  bankAccountNumber?: string;
  companyStampUrl?: string;
  defaultSignatureUrl?: string;
  suratJalanQrSignatureUrl?: string;
  suratJalanQrStampUrl?: string;
  /** Legacy combined Surat Jalan image, kept for existing CMS data. */
  suratJalanQrSignatureStampUrl?: string;
  /**
   * Kunci HMAC untuk token QR verifikasi dokumen (Surat Jalan & Invoice).
   * Hanya dipakai di server dan sengaja tidak pernah dikirim ke klien.
   */
  docSigningSecret?: string;
  customShipmentColumns: CustomColumnDef[];
  shipmentFieldOptions?: ShipmentFieldOptions;
  invoiceTaxOptions?: InvoiceTaxOptions;
  invoiceNoteOptions?: InvoiceNoteOptions;
  invoiceServiceOptions?: InvoiceServiceOptions;
  kepabeananResponOptions?: string[];
  shipmentTrackingLinks?: ShipmentTrackingLink[];
  headerQuickLinks?: HeaderQuickLink[];
  notifConfig: NotifConfig;
}

export type PlanPod = string;
export type PlanProgressLevel = 'Rendah' | 'Sedang' | 'Tinggi' | 'Selesai';

export interface PlanShipment {
  id: string;
  noUrut: number;
  tglEmailDiterima: string;
  namaImportir: string;
  noInvoice: string;
  tglInvoice: string;
  party: string;
  noBl: string;
  tglBl: string;
  pod: PlanPod;
  eta: string;
  docChecked: boolean;
  docDate: string;
  pabeanChecked: boolean;
  pabeanDate: string;
  reqPibChecked: boolean;
  reqPibDate: string;
  pengirimanChecked: boolean;
  pengirimanDate: string;
  createdAt: string;
}

export type ShipmentStatus =
  | 'DRAFT'
  | 'SPJM'
  | 'SPJK'
  | 'SPPB'
  | 'DELIVERY'
  | 'INVOICE'
  | 'SELESAI';

export type DoStatus = 'On Proses' | 'Release';
export type ContainerSize = '20ft' | '40ft' | 'LCL';

export interface ShipmentContainer {
  id: string;
  shipmentId: string;
  noContainer: string;
  ukuran: ContainerSize;
  noSeal: string;
  pkgsCount: number;
  pkgsUnit: string;
  kgs: number;
  cbm: number;
  qty: number;
}

export interface ShipmentItem {
  id: string;
  shipmentId: string;
  urutan: number; // 1..5
  description: string;
  hsCode: string;
  pkgs: string;
  grossWeight: number;
  cbm: number;
  keterangan: string;
}

export interface Shipment {
  id: string;
  noOrder: string; // e.g. 26001
  tahun: number;
  bulan: string; // Januari..Desember (auto from deliveryDate)
  userPemberiKerja: string; // USER
  cnee: string; // Importir
  noInv: string;
  noBl: string;
  tglBl: string;
  eta: string;
  status: ShipmentStatus;
  noAju: string;
  doStatus: DoStatus;
  ppjk: string;
  vessel: string;
  pol: string;
  pod: string;
  acceptDocDate: string;
  receivedDocDate: string;
  deliveryDate: string;
  workType: string;
  vendor: string;
  containers: ShipmentContainer[];
  items: ShipmentItem[]; // max 5
  customFields: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface KepabeananPib {
  id: string;
  shipmentId: string;
  noOrder: string;
  cnee: string;
  noAju: string;
  respon: string; // SPJH, SPJM, SPJK, SPPB
  tglNhi?: string; // Tanggal NHI
  nopenPib: string;
  tglPib: string;
  tglResponPib: string; // SPJM/K/H
  tglPemeriksaan: string;
  tglNpdDnp: string;
  tglSubmitNpdDnp: string;
  tglSptnp: string;
  tglSppb: string;
  updatedAt: string;
}

export interface SuratJalanItemRow {
  description: string;
  hsCode: string;
  pkgs: string;
  grossWeight: string;
  cbm: string;
  keterangan: string;
}

export interface SuratJalan {
  id: string;
  noSurat: string; // SJ/{noOrder}(-A)/BOKAMT/{Romawi}/{Tahun}
  tanggalSurat: string;
  shipmentId: string;
  noOrder: string;
  containerId: string;
  importir: string;
  pol: string;
  vessel: string;
  eta: string;
  noAju: string;
  noPolisiTruck: string;
  noContainer: string;
  noSeal: string;
  noBl: string;
  party: string;
  pkgsSummary: string;
  gwSummary: string;
  cbmSummary: string;
  warehouseId: string;
  tujuanBongkarNama: string;
  tujuanBongkarAlamat: string;
  tujuanBongkarPic: string;
  items: SuratJalanItemRow[]; // 5 rows
  pengirim: string;
  supirTruck: string;
  penerima: string;
  /** Legacy combined signature/stamp image retained for existing Surat Jalan records. */
  pengirimSignatureStampUrl?: string;
  /** Token QR verifikasi dokumen (dibuat sekali, dipakai ulang saat cetak ulang). */
  qrToken?: string;
  qrIssuedAt?: string;
  createdBy: string;
  createdAt: string;
}

export interface InvoiceLineItem {
  id: string;
  deskripsi: string;
  kategori: 'Jasa Import / Clearance' | 'Trucking & Handling' | 'Reimbursement' | 'Lainnya';
  qty: number;
  satuan: string;
  hargaSatuan: number;
  jumlah: number;
}

export type InvoiceDocType = 'INVOICE' | 'DEBIT_NOTE';

// Penjualan = tagihan kita ke customer; Pembelian = tagihan vendor ke kita.
export type InvoiceRecordKind = 'SALE' | 'PURCHASE';

export interface InvoiceRecord {
  id: string;
  recordKind?: InvoiceRecordKind;
  docType?: InvoiceDocType;
  noInvoice: string;
  tanggalInvoice: string;
  jatuhTempo: string;
  shipmentId: string;
  noOrder: string;
  refNoInvoice?: string;
  refDate?: string;
  noBl: string;
  noAju: string;
  vessel: string;
  pol?: string;
  pod?: string;
  cargoType?: string;
  gwKgs?: string;
  cbm?: string;
  party: string;
  // Menyimpan id Master Customer (penjualan) atau Master Vendor (pembelian).
  billingId: string;
  cnee: string;
  npwp: string;
  alamatCnee: string;
  shippingCnee?: string;
  shippingAddress?: string;
  currency: 'IDR' | 'USD';
  items: InvoiceLineItem[];
  subtotal: number;
  ppnRate: number; // e.g., 0, 1.1, 11
  ppnAmount: number;
  pph23Rate: number; // e.g., 0, 2
  pph23Amount: number;
  grandTotal: number;
  status: 'DRAFT' | 'UNPAID' | 'PAID';
  bankCompanyName?: string;
  bankName?: string;
  bankAddress?: string;
  bankAccountNumber?: string;
  makerName?: string;
  signatureUrl?: string;
  stampUrl?: string;
  /** Token QR verifikasi dokumen (dibuat sekali, dipakai ulang saat cetak ulang). */
  qrToken?: string;
  qrIssuedAt?: string;
  billingNote?: string;
  catatan: string;
  createdBy: string;
  createdAt: string;
}

export interface AlamatGudang {
  id: string;
  noUrut: number;
  namaGudang: string;
  alamatLengkap: string;
  pic: string;
  noTlp: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  dateStr: string;
  timeStr: string;
  username: string;
  userName: string;
  role: UserRole;
  module: string;
  action: 'LOGIN' | 'CREATE' | 'UPDATE' | 'DELETE' | 'SETTINGS' | 'SYNC';
  details: string;
}

export type AccountingPaymentStatus = 'LUNAS' | 'PIUTANG' | 'HUTANG';
export type AccountingPaymentMethod =
  | 'Transfer Bank'
  | 'Tunai / Kas'
  | 'Giro / Cek'
  | 'Virtual Account'
  | 'Lainnya';

// ===========================================================================
// ACCOUNTING — Sistem Pembukuan EMKL (Excel-style, 14 sheet)
// ===========================================================================

export type CoaAccountType =
  | 'ASET'
  | 'KEWAJIBAN'
  | 'EKUITAS'
  | 'PENDAPATAN'
  | 'HPP'
  | 'BIAYA'
  | 'PENDAPATAN_LAIN'
  | 'BIAYA_LAIN';

export type CoaNormalBalance = 'DEBIT' | 'KREDIT';

export interface CoaAccount {
  id: string;
  kode: string;
  nama: string;
  tipe: CoaAccountType;
  kelompok: string;
  saldoNormal: CoaNormalBalance;
  saldoAwal?: number;
  kasBank?: boolean;
  aktif: boolean;
  catatan?: string;
  updatedAt: string;
}

export interface AccountingParty {
  id: string;
  kode: string;
  nama: string;
  npwp: string;
  alamat: string;
  kota?: string;
  kontak?: string;
  telepon?: string;
  email?: string;
  terminHari: number;
  akunKode?: string;
  saldoAwal?: number;
  aktif: boolean;
  catatan?: string;
  updatedAt: string;
}

export type CashBankJenis = 'PENERIMAAN' | 'PENGELUARAN' | 'TRANSFER';

export interface CashBankTransaction {
  id: string;
  noBukti: string;
  tanggal: string;
  jenis: CashBankJenis;
  coaKode: string;
  coaNama: string;
  coaTujuanKode?: string;
  coaTujuanNama?: string;
  coaLawanKode?: string;
  coaLawanNama?: string;
  nominal: number;
  metode: AccountingPaymentMethod;
  pihak: string;
  noInvoice?: string;
  noOrder?: string;
  uraian: string;
  referensi?: string;
  catatan?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLine {
  id: string;
  coaKode: string;
  coaNama: string;
  debit: number;
  kredit: number;
  keterangan?: string;
}

export type JournalEntryType =
  | 'UMUM'
  | 'PENJUALAN'
  | 'PEMBELIAN'
  | 'KAS_BANK'
  | 'HPP'
  | 'PENYESUAIAN';

export interface JournalEntry {
  id: string;
  noBukti: string;
  tanggal: string;
  tipe: JournalEntryType;
  referensi?: string;
  noOrder?: string;
  uraian: string;
  lines: JournalLine[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type HppMatchField = 'kategori' | 'deskripsi' | 'coaKode' | 'vendor' | 'noOrder';
export type HppMatchOperator = 'MENGANDUNG' | 'SAMA_DENGAN' | 'DIAWALI';

export interface HppMappingRule {
  id: string;
  nama: string;
  aktif: boolean;
  matchField: HppMatchField;
  matchOperator: HppMatchOperator;
  matchValue: string;
  coaKode: string;
  coaNama: string;
  prioritas: number;
  updatedAt: string;
}

export type TaxProfileJenis =
  | 'PPN_KELUARAN'
  | 'PPN_MASUKAN'
  | 'PPH_23_DIPUNGUT'
  | 'PPH_23_DIPOTONG'
  | 'PPH_21'
  | 'PPH_4_2'
  | 'PPH_25'
  | 'PPH_29';

export interface TaxProfile {
  id: string;
  kode: string;
  nama: string;
  jenis: TaxProfileJenis;
  tarif: number;
  coaKode: string;
  coaNama: string;
  deskripsi?: string;
  aktif: boolean;
  updatedAt: string;
}

export type FiscalAdjustmentJenis = 'KOREKSI_POSITIF' | 'KOREKSI_NEGATIF';

export interface FiscalAdjustment {
  id: string;
  nama: string;
  jenis: FiscalAdjustmentJenis;
  coaKode: string;
  coaNama: string;
  nominal: number;
  keterangan: string;
  updatedAt: string;
}

export interface AccountingDefaultAccounts {
  piutangUsaha: string;
  hutangUsaha: string;
  ppnKeluaran: string;
  ppnMasukan: string;
  pph23Dipungut: string;
  pendapatanJasa: string;
  hppJasa: string;
  kas: string;
  bank: string;
  labaDitahan: string;
  modal: string;
  biayaOperasional: string;
}

export interface AccountingFiscalConfig {
  tahunPajak: number;
  tarifPphBadan: number;
  ppnTarif: number;
  metodeHpp: string;
}

export interface AccountingConfig {
  coa: CoaAccount[];
  customers: AccountingParty[];
  vendors: AccountingParty[];
  cashBank: CashBankTransaction[];
  journals: JournalEntry[];
  hppRules: HppMappingRule[];
  taxProfiles: TaxProfile[];
  fiscalAdjustments: FiscalAdjustment[];
  defaultAccounts: AccountingDefaultAccounts;
  fiscal: AccountingFiscalConfig;
  updatedAt: string;
}

export interface CmsDatabaseSnapshot {
  settings: CmsSettings;
  planShipments: PlanShipment[];
  shipments: Shipment[];
  kepabeanan: KepabeananPib[];
  suratJalanList: SuratJalan[];
  invoices: InvoiceRecord[];
  alamatGudang: AlamatGudang[];
  accounting?: AccountingConfig;
  activityLogs: ActivityLog[];
  /** Ringkasan status integrasi notifikasi (tidak berisi token rahasia). */
  notifStatus?: NotifIntegrationStatus;
  /**
   * Token QR dokumen, dipetakan per id dokumen. Dihitung server karena kunci
   * HMAC-nya rahasia; klien hanya merender QR-nya saat mencetak.
   */
  docQrTokens?: Record<string, string>;
}

export interface NotifIntegrationStatus {
  telegramConfigured: boolean;
  chatIdMasked?: string;
  sendHour: number;
  lastRunAt?: string;
  lastRunSummary?: string;
  lastError?: string;
  sentTodayCount: number;
}
