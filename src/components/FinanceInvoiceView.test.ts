import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInvoiceSheetRows } from './FinanceInvoiceView.tsx';
import type { InvoiceLineItem } from '../types.ts';

function item(id: string, deskripsi: string, qty = 1, hargaSatuan = 100): InvoiceLineItem {
  return {
    id,
    deskripsi,
    kategori: 'Jasa Import / Clearance',
    qty,
    satuan: 'Job',
    hargaSatuan,
    jumlah: qty * hargaSatuan,
  };
}

test('buildInvoiceSheetRows selalu menyediakan minimal 9 baris', () => {
  assert.equal(buildInvoiceSheetRows([item('a', 'Jasa A')]).length, 9);
  assert.equal(buildInvoiceSheetRows([]).length, 9);
});

test('buildInvoiceSheetRows membuang baris tanpa uraian', () => {
  const rows = buildInvoiceSheetRows([item('a', 'Jasa A'), item('b', '   '), item('c', 'Jasa C')]);
  assert.deepEqual(
    rows.filter((r) => r !== null).map((r) => r?.deskripsi),
    ['Jasa A', 'Jasa C']
  );
});

test('buildInvoiceSheetRows menambah baris bila uraian melebihi 9', () => {
  const items = Array.from({ length: 12 }, (_, i) => item(`it-${i}`, `Jasa ${i}`));
  const rows = buildInvoiceSheetRows(items);
  assert.equal(rows.length, 12);
  assert.equal(rows[11]?.deskripsi, 'Jasa 11');
});
