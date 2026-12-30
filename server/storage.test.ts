import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDatabases, type StoredDatabase } from './storage.ts';
import { createInitialSnapshot } from '../src/utils/seedData.ts';
import type { ActivityLog, Shipment } from '../src/types.ts';

function makeShipment(id: string, updatedAt: string, cnee = 'PT. CONTOH'): Shipment {
  return {
    ...createInitialSnapshot().shipments[0],
    id,
    noOrder: id,
    cnee,
    updatedAt,
  };
}

function makeLog(id: string, timestamp: string): ActivityLog {
  return {
    id,
    timestamp,
    dateStr: timestamp.slice(0, 10),
    timeStr: '00:00:00',
    username: 'superadmin',
    userName: 'Super Administrator',
    role: 'super_admin',
    module: 'Autentikasi',
    action: 'LOGIN',
    details: 'Login berhasil sebagai super_admin',
  };
}

function makeDb(overrides: Partial<StoredDatabase> = {}): StoredDatabase {
  return {
    ...createInitialSnapshot(),
    users: [],
    shipments: [],
    planShipments: [],
    kepabeanan: [],
    suratJalanList: [],
    invoices: [],
    alamatGudang: [],
    activityLogs: [],
    ...overrides,
  } as StoredDatabase;
}

test('mergeDatabases mempertahankan record yang hanya ada di MySQL', () => {
  const fromJson = makeDb({ shipments: [makeShipment('shp-json', '2026-12-01T00:00:00Z')] });
  const fromMysql = makeDb({ shipments: [makeShipment('shp-mysql', '2026-12-30T05:00:00Z')] });

  const merged = mergeDatabases(fromJson, fromMysql);

  assert.deepEqual(
    merged.shipments.map((s) => s.id).sort(),
    ['shp-json', 'shp-mysql']
  );
});

test('mergeDatabases memilih versi shipment dengan updatedAt terbaru', () => {
  const fromJson = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-30T06:00:00Z', 'CNEE DARI JSON')],
  });
  const fromMysql = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-29T06:00:00Z', 'CNEE DARI MYSQL')],
  });

  const merged = mergeDatabases(fromJson, fromMysql);

  assert.equal(merged.shipments.length, 1);
  assert.equal(merged.shipments[0].cnee, 'CNEE DARI JSON');
});

test('mergeDatabases memakai versi MySQL bila updatedAt lebih baru', () => {
  const fromJson = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-29T06:00:00Z', 'CNEE DARI JSON')],
  });
  const fromMysql = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-30T06:00:00Z', 'CNEE DARI MYSQL')],
  });

  const merged = mergeDatabases(fromJson, fromMysql);

  assert.equal(merged.shipments[0].cnee, 'CNEE DARI MYSQL');
});

test('mergeDatabases menggabungkan log aktivitas dan memotong ke 250 terbaru', () => {
  const jsonLogs = Array.from({ length: 200 }, (_, i) =>
    makeLog(`log-json-${i}`, '2026-12-30T00:00:00Z')
  );
  const mysqlLogs = [
    makeLog('log-mysql-baru', '2026-12-30T06:00:00Z'),
    ...Array.from({ length: 200 }, (_, i) => makeLog(`log-mysql-${i}`, '2026-12-29T00:00:00Z')),
  ];

  const merged = mergeDatabases(makeDb({ activityLogs: jsonLogs }), makeDb({ activityLogs: mysqlLogs }));

  assert.equal(merged.activityLogs.length, 250);
  assert.ok(merged.activityLogs.some((log) => log.id === 'log-mysql-baru'));
});

test('mergeDatabases tidak menduplikasi id yang sama di kedua sisi', () => {
  const shared = makeLog('log-shared', '2026-12-30T00:00:00Z');
  const merged = mergeDatabases(
    makeDb({ activityLogs: [shared] }),
    makeDb({ activityLogs: [{ ...shared, details: 'versi MySQL' }] })
  );

  assert.equal(merged.activityLogs.length, 1);
  assert.equal(merged.activityLogs[0].details, 'versi MySQL');
});
