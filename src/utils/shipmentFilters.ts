import type { Shipment, ShipmentStatus } from '../types.ts';

export const STATUS_LIST: ShipmentStatus[] = [
  'DRAFT',
  'SPJM',
  'SPJK',
  'SPPB',
  'DELIVERY',
  'INVOICE',
  'SELESAI',
];

export const EMPTY_MONTH_KEY = '__EMPTY_MONTH__';
export const EMPTY_CNEE_KEY = '__EMPTY_CNEE__';
export const EMPTY_USER_KEY = '__EMPTY_USER__';
export const EMPTY_PPJK_KEY = '__EMPTY_PPJK__';
export const EMPTY_POD_KEY = '__EMPTY_POD__';
export const EMPTY_VENDOR_KEY = '__EMPTY_VENDOR__';
export const EMPTY_WORK_TYPE_KEY = '__EMPTY_WORK_TYPE__';

/** Shipment dengan status ini tidak lagi boleh dipilih saat membuat Surat Jalan. */
export const SURAT_JALAN_HIDDEN_STATUSES: ShipmentStatus[] = ['SELESAI'];

export function isShipmentSelectableForSuratJalan(s: Shipment): boolean {
  return !SURAT_JALAN_HIDDEN_STATUSES.includes(s.status);
}

/**
 * Opsi "Pilih Data Shipment" pada modul Surat Jalan: shipment berstatus SELESAI
 * disembunyikan dan dapat dibatasi hanya pada satu tahun.
 * Shipment yang sedang terpilih tetap disertakan agar arsip lama tetap tampil benar.
 */
export function filterSuratJalanShipmentOptions(
  shipments: Shipment[],
  year: number | 'ALL',
  selectedShipmentId = ''
): Shipment[] {
  return shipments.filter((s) => {
    if (s.id === selectedShipmentId) return true;
    if (!isShipmentSelectableForSuratJalan(s)) return false;
    return year === 'ALL' || s.tahun === year;
  });
}

export function getSuratJalanShipmentYears(shipments: Shipment[]): number[] {
  const yrs = new Set<number>();
  shipments.forEach((s) => {
    if (isShipmentSelectableForSuratJalan(s) && s.tahun) yrs.add(s.tahun);
  });
  return Array.from(yrs).sort((a, b) => b - a);
}

export const DEFAULT_WORK_TYPES = [
  'Customs Clearance',
  'Trucking',
  'Undername / QQ',
  'All-In Import Door to Door',
  'Customs Clearance (Jalur Merah)',
  'Customs Clearance + Trucking',
];

export interface PersistedDataShipmentFilters {
  yearFilter: number | 'ALL';
  search: string;
  hiddenStatuses: Record<string, boolean>;
  hiddenMonths: Record<string, boolean>;
  hiddenCnees: Record<string, boolean>;
  hiddenUsers: Record<string, boolean>;
  hiddenDos: Record<string, boolean>;
  hiddenPpjks: Record<string, boolean>;
  hiddenPods: Record<string, boolean>;
  hiddenVendors: Record<string, boolean>;
  hiddenWorkTypes: Record<string, boolean>;
}

export function parseWorkTypesValue(raw: string, knownOptions: string[]): string[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];
  if (knownOptions.some((o) => o.toLowerCase() === trimmed.toLowerCase())) {
    const exact = knownOptions.find((o) => o.toLowerCase() === trimmed.toLowerCase());
    return [exact || trimmed];
  }
  const seen = new Set<string>();
  const parts: string[] = [];
  trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((p) => {
      const k = p.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        parts.push(p);
      }
    });
  return parts;
}

export function buildHiddenStatusesFromInitial(
  initialStatusFilter: ShipmentStatus | 'ALL'
): Record<string, boolean> {
  if (!initialStatusFilter || initialStatusFilter === 'ALL') {
    return {};
  }
  const next: Record<string, boolean> = {};
  for (const st of STATUS_LIST) {
    if (st !== initialStatusFilter) {
      next[st] = true;
    }
  }
  return next;
}

export function getDataShipmentFiltersStorageKey(userId?: string): string {
  return userId
    ? `bokatrans:data-shipment-filters:${userId}`
    : 'bokatrans:data-shipment-filters';
}

export function sanitizeBooleanMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) {
      result[k] = true;
    }
  }
  return result;
}

export function createEmptyDataShipmentFilters(
  defaultYear: number | 'ALL'
): PersistedDataShipmentFilters {
  return {
    yearFilter: defaultYear,
    search: '',
    hiddenStatuses: {},
    hiddenMonths: {},
    hiddenCnees: {},
    hiddenUsers: {},
    hiddenDos: {},
    hiddenPpjks: {},
    hiddenPods: {},
    hiddenVendors: {},
    hiddenWorkTypes: {},
  };
}

export function loadSavedDataShipmentFilters(
  userId: string | undefined,
  defaultYear: number,
  initialStatusFilter: ShipmentStatus | 'ALL' = 'ALL'
): PersistedDataShipmentFilters {
  const base = createEmptyDataShipmentFilters(defaultYear);
  try {
    const raw = window.localStorage.getItem(getDataShipmentFiltersStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedDataShipmentFilters>;
      if (
        parsed.yearFilter === 'ALL' ||
        (typeof parsed.yearFilter === 'number' && Number.isFinite(parsed.yearFilter))
      ) {
        base.yearFilter = parsed.yearFilter;
      }
      if (typeof parsed.search === 'string') {
        base.search = parsed.search;
      }
      base.hiddenStatuses = sanitizeBooleanMap(parsed.hiddenStatuses);
      base.hiddenMonths = sanitizeBooleanMap(parsed.hiddenMonths);
      base.hiddenCnees = sanitizeBooleanMap(parsed.hiddenCnees);
      base.hiddenUsers = sanitizeBooleanMap(parsed.hiddenUsers);
      base.hiddenDos = sanitizeBooleanMap(parsed.hiddenDos);
      base.hiddenPpjks = sanitizeBooleanMap(parsed.hiddenPpjks);
      base.hiddenPods = sanitizeBooleanMap(parsed.hiddenPods);
      base.hiddenVendors = sanitizeBooleanMap(parsed.hiddenVendors);
      base.hiddenWorkTypes = sanitizeBooleanMap(parsed.hiddenWorkTypes);
    }
  } catch {
    // Ignore storage read errors
  }
  if (initialStatusFilter && initialStatusFilter !== 'ALL') {
    base.hiddenStatuses = buildHiddenStatusesFromInitial(initialStatusFilter);
  }
  return base;
}

export function saveDataShipmentFilters(
  userId: string | undefined,
  filters: PersistedDataShipmentFilters
): void {
  try {
    const compact: PersistedDataShipmentFilters = {
      yearFilter: filters.yearFilter,
      search: filters.search,
      hiddenStatuses: sanitizeBooleanMap(filters.hiddenStatuses),
      hiddenMonths: sanitizeBooleanMap(filters.hiddenMonths),
      hiddenCnees: sanitizeBooleanMap(filters.hiddenCnees),
      hiddenUsers: sanitizeBooleanMap(filters.hiddenUsers),
      hiddenDos: sanitizeBooleanMap(filters.hiddenDos),
      hiddenPpjks: sanitizeBooleanMap(filters.hiddenPpjks),
      hiddenPods: sanitizeBooleanMap(filters.hiddenPods),
      hiddenVendors: sanitizeBooleanMap(filters.hiddenVendors),
      hiddenWorkTypes: sanitizeBooleanMap(filters.hiddenWorkTypes),
    };
    window.localStorage.setItem(getDataShipmentFiltersStorageKey(userId), JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

function hasAnyHidden(map: Record<string, boolean>): boolean {
  return Object.values(map).some(Boolean);
}

export function hasActiveDataShipmentFilters(filters: PersistedDataShipmentFilters): boolean {
  return (
    Boolean(filters.search.trim()) ||
    hasAnyHidden(filters.hiddenStatuses) ||
    hasAnyHidden(filters.hiddenMonths) ||
    hasAnyHidden(filters.hiddenCnees) ||
    hasAnyHidden(filters.hiddenUsers) ||
    hasAnyHidden(filters.hiddenDos) ||
    hasAnyHidden(filters.hiddenPpjks) ||
    hasAnyHidden(filters.hiddenPods) ||
    hasAnyHidden(filters.hiddenVendors) ||
    hasAnyHidden(filters.hiddenWorkTypes)
  );
}

export function describeActiveDataShipmentFilters(filters: PersistedDataShipmentFilters): string {
  const parts: string[] = [];
  if (filters.search.trim()) parts.push(`Pencarian "${filters.search.trim()}"`);
  const hiddenStatusKeys = Object.keys(filters.hiddenStatuses).filter(
    (k) => filters.hiddenStatuses[k]
  );
  if (hiddenStatusKeys.length > 0) parts.push(`Status (${hiddenStatusKeys.join(', ')})`);
  if (hasAnyHidden(filters.hiddenMonths)) parts.push('Bulan');
  if (hasAnyHidden(filters.hiddenCnees)) parts.push('CNEE');
  if (hasAnyHidden(filters.hiddenUsers)) parts.push('User');
  if (hasAnyHidden(filters.hiddenDos)) parts.push('DO');
  if (hasAnyHidden(filters.hiddenPpjks)) parts.push('PPJK');
  if (hasAnyHidden(filters.hiddenPods)) parts.push('POD');
  if (hasAnyHidden(filters.hiddenVendors)) parts.push('Vendor');
  if (hasAnyHidden(filters.hiddenWorkTypes)) parts.push('Work Type');
  return parts.join(' · ');
}

export function matchesDataShipmentColumnAndSearchFilters(
  s: Shipment,
  filters: PersistedDataShipmentFilters,
  knownWorkTypes: string[] = DEFAULT_WORK_TYPES
): boolean {
  if (filters.hiddenStatuses[s.status]) return false;

  const monthKey = (s.bulan || '').trim() || EMPTY_MONTH_KEY;
  if (filters.hiddenMonths[monthKey]) return false;

  const cneeKey = (s.cnee || '').trim().toUpperCase() || EMPTY_CNEE_KEY;
  if (filters.hiddenCnees[cneeKey]) return false;

  const userKey = (s.userPemberiKerja || '').trim().toUpperCase() || EMPTY_USER_KEY;
  if (filters.hiddenUsers[userKey]) return false;

  if (filters.hiddenDos[s.doStatus]) return false;

  const ppjkKey = (s.ppjk || '').trim().toUpperCase() || EMPTY_PPJK_KEY;
  if (filters.hiddenPpjks[ppjkKey]) return false;

  const podKey = (s.pod || '').trim().toUpperCase() || EMPTY_POD_KEY;
  if (filters.hiddenPods[podKey]) return false;

  const vendorKey = (s.vendor || '').trim().toUpperCase() || EMPTY_VENDOR_KEY;
  if (filters.hiddenVendors[vendorKey]) return false;

  if (hasAnyHidden(filters.hiddenWorkTypes)) {
    const rowWorkTypes = parseWorkTypesValue(s.workType, knownWorkTypes);
    if (rowWorkTypes.length === 0) {
      if (filters.hiddenWorkTypes[EMPTY_WORK_TYPE_KEY]) return false;
    } else if (!rowWorkTypes.some((wt) => !filters.hiddenWorkTypes[wt.toUpperCase()])) {
      return false;
    }
  }

  const q = filters.search.trim().toLowerCase();
  if (!q) return true;
  return (
    s.noOrder.toLowerCase().includes(q) ||
    s.cnee.toLowerCase().includes(q) ||
    s.userPemberiKerja.toLowerCase().includes(q) ||
    s.ppjk.toLowerCase().includes(q) ||
    s.noInv.toLowerCase().includes(q) ||
    s.noBl.toLowerCase().includes(q) ||
    s.noAju.toLowerCase().includes(q) ||
    s.vessel.toLowerCase().includes(q) ||
    s.pod.toLowerCase().includes(q) ||
    s.vendor.toLowerCase().includes(q) ||
    s.workType.toLowerCase().includes(q) ||
    s.containers.some((c) => c.noContainer.toLowerCase().includes(q))
  );
}
