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
  | 'alamat_penagihan'
  | 'excel_import_export'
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

export interface CmsSettings {
  appTitle: string;
  appLogoUrl: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyNpwp: string;
  kopLogoUrl: string;
  bankCompanyName?: string;
  bankName?: string;
  bankAddress?: string;
  bankAccountNumber?: string;
  companyStampUrl?: string;
  defaultSignatureUrl?: string;
  customShipmentColumns: CustomColumnDef[];
  shipmentFieldOptions?: ShipmentFieldOptions;
  invoiceTaxOptions?: InvoiceTaxOptions;
  invoiceNoteOptions?: InvoiceNoteOptions;
  invoiceServiceOptions?: InvoiceServiceOptions;
  kepabeananResponOptions?: string[];
  shipmentTrackingLinks?: ShipmentTrackingLink[];
  headerQuickLinks?: HeaderQuickLink[];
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

export interface AlamatPenagihan {
  id: string;
  noUrut: number;
  cnee: string;
  npwp: string;
  alamatCnee: string;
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

export type AccountingAccountType = 'KAS' | 'BANK';

export interface AccountingAccount {
  id: string;
  kodeAkun: string;
  namaAkun: string;
  tipe: AccountingAccountType;
  nomorRekening?: string;
  saldoAwal: number;
  mataUang: 'IDR';
  aktif: boolean;
  catatan?: string;
  updatedAt: string;
}

export type AccountingEntryType = 'PEMASUKAN' | 'PENGELUARAN' | 'MUTASI';
export type AccountingPaymentStatus = 'LUNAS' | 'PIUTANG' | 'HUTANG';
export type AccountingPaymentMethod =
  | 'Transfer Bank'
  | 'Tunai / Kas'
  | 'Giro / Cek'
  | 'Virtual Account'
  | 'Lainnya';

export interface AccountingEntry {
  id: string;
  noBukti: string;
  tanggal: string;
  tipe: AccountingEntryType;
  kategori: string;
  akunId: string;
  akunNama: string;
  akunTujuanId?: string;
  akunTujuanNama?: string;
  nominal: number;
  statusPembayaran: AccountingPaymentStatus;
  tanggalJatuhTempo?: string;
  tanggalLunas?: string;
  shipmentId?: string;
  noOrder?: string;
  invoiceId?: string;
  noInvoice?: string;
  pihakTerkait: string;
  metodePembayaran: AccountingPaymentMethod;
  referensi?: string;
  uraian: string;
  catatan?: string;
  createdBy: string;
  createdAt: string;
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
  alamatPenagihan: AlamatPenagihan[];
  accountingAccounts?: AccountingAccount[];
  accountingEntries?: AccountingEntry[];
  activityLogs: ActivityLog[];
}
