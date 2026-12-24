// ===========================================================================
// ACCOUNTING DASHBOARD — agregasi data dari modul Accounting 14-sheet
// (AccountingConfig: COA, jurnal, kas & bank, invoice) untuk kebutuhan
// visualisasi ringkasan pada Dashboard Accounting.
// ===========================================================================
import type {
  AccountingConfig,
  CoaAccountType,
  InvoiceRecord,
  JournalEntry,
  Shipment,
} from '../types.ts';
import {
  buildAllJournals,
  buildLabaRugi,
  buildNeraca,
  computeCoaSaldo,
  isKasBankCoa,
  round2,
  selectPurchaseInvoices,
  selectSalesInvoices,
  type LabaRugiReport,
  type NeracaReport,
} from './accounting.ts';
import { INDONESIAN_MONTHS, getMonthNameFromDate } from './formatters.ts';

const REVENUE_TYPES: CoaAccountType[] = ['PENDAPATAN', 'PENDAPATAN_LAIN'];
const COST_TYPES: CoaAccountType[] = ['HPP', 'BIAYA', 'BIAYA_LAIN'];

export type PeriodYear = number | 'ALL';

export interface KasBankRow {
  kode: string;
  nama: string;
  jenis: 'KAS' | 'BANK' | 'LAINNYA';
  saldo: number;
}

export interface MonthlyRow {
  month: string;
  pendapatan: number;
  beban: number;
  laba: number;
  count: number;
}

export interface OrderProfitRow {
  noOrder: string;
  party: string;
  status: string;
  pendapatan: number;
  beban: number;
  laba: number;
}

export interface InvoiceStat {
  count: number;
  totalIdr: number;
  totalUsd: number;
  unpaidCount: number;
  unpaidIdr: number;
}

export interface ModuleCounts {
  coa: number;
  customers: number;
  vendors: number;
  journalsTotal: number;
  journalsManual: number;
  journalsAuto: number;
  journalsUnbalanced: number;
  cashBank: number;
  hppRules: number;
  taxProfiles: number;
}

export interface AccountingDashboardData {
  allJournals: JournalEntry[];
  periodJournals: JournalEntry[];
  labaRugi: LabaRugiReport;
  neraca: NeracaReport;
  kasBank: KasBankRow[];
  totalKas: number;
  totalBank: number;
  totalKasBank: number;
  piutang: number;
  hutang: number;
  monthly: MonthlyRow[];
  orderProfitability: OrderProfitRow[];
  recentJournals: JournalEntry[];
  sales: InvoiceStat;
  purchase: InvoiceStat;
  counts: ModuleCounts;
}

function coaTypeMap(config: AccountingConfig): Map<string, CoaAccountType> {
  const map = new Map<string, CoaAccountType>();
  for (const acc of config.coa) map.set(acc.kode, acc.tipe);
  return map;
}

function kasBankJenis(nama: string): 'KAS' | 'BANK' | 'LAINNYA' {
  const n = (nama || '').toLowerCase();
  if (n.includes('kas')) return 'KAS';
  if (n.includes('bank')) return 'BANK';
  return 'LAINNYA';
}

export function filterJournalsByPeriod(
  journals: JournalEntry[],
  year: PeriodYear,
  month: string
): JournalEntry[] {
  return journals.filter((j) => {
    if (year !== 'ALL' && Number((j.tanggal || '').slice(0, 4)) !== year) return false;
    if (month !== 'ALL' && getMonthNameFromDate(j.tanggal) !== month) return false;
    return true;
  });
}

function summarizeInvoice(list: InvoiceRecord[]): InvoiceStat {
  let totalIdr = 0;
  let totalUsd = 0;
  let unpaidCount = 0;
  let unpaidIdr = 0;
  for (const inv of list) {
    const total = Number(inv.grandTotal) || 0;
    if (inv.currency === 'USD') {
      totalUsd += total;
    } else {
      totalIdr += total;
    }
    if (inv.status !== 'PAID') {
      unpaidCount += 1;
      if (inv.currency !== 'USD') unpaidIdr += total;
    }
  }
  return { count: list.length, totalIdr: round2(totalIdr), totalUsd: round2(totalUsd), unpaidCount, unpaidIdr: round2(unpaidIdr) };
}

export function buildAccountingDashboard(
  config: AccountingConfig,
  invoices: InvoiceRecord[],
  shipments: Shipment[],
  year: PeriodYear,
  month: string
): AccountingDashboardData {
  const allJournals = buildAllJournals({ invoices, config });
  const periodJournals = filterJournalsByPeriod(allJournals, year, month);
  const journalsInYear = year === 'ALL' ? allJournals : filterJournalsByPeriod(allJournals, year, 'ALL');

  const labaRugi = buildLabaRugi(periodJournals, config);
  const neraca = buildNeraca(periodJournals, config);

  // Posisi Kas & Bank selalu saldo berjalan (all-time) dari seluruh jurnal
  const saldos = computeCoaSaldo(allJournals, config);
  const kasBank: KasBankRow[] = [];
  for (const s of saldos) {
    if (!s.account.aktif || !isKasBankCoa(s.account)) continue;
    kasBank.push({
      kode: s.account.kode,
      nama: s.account.nama,
      jenis: kasBankJenis(s.account.nama),
      saldo: s.saldoAkhir,
    });
  }
  kasBank.sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  const totalKas = round2(kasBank.filter((r) => r.jenis === 'KAS').reduce((s, r) => s + r.saldo, 0));
  const totalBank = round2(kasBank.filter((r) => r.jenis === 'BANK').reduce((s, r) => s + r.saldo, 0));
  const totalKasBank = round2(kasBank.reduce((s, r) => s + r.saldo, 0));

  const saldoByKode = new Map(saldos.map((s) => [s.account.kode, s.saldoAkhir]));
  const piutang = round2(saldoByKode.get(config.defaultAccounts.piutangUsaha) ?? 0);
  const hutang = round2(saldoByKode.get(config.defaultAccounts.hutangUsaha) ?? 0);

  // Rekap Laba Rugi bulanan untuk tahun terpilih
  const tipeMap = coaTypeMap(config);
  const monthly: MonthlyRow[] = INDONESIAN_MONTHS.map((m) => {
    const inMonth = journalsInYear.filter((j) => getMonthNameFromDate(j.tanggal) === m);
    let pendapatan = 0;
    let beban = 0;
    for (const j of inMonth) {
      for (const line of j.lines) {
        const tipe = tipeMap.get(line.coaKode);
        if (!tipe) continue;
        const debit = Number(line.debit) || 0;
        const kredit = Number(line.kredit) || 0;
        if (REVENUE_TYPES.includes(tipe)) pendapatan += kredit - debit;
        else if (COST_TYPES.includes(tipe)) beban += debit - kredit;
      }
    }
    pendapatan = round2(pendapatan);
    beban = round2(beban);
    return { month: m, pendapatan, beban, laba: round2(pendapatan - beban), count: inMonth.length };
  });

  // Profitabilitas per No. Order dari jurnal periode terpilih
  const shipmentByOrder = new Map(shipments.map((s) => [s.noOrder, s]));
  const orderMap = new Map<string, OrderProfitRow>();
  for (const j of periodJournals) {
    if (!j.noOrder) continue;
    const ship = shipmentByOrder.get(j.noOrder);
    const cur = orderMap.get(j.noOrder) || {
      noOrder: j.noOrder,
      party: ship?.cnee || j.uraian || '-',
      status: ship?.status || '-',
      pendapatan: 0,
      beban: 0,
      laba: 0,
    };
    for (const line of j.lines) {
      const tipe = tipeMap.get(line.coaKode);
      if (!tipe) continue;
      const debit = Number(line.debit) || 0;
      const kredit = Number(line.kredit) || 0;
      if (REVENUE_TYPES.includes(tipe)) cur.pendapatan += kredit - debit;
      else if (COST_TYPES.includes(tipe)) cur.beban += debit - kredit;
    }
    orderMap.set(j.noOrder, cur);
  }
  const orderProfitability = [...orderMap.values()]
    .map((r) => ({ ...r, pendapatan: round2(r.pendapatan), beban: round2(r.beban), laba: round2(r.pendapatan - r.beban) }))
    .sort((a, b) => b.laba - a.laba);

  const recentJournals = [...periodJournals]
    .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || b.noBukti.localeCompare(a.noBukti))
    .slice(0, 8);

  const sales = summarizeInvoice(selectSalesInvoices(invoices));
  const purchase = summarizeInvoice(selectPurchaseInvoices(invoices));

  const counts: ModuleCounts = {
    coa: config.coa.length,
    customers: config.customers.length,
    vendors: config.vendors.length,
    journalsTotal: allJournals.length,
    journalsManual: config.journals.length,
    journalsAuto: allJournals.length - config.journals.length,
    journalsUnbalanced: allJournals.filter((j) => {
      const debit = j.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      const kredit = j.lines.reduce((s, l) => s + (Number(l.kredit) || 0), 0);
      return Math.abs(debit - kredit) > 0.01;
    }).length,
    cashBank: config.cashBank.length,
    hppRules: config.hppRules.length,
    taxProfiles: config.taxProfiles.length,
  };

  return {
    allJournals,
    periodJournals,
    labaRugi,
    neraca,
    kasBank,
    totalKas,
    totalBank,
    totalKasBank,
    piutang,
    hutang,
    monthly,
    orderProfitability,
    recentJournals,
    sales,
    purchase,
    counts,
  };
}
