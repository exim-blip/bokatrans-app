// ===========================================================================
// ACCOUNTING ENGINE — Sistem Pembukuan EMKL (14 sheet, Excel-style)
// ===========================================================================
import type {
  AccountingConfig,
  AccountingParty,
  CashBankTransaction,
  CoaAccount,
  CoaAccountType,
  CoaNormalBalance,
  FiscalAdjustment,
  FiscalAdjustmentJenis,
  HppMappingRule,
  InvoiceRecord,
  JournalEntry,
  JournalEntryType,
  JournalLine,
  ModulePermission,
  TaxProfile,
} from '../types.ts';
import {
  COA_TYPE_IS_LABA_RUGI,
  COA_TYPE_IS_NERACA,
  COA_TYPE_LABEL,
  COA_TYPE_ORDER,
} from './accountingDefaults.ts';
import { resolveInvoiceRecordKind } from './formatters.ts';

export { COA_TYPE_IS_LABA_RUGI, COA_TYPE_IS_NERACA, COA_TYPE_LABEL, COA_TYPE_ORDER };

// ---------------------------------------------------------------------------
// Sheet registry
// ---------------------------------------------------------------------------
export type AccountingSheetGroup = 'MASTER' | 'TRANSAKSI' | 'LAPORAN' | 'PENGATURAN';

export interface AccountingSheetDef {
  key: ModulePermission;
  no: string;
  title: string;
  subtitle: string;
  group: AccountingSheetGroup;
  icon: string;
}

export const ACCOUNTING_SHEET_DEFS: AccountingSheetDef[] = [
  { key: 'acc_coa', no: '01', title: 'Master COA', subtitle: 'Daftar kode akun', group: 'MASTER', icon: '📒' },
  { key: 'acc_customer', no: '02', title: 'Master Customer', subtitle: 'Data pelanggan', group: 'MASTER', icon: '👥' },
  { key: 'acc_vendor', no: '03', title: 'Master Vendor', subtitle: 'Data pemasok', group: 'MASTER', icon: '🏭' },
  { key: 'acc_sales_invoice', no: '04', title: 'Sales Invoice', subtitle: 'Tagihan pelanggan', group: 'TRANSAKSI', icon: '🧾' },
  { key: 'acc_purchase_invoice', no: '05', title: 'Purchase Invoice', subtitle: 'Tagihan vendor', group: 'TRANSAKSI', icon: '📥' },
  { key: 'acc_kas_bank', no: '06', title: 'Kas & Bank', subtitle: 'Penerimaan dan pembayaran', group: 'TRANSAKSI', icon: '🏦' },
  { key: 'acc_jurnal_umum', no: '07', title: 'Jurnal Umum', subtitle: 'Pencatatan transaksi', group: 'TRANSAKSI', icon: '✍️' },
  { key: 'acc_buku_besar', no: '08', title: 'Buku Besar', subtitle: 'Mutasi setiap akun', group: 'LAPORAN', icon: '📚' },
  { key: 'acc_rekap_hpp', no: '09', title: 'Rekap HPP', subtitle: 'Biaya per nomor JO', group: 'LAPORAN', icon: '📦' },
  { key: 'acc_neraca_lajur', no: '10', title: 'Neraca Lajur', subtitle: 'Kertas kerja akuntansi', group: 'LAPORAN', icon: '🗂️' },
  { key: 'acc_laba_rugi', no: '11', title: 'Laba Rugi', subtitle: 'Laporan komersial', group: 'LAPORAN', icon: '📈' },
  { key: 'acc_neraca', no: '12', title: 'Neraca', subtitle: 'Posisi keuangan', group: 'LAPORAN', icon: '⚖️' },
  { key: 'acc_rekonsiliasi_fiskal', no: '13', title: 'Rekonsiliasi Fiskal', subtitle: 'Koreksi fiskal', group: 'LAPORAN', icon: '🔁' },
  { key: 'acc_laporan_pajak', no: '14', title: 'Laporan Pajak', subtitle: 'Perhitungan pajak', group: 'LAPORAN', icon: '🏛️' },
  { key: 'acc_pengaturan', no: '15', title: 'Pengaturan Struktur', subtitle: 'Kustomisasi & pemetaan', group: 'PENGATURAN', icon: '⚙️' },
];

export const ACCOUNTING_GROUP_LABEL: Record<AccountingSheetGroup, string> = {
  MASTER: 'Master Data',
  TRANSAKSI: 'Transaksi',
  LAPORAN: 'Laporan',
  PENGATURAN: 'Pengaturan',
};

export const ACCOUNTING_MODULE_KEYS: ModulePermission[] = ACCOUNTING_SHEET_DEFS.map((s) => s.key);

// ---------------------------------------------------------------------------
// 01. MASTER COA helpers
// ---------------------------------------------------------------------------
export function sortCoa(list: CoaAccount[]): CoaAccount[] {
  return [...list].sort((a, b) => {
    const ra = COA_TYPE_ORDER.indexOf(a.tipe);
    const rb = COA_TYPE_ORDER.indexOf(b.tipe);
    if (ra !== rb) return ra - rb;
    return a.kode.localeCompare(b.kode, 'id', { numeric: true });
  });
}

export function coaByKode(coa: CoaAccount[], kode?: string): CoaAccount | undefined {
  if (!kode) return undefined;
  return coa.find((a) => a.kode === kode);
}

export function coaName(coa: CoaAccount[], kode?: string, fallback = ''): string {
  return coaByKode(coa, kode)?.nama ?? fallback;
}

export function isKasBankCoa(account?: CoaAccount): boolean {
  if (!account) return false;
  return Boolean(account.kasBank) || account.tipe === 'ASET' && /^11\d\d$/.test(account.kode);
}

export function coaTypeLabel(tipe: CoaAccountType): string {
  return COA_TYPE_LABEL[tipe] ?? tipe;
}

export function normalBalanceOf(account?: CoaAccount): CoaNormalBalance {
  return account?.saldoNormal ?? 'DEBIT';
}

// ---------------------------------------------------------------------------
// Money helpers
// ---------------------------------------------------------------------------
export function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function sumDebit(lines: JournalLine[]): number {
  return round2(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0));
}

export function sumKredit(lines: JournalLine[]): number {
  return round2(lines.reduce((s, l) => s + (Number(l.kredit) || 0), 0));
}

export function isBalanced(lines: JournalLine[]): boolean {
  return Math.abs(sumDebit(lines) - sumKredit(lines)) < 0.01;
}

export function makeLine(
  coa: CoaAccount[],
  kode: string,
  debit: number,
  kredit: number,
  keterangan = ''
): JournalLine {
  return {
    id: `ln-${kode}-${debit}-${kredit}-${Math.random().toString(36).slice(2, 8)}`,
    coaKode: kode,
    coaNama: coaName(coa, kode, kode),
    debit: round2(debit),
    kredit: round2(kredit),
    keterangan,
  };
}

// ---------------------------------------------------------------------------
// 04/05. Auto journals from Finance invoices (deterministic & idempotent)
// ---------------------------------------------------------------------------
export interface AutoJournalContext {
  coa: CoaAccount[];
  defaultAccounts: AccountingConfig['defaultAccounts'];
  journals: JournalEntry[];
}

function normalizeLines(lines: JournalLine[]): JournalLine[] {
  return lines
    .filter((l) => l.coaKode && (Number(l.debit) || 0) !== 0 || (Number(l.kredit) || 0) !== 0)
    .map((l, idx) => ({ ...l, id: l.id || `ln-${idx + 1}` }));
}

function invoiceJournalId(kind: 'PENJUALAN' | 'PEMBELIAN', invoiceId: string): string {
  return `auto-${kind.toLowerCase()}-${invoiceId}`;
}

function invoiceJournalNumber(kind: 'PENJUALAN' | 'PEMBELIAN', invoice: InvoiceRecord): string {
  return `${kind === 'PENJUALAN' ? 'JU-JL' : 'JU-PB'}-${invoice.noInvoice}`;
}

/**
 * Sales Invoice: piutang customer (D) = pendapatan (K) + PPN keluaran (K) - PPh 23 dipungut (K).
 */
export function buildSalesJournal(
  invoice: InvoiceRecord,
  ctx: AutoJournalContext
): JournalEntry {
  const { coa, defaultAccounts: da } = ctx;
  const lines: JournalLine[] = [];
  const subtotal = round2(invoice.subtotal || 0);
  const ppn = round2(invoice.ppnAmount || 0);
  const pph23 = round2(invoice.pph23Amount || 0);
  const total = round2(invoice.grandTotal || subtotal + ppn - pph23);

  lines.push(makeLine(coa, da.piutangUsaha, total, 0, `Piutang ${invoice.party}`));

  const itemMap = new Map<string, number>();
  for (const item of invoice.items ?? []) {
    const kode = item.kategori === 'Reimbursement' ? '4103' : item.kategori === 'Trucking & Handling' ? '4102' : da.pendapatanJasa;
    itemMap.set(kode, round2((itemMap.get(kode) ?? 0) + (Number(item.jumlah) || 0)));
  }
  if (itemMap.size === 0) {
    itemMap.set(da.pendapatanJasa, subtotal);
  }
  for (const [kode, amount] of itemMap) {
    if (amount === 0) continue;
    lines.push(makeLine(coa, kode, 0, amount, 'Pendapatan jasa'));
  }
  if (ppn !== 0) lines.push(makeLine(coa, da.ppnKeluaran, 0, ppn, 'PPN Keluaran'));
  if (pph23 !== 0) lines.push(makeLine(coa, da.pph23Dipungut, 0, pph23, 'PPh 23 dipungut customer'));

  const debit = sumDebit(lines);
  const kredit = sumKredit(lines);
  const diff = round2(debit - kredit);
  if (Math.abs(diff) > 0.01) {
    if (diff > 0) lines.push(makeLine(coa, da.pendapatanJasa, 0, diff, 'Pembulatan'));
    else lines.push(makeLine(coa, da.piutangUsaha, -diff, 0, 'Pembulatan'));
  }

  return {
    id: invoiceJournalId('PENJUALAN', invoice.id),
    noBukti: invoiceJournalNumber('PENJUALAN', invoice),
    tanggal: invoice.tanggalInvoice,
    tipe: 'PENJUALAN',
    referensi: invoice.noInvoice,
    noOrder: invoice.noOrder,
    uraian: `Sales Invoice ${invoice.noInvoice} — ${invoice.party}`,
    lines: normalizeLines(lines),
    createdBy: 'sistem',
    createdAt: `${invoice.tanggalInvoice}T00:00:00Z`,
    updatedAt: `${invoice.tanggalInvoice}T00:00:00Z`,
  };
}

/**
 * Purchase Invoice: HPP / biaya (D) + PPN masukan (D) = hutang vendor (K).
 */
export function buildPurchaseJournal(
  invoice: InvoiceRecord,
  ctx: AutoJournalContext
): JournalEntry {
  const { coa, defaultAccounts: da } = ctx;
  const lines: JournalLine[] = [];
  const subtotal = round2(invoice.subtotal || 0);
  const ppn = round2(invoice.ppnAmount || 0);
  const pph23 = round2(invoice.pph23Amount || 0);
  const total = round2(invoice.grandTotal || subtotal + ppn - pph23);

  const itemMap = new Map<string, number>();
  for (const item of invoice.items ?? []) {
    const kode = resolveHppCoa(
      { kategori: item.kategori, deskripsi: item.deskripsi, vendor: invoice.party, noOrder: invoice.noOrder },
      ctx
    );
    itemMap.set(kode, round2((itemMap.get(kode) ?? 0) + (Number(item.jumlah) || 0)));
  }
  if (itemMap.size === 0) itemMap.set(da.hppJasa, subtotal);
  for (const [kode, amount] of itemMap) {
    if (amount === 0) continue;
    lines.push(makeLine(coa, kode, amount, 0, 'Biaya langsung (HPP)'));
  }
  if (ppn !== 0) lines.push(makeLine(coa, da.ppnMasukan, ppn, 0, 'PPN Masukan'));

  lines.push(makeLine(coa, da.hutangUsaha, 0, total, `Hutang ${invoice.party}`));

  const diff = round2(sumDebit(lines) - sumKredit(lines));
  if (Math.abs(diff) > 0.01) {
    if (diff > 0) lines.push(makeLine(coa, da.hutangUsaha, 0, diff, 'Pembulatan'));
    else lines.push(makeLine(coa, da.hppJasa, -diff, 0, 'Pembulatan'));
  }

  return {
    id: invoiceJournalId('PEMBELIAN', invoice.id),
    noBukti: invoiceJournalNumber('PEMBELIAN', invoice),
    tanggal: invoice.tanggalInvoice,
    tipe: 'PEMBELIAN',
    referensi: invoice.noInvoice,
    noOrder: invoice.noOrder,
    uraian: `Purchase Invoice ${invoice.noInvoice} — ${invoice.party}`,
    lines: normalizeLines(lines),
    createdBy: 'sistem',
    createdAt: `${invoice.tanggalInvoice}T00:00:00Z`,
    updatedAt: `${invoice.tanggalInvoice}T00:00:00Z`,
  };
}

// ---------------------------------------------------------------------------
// 06. Kas & Bank auto journals
// ---------------------------------------------------------------------------
export function buildCashBankJournal(
  trx: CashBankTransaction,
  ctx: AutoJournalContext
): JournalEntry {
  const { coa } = ctx;
  const nominal = round2(trx.nominal || 0);
  const lines: JournalLine[] = [];

  if (trx.jenis === 'PENERIMAAN') {
    lines.push(makeLine(coa, trx.coaKode, nominal, 0, trx.uraian));
    lines.push(makeLine(coa, trx.coaLawanKode || ctx.defaultAccounts.piutangUsaha, 0, nominal, trx.uraian));
  } else if (trx.jenis === 'PENGELUARAN') {
    lines.push(makeLine(coa, trx.coaLawanKode || ctx.defaultAccounts.biayaOperasional, nominal, 0, trx.uraian));
    lines.push(makeLine(coa, trx.coaKode, 0, nominal, trx.uraian));
  } else {
    lines.push(makeLine(coa, trx.coaKode, nominal, 0, trx.uraian));
    lines.push(makeLine(coa, trx.coaTujuanKode || ctx.defaultAccounts.bank, 0, nominal, trx.uraian));
  }

  return {
    id: `auto-kasbank-${trx.id}`,
    noBukti: `JU-KB-${trx.noBukti}`,
    tanggal: trx.tanggal,
    tipe: 'KAS_BANK',
    referensi: trx.noBukti,
    noOrder: trx.noOrder,
    uraian: `${trx.jenis === 'PENERIMAAN' ? 'Penerimaan' : trx.jenis === 'PENGELUARAN' ? 'Pengeluaran' : 'Transfer'} — ${trx.pihak || trx.uraian}`,
    lines: normalizeLines(lines),
    createdBy: trx.createdBy || 'sistem',
    createdAt: trx.createdAt || `${trx.tanggal}T00:00:00Z`,
    updatedAt: trx.updatedAt || `${trx.tanggal}T00:00:00Z`,
  };
}

// ---------------------------------------------------------------------------
// 09. REKAP HPP — pemetaan biaya ke akun HPP
// ---------------------------------------------------------------------------
export interface HppMatchInput {
  kategori?: string;
  deskripsi?: string;
  coaKode?: string;
  vendor?: string;
  noOrder?: string;
}

function ruleMatches(rule: HppMappingRule, input: HppMatchInput): boolean {
  const haystack = (() => {
    switch (rule.matchField) {
      case 'kategori':
        return input.kategori ?? '';
      case 'deskripsi':
        return input.deskripsi ?? '';
      case 'coaKode':
        return input.coaKode ?? '';
      case 'vendor':
        return input.vendor ?? '';
      case 'noOrder':
        return input.noOrder ?? '';
      default:
        return '';
    }
  })();
  const value = (rule.matchValue ?? '').trim();
  if (!value) return false;
  const a = haystack.toLowerCase();
  const b = value.toLowerCase();
  switch (rule.matchOperator) {
    case 'SAMA_DENGAN':
      return a === b;
    case 'DIAWALI':
      return a.startsWith(b);
    case 'MENGANDUNG':
    default:
      return a.includes(b);
  }
}

export function resolveHppCoa(input: HppMatchInput, ctx: Pick<AutoJournalContext, 'coa'> & { hppRules?: HppMappingRule[] }): string {
  const rules = [...(ctx.hppRules ?? [])].filter((r) => r.aktif).sort((a, b) => a.prioritas - b.prioritas);
  for (const rule of rules) {
    if (ruleMatches(rule, input)) return rule.coaKode;
  }
  return '5106';
}

export function matchHppRule(input: HppMatchInput, rules: HppMappingRule[]): HppMappingRule | undefined {
  const sorted = [...rules].filter((r) => r.aktif).sort((a, b) => a.prioritas - b.prioritas);
  return sorted.find((r) => ruleMatches(r, input));
}

export interface RekapHppRow {
  noOrder: string;
  tanggal: string;
  referensi: string;
  vendor: string;
  kategori: string;
  deskripsi: string;
  coaKode: string;
  coaNama: string;
  nominal: number;
  ppn: number;
  total: number;
  invoiceId: string;
  status: string;
}

export function buildRekapHpp(
  invoices: InvoiceRecord[],
  config: AccountingConfig
): RekapHppRow[] {
  const rows: RekapHppRow[] = [];
  for (const inv of invoices) {
    if (resolveInvoiceRecordKind(inv) !== 'PURCHASE') continue;
    const ppnPerItem = inv.subtotal > 0 ? (inv.ppnAmount || 0) / inv.subtotal : 0;
    for (const item of inv.items ?? []) {
      const coaKode = resolveHppCoa(
        { kategori: item.kategori, deskripsi: item.deskripsi, vendor: inv.party, noOrder: inv.noOrder },
        { coa: config.coa, hppRules: config.hppRules }
      );
      const nominal = round2(item.jumlah || 0);
      rows.push({
        noOrder: inv.noOrder || '-',
        tanggal: inv.tanggalInvoice,
        referensi: inv.noInvoice,
        vendor: inv.party,
        kategori: item.kategori,
        deskripsi: item.deskripsi,
        coaKode,
        coaNama: coaName(config.coa, coaKode, coaKode),
        nominal,
        ppn: round2(nominal * ppnPerItem),
        total: round2(nominal * (1 + ppnPerItem)),
        invoiceId: inv.id,
        status: inv.status,
      });
    }
  }
  return rows.sort((a, b) => a.noOrder.localeCompare(b.noOrder, 'id', { numeric: true }));
}

export interface RekapHppByOrder {
  noOrder: string;
  totalHpp: number;
  totalPpn: number;
  total: number;
  jumlahTransaksi: number;
  rows: RekapHppRow[];
}

export function groupRekapHpp(rows: RekapHppRow[]): RekapHppByOrder[] {
  const map = new Map<string, RekapHppByOrder>();
  for (const row of rows) {
    const key = row.noOrder || '-';
    const existing = map.get(key) ?? {
      noOrder: key,
      totalHpp: 0,
      totalPpn: 0,
      total: 0,
      jumlahTransaksi: 0,
      rows: [],
    };
    existing.totalHpp = round2(existing.totalHpp + row.nominal);
    existing.totalPpn = round2(existing.totalPpn + row.ppn);
    existing.total = round2(existing.total + row.total);
    existing.jumlahTransaksi += 1;
    existing.rows.push(row);
    map.set(key, existing);
  }
  return [...map.values()].sort((a, b) => a.noOrder.localeCompare(b.noOrder, 'id', { numeric: true }));
}

// ---------------------------------------------------------------------------
// Journal collection
// ---------------------------------------------------------------------------
export interface AccountingSources {
  invoices: InvoiceRecord[];
  config: AccountingConfig;
}

/**
 * Gabungan seluruh jurnal: otomatis dari Sales/Purchase Invoice & Kas/Bank,
 * ditambah jurnal manual yang dibuat user. ID deterministik membuat proses
 * ini idempoten dan aman dipanggil berulang kali.
 */
export function buildAllJournals(sources: AccountingSources): JournalEntry[] {
  const { invoices, config } = sources;
  const ctx: AutoJournalContext = {
    coa: config.coa,
    defaultAccounts: config.defaultAccounts,
    journals: config.journals,
  };
  const manualIds = new Set(config.journals.map((j) => j.id));
  const result: JournalEntry[] = [];

  for (const inv of invoices) {
    const kind = resolveInvoiceRecordKind(inv);
    if (kind === 'SALE') {
      const j = buildSalesJournal(inv, ctx);
      if (!manualIds.has(j.id)) result.push(j);
    } else {
      const j = buildPurchaseJournal(inv, ctx);
      if (!manualIds.has(j.id)) result.push(j);
    }
  }

  for (const trx of config.cashBank) {
    const j = buildCashBankJournal(trx, ctx);
    if (!manualIds.has(j.id)) result.push(j);
  }

  for (const j of config.journals) result.push(j);

  return result.sort((a, b) => {
    const d = a.tanggal.localeCompare(b.tanggal);
    return d !== 0 ? d : a.noBukti.localeCompare(b.noBukti, 'id', { numeric: true });
  });
}

export interface JournalFilter {
  dari?: string;
  sampai?: string;
  tipe?: JournalEntryType | 'SEMUA';
  coaKode?: string;
  noOrder?: string;
  search?: string;
}

export function filterJournals(journals: JournalEntry[], filter: JournalFilter = {}): JournalEntry[] {
  const search = (filter.search ?? '').trim().toLowerCase();
  return journals.filter((j) => {
    if (filter.dari && j.tanggal < filter.dari) return false;
    if (filter.sampai && j.tanggal > filter.sampai) return false;
    if (filter.tipe && filter.tipe !== 'SEMUA' && j.tipe !== filter.tipe) return false;
    if (filter.noOrder && j.noOrder !== filter.noOrder) return false;
    if (filter.coaKode && !j.lines.some((l) => l.coaKode === filter.coaKode)) return false;
    if (search) {
      const haystack = [j.noBukti, j.uraian, j.referensi ?? '', j.noOrder ?? '', ...j.lines.map((l) => `${l.coaKode} ${l.coaNama}`)]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// 08. BUKU BESAR
// ---------------------------------------------------------------------------
export interface BukuBesarRow {
  tanggal: string;
  noBukti: string;
  tipe: JournalEntryType;
  uraian: string;
  referensi: string;
  debit: number;
  kredit: number;
  saldo: number;
}

export interface BukuBesarAccount {
  coaKode: string;
  coaNama: string;
  tipe: CoaAccountType;
  saldoNormal: CoaNormalBalance;
  saldoAwal: number;
  totalDebit: number;
  totalKredit: number;
  saldoAkhir: number;
  rows: BukuBesarRow[];
}

export function buildBukuBesar(
  journals: JournalEntry[],
  config: AccountingConfig,
  filter: JournalFilter = {}
): BukuBesarAccount[] {
  const inRange = filterJournals(journals, { ...filter, coaKode: undefined });
  const accounts = filter.coaKode
    ? config.coa.filter((a) => a.kode === filter.coaKode)
    : sortCoa(config.coa);

  return accounts.map((acc) => {
    const rows: BukuBesarRow[] = [];
    let saldo = Number(acc.saldoAwal) || 0;
    let totalDebit = 0;
    let totalKredit = 0;
    const sign = acc.saldoNormal === 'DEBIT' ? 1 : -1;

    for (const j of inRange) {
      for (const line of j.lines) {
        if (line.coaKode !== acc.kode) continue;
        const debit = Number(line.debit) || 0;
        const kredit = Number(line.kredit) || 0;
        totalDebit = round2(totalDebit + debit);
        totalKredit = round2(totalKredit + kredit);
        saldo = round2(saldo + sign * (debit - kredit));
        rows.push({
          tanggal: j.tanggal,
          noBukti: j.noBukti,
          tipe: j.tipe,
          uraian: line.keterangan || j.uraian,
          referensi: j.referensi ?? '',
          debit,
          kredit,
          saldo,
        });
      }
    }

    return {
      coaKode: acc.kode,
      coaNama: acc.nama,
      tipe: acc.tipe,
      saldoNormal: acc.saldoNormal,
      saldoAwal: Number(acc.saldoAwal) || 0,
      totalDebit,
      totalKredit,
      saldoAkhir: saldo,
      rows,
    };
  });
}

// ---------------------------------------------------------------------------
// Saldo calculation shared by Neraca Lajur / Laba Rugi / Neraca
// ---------------------------------------------------------------------------
export interface CoaSaldo {
  account: CoaAccount;
  saldoAwal: number;
  debit: number;
  kredit: number;
  saldoAkhir: number;
}

export function computeCoaSaldo(journals: JournalEntry[], config: AccountingConfig): CoaSaldo[] {
  const map = new Map<string, CoaSaldo>();
  for (const acc of config.coa) {
    map.set(acc.kode, {
      account: acc,
      saldoAwal: Number(acc.saldoAwal) || 0,
      debit: 0,
      kredit: 0,
      saldoAkhir: Number(acc.saldoAwal) || 0,
    });
  }
  for (const j of journals) {
    for (const line of j.lines) {
      const entry = map.get(line.coaKode);
      if (!entry) continue;
      entry.debit = round2(entry.debit + (Number(line.debit) || 0));
      entry.kredit = round2(entry.kredit + (Number(line.kredit) || 0));
      const sign = entry.account.saldoNormal === 'DEBIT' ? 1 : -1;
      entry.saldoAkhir = round2(
        entry.saldoAkhir + sign * ((Number(line.debit) || 0) - (Number(line.kredit) || 0))
      );
    }
  }
  return sortCoa(config.coa).map((a) => map.get(a.kode)!);
}

// ---------------------------------------------------------------------------
// 10. NERACA LAJUR
// ---------------------------------------------------------------------------
export interface NeracaLajurRow {
  coaKode: string;
  coaNama: string;
  tipe: CoaAccountType;
  saldoAwalDebit: number;
  saldoAwalKredit: number;
  mutasiDebit: number;
  mutasiKredit: number;
  saldoAkhirDebit: number;
  saldoAkhirKredit: number;
  labaRugiDebit: number;
  labaRugiKredit: number;
  neracaDebit: number;
  neracaKredit: number;
}

export interface NeracaLajurReport {
  rows: NeracaLajurRow[];
  totals: NeracaLajurRow;
  labaBersih: number;
  /** Total kolom neraca setelah laba bersih dipindahkan ke sisi kredit (jurnal penutup). */
  neracaDebitTotal: number;
  neracaKreditTotal: number;
}

export function buildNeracaLajur(journals: JournalEntry[], config: AccountingConfig): NeracaLajurReport {
  const saldos = computeCoaSaldo(journals, config);
  let labaBersih = 0;

  const rows: NeracaLajurRow[] = saldos.map((s) => {
    const isLr = COA_TYPE_IS_LABA_RUGI[s.account.tipe];
    const isNeraca = COA_TYPE_IS_NERACA[s.account.tipe];
    const isDebitSide = s.account.saldoNormal === 'DEBIT';
    const saldoDebit = isDebitSide ? Math.max(0, s.saldoAkhir) : Math.max(0, -s.saldoAkhir);
    const saldoKredit = isDebitSide ? Math.max(0, -s.saldoAkhir) : Math.max(0, s.saldoAkhir);
    if (isLr) {
      // Pendapatan menambah laba, beban/HPP mengurangi laba
      labaBersih = round2(
        labaBersih + (s.account.saldoNormal === 'KREDIT' ? s.saldoAkhir : -s.saldoAkhir)
      );
    }
    return {
      coaKode: s.account.kode,
      coaNama: s.account.nama,
      tipe: s.account.tipe,
      saldoAwalDebit: isDebitSide ? Math.max(0, s.saldoAwal) : Math.max(0, -s.saldoAwal),
      saldoAwalKredit: isDebitSide ? Math.max(0, -s.saldoAwal) : Math.max(0, s.saldoAwal),
      mutasiDebit: s.debit,
      mutasiKredit: s.kredit,
      saldoAkhirDebit: saldoDebit,
      saldoAkhirKredit: saldoKredit,
      labaRugiDebit: isLr && isDebitSide ? saldoDebit : 0,
      labaRugiKredit: isLr && !isDebitSide ? saldoKredit : 0,
      neracaDebit: isNeraca && isDebitSide ? saldoDebit : 0,
      neracaKredit: isNeraca && !isDebitSide ? saldoKredit : 0,
    };
  });

  const totals: NeracaLajurRow = {
    coaKode: 'TOTAL',
    coaNama: 'TOTAL',
    tipe: 'ASET',
    saldoAwalDebit: round2(rows.reduce((s, r) => s + r.saldoAwalDebit, 0)),
    saldoAwalKredit: round2(rows.reduce((s, r) => s + r.saldoAwalKredit, 0)),
    mutasiDebit: round2(rows.reduce((s, r) => s + r.mutasiDebit, 0)),
    mutasiKredit: round2(rows.reduce((s, r) => s + r.mutasiKredit, 0)),
    saldoAkhirDebit: round2(rows.reduce((s, r) => s + r.saldoAkhirDebit, 0)),
    saldoAkhirKredit: round2(rows.reduce((s, r) => s + r.saldoAkhirKredit, 0)),
    labaRugiDebit: round2(rows.reduce((s, r) => s + r.labaRugiDebit, 0)),
    labaRugiKredit: round2(rows.reduce((s, r) => s + r.labaRugiKredit, 0)),
    neracaDebit: round2(rows.reduce((s, r) => s + r.neracaDebit, 0)),
    neracaKredit: round2(rows.reduce((s, r) => s + r.neracaKredit, 0)),
  };

  // Laba bersih belum masuk ke kolom neraca mana pun. Setelah jurnal penutup,
  // laba bersih menambah ekuitas di sisi kredit sehingga kolom neraca seimbang.
  const labaBersihKredit = Math.max(0, labaBersih);
  const labaBersihDebit = Math.max(0, -labaBersih);

  return {
    rows,
    totals,
    labaBersih,
    neracaDebitTotal: round2(totals.neracaDebit + labaBersihDebit),
    neracaKreditTotal: round2(totals.neracaKredit + labaBersihKredit),
  };
}

// ---------------------------------------------------------------------------
// 11. LABA RUGI
// ---------------------------------------------------------------------------
export interface LabaRugiLine {
  coaKode: string;
  coaNama: string;
  tipe: CoaAccountType;
  nominal: number;
}

export interface LabaRugiReport {
  pendapatan: LabaRugiLine[];
  totalPendapatan: number;
  hpp: LabaRugiLine[];
  totalHpp: number;
  labaKotor: number;
  biaya: LabaRugiLine[];
  totalBiaya: number;
  labaOperasional: number;
  pendapatanLain: LabaRugiLine[];
  totalPendapatanLain: number;
  biayaLain: LabaRugiLine[];
  totalBiayaLain: number;
  labaSebelumPajak: number;
  estimasiPph: number;
  labaSetelahPajak: number;
}

export function buildLabaRugi(journals: JournalEntry[], config: AccountingConfig): LabaRugiReport {
  const saldos = computeCoaSaldo(journals, config);
  const collect = (tipe: CoaAccountType): LabaRugiLine[] =>
    saldos
      .filter((s) => s.account.tipe === tipe)
      .map((s) => ({
        coaKode: s.account.kode,
        coaNama: s.account.nama,
        tipe,
        // saldoAkhir sudah tersimpan sesuai saldo normal akun (debit positif,
        // kredit negatif), jadi pendapatan positif dan beban positif.
        nominal: round2(s.saldoAkhir),
      }))
      .filter((l) => l.nominal !== 0);
  const total = (lines: LabaRugiLine[]) => round2(lines.reduce((s, l) => s + l.nominal, 0));

  const pendapatan = collect('PENDAPATAN');
  const totalPendapatan = total(pendapatan);
  const hpp = collect('HPP');
  const totalHpp = total(hpp);
  const labaKotor = round2(totalPendapatan - totalHpp);
  const biaya = collect('BIAYA');
  const totalBiaya = total(biaya);
  const labaOperasional = round2(labaKotor - totalBiaya);
  const pendapatanLain = collect('PENDAPATAN_LAIN');
  const totalPendapatanLain = total(pendapatanLain);
  const biayaLain = collect('BIAYA_LAIN');
  const totalBiayaLain = total(biayaLain);
  const labaSebelumPajak = round2(labaOperasional + totalPendapatanLain - totalBiayaLain);
  const tarif = (config.fiscal?.tarifPphBadan ?? 22) / 100;
  const estimasiPph = labaSebelumPajak > 0 ? round2(labaSebelumPajak * tarif) : 0;

  return {
    pendapatan,
    totalPendapatan,
    hpp,
    totalHpp,
    labaKotor,
    biaya,
    totalBiaya,
    labaOperasional,
    pendapatanLain,
    totalPendapatanLain,
    biayaLain,
    totalBiayaLain,
    labaSebelumPajak,
    estimasiPph,
    labaSetelahPajak: round2(labaSebelumPajak - estimasiPph),
  };
}

// ---------------------------------------------------------------------------
// 12. NERACA
// ---------------------------------------------------------------------------
export interface NeracaGroup {
  tipe: CoaAccountType;
  label: string;
  lines: LabaRugiLine[];
  total: number;
}

export interface NeracaReport {
  asetLancar: NeracaGroup;
  asetTetap: NeracaGroup;
  totalAset: number;
  kewajiban: NeracaGroup;
  totalKewajiban: number;
  ekuitas: NeracaGroup;
  labaBerjalan: number;
  totalEkuitas: number;
  totalKewajibanEkuitas: number;
  selisih: number;
}

export function buildNeraca(journals: JournalEntry[], config: AccountingConfig): NeracaReport {
  const saldos = computeCoaSaldo(journals, config);
  const labaRugi = buildLabaRugi(journals, config);

  const collect = (tipe: CoaAccountType, predicate?: (s: CoaSaldo) => boolean): LabaRugiLine[] =>
    saldos
      .filter((s) => s.account.tipe === tipe && (!predicate || predicate(s)))
      .map((s) => ({
        coaKode: s.account.kode,
        coaNama: s.account.nama,
        tipe,
        // Sama seperti Laba Rugi: nominal selalu positif pada sisi normalnya,
        // sehingga aset/kewajiban/ekuitas tersaji sebagai nilai positif.
        nominal: round2(s.saldoAkhir),
      }))
      .filter((l) => l.nominal !== 0);
  const total = (lines: LabaRugiLine[]) => round2(lines.reduce((s, l) => s + l.nominal, 0));

  const isAsetTetap = (s: CoaSaldo) =>
    /^1[5-9]/.test(s.account.kode) || s.account.kelompok.toLowerCase().includes('tetap');

  const asetLancarLines = collect('ASET', (s) => !isAsetTetap(s));
  const asetTetapLines = collect('ASET', isAsetTetap);
  const kewajibanLines = collect('KEWAJIBAN');
  const ekuitasLines = collect('EKUITAS');

  const totalAset = round2(total(asetLancarLines) + total(asetTetapLines));
  const totalKewajiban = total(kewajibanLines);
  const labaBerjalan = labaRugi.labaSebelumPajak;
  const totalEkuitas = round2(total(ekuitasLines) + labaBerjalan);

  return {
    asetLancar: { tipe: 'ASET', label: 'ASET LANCAR', lines: asetLancarLines, total: total(asetLancarLines) },
    asetTetap: { tipe: 'ASET', label: 'ASET TETAP', lines: asetTetapLines, total: total(asetTetapLines) },
    totalAset,
    kewajiban: { tipe: 'KEWAJIBAN', label: 'KEWAJIBAN', lines: kewajibanLines, total: totalKewajiban },
    totalKewajiban,
    ekuitas: { tipe: 'EKUITAS', label: 'EKUITAS', lines: ekuitasLines, total: total(ekuitasLines) },
    labaBerjalan,
    totalEkuitas,
    totalKewajibanEkuitas: round2(totalKewajiban + totalEkuitas),
    selisih: round2(totalAset - (totalKewajiban + totalEkuitas)),
  };
}

// ---------------------------------------------------------------------------
// 13. REKONSILIASI FISKAL
// ---------------------------------------------------------------------------
export interface RekonsiliasiRow {
  id: string;
  nama: string;
  jenis: FiscalAdjustmentJenis;
  coaKode: string;
  coaNama: string;
  komersial: number;
  koreksi: number;
  fiskal: number;
  keterangan: string;
}

export interface RekonsiliasiReport {
  labaKomersial: number;
  rows: RekonsiliasiRow[];
  totalKoreksiPositif: number;
  totalKoreksiNegatif: number;
  labaFiskal: number;
  tarifPphBadan: number;
  pphBadan: number;
  pphKurangBayar: number;
  kreditPajak: number;
}

export function buildRekonsiliasiFiskal(
  journals: JournalEntry[],
  config: AccountingConfig
): RekonsiliasiReport {
  const labaRugi = buildLabaRugi(journals, config);
  const saldos = computeCoaSaldo(journals, config);

  const rows: RekonsiliasiRow[] = config.fiscalAdjustments.map((f: FiscalAdjustment) => {
    const saldo = saldos.find((s) => s.account.kode === f.coaKode);
    const komersial = round2(saldo ? saldo.saldoAkhir : 0);
    const koreksi = f.jenis === 'KOREKSI_POSITIF' ? Math.abs(f.nominal) : -Math.abs(f.nominal);
    return {
      id: f.id,
      nama: f.nama,
      jenis: f.jenis,
      coaKode: f.coaKode,
      coaNama: f.coaNama,
      komersial,
      koreksi,
      fiskal: round2(komersial + koreksi),
      keterangan: f.keterangan,
    };
  });

  const totalKoreksiPositif = round2(
    rows.filter((r) => r.koreksi > 0).reduce((s, r) => s + r.koreksi, 0)
  );
  const totalKoreksiNegatif = round2(
    rows.filter((r) => r.koreksi < 0).reduce((s, r) => s + r.koreksi, 0)
  );
  const labaKomersial = labaRugi.labaSebelumPajak;
  const labaFiskal = round2(labaKomersial + totalKoreksiPositif + totalKoreksiNegatif);
  const tarifPphBadan = config.fiscal?.tarifPphBadan ?? 22;
  const pphBadan = labaFiskal > 0 ? round2((labaFiskal * tarifPphBadan) / 100) : 0;
  const kreditPajak = round2(
    saldos.filter((s) => s.account.kode === '1304').reduce((sum, s) => sum + Math.max(0, s.debit), 0)
  );

  return {
    labaKomersial,
    rows,
    totalKoreksiPositif,
    totalKoreksiNegatif,
    labaFiskal,
    tarifPphBadan,
    pphBadan,
    pphKurangBayar: round2(Math.max(0, pphBadan - kreditPajak)),
    kreditPajak,
  };
}

// ---------------------------------------------------------------------------
// 14. LAPORAN PAJAK
// ---------------------------------------------------------------------------
export interface LaporanPajakRow {
  kode: string;
  nama: string;
  jenis: TaxProfile['jenis'];
  tarif: number;
  coaKode: string;
  coaNama: string;
  dasarPengenaan: number;
  nilai: number;
}

export interface LaporanPajakReport {
  rows: LaporanPajakRow[];
  ppnKeluaran: number;
  ppnMasukan: number;
  ppnKurangBayar: number;
  pphDipungut: number;
  pphDipotong: number;
  pph21: number;
  pph4_2: number;
  pph25: number;
  pph29: number;
  totalSetoran: number;
}

export function buildLaporanPajak(
  journals: JournalEntry[],
  config: AccountingConfig
): LaporanPajakReport {
  const saldos = computeCoaSaldo(journals, config);
  const labaRugi = buildLabaRugi(journals, config);
  const rekon = buildRekonsiliasiFiskal(journals, config);

  const rows: LaporanPajakRow[] = config.taxProfiles.map((t) => {
    const saldo = saldos.find((s) => s.account.kode === t.coaKode);
    const isLaba = t.jenis === 'PPH_25' || t.jenis === 'PPH_29';
    const dasar = isLaba
      ? rekon.labaFiskal
      : round2(saldo ? (saldo.debit > 0 ? saldo.debit : saldo.kredit) : 0);
    const nilai = isLaba
      ? t.jenis === 'PPH_29'
        ? rekon.pphKurangBayar
        : round2((rekon.labaFiskal * t.tarif) / 100)
      : round2((dasar * t.tarif) / 100);
    return {
      kode: t.kode,
      nama: t.nama,
      jenis: t.jenis,
      tarif: t.tarif,
      coaKode: t.coaKode,
      coaNama: t.coaNama,
      dasarPengenaan: dasar,
      nilai,
    };
  });

  const pick = (jenis: TaxProfile['jenis']) =>
    round2(rows.filter((r) => r.jenis === jenis).reduce((s, r) => s + r.nilai, 0));

  const ppnKeluaran = pick('PPN_KELUARAN');
  const ppnMasukan = pick('PPN_MASUKAN');

  return {
    rows,
    ppnKeluaran,
    ppnMasukan,
    ppnKurangBayar: round2(Math.max(0, ppnKeluaran - ppnMasukan)),
    pphDipungut: pick('PPH_23_DIPUNGUT'),
    pphDipotong: pick('PPH_23_DIPOTONG'),
    pph21: pick('PPH_21'),
    pph4_2: pick('PPH_4_2'),
    pph25: pick('PPH_25'),
    pph29: pick('PPH_29'),
    totalSetoran: round2(
      Math.max(0, ppnKeluaran - ppnMasukan) +
        pick('PPH_23_DIPOTONG') +
        pick('PPH_21') +
        pick('PPH_4_2') +
        labaRugi.estimasiPph
    ),
  };
}

// ---------------------------------------------------------------------------
// 04/05. Sales & Purchase invoice registry (dari modul Finance)
// ---------------------------------------------------------------------------
export function selectSalesInvoices(invoices: InvoiceRecord[]): InvoiceRecord[] {
  return invoices.filter((i) => resolveInvoiceRecordKind(i) === 'SALE');
}

export function selectPurchaseInvoices(invoices: InvoiceRecord[]): InvoiceRecord[] {
  return invoices.filter((i) => resolveInvoiceRecordKind(i) === 'PURCHASE');
}

export function findPartyByName(list: AccountingParty[], nama?: string): AccountingParty | undefined {
  if (!nama) return undefined;
  const key = nama.trim().toLowerCase();
  return list.find((p) => p.nama.trim().toLowerCase() === key);
}

export function nextPartyKode(list: AccountingParty[], prefix: string): string {
  let max = 0;
  for (const p of list) {
    const m = p.kode.match(/(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function nextJournalNumber(journals: JournalEntry[], tanggal: string): string {
  const year = (tanggal || '').slice(0, 4) || String(new Date().getFullYear());
  const prefix = `JU-${year}-`;
  let max = 0;
  for (const j of journals) {
    if (!j.noBukti.startsWith(prefix)) continue;
    const m = j.noBukti.slice(prefix.length).match(/^(\d+)/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

export function nextCashBankNumber(list: CashBankTransaction[], jenis: CashBankJenisLite, tanggal: string): string {
  const year = (tanggal || '').slice(0, 4) || String(new Date().getFullYear());
  const prefix = `${jenis === 'PENERIMAAN' ? 'BKM' : jenis === 'PENGELUARAN' ? 'BKK' : 'BBT'}-${year}-`;
  let max = 0;
  for (const t of list) {
    if (!t.noBukti.startsWith(prefix)) continue;
    const m = t.noBukti.slice(prefix.length).match(/^(\d+)/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

type CashBankJenisLite = CashBankTransaction['jenis'];


