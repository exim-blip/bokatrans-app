import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSuratJalanNoAju } from './SuratJalanView.tsx';
import { createInitialSnapshot } from '../utils/seedData.ts';

const snapshot = createInitialSnapshot();
const { shipments, kepabeanan } = snapshot;

test('resolveSuratJalanNoAju mengambil noAju arsip lama dari Data Shipment', () => {
  const legacy = { ...snapshot.suratJalanList[0] } as Record<string, unknown>;
  delete legacy.noAju; // arsip lama tidak menyimpan field ini
  assert.equal(
    resolveSuratJalanNoAju(legacy as never, shipments, kepabeanan),
    '000020-010293-20261208-008812'
  );
});

test('resolveSuratJalanNoAju memakai dokumen PIB bila shipment tidak ditemukan', () => {
  assert.equal(
    resolveSuratJalanNoAju({ noAju: '', shipmentId: 'tidak-ada', noOrder: '26001' }, [], kepabeanan),
    '000020-010293-20261009-001102'
  );
});

test('resolveSuratJalanNoAju tidak menimpa noAju yang sudah tersimpan', () => {
  assert.equal(
    resolveSuratJalanNoAju(
      { noAju: 'X-1', shipmentId: 'shp-1', noOrder: '26001' },
      shipments,
      kepabeanan
    ),
    'X-1'
  );
});

test('resolveSuratJalanNoAju mengembalikan string kosong bila tidak ada referensi', () => {
  assert.equal(
    resolveSuratJalanNoAju({ noAju: '', shipmentId: 'tidak-ada', noOrder: '99999' }, [], []),
    ''
  );
});

test('resolveSuratJalanNoAju menemukan shipment lewat noOrder bila id berbeda', () => {
  assert.equal(
    resolveSuratJalanNoAju({ noAju: '', shipmentId: 'id-baru', noOrder: '26002' }, shipments, kepabeanan),
    '000020-010293-20261112-004418'
  );
});
