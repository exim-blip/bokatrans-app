import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAccountingConfig } from './accountingDefaults.ts';
import {
  buildLabaRugi,
  buildNeraca,
  buildNeracaLajur,
  buildPurchaseJournal,
  buildRekonsiliasiFiskal,
  buildSalesJournal,
} from './accounting.ts';
import type { AccountingConfig, InvoiceRecord } from '../types.ts';

function invoice(overrides: Partial<InvoiceRecord> & { amt: number; kategori: string }): InvoiceRecord {
  const { amt, kategori, ...rest } = overrides;
  return {
    id: 'inv-1',
    noInvoice: 'INV-001',
    tanggalInvoice: '2026-01-15',
    party: 'PT Contoh',
    currency: 'IDR',
    subtotal: amt,
    grandTotal: amt,
    status: 'UNPAID',
    items: [{ deskripsi: 'Jasa', kategori, jumlah: amt }],
    ...rest,
  } as InvoiceRecord;
}

/** Jurnal penjualan Rp 15.000.000 dan pembelian Rp 6.000.000 pada tahun 2026. */
function configWithJournals(): AccountingConfig {
  const cfg = createDefaultAccountingConfig();
  cfg.coa = cfg.coa.map((acc) => ({ ...acc, saldoAwal: 0 }));
  cfg.journals = [];
  const ctx = { coa: cfg.coa, defaultAccounts: cfg.defaultAccounts, journals: cfg.journals };
  cfg.journals = [
    buildSalesJournal(
      invoice({
        id: 's1',
        recordKind: 'SALE',
        noInvoice: 'JL-1',
        tanggalInvoice: '2026-01-15',
        amt: 15_000_000,
        kategori: 'Freight',
      }),
      ctx
    ),
    buildPurchaseJournal(
      invoice({
        id: 'p1',
        recordKind: 'PURCHASE',
        noInvoice: 'PB-1',
        tanggalInvoice: '2026-02-10',
        amt: 6_000_000,
        kategori: 'Trucking & Handling',
      }),
      ctx
    ),
  ];
  return cfg;
}

test('buildLabaRugi menyajikan pendapatan dan beban sebagai nilai positif', () => {
  const cfg = configWithJournals();
  const r = buildLabaRugi(cfg.journals, cfg);

  assert.equal(r.totalPendapatan, 15_000_000);
  assert.equal(r.totalHpp, 6_000_000);
  assert.equal(r.labaKotor, 9_000_000);
  assert.equal(r.labaOperasional, 9_000_000);
  assert.equal(r.labaSebelumPajak, 9_000_000);
  assert.equal(r.labaSetelahPajak, 7_020_000);
  assert.ok(r.hpp.every((l) => l.nominal > 0));
});

test('buildLabaRugi menghasilkan rugi saat hanya ada beban tanpa pendapatan', () => {
  const cfg = createDefaultAccountingConfig();
  cfg.coa = cfg.coa.map((acc) => ({ ...acc, saldoAwal: 0 }));
  cfg.journals = [
    buildPurchaseJournal(
      invoice({
        id: 'p1',
        recordKind: 'PURCHASE',
        noInvoice: 'PB-1',
        tanggalInvoice: '2026-02-10',
        amt: 6_000_000,
        kategori: 'Trucking & Handling',
      }),
      { coa: cfg.coa, defaultAccounts: cfg.defaultAccounts, journals: cfg.journals }
    ),
  ];

  const r = buildLabaRugi(cfg.journals, cfg);

  assert.equal(r.totalPendapatan, 0);
  assert.equal(r.totalHpp, 6_000_000);
  assert.equal(r.labaKotor, -6_000_000);
  assert.equal(r.labaSebelumPajak, -6_000_000);
  assert.equal(r.estimasiPph, 0);
});

test('buildNeraca menyeimbangkan aset dengan kewajiban + ekuitas', () => {
  const cfg = configWithJournals();
  const n = buildNeraca(cfg.journals, cfg);

  assert.equal(n.totalAset, 15_000_000);
  assert.equal(n.totalKewajiban, 6_000_000);
  assert.equal(n.labaBerjalan, 9_000_000);
  assert.equal(n.totalEkuitas, 9_000_000);
  assert.equal(n.selisih, 0);
  assert.ok(n.kewajiban.lines.every((l) => l.nominal > 0));
});

test('buildNeracaLajur menempatkan saldo pada sisi debit/kredit sesuai saldo normal', () => {
  const cfg = configWithJournals();
  const nl = buildNeracaLajur(cfg.journals, cfg);

  assert.equal(nl.labaBersih, 9_000_000);
  assert.equal(nl.totals.labaRugiKredit, 15_000_000);
  assert.equal(nl.totals.labaRugiDebit, 6_000_000);
  assert.equal(nl.totals.neracaDebit, 15_000_000);
  assert.equal(nl.totals.neracaKredit, 6_000_000);
  assert.equal(nl.totals.saldoAkhirDebit, nl.totals.saldoAkhirKredit);
  // Laba bersih (Rp 9 juta) baru menyeimbangkan kolom neraca setelah dipindah
  // ke sisi kredit melalui jurnal penutup.
  assert.equal(nl.neracaDebitTotal, nl.neracaKreditTotal);
  assert.equal(nl.neracaKreditTotal, 15_000_000);
});

test('buildRekonsiliasiFiskal memakai laba komersial yang sama dengan laba sebelum pajak', () => {
  const cfg = configWithJournals();
  const r = buildRekonsiliasiFiskal(cfg.journals, cfg);

  assert.equal(r.labaKomersial, 9_000_000);
  assert.equal(r.labaFiskal, 9_000_000);
  assert.equal(r.pphBadan, 1_980_000);
});
