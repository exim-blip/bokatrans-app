import type {
  CrudAction,
  CrudPermission,
  ModuleCrudMap,
  ModulePermission,
  UserAccount,
  UserRole,
} from '../types.ts';

export const FULL_CRUD: CrudPermission = {
  create: true,
  read: true,
  update: true,
  delete: true,
};

export const NO_CRUD: CrudPermission = {
  create: false,
  read: false,
  update: false,
  delete: false,
};

export interface ModuleDefinition {
  key: ModulePermission;
  label: string;
  readOnlyModule?: boolean;
  restrictedByDefault?: boolean;
}

export const OPERATIONAL_MODULE_DEFS: ModuleDefinition[] = [
  { key: 'dashboard', label: 'Dashboard Operational', readOnlyModule: true },
  { key: 'plan_shipment', label: 'Job Control: Plan Shipment' },
  { key: 'data_shipment', label: 'Job Control: Data Shipment' },
  { key: 'kepabeanan', label: 'Job Control: Data Kepabeanan (PIB)' },
  { key: 'penjualan', label: 'Finance: Sales Invoice' },
  { key: 'rekap_penjualan', label: 'Finance: Rekap Sales Invoice' },
  { key: 'pembelian', label: 'Finance: Purchase Invoice' },
  { key: 'rekap_pembelian', label: 'Finance: Rekap Purchase Invoice' },
  { key: 'generator_surat_jalan', label: 'Surat Jalan: Generator' },
  { key: 'list_surat_jalan', label: 'Surat Jalan: List' },
  { key: 'alamat_gudang', label: 'Alamat: Gudang' },
  { key: 'alamat_penagihan', label: 'Alamat: Penagihan' },
  { key: 'excel_import_export', label: 'Export & Import Excel' },
  {
    key: 'dashboard_pembukuan',
    label: 'Accounting: Dashboard Accounting',
    readOnlyModule: true,
    restrictedByDefault: true,
  },
  { key: 'acc_coa', label: 'Accounting 01: Master COA', restrictedByDefault: true },
  { key: 'acc_customer', label: 'Accounting 02: Master Customer', restrictedByDefault: true },
  { key: 'acc_vendor', label: 'Accounting 03: Master Vendor', restrictedByDefault: true },
  { key: 'acc_sales_invoice', label: 'Accounting 04: Sales Invoice', restrictedByDefault: true },
  {
    key: 'acc_purchase_invoice',
    label: 'Accounting 05: Purchase Invoice',
    restrictedByDefault: true,
  },
  { key: 'acc_kas_bank', label: 'Accounting 06: Kas & Bank', restrictedByDefault: true },
  { key: 'acc_jurnal_umum', label: 'Accounting 07: Jurnal Umum', restrictedByDefault: true },
  { key: 'acc_buku_besar', label: 'Accounting 08: Buku Besar', restrictedByDefault: true },
  { key: 'acc_rekap_hpp', label: 'Accounting 09: Rekap HPP', restrictedByDefault: true },
  {
    key: 'acc_neraca_lajur',
    label: 'Accounting 10: Neraca Lajur',
    readOnlyModule: true,
    restrictedByDefault: true,
  },
  {
    key: 'acc_laba_rugi',
    label: 'Accounting 11: Laba Rugi',
    readOnlyModule: true,
    restrictedByDefault: true,
  },
  {
    key: 'acc_neraca',
    label: 'Accounting 12: Neraca',
    readOnlyModule: true,
    restrictedByDefault: true,
  },
  {
    key: 'acc_rekonsiliasi_fiskal',
    label: 'Accounting 13: Rekonsiliasi Fiskal',
    restrictedByDefault: true,
  },
  {
    key: 'acc_laporan_pajak',
    label: 'Accounting 14: Laporan Pajak',
    restrictedByDefault: true,
  },
  { key: 'acc_pengaturan', label: 'Accounting: Pengaturan Struktur & Pemetaan', restrictedByDefault: true },
  {
    key: 'pembukuan',
    label: 'Accounting: Transaksi & Buku Besar (Legacy)',
    restrictedByDefault: true,
  },
];

const LEGACY_MODULE_ALIASES: Record<string, ModulePermission> = {
  generator_invoice: 'penjualan',
  list_invoice: 'rekap_penjualan',
};

export function normalizeModuleKey(key: string): ModulePermission {
  return LEGACY_MODULE_ALIASES[key] ?? (key as ModulePermission);
}

function migrateLegacyMap(inputMap?: ModuleCrudMap): ModuleCrudMap | undefined {
  if (!inputMap) return inputMap;
  const migrated: ModuleCrudMap = {};
  for (const [key, value] of Object.entries(inputMap)) {
    if (!value) continue;
    migrated[normalizeModuleKey(key)] = value;
  }
  return migrated;
}

function migrateLegacyPermissions(list?: ModulePermission[]): ModulePermission[] | undefined {
  if (!Array.isArray(list)) return list;
  return list.map((p) => normalizeModuleKey(p));
}

export function sanitizeCrudMap(
  role: UserRole,
  inputMap?: ModuleCrudMap,
  fallbackPermissions?: ModulePermission[]
): ModuleCrudMap {
  const result: ModuleCrudMap = {};
  const normalizedMap = migrateLegacyMap(inputMap);
  const normalizedFallback = migrateLegacyPermissions(fallbackPermissions);

  if (role === 'super_admin') {
    for (const m of OPERATIONAL_MODULE_DEFS) {
      result[m.key] = m.readOnlyModule
        ? { create: false, read: true, update: false, delete: false }
        : { ...FULL_CRUD };
    }
    result.manajemen_user = { ...FULL_CRUD };
    result.pengaturan_cms = { ...FULL_CRUD };
    return result;
  }

  for (const m of OPERATIONAL_MODULE_DEFS) {
    const raw = normalizedMap?.[m.key];
    if (raw) {
      const hasMutation = Boolean(raw.create || raw.update || raw.delete);
      result[m.key] = {
        create: m.readOnlyModule ? false : Boolean(raw.create),
        read: Boolean(raw.read || hasMutation),
        update: m.readOnlyModule ? false : Boolean(raw.update),
        delete: m.readOnlyModule ? false : Boolean(raw.delete),
      };
    } else if (role === 'admin' && !normalizedMap && !m.restrictedByDefault) {
      result[m.key] = m.readOnlyModule
        ? { create: false, read: true, update: false, delete: false }
        : { ...FULL_CRUD };
    } else if (normalizedFallback && normalizedFallback.includes(m.key)) {
      result[m.key] = m.readOnlyModule
        ? { create: false, read: true, update: false, delete: false }
        : { ...FULL_CRUD };
    } else {
      result[m.key] = { ...NO_CRUD };
    }
  }

  return result;
}

export function deriveModulePermissions(crudMap: ModuleCrudMap, role: UserRole): ModulePermission[] {
  if (role === 'super_admin') {
    return [
      ...OPERATIONAL_MODULE_DEFS.map((m) => m.key),
      'manajemen_user',
      'pengaturan_cms',
    ];
  }
  const list: ModulePermission[] = [];
  for (const m of OPERATIONAL_MODULE_DEFS) {
    const c = crudMap[m.key];
    if (c && (c.read || c.create || c.update || c.delete)) {
      list.push(m.key);
    }
  }
  return list;
}

export function getModuleCrud(
  user: Pick<UserAccount, 'role' | 'permissions' | 'crudPermissions'> | null | undefined,
  module: ModulePermission
): CrudPermission {
  if (!user) return NO_CRUD;
  if (user.role === 'super_admin') return FULL_CRUD;
  if (module === 'manajemen_user' || module === 'pengaturan_cms') return NO_CRUD;

  if (user.crudPermissions && typeof user.crudPermissions === 'object') {
    const explicit = (user.crudPermissions as Record<string, CrudPermission | undefined>)[module];
    if (explicit) {
      return {
        create: Boolean(explicit.create),
        read: Boolean(explicit.read || explicit.create || explicit.update || explicit.delete),
        update: Boolean(explicit.update),
        delete: Boolean(explicit.delete),
      };
    }
    return NO_CRUD;
  }

  const def = OPERATIONAL_MODULE_DEFS.find((m) => m.key === module);
  if (user.role === 'admin' && !def?.restrictedByDefault) return FULL_CRUD;
  if (Array.isArray(user.permissions) && user.permissions.some((p) => normalizeModuleKey(p) === module)) {
    return def?.readOnlyModule
      ? { create: false, read: true, update: false, delete: false }
      : FULL_CRUD;
  }
  return NO_CRUD;
}

export function canPerformCrud(
  user: Pick<UserAccount, 'role' | 'permissions' | 'crudPermissions'> | null | undefined,
  module: ModulePermission,
  action: CrudAction
): boolean {
  return getModuleCrud(user, module)[action];
}

/** Gabungkan izin dari beberapa modul — dipakai saat sheet Accounting dan modul
 *  Finance merujuk koleksi data yang sama (Sales/Purchase Invoice). */
export function mergeModuleCrud(
  user: Pick<UserAccount, 'role' | 'permissions' | 'crudPermissions'> | null | undefined,
  modules: ModulePermission[]
): CrudPermission {
  const merged: CrudPermission = { create: false, read: false, update: false, delete: false };
  for (const mod of modules) {
    const c = getModuleCrud(user, mod);
    merged.create = merged.create || c.create;
    merged.read = merged.read || c.read;
    merged.update = merged.update || c.update;
    merged.delete = merged.delete || c.delete;
  }
  return merged;
}

export function formatCrudShort(crud: CrudPermission, readOnlyModule?: boolean): string {
  if (readOnlyModule) return crud.read ? 'R' : '-';
  const letters: string[] = [];
  if (crud.create) letters.push('C');
  if (crud.read) letters.push('R');
  if (crud.update) letters.push('U');
  if (crud.delete) letters.push('D');
  return letters.length > 0 ? letters.join('/') : '-';
}
