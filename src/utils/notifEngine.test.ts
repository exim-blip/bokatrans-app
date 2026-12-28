import test from 'node:test';
import assert from 'node:assert/strict';
import type { KepabeananPib, NotifConfig, Shipment, ShipmentStatus } from '../types.ts';
import {
  DEFAULT_NOTIF_EVENTS,
  buildNotifConfig,
  buildNotifContext,
  evaluateNotifEvents,
  escapeTelegramMarkdown,
  matchesNotifEvent,
  renderNotifTemplate,
} from './notifEngine.ts';

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeShipment(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: 'shp-test',
    noOrder: '26001',
    tahun: 2026,
    bulan: 'Januari',
    userPemberiKerja: 'USER',
    cnee: 'PT UJI',
    noInv: 'INV-1',
    noBl: 'BL-1',
    tglBl: '2026-01-01',
    eta: isoDaysFromNow(10),
    status: 'SPJM',
    noAju: 'AJU-1',
    doStatus: 'On Proses',
    ppjk: '',
    vessel: 'MV TEST',
    pol: 'JAKARTA',
    pod: 'SURABAYA',
    acceptDocDate: '',
    receivedDocDate: '',
    deliveryDate: '',
    workType: '',
    vendor: '',
    containers: [],
    items: [],
    customFields: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePib(overrides: Partial<KepabeananPib> = {}): KepabeananPib {
  return {
    id: 'pib-test',
    shipmentId: 'shp-test',
    noOrder: '26001',
    cnee: 'PT UJI',
    noAju: 'AJU-1',
    respon: 'SPJM',
    nopenPib: 'NOPEN-1',
    tglPib: '2026-01-02',
    tglResponPib: '2026-01-03',
    tglPemeriksaan: '',
    tglNpdDnp: '',
    tglSubmitNpdDnp: '',
    tglSptnp: '',
    tglSppb: '',
    updatedAt: '2026-01-03T00:00:00.000Z',
    ...overrides,
  };
}

function eventById(id: string) {
  const found = DEFAULT_NOTIF_EVENTS.find((e) => e.id === id);
  assert.ok(found, `peristiwa bawaan ${id} harus ada`);
  return found;
}

/** Konfigurasi dengan hanya satu peristiwa bawaan yang aktif. */
function configWithOnly(eventId: string, overrides: Partial<NotifConfig> = {}) {
  return buildNotifConfig({
    enabled: true,
    ...overrides,
    events: DEFAULT_NOTIF_EVENTS.map((e) => ({ ...e, enabled: e.id === eventId })),
  });
}

test('escapeTelegramMarkdown melindungi karakter khusus Markdown', () => {
  assert.equal(escapeTelegramMarkdown('PT_A *B* [C] `D`'), 'PT\\_A \\*B\\* \\[C\\] \\`D\\`');
});

test('renderNotifTemplate mengisi placeholder dan meng-escape nilai dinamis', () => {
  const ctx = buildNotifContext(
    makeShipment({ cnee: 'PT_A B*C', vessel: 'MV [TEST]' }),
    undefined,
    4
  );
  const out = renderNotifTemplate('CNEE: {{cnee}}\nVessel: {{vessel}}', ctx);
  assert.equal(out, 'CNEE: PT\\_A B\\*C\nVessel: MV \\[TEST\\]');
});

test('renderNotifTemplate membiarkan placeholder yang tidak dikenal', () => {
  const ctx = buildNotifContext(makeShipment(), undefined, 4);
  assert.equal(renderNotifTemplate('Nilai: {{tidakAda}}', ctx), 'Nilai: {{tidakAda}}');
});

test('buildNotifConfig memakai bawaan saat data kosong', () => {
  const config = buildNotifConfig(undefined);
  assert.equal(config.enabled, false);
  assert.equal(config.sendHour, 8);
  assert.equal(config.events.length, DEFAULT_NOTIF_EVENTS.length);
  assert.deepEqual(config.sentLog, []);
});

test('buildNotifConfig mempertahankan peristiwa kustom dan pengaturan tersimpan', () => {
  const config = buildNotifConfig({
    enabled: true,
    sendHour: 9,
    realtimeOnSave: true,
    events: [
      { ...eventById('eta-h4'), enabled: false, thresholdDays: 2 },
      {
        id: 'kustom-1',
        label: 'Peristiwa Kustom',
        enabled: true,
        trigger: 'STATUS_IS',
        status: 'DELIVERY',
        template: 'Halo {{noOrder}}',
      },
    ],
    sentLog: ['2026-01-01|eta-h4|shp-1'],
  });

  assert.equal(config.enabled, true);
  assert.equal(config.sendHour, 9);
  assert.equal(config.realtimeOnSave, true);
  assert.equal(config.events.length, DEFAULT_NOTIF_EVENTS.length + 1);

  const etaH4 = config.events.find((e) => e.id === 'eta-h4')!;
  assert.equal(etaH4.enabled, false);
  assert.equal(etaH4.thresholdDays, 2);

  const custom = config.events.find((e) => e.id === 'kustom-1')!;
  assert.equal(custom.builtIn, false);
  assert.deepEqual(config.sentLog, ['2026-01-01|eta-h4|shp-1']);
});

test('buildNotifConfig menormalkan jam kirim di luar rentang', () => {
  assert.equal(buildNotifConfig({ sendHour: 99 }).sendHour, 8);
  assert.equal(buildNotifConfig({ sendHour: 0 }).sendHour, 0);
});

test('matchesNotifEvent ETA_LESS_THAN hanya untuk ETA yang belum terlewat', () => {
  const event = { ...eventById('eta-h4'), thresholdDays: 4 };
  assert.equal(matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(3) }), undefined), true);
  assert.equal(matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(4) }), undefined), false);
  assert.equal(matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(-1) }), undefined), false);
  assert.equal(
    matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(1), status: 'SELESAI' }), undefined),
    false
  );
});

test('matchesNotifEvent ETA_OVERDUE hanya saat ETA sudah lewat', () => {
  const event = eventById('eta-overdue');
  assert.equal(matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(-2) }), undefined), true);
  assert.equal(matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(0) }), undefined), false);
  assert.equal(
    matchesNotifEvent(event, makeShipment({ eta: isoDaysFromNow(-2), status: 'SELESAI' }), undefined),
    false
  );
});

test('matchesNotifEvent STATUS_IS membandingkan status shipment', () => {
  const event = eventById('status-spjm');
  assert.equal(matchesNotifEvent(event, makeShipment({ status: 'SPJM' }), undefined), true);
  assert.equal(matchesNotifEvent(event, makeShipment({ status: 'SPJK' }), undefined), false);
});

test('matchesNotifEvent RESPON_IS memakai respon dokumen kepabeanan', () => {
  const event = eventById('respon-sppb');
  assert.equal(matchesNotifEvent(event, makeShipment(), makePib({ respon: 'SPPB' })), true);
  assert.equal(matchesNotifEvent(event, makeShipment(), makePib({ respon: 'SPJM' })), false);
  assert.equal(matchesNotifEvent(event, makeShipment(), undefined), false);
});

test('matchesNotifEvent DAYS_SINCE_STATUS_OVER memakai selisih hari sejak perubahan', () => {
  const event = { ...eventById('sppb-lama-belum-delivery'), thresholdDays: 1 };
  const lama = makeShipment({
    status: 'SPPB',
    updatedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  });
  const baru = makeShipment({ status: 'SPPB', updatedAt: new Date().toISOString() });
  assert.equal(matchesNotifEvent(event, lama, undefined), true);
  assert.equal(matchesNotifEvent(event, baru, undefined), false);
  assert.equal(
    matchesNotifEvent(event, { ...baru, status: 'DELIVERY' as ShipmentStatus }, undefined),
    false
  );
});

test('matchesNotifEvent mengabaikan peristiwa yang dinonaktifkan', () => {
  const event = { ...eventById('status-spjm'), enabled: false };
  assert.equal(matchesNotifEvent(event, makeShipment({ status: 'SPJM' }), undefined), false);
});

test('evaluateNotifEvents mengumpulkan peristiwa yang cocok', () => {
  const config = configWithOnly('eta-h4');
  const pending = evaluateNotifEvents(
    config,
    { shipments: [makeShipment({ eta: isoDaysFromNow(2) })], kepabeanan: [] },
    { dateStr: '2026-01-10' }
  );
  assert.equal(pending.length, 1);
  assert.equal(pending[0].eventId, 'eta-h4');
  assert.equal(pending[0].dedupeKey, '2026-01-10|eta-h4|shp-test');
});

test('evaluateNotifEvents melewati notifikasi yang sudah pernah dikirim', () => {
  const config = configWithOnly('eta-h4', { sentLog: ['2026-01-10|eta-h4|shp-test'] });
  const pending = evaluateNotifEvents(
    config,
    { shipments: [makeShipment({ eta: isoDaysFromNow(2) })], kepabeanan: [] },
    { dateStr: '2026-01-10' }
  );
  assert.deepEqual(pending, []);
});

test('evaluateNotifEvents menghormati onlyShipmentIds untuk mode real-time', () => {
  const config = configWithOnly('status-spjm');
  const snapshot = {
    shipments: [
      makeShipment({ id: 'shp-a', status: 'SPJM' }),
      makeShipment({ id: 'shp-b', noOrder: '26002', status: 'SPJM' }),
    ],
    kepabeanan: [],
  };
  const pending = evaluateNotifEvents(config, snapshot, {
    dateStr: '2026-01-10',
    onlyShipmentIds: ['shp-b'],
  });
  assert.deepEqual(
    pending.map((p) => p.shipmentId),
    ['shp-b']
  );
});

test('evaluateNotifEvents tidak menghasilkan apa pun saat fitur dimatikan', () => {
  const config = buildNotifConfig({
    enabled: false,
    events: DEFAULT_NOTIF_EVENTS.map((e) => ({ ...e, enabled: e.id === 'status-spjm' })),
  });
  const pending = evaluateNotifEvents(
    config,
    { shipments: [makeShipment({ status: 'SPJM' })], kepabeanan: [] },
    { dateStr: '2026-01-10' }
  );
  assert.deepEqual(pending, []);
});

test('buildNotifContext mencocokkan PIB lewat noOrder saat shipmentId berbeda', () => {
  const config = configWithOnly('respon-sppb');
  const pending = evaluateNotifEvents(
    config,
    {
      shipments: [makeShipment({ noOrder: '26099' })],
      kepabeanan: [makePib({ shipmentId: 'lain', noOrder: '26099', respon: 'SPPB' })],
    },
    { dateStr: '2026-01-10' }
  );
  assert.equal(pending.length, 1);
  assert.match(pending[0].message, /NOPEN-1/);
});
