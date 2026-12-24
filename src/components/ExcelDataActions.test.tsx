import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from '@e965/xlsx';
import { prepareImport } from './ExcelDataActions.tsx';
import { EXCEL_TEMPLATES } from '../utils/excelTemplates.ts';

interface TestRecord {
  id: string;
  name: string;
  amount: number;
  active: boolean;
  details: string[];
  createdAt: string;
}

const template: TestRecord = {
  id: '',
  name: '',
  amount: 0,
  active: false,
  details: [],
  createdAt: '',
};

test('prepareImport upserts by ID and preserves rows absent from the workbook', () => {
  const existing: TestRecord[] = [
    { ...template, id: 'one', name: 'Old name', amount: 10 },
    { ...template, id: 'two', name: 'Keep this row', amount: 20 },
  ];

  const result = prepareImport(
    [{ id: 'one', name: 'Updated name', amount: 15 }],
    existing,
    template
  );

  assert.deepEqual(result.summary, { added: 0, updated: 1 });
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].name, 'Updated name');
  assert.equal(result.records[1].name, 'Keep this row');
});

test('prepareImport creates a record for an empty ID and parses typed values', () => {
  const result = prepareImport(
    [{ id: '', name: 'New record', amount: '42', active: 'true', details: '["a","b"]' }],
    [],
    template
  );

  assert.deepEqual(result.summary, { added: 1, updated: 0 });
  assert.match(result.records[0].id, /^[0-9a-f-]{36}$/i);
  assert.equal(result.records[0].amount, 42);
  assert.equal(result.records[0].active, true);
  assert.deepEqual(result.records[0].details, ['a', 'b']);
});

test('prepareImport rejects duplicate IDs and invalid nested JSON', () => {
  assert.throws(
    () => prepareImport([{ id: 'same' }, { id: 'same' }], [], template),
    /muncul lebih dari sekali/
  );
  assert.throws(
    () => prepareImport([{ id: 'new', details: 'not-json' }], [], template),
    /harus berisi JSON array/
  );
});

test('prepareImport validates required fields before adding a new record', () => {
  assert.throws(
    () => prepareImport([{ id: '', name: '', amount: 4 }], [], template, ['name']),
    /kolom "name" wajib diisi/
  );
});

test('XLSX workbook rows can be parsed and upserted', () => {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([
    ['id', 'name', 'amount', 'active', 'details', 'createdAt'],
    ['existing', 'From Excel', 25, true, '["xlsx"]', ''],
  ]);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');

  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const parsedWorkbook = XLSX.read(bytes, { type: 'array', cellDates: true });
  const parsedRows = XLSX.utils.sheet_to_json<unknown[]>(parsedWorkbook.Sheets.Data, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });
  const headers = parsedRows[0].map(String);
  const rows = parsedRows.slice(1).map((cells) =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']))
  );
  const result = prepareImport(rows, [{ ...template, id: 'existing' }], template);

  assert.equal(result.summary.updated, 1);
  assert.equal(result.records[0].name, 'From Excel');
  assert.equal(result.records[0].amount, 25);
  assert.deepEqual(result.records[0].details, ['xlsx']);
});

test('prepareImport rewrites nested shipment references for a newly created shipment', () => {
  const shipmentTemplate = {
    id: '',
    noOrder: '',
    containers: [{ id: '', shipmentId: '' }],
    items: [{ id: '', shipmentId: '' }],
  };
  const result = prepareImport(
    [{
      id: '',
      noOrder: '26099',
      containers: '[{"id":"container-1","shipmentId":"old-id"}]',
      items: '[{"id":"item-1","shipmentId":"old-id"}]',
    }],
    [],
    shipmentTemplate
  );
  const addedShipment = result.records[0];

  assert.equal(addedShipment.containers[0].shipmentId, addedShipment.id);
  assert.equal(addedShipment.items[0].shipmentId, addedShipment.id);
});

test('prepareImport parses the Master COA accounting template', () => {
  const template = EXCEL_TEMPLATES.accountingCoa;
  const existing = [
    { ...template, id: 'coa-1101', kode: '1101', nama: 'Kas Kecil Operasional' },
  ];

  const result = prepareImport(
    [
      { id: 'coa-1101', nama: 'Kas Operasional', saldoAwal: '5000000', kasBank: 'ya' },
      { id: '', kode: '9101', nama: 'Akun Uji', tipe: 'ASET', aktif: 'tidak' },
    ],
    existing,
    template,
    ['kode', 'nama', 'tipe']
  );

  assert.deepEqual(result.summary, { added: 1, updated: 1 });
  const updated = result.records.find((r) => r.id === 'coa-1101')!;
  assert.equal(updated.nama, 'Kas Operasional');
  assert.equal(updated.saldoAwal, 5_000_000);
  assert.equal(updated.kasBank, true);
  assert.equal(updated.kode, '1101');

  const added = result.records.find((r) => r.kode === '9101')!;
  assert.match(added.id, /^[0-9a-f-]{36}$/i);
  assert.equal(added.aktif, false);
  assert.equal(added.saldoAwal, 0);
  assert.equal(added.tipe, 'ASET');
});

test('prepareImport requires kode/nama on Master Customer and Master Vendor rows', () => {
  for (const [template, label] of [
    [EXCEL_TEMPLATES.accountingCustomers, 'customer'],
    [EXCEL_TEMPLATES.accountingVendors, 'vendor'],
  ] as const) {
    const result = prepareImport(
      [{ id: '', kode: 'X-1', nama: `Uji ${label}`, terminHari: '45', aktif: 'true' }],
      [],
      template,
      ['kode', 'nama']
    );
    assert.equal(result.summary.added, 1);
    assert.equal(result.records[0].terminHari, 45);
    assert.equal(result.records[0].aktif, true);
    assert.equal(result.records[0].nama, `Uji ${label}`);

    assert.throws(
      () => prepareImport([{ id: '', kode: '', nama: '' }], [], template, ['kode', 'nama']),
      /kolom "kode" wajib diisi/
    );
  }
});
