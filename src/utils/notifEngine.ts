import type {
  CmsDatabaseSnapshot,
  KepabeananPib,
  NotifConfig,
  NotifEventConfig,
  NotifTriggerKind,
  Shipment,
  ShipmentStatus,
} from '../types.ts';
import { getDaysUntilEta } from './formatters.ts';

export const DEFAULT_NOTIF_EVENTS: NotifEventConfig[] = [
  {
    id: 'eta-h4',
    label: 'ETA < 4 Hari',
    enabled: true,
    trigger: 'ETA_LESS_THAN',
    thresholdDays: 4,
    template:
      '⏰ *ALERT ETA < {{threshold}} HARI*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nETA: {{eta}} ({{etaTag}})\nStatus: {{status}}',
    builtIn: true,
  },
  {
    id: 'eta-overdue',
    label: 'ETA Terlewat / Kapal Delay',
    enabled: true,
    trigger: 'ETA_OVERDUE',
    template:
      '🚨 *ETA TERLEWAT*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nETA: {{eta}} (terlewat {{overdueDays}} hari)\nStatus: {{status}}',
    builtIn: true,
  },
  {
    id: 'status-spjm',
    label: 'Shipment Berstatus SPJM',
    enabled: true,
    trigger: 'STATUS_IS',
    status: 'SPJM',
    template:
      '📌 *STATUS SHIPMENT: {{status}}*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nETA: {{eta}}\nNo. AJU: {{noAju}}',
    builtIn: true,
  },
  {
    id: 'respon-sppb',
    label: 'Dokumen PIB/SPPB Terbit',
    enabled: true,
    trigger: 'RESPON_IS',
    respon: 'SPPB',
    template:
      '✅ *DOKUMEN SPPB TERBIT*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nNo. AJU: {{noAju}}\nNopen PIB: {{nopenPib}}\nRespon: {{respon}}\nTgl SPPB: {{tglSppb}}',
    builtIn: true,
  },
  {
    id: 'sppb-lama-belum-delivery',
    label: 'SPPB > 1 Hari Belum Delivery',
    enabled: true,
    trigger: 'DAYS_SINCE_STATUS_OVER',
    status: 'SPPB',
    thresholdDays: 1,
    template:
      '⚠️ *PERHATIAN: SPPB SUDAH {{daysSince}} HARI, BELUM DELIVERY*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nTgl SPPB: {{tglSppb}}\nStatus sekarang: {{status}}',
    builtIn: true,
  },
];

export function buildNotifConfig(existing?: Partial<NotifConfig> | null): NotifConfig {
  const existingEvents = Array.isArray(existing?.events) ? existing.events : [];
  const byId = new Map(existingEvents.filter((e) => e && e.id).map((e) => [e.id, e]));

  const events: NotifEventConfig[] = DEFAULT_NOTIF_EVENTS.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return { ...def };
    byId.delete(def.id);
    return {
      ...def,
      label: typeof saved.label === 'string' && saved.label.trim() ? saved.label : def.label,
      enabled: saved.enabled !== false,
      thresholdDays:
        typeof saved.thresholdDays === 'number' && Number.isFinite(saved.thresholdDays)
          ? saved.thresholdDays
          : def.thresholdDays,
      status: saved.status ?? def.status,
      respon: typeof saved.respon === 'string' ? saved.respon : def.respon,
      template:
        typeof saved.template === 'string' && saved.template.trim() ? saved.template : def.template,
    };
  });

  // Peristiwa kustom buatan pengguna dipertahankan apa adanya.
  for (const custom of byId.values()) {
    events.push({ ...custom, builtIn: false });
  }

  const hour = Number(existing?.sendHour);
  return {
    enabled: Boolean(existing?.enabled),
    sendHour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 8,
    realtimeOnSave: Boolean(existing?.realtimeOnSave),
    events,
    sentLog: Array.isArray(existing?.sentLog) ? existing.sentLog.slice(-2000) : [],
    lastRunAt: existing?.lastRunAt,
    lastRunSummary: existing?.lastRunSummary,
    lastError: existing?.lastError,
  };
}

export interface NotifContext {
  noOrder: string;
  cnee: string;
  vessel: string;
  pol: string;
  pod: string;
  eta: string;
  status: string;
  noAju: string;
  nopenPib: string;
  respon: string;
  tglSppb: string;
  threshold: string;
  etaTag: string;
  overdueDays: string;
  daysSince: string;
  containers: string;
}

function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function buildNotifContext(
  shipment: Shipment,
  pib: KepabeananPib | undefined,
  thresholdDays: number
): NotifContext {
  const days = getDaysUntilEta(shipment.eta);
  let etaTag = '-';
  if (days !== null) {
    if (days < 0) etaTag = `TERLEWAT ${Math.abs(days)} HARI`;
    else if (days === 0) etaTag = 'HARI INI';
    else if (days === 1) etaTag = 'BESOK';
    else etaTag = `${days} HARI LAGI`;
  }
  const statusChangedAt = shipment.updatedAt || shipment.createdAt || '';
  let daysSince = '-';
  if (statusChangedAt) {
    const started = new Date(statusChangedAt);
    if (!Number.isNaN(started.getTime())) {
      const today = new Date();
      const diff = Math.floor(
        (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
          Date.UTC(started.getFullYear(), started.getMonth(), started.getDate())) /
          86400000
      );
      daysSince = String(Math.max(diff, 0));
    }
  }

  return {
    noOrder: shipment.noOrder || '-',
    cnee: shipment.cnee || '-',
    vessel: shipment.vessel || '-',
    pol: shipment.pol || '-',
    pod: shipment.pod || '-',
    eta: formatDateId(shipment.eta),
    status: shipment.status || '-',
    noAju: shipment.noAju || '-',
    nopenPib: pib?.nopenPib || '-',
    respon: pib?.respon || '-',
    tglSppb: formatDateId(pib?.tglSppb || ''),
    threshold: String(thresholdDays),
    etaTag,
    overdueDays: days !== null && days < 0 ? String(Math.abs(days)) : '0',
    daysSince,
    containers: String(shipment.containers?.length || 0),
  };
}

/**
 * Escape karakter yang punya makna khusus pada parse_mode Markdown Telegram.
 * Data operasional (vessel, CNEE, dsb.) sering memuat `_`, `*`, `[`, atau backtick
 * sehingga tanpa escape Bot API menolak pesan dengan "can't parse entities".
 */
export function escapeTelegramMarkdown(text: string): string {
  return text.replace(/([_*[\]`])/g, '\\$1');
}

export function renderNotifTemplate(template: string, ctx: NotifContext): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const value = (ctx as unknown as Record<string, string>)[key];
    return value === undefined ? match : escapeTelegramMarkdown(value);
  });
}

/** Apakah shipment memenuhi pemicu peristiwa ini? */
export function matchesNotifEvent(
  event: NotifEventConfig,
  shipment: Shipment,
  pib: KepabeananPib | undefined
): boolean {
  if (!event.enabled) return false;

  switch (event.trigger) {
    case 'ETA_LESS_THAN': {
      if (shipment.status === 'SELESAI') return false;
      const days = getDaysUntilEta(shipment.eta);
      const limit = event.thresholdDays ?? 4;
      return days !== null && days >= 0 && days < limit;
    }
    case 'ETA_OVERDUE': {
      if (shipment.status === 'SELESAI') return false;
      const days = getDaysUntilEta(shipment.eta);
      return days !== null && days < 0;
    }
    case 'STATUS_IS':
      return Boolean(event.status) && shipment.status === event.status;
    case 'RESPON_IS':
      return Boolean(event.respon) && (pib?.respon || '') === event.respon;
    case 'DAYS_SINCE_STATUS_OVER': {
      if (!event.status || shipment.status !== event.status) return false;
      const limit = event.thresholdDays ?? 1;
      const ctx = buildNotifContext(shipment, pib, limit);
      const daysSince = Number(ctx.daysSince);
      return Number.isFinite(daysSince) && daysSince > limit;
    }
    default:
      return false;
  }
}

/** Kunci anti-duplikat: satu peristiwa hanya dikirim sekali per hari per shipment. */
export function buildNotifDedupeKey(
  dateStr: string,
  eventId: string,
  shipmentId: string
): string {
  return `${dateStr}|${eventId}|${shipmentId}`;
}

export interface PendingNotif {
  eventId: string;
  eventLabel: string;
  shipmentId: string;
  noOrder: string;
  dedupeKey: string;
  message: string;
}

export interface EvaluateNotifOptions {
  /** Tanggal (YYYY-MM-DD) sebagai basis anti-duplikat. */
  dateStr: string;
  /** Kunci dedupe yang sudah pernah dikirim. */
  sentLog?: string[];
  /** Batasi evaluasi hanya untuk shipment id tertentu (mode realtime). */
  onlyShipmentIds?: string[];
}

export function evaluateNotifEvents(
  config: NotifConfig,
  snapshot: Pick<CmsDatabaseSnapshot, 'shipments' | 'kepabeanan'>,
  options: EvaluateNotifOptions
): PendingNotif[] {
  if (!config.enabled) return [];
  const sent = new Set(options.sentLog ?? config.sentLog ?? []);
  const only = options.onlyShipmentIds ? new Set(options.onlyShipmentIds) : null;
  const pibByShipment = new Map<string, KepabeananPib>();
  const pibByNoOrder = new Map<string, KepabeananPib>();
  for (const pib of snapshot.kepabeanan || []) {
    if (pib.shipmentId) pibByShipment.set(pib.shipmentId, pib);
    if (pib.noOrder) pibByNoOrder.set(pib.noOrder, pib);
  }

  const pending: PendingNotif[] = [];
  const seen = new Set<string>();

  for (const shipment of snapshot.shipments || []) {
    if (only && !only.has(shipment.id)) continue;
    const pib = pibByShipment.get(shipment.id) || pibByNoOrder.get(shipment.noOrder);
    for (const event of config.events) {
      if (!matchesNotifEvent(event, shipment, pib)) continue;
      const dedupeKey = buildNotifDedupeKey(options.dateStr, event.id, shipment.id);
      if (sent.has(dedupeKey) || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const ctx = buildNotifContext(shipment, pib, event.thresholdDays ?? 4);
      pending.push({
        eventId: event.id,
        eventLabel: event.label,
        shipmentId: shipment.id,
        noOrder: shipment.noOrder,
        dedupeKey,
        message: renderNotifTemplate(event.template, ctx),
      });
    }
  }

  return pending;
}

export type { NotifTriggerKind, ShipmentStatus };
