import type { KepabeananPib, Shipment } from '../types.ts';

/** Respon awal untuk baris PIB yang baru terisi otomatis dari Data Shipment. */
export const NO_RESPON_LABEL = 'Belum Ada Respon';

/** Penanda baris turunan (belum tersimpan di database) yang berasal dari No. Order shipment. */
export const AUTO_PIB_ID_PREFIX = 'auto-pib-';

export function isAutoPibRow(row: KepabeananPib): boolean {
  return row.id.startsWith(AUTO_PIB_ID_PREFIX);
}

/**
 * Baris Data Kepabeanan (PIB) yang mengikuti No. Order pada Data Shipment.
 * Belum menjadi record tersimpan sampai pengguna mengisi datanya.
 */
export function buildAutoPibRow(s: Shipment): KepabeananPib {
  return {
    id: `${AUTO_PIB_ID_PREFIX}${s.id}`,
    shipmentId: s.id,
    noOrder: s.noOrder,
    cnee: s.cnee,
    noAju: s.noAju || '',
    respon: NO_RESPON_LABEL,
    tglNhi: '',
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
}

/**
 * Baris PIB turunan untuk setiap shipment ber-No. Order yang belum punya record PIB,
 * baik yang belum tertaut sama sekali maupun yang tertaut lewat No. Order.
 */
export function buildAutoPibRows(
  shipments: Shipment[],
  kepabeanan: KepabeananPib[]
): KepabeananPib[] {
  const linkedIds = new Set(kepabeanan.map((k) => k.shipmentId).filter(Boolean));
  const linkedOrders = new Set(
    kepabeanan.map((k) => (k.noOrder || '').trim().toLowerCase()).filter(Boolean)
  );
  return shipments
    .filter((s) => Boolean(s.noOrder))
    .filter((s) => !linkedIds.has(s.id) && !linkedOrders.has(s.noOrder.trim().toLowerCase()))
    .sort((a, b) => a.noOrder.localeCompare(b.noOrder, undefined, { numeric: true }))
    .map(buildAutoPibRow);
}
