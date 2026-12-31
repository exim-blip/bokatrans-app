import test from 'node:test';
import assert from 'node:assert/strict';
import type { KepabeananPib, Shipment } from '../types.ts';
import {
  NO_RESPON_LABEL,
  buildAutoPibRows,
  isAutoPibRow,
} from './kepabeanan.ts';

const shipmentTemplate: Shipment = {
  id: '',
  noOrder: '',
  tahun: 2026,
  bulan: '',
  userPemberiKerja: '',
  cnee: '',
  noInv: '',
  noBl: '',
  tglBl: '',
  eta: '',
  status: 'DRAFT',
  noAju: '',
  doStatus: 'On Proses',
  ppjk: '',
  vessel: '',
  pol: '',
  pod: '',
  acceptDocDate: '',
  receivedDocDate: '',
  deliveryDate: '',
  workType: '',
  vendor: '',
  containers: [],
  items: [],
  customFields: {},
  createdAt: '',
  updatedAt: '',
};

const pibTemplate: KepabeananPib = {
  id: '',
  shipmentId: '',
  noOrder: '',
  cnee: '',
  noAju: '',
  respon: 'SPJH',
  nopenPib: '',
  tglPib: '',
  tglResponPib: '',
  tglPemeriksaan: '',
  tglNpdDnp: '',
  tglSubmitNpdDnp: '',
  tglSptnp: '',
  tglSppb: '',
  updatedAt: '',
};

test('buildAutoPibRows membuat baris Belum Ada Respon untuk shipment tanpa record PIB', () => {
  const shipments: Shipment[] = [
    { ...shipmentTemplate, id: 'shp-1', noOrder: '26001', cnee: 'PT SATU', noAju: 'AJU-1' },
    { ...shipmentTemplate, id: 'shp-2', noOrder: '26002', cnee: 'PT DUA' },
  ];

  const rows = buildAutoPibRows(shipments, []);

  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((r) => r.noOrder),
    ['26001', '26002']
  );
  assert.equal(rows[0].respon, NO_RESPON_LABEL);
  assert.equal(rows[0].shipmentId, 'shp-1');
  assert.equal(rows[0].cnee, 'PT SATU');
  assert.equal(rows[0].noAju, 'AJU-1');
  assert.ok(isAutoPibRow(rows[0]));
  assert.ok(!isAutoPibRow({ ...pibTemplate, id: 'pib-1' }));
});

test('buildAutoPibRows melewati shipment yang sudah tertaut lewat shipmentId atau No. Order', () => {
  const shipments: Shipment[] = [
    { ...shipmentTemplate, id: 'shp-1', noOrder: '26001' },
    { ...shipmentTemplate, id: 'shp-2', noOrder: '26002' },
    { ...shipmentTemplate, id: 'shp-3', noOrder: '26003' },
  ];
  const kepabeanan: KepabeananPib[] = [
    { ...pibTemplate, id: 'pib-1', shipmentId: 'shp-1', noOrder: '26001' },
    { ...pibTemplate, id: 'pib-2', shipmentId: '', noOrder: ' 26002 ' },
  ];

  const rows = buildAutoPibRows(shipments, kepabeanan);

  assert.deepEqual(
    rows.map((r) => r.noOrder),
    ['26003']
  );
});

test('buildAutoPibRows mengabaikan shipment tanpa No. Order', () => {
  const shipments: Shipment[] = [
    { ...shipmentTemplate, id: 'shp-1', noOrder: '' },
    { ...shipmentTemplate, id: 'shp-2', noOrder: '26010' },
  ];

  const rows = buildAutoPibRows(shipments, []);

  assert.deepEqual(
    rows.map((r) => r.noOrder),
    ['26010']
  );
});
