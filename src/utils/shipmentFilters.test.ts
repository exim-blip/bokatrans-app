import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterSuratJalanShipmentOptions,
  getSuratJalanShipmentYears,
  isShipmentSelectableForSuratJalan,
} from './shipmentFilters.ts';
import { createInitialSnapshot } from './seedData.ts';

const snapshot = createInitialSnapshot();
const { shipments } = snapshot;

function withStatus(id: string, status: (typeof shipments)[number]['status']) {
  return shipments.map((s) => (s.id === id ? { ...s, status } : s));
}

/** Snapshot dengan semua status dibuat non-SELESAI agar fokus ke filter tahun. */
function allActive() {
  return shipments.map((s) => ({ ...s, status: 'SPPB' as const }));
}

test('isShipmentSelectableForSuratJalan menolak shipment berstatus SELESAI', () => {
  const selesai = { ...shipments[0], status: 'SELESAI' as const };
  const delivery = { ...shipments[0], status: 'DELIVERY' as const };
  assert.equal(isShipmentSelectableForSuratJalan(selesai), false);
  assert.equal(isShipmentSelectableForSuratJalan(delivery), true);
});

test('filterSuratJalanShipmentOptions menyembunyikan shipment SELESAI', () => {
  const list = withStatus('shp-1', 'SELESAI');
  const result = filterSuratJalanShipmentOptions(list, 'ALL');
  assert.ok(!result.some((s) => s.id === 'shp-1'), 'shp-1 berstatus SELESAI harus disembunyikan');
  assert.ok(result.some((s) => s.id === 'shp-2'), 'shipment lain harus tetap tampil');
});

test('filterSuratJalanShipmentOptions hanya menampilkan shipment pada tahun terpilih', () => {
  const list = allActive();
  assert.deepEqual(
    filterSuratJalanShipmentOptions(list, 2025).map((s) => s.id),
    ['shp-5']
  );
  assert.ok(
    filterSuratJalanShipmentOptions(list, 2026).every((s) => s.tahun === 2026),
    'semua hasil harus berada pada tahun 2026'
  );
  assert.equal(filterSuratJalanShipmentOptions(list, 'ALL').length, list.length);
});

test('filterSuratJalanShipmentOptions tetap menyertakan shipment yang sedang terpilih', () => {
  const list = withStatus('shp-1', 'SELESAI');
  const result = filterSuratJalanShipmentOptions(list, 2025, 'shp-1');
  assert.ok(result.some((s) => s.id === 'shp-1'), 'shipment terpilih harus tetap muncul');
});

test('getSuratJalanShipmentYears mengabaikan shipment SELESAI', () => {
  assert.deepEqual(getSuratJalanShipmentYears(allActive()), [2026, 2025]);
  const list = withStatus('shp-5', 'SELESAI');
  assert.deepEqual(getSuratJalanShipmentYears(list), [2026]);
});
