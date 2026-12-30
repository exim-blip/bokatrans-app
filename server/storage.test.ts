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

test('mergeDatabases memakai versi JSON bila updatedAt sama (JSON lebih baru)', () => {
  const fromJson = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-30T06:00:00Z', 'CNEE DARI JSON')],
  });
  const fromMysql = makeDb({
    shipments: [makeShipment('shp-1', '2026-12-30T06:00:00Z', 'CNEE DARI MYSQL')],
  });

  const merged = mergeDatabases(fromJson, fromMysql);

  assert.equal(merged.shipments[0].cnee, 'CNEE DARI JSON');
});

test('mergeDatabases tidak menduplikasi id yang sama di kedua sisi dan mengutamakan JSON', () => {
  const shared = makeLog('log-shared', '2026-12-30T00:00:00Z');
  const merged = mergeDatabases(
    makeDb({ activityLogs: [shared] }),
    makeDb({ activityLogs: [{ ...shared, details: 'versi MySQL' }] })
  );

  assert.equal(merged.activityLogs.length, 1);
  assert.equal(merged.activityLogs[0].details, shared.details);
});

test('mergeDatabases mengutamakan versi JSON untuk user dan alamat gudang', () => {
  const jsonUser = { id: 'usr-1', username: 'superadmin', name: 'NAMA DARI JSON' };
  const mysqlUser = { id: 'usr-1', username: 'superadmin', name: 'NAMA DARI MYSQL' };
  const jsonGudang = { id: 'gd-1', noUrut: 1, namaGudang: 'GUDANG JSON' };
  const mysqlGudang = { id: 'gd-1', noUrut: 1, namaGudang: 'GUDANG MYSQL' };

  const merged = mergeDatabases(
    makeDb({
      users: [jsonUser] as unknown as StoredDatabase['users'],
      alamatGudang: [jsonGudang] as unknown as StoredDatabase['alamatGudang'],
    }),
    makeDb({
      users: [mysqlUser] as unknown as StoredDatabase['users'],
      alamatGudang: [mysqlGudang] as unknown as StoredDatabase['alamatGudang'],
    })
  );

  assert.equal(merged.users.length, 1);
  assert.equal(merged.users[0].name, 'NAMA DARI JSON');
  assert.equal(merged.alamatGudang.length, 1);
  assert.equal(merged.alamatGudang[0].namaGudang, 'GUDANG JSON');
});

test('mergeDatabases menyusun log terbaru di depan sebelum dipotong', () => {
  const merged = mergeDatabases(
    makeDb({ activityLogs: [makeLog('log-json-baru', '2026-12-30T05:55:00Z')] }),
    makeDb({
      activityLogs: [
        makeLog('log-mysql-lama', '2026-12-30T00:15:00Z'),
        makeLog('log-mysql-lama-2', '2026-12-11T17:00:00Z'),
      ],
    })
  );

  assert.deepEqual(
    merged.activityLogs.map((log) => log.id),
    ['log-json-baru', 'log-mysql-lama', 'log-mysql-lama-2']
  );
});

test('mergeDatabases memakai user MySQL yang lebih lengkap daripada entri seed di JSON', () => {
  const jsonSeedUser = {
    id: 'usr-1',
    username: 'superadmin',
    name: 'SEED',
    role: 'super_admin',
    active: true,
    permissions: [],
    crudPermissions: {},
    passwordHash: '',
    salt: '',
    createdAt: '',
  };
  const mysqlRealUser = {
    ...jsonSeedUser,
    name: 'AHMAD MUHAJIR KHOLIS',
    passwordHash: 'hash-asli',
    salt: 'salt-asli',
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const merged = mergeDatabases(
    makeDb({ users: [jsonSeedUser] as unknown as StoredDatabase['users'] }),
    makeDb({ users: [mysqlRealUser] as unknown as StoredDatabase['users'] })
  );

  assert.equal(merged.users.length, 1);
  assert.equal(merged.users[0].name, 'AHMAD MUHAJIR KHOLIS');
  assert.equal(merged.users[0].passwordHash, 'hash-asli');
});

test('mergeDatabases memakai alamat gudang MySQL yang lebih lengkap daripada entri kosong di JSON', () => {
  const jsonEmpty = { id: 'gd-1', noUrut: 1, namaGudang: '', alamatLengkap: '', pic: '', noTlp: '' };
  const mysqlFull = {
    id: 'gd-1',
    noUrut: 1,
    namaGudang: 'GUDANG ASLI',
    alamatLengkap: 'JL. RAYA BEKASI KM 25',
    pic: 'BUDI',
    noTlp: '081234567890',
  };

  const merged = mergeDatabases(
    makeDb({ alamatGudang: [jsonEmpty] as unknown as StoredDatabase['alamatGudang'] }),
    makeDb({ alamatGudang: [mysqlFull] as unknown as StoredDatabase['alamatGudang'] })
  );

  assert.equal(merged.alamatGudang.length, 1);
  assert.equal(merged.alamatGudang[0].namaGudang, 'GUDANG ASLI');
  assert.equal(merged.alamatGudang[0].pic, 'BUDI');
});

test('mergeDatabases memakai plan shipment MySQL yang lebih lengkap saat updatedAt tidak ada', () => {
  const base = createInitialSnapshot().planShipments[0];
  const jsonStub = { id: 'plan-1', noUrut: 0, namaImportir: '', noInvoice: '', party: '', noBl: '' };
  const mysqlFull = {
    ...base,
    id: 'plan-1',
    noUrut: 7,
    namaImportir: 'PT. ASLI',
    noInvoice: 'INV-ASLI',
    party: 'PARTY ASLI',
    noBl: 'BL-ASLI',
  };

  const merged = mergeDatabases(
    makeDb({ planShipments: [jsonStub] as unknown as StoredDatabase['planShipments'] }),
    makeDb({ planShipments: [mysqlFull] as unknown as StoredDatabase['planShipments'] })
  );

  assert.equal(merged.planShipments.length, 1);
  assert.equal(merged.planShipments[0].namaImportir, 'PT. ASLI');
  assert.equal(merged.planShipments[0].noBl, 'BL-ASLI');
});
