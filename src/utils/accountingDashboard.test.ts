import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAccountingConfig } from './accountingDefaults.ts';
import { buildAccountingDashboard, filterJournalsByPeriod } from './accountingDashboard.ts';
import type { AccountingConfig, InvoiceRecord, JournalEntry } from '../types.ts';

function journal(partial: Partial<JournalEntry> & Pick<JournalEntry, 'id' | 'tanggal'>): JournalEntry {
  return {
    noBukti: partial.id,
    tipe: 'UMUM',
    uraian: '',
    lines: [],
    createdBy: 'tester',
    createdAt: partial.tanggal,
    updatedAt: partial.tanggal,
    ...partial,
  };
}

function configWithJournals(journals: JournalEntry[]): AccountingConfig {
  const cfg = createDefaultAccountingConfig();
  cfg.journals = journals;
  return cfg;
}

function saleInvoice(overrides: Partial<InvoiceRecord>): InvoiceRecord {
  return {
    id: 'inv-1',
    recordKind: 'SALE',
    noInvoice: 'INV-001',
    tanggalInvoice: '2026-01-10',
    currency: 'IDR',
    grandTotal: 10_000_000,
    status: 'UNPAID',
    ...overrides,
  } as InvoiceRecord;
}

test('filterJournalsByPeriod filters by year and month', () => {
  const journals = [
    journal({ id: 'a', tanggal: '2026-01-15' }),
    journal({ id: 'b', tanggal: '2026-02-15' }),
    journal({ id: 'c', tanggal: '2025-01-15' }),
  ];
  assert.deepEqual(filterJournalsByPeriod(journals, 2026, 'ALL').map((j) => j.id), ['a', 'b']);
  assert.deepEqual(filterJournalsByPeriod(journals, 2026, 'Januari').map((j) => j.id), ['a']);
  assert.deepEqual(filterJournalsByPeriod(journals, 'ALL', 'ALL').map((j) => j.id), ['a', 'b', 'c']);
});

test('buildAccountingDashboard aggregates period P&L, monthly recap, and order profitability', () => {
  const cfg = createDefaultAccountingConfig();
  cfg.journals = [
    journal({
      id: 'j-revenue',
      tanggal: '2026-01-15',
      noOrder: '26001',
      lines: [
        { id: 'l1', coaKode: cfg.defaultAccounts.piutangUsaha, coaNama: 'Piutang Usaha', debit: 15_000_000, kredit: 0 },
        { id: 'l2', coaKode: cfg.defaultAccounts.pendapatanJasa, coaNama: 'Pendapatan Jasa', debit: 0, kredit: 15_000_000 },
      ],
    }),
    journal({
      id: 'j-cost',
      tanggal: '2026-02-10',
      noOrder: '26001',
      lines: [
        { id: 'l3', coaKode: cfg.defaultAccounts.hppJasa, coaNama: 'HPP Jasa', debit: 6_000_000, kredit: 0 },
        { id: 'l4', coaKode: cfg.defaultAccounts.hutangUsaha, coaNama: 'Hutang Usaha', debit: 0, kredit: 6_000_000 },
      ],
    }),
  ];

  const data = buildAccountingDashboard(cfg, [], [], 2026, 'ALL');

  assert.equal(data.periodJournals.length, 2);
  assert.equal(data.labaRugi.totalPendapatan, 15_000_000);
  assert.equal(data.labaRugi.totalHpp, 6_000_000);
  assert.equal(data.labaRugi.labaKotor, 9_000_000);
  assert.equal(data.piutang, 15_000_000);
  assert.equal(data.hutang, 6_000_000);

  const januari = data.monthly.find((m) => m.month === 'Januari');
  const februari = data.monthly.find((m) => m.month === 'Februari');
  assert.equal(januari?.pendapatan, 15_000_000);
  assert.equal(januari?.laba, 15_000_000);
  // Februari hanya berisi HPP, jadi laba bulan tersebut negatif
  assert.equal(februari?.beban, 6_000_000);
  assert.equal(februari?.laba, -6_000_000);
  assert.equal(data.monthly.length, 12);

  assert.equal(data.orderProfitability.length, 1);
  assert.equal(data.orderProfitability[0].noOrder, '26001');
  assert.equal(data.orderProfitability[0].laba, 9_000_000);
});

test('buildAccountingDashboard keeps cash/bank balances all-time while P&L follows the period', () => {
  const cfg = createDefaultAccountingConfig();
  cfg.coa = cfg.coa.map((acc) => ({ ...acc, saldoAwal: 0 }));
  cfg.journals = [
    journal({
      id: 'j-2025',
      tanggal: '2025-12-31',
      lines: [
        { id: 'l1', coaKode: cfg.defaultAccounts.kas, coaNama: 'Kas', debit: 5_000_000, kredit: 0 },
        { id: 'l2', coaKode: cfg.defaultAccounts.modal, coaNama: 'Modal', debit: 0, kredit: 5_000_000 },
      ],
    }),
    journal({
      id: 'j-2026',
      tanggal: '2026-03-05',
      lines: [
        { id: 'l3', coaKode: cfg.defaultAccounts.kas, coaNama: 'Kas', debit: 2_500_000, kredit: 0 },
        { id: 'l4', coaKode: cfg.defaultAccounts.pendapatanJasa, coaNama: 'Pendapatan Jasa', debit: 0, kredit: 2_500_000 },
      ],
    }),
  ];

  const data = buildAccountingDashboard(cfg, [], [], 2026, 'ALL');

  assert.equal(data.periodJournals.length, 1);
  assert.equal(data.labaRugi.totalPendapatan, 2_500_000);
  assert.equal(data.totalKas, 7_500_000);
  assert.equal(data.kasBank[0].jenis, 'KAS');
  // Rekap bulanan hanya mengikuti tahun terpilih, bukan seluruh riwayat
  assert.equal(data.monthly.find((m) => m.month === 'Maret')?.pendapatan, 2_500_000);
  assert.equal(data.monthly.reduce((s, m) => s + m.pendapatan, 0), 2_500_000);
});

test('buildAccountingDashboard summarizes sales invoices and module counts', () => {
  const cfg = configWithJournals([]);
  const invoices = [
    saleInvoice({ id: 's1', grandTotal: 4_000_000, status: 'UNPAID' }),
    saleInvoice({ id: 's2', grandTotal: 6_000_000, status: 'PAID' }),
    saleInvoice({ id: 's3', grandTotal: 1_000, currency: 'USD', status: 'UNPAID' }),
  ];

  const data = buildAccountingDashboard(cfg, invoices, [], 2026, 'ALL');

  assert.equal(data.sales.count, 3);
  assert.equal(data.sales.totalIdr, 10_000_000);
  assert.equal(data.sales.totalUsd, 1_000);
  assert.equal(data.sales.unpaidCount, 2);
  assert.equal(data.sales.unpaidIdr, 4_000_000);
  assert.equal(data.purchase.count, 0);
  assert.equal(data.counts.coa, cfg.coa.length);
  assert.equal(data.counts.journalsManual, 0);
});
