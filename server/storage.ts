import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type {
  AccountingAccount,
  AccountingConfig,
  AccountingEntry,
  AccountingParty,
  ActivityLog,
  AlamatGudang,
  CashBankTransaction,
  CmsDatabaseSnapshot,
  InvoiceRecord,
  InvoiceTaxOption,
  InvoiceTaxOptions,
  InvoiceNoteOptions,
  InvoiceServiceOptions,
  JournalEntry,
  JournalLine,
  KepabeananPib,
  ModulePermission,
  PlanShipment,
  Shipment,
  ShipmentFieldOptions,
  SuratJalan,
  UserAccount,
  UserRole,
} from '../src/types.ts';
import {
  MYSQL_DDL_STATEMENTS,
  getMysqlConfigFromEnv,
  type MysqlEnvConfig,
} from '../src/utils/mysqlSchema.ts';
import { deriveModulePermissions, sanitizeCrudMap } from '../src/utils/permissions.ts';
import { createDefaultAccountingConfig } from '../src/utils/accountingDefaults.ts';
import { createInitialSnapshot } from '../src/utils/seedData.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string;
  salt: string;
}

// Tipe legacy: master Alamat Penagihan sudah dihapus dan datanya dimigrasikan ke Master Customer.
interface AlamatPenagihan {
  id: string;
  noUrut: number;
  cnee: string;
  npwp: string;
  alamatCnee: string;
}

export interface StoredDatabase extends CmsDatabaseSnapshot {
  users: StoredUser[];
}

export interface DatabaseStatusInfo {
  driver: 'mysql' | 'json';
  connected: boolean;
  fallbackActive?: boolean;
  hostMasked?: string;
  port?: number;
  database?: string;
  ssl?: boolean;
  dataFilePath?: string;
  tables: Record<string, number>;
  error?: string;
}

const PRIMARY_DATA_DIR = path.resolve(process.cwd(), 'data');
const PRIMARY_DB_FILE = path.join(PRIMARY_DATA_DIR, 'cms-db.json');
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'bokatrans-cms-data');

function isDirWritable(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.accessSync(dirPath, fs.constants.R_OK | fs.constants.W_OK);
    const dbCandidate = path.join(dirPath, 'cms-db.json');
    if (fs.existsSync(dbCandidate)) {
      fs.accessSync(dbCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
    const secretCandidate = path.join(dirPath, '.session-secret');
    if (fs.existsSync(secretCandidate)) {
      fs.accessSync(secretCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
    return true;
  } catch {
    return false;
  }
}

let activeDataDir = isDirWritable(PRIMARY_DATA_DIR) ? PRIMARY_DATA_DIR : FALLBACK_DATA_DIR;
let activeDbFile = path.join(activeDataDir, 'cms-db.json');

if (activeDataDir !== PRIMARY_DATA_DIR) {
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    if (!fs.existsSync(activeDbFile) && fs.existsSync(PRIMARY_DB_FILE)) {
      fs.copyFileSync(PRIMARY_DB_FILE, activeDbFile);
    }
  } catch {
    // fallback handled on load
  }
}

let mysqlConfig: MysqlEnvConfig | null = null;
let mysqlPool: Pool | null = null;
let mysqlStartupError: string | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function formatMysqlError(err: unknown): string {
  const e = err as { code?: string; message?: string };
  if (e?.code === 'ENOTFOUND') {
    return 'Host MySQL tidak ditemukan (ENOTFOUND). Periksa kembali nilai MYSQL_HOST di Environment Variables / Secrets.';
  }
  if (e?.code === 'ECONNREFUSED') {
    return 'Koneksi ke server MySQL ditolak (ECONNREFUSED). Periksa MYSQL_HOST dan MYSQL_PORT.';
  }
  if (e?.code === 'ETIMEDOUT' || e?.code === 'CONNECT_TIMEOUT') {
    return 'Koneksi ke MySQL timeout. Pastikan host MySQL mengizinkan koneksi dari server aplikasi.';
  }
  if (e?.code === 'ER_ACCESS_DENIED_ERROR') {
    return 'Akses MySQL ditolak (ER_ACCESS_DENIED_ERROR). Periksa MYSQL_USER, MYSQL_PASSWORD, dan hak akses database.';
  }
  if (e?.code === 'ER_BAD_DB_ERROR') {
    return 'Database MySQL tidak ditemukan (ER_BAD_DB_ERROR). Periksa nama MYSQL_DATABASE.';
  }
  return e?.message || 'Gagal terhubung ke server MySQL.';
}

export function sanitizeOptionArray(values: unknown, uppercase = false): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const finalVal = uppercase ? trimmed.toUpperCase() : trimmed;
    const key = finalVal.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(finalVal);
    }
  }
  return result;
}

export function buildSeededFieldOptions(
  shipments: Shipment[],
  existing?: Partial<ShipmentFieldOptions>
): ShipmentFieldOptions {
  const defaults = createInitialSnapshot().settings.shipmentFieldOptions!;
  if (existing) {
    return {
      users: Array.isArray(existing.users) ? sanitizeOptionArray(existing.users) : defaults.users,
      ppjk: Array.isArray(existing.ppjk) ? sanitizeOptionArray(existing.ppjk) : defaults.ppjk,
      pods: Array.isArray(existing.pods) ? sanitizeOptionArray(existing.pods, true) : defaults.pods,
      workTypes: Array.isArray(existing.workTypes)
        ? sanitizeOptionArray(existing.workTypes)
        : defaults.workTypes,
      vendors: Array.isArray(existing.vendors)
        ? sanitizeOptionArray(existing.vendors)
        : defaults.vendors,
    };
  }

  const users = [...defaults.users];
  const ppjk = [...defaults.ppjk];
  const pods = [...defaults.pods];
  const workTypes = [...defaults.workTypes];
  const vendors = [...defaults.vendors];

  for (const s of shipments) {
    if (s.userPemberiKerja) users.push(s.userPemberiKerja);
    if (s.ppjk) ppjk.push(s.ppjk);
    if (s.pod) pods.push(s.pod);
    if (s.vendor) vendors.push(s.vendor);
    if (s.workType) {
      s.workType
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean)
        .forEach((w) => workTypes.push(w));
    }
  }

  return {
    users: sanitizeOptionArray(users),
    ppjk: sanitizeOptionArray(ppjk),
    pods: sanitizeOptionArray(pods, true),
    workTypes: sanitizeOptionArray(workTypes),
    vendors: sanitizeOptionArray(vendors),
  };
}

function sanitizeInvoiceTaxList(arr: unknown): InvoiceTaxOption[] {
  if (!Array.isArray(arr)) return [];
  const result: InvoiceTaxOption[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < arr.length; i++) {
    const raw = arr[i] as Partial<InvoiceTaxOption> | null;
    if (!raw || typeof raw !== 'object') continue;
    const rateNum = Number(raw.rate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) continue;
    const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : `${rateNum}%`;
    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `tax-${i}-${rateNum}`;
    if (seenIds.has(id)) {
      id = `${id}-${i}`;
    }
    seenIds.add(id);
    result.push({ id, rate: rateNum, label });
  }
  return result;
}

export function buildInvoiceNoteOptions(existing?: Partial<InvoiceNoteOptions>): InvoiceNoteOptions {
  const defaults = createInitialSnapshot().settings.invoiceNoteOptions!;
  const sanitize = (values: unknown, fallback: string[]) =>
    Array.isArray(values)
      ? [
          ...new Set(
            values
              .filter((value): value is string => typeof value === 'string')
              .map((value) => value.trim())
              .filter(Boolean)
          ),
        ]
      : fallback;

  return {
    billingNoteOptions: sanitize(existing?.billingNoteOptions, defaults.billingNoteOptions),
    catatanOptions: sanitize(existing?.catatanOptions, defaults.catatanOptions),
  };
}

export function buildInvoiceServiceOptions(
  existing?: Partial<InvoiceServiceOptions>
): InvoiceServiceOptions {
  const defaults = createInitialSnapshot().settings.invoiceServiceOptions!;
  const sanitize = (values: unknown, fallback: string[]) =>
    Array.isArray(values)
      ? [
          ...new Set(
            values
              .filter((value): value is string => typeof value === 'string')
              .map((value) => value.trim())
              .filter(Boolean)
          ),
        ]
      : fallback;

  return {
    salesOptions: sanitize(existing?.salesOptions, defaults.salesOptions),
    purchaseOptions: sanitize(existing?.purchaseOptions, defaults.purchaseOptions),
  };
}

export function buildInvoiceTaxOptions(existing?: Partial<InvoiceTaxOptions>): InvoiceTaxOptions {
  const defaults = createInitialSnapshot().settings.invoiceTaxOptions!;
  if (existing && typeof existing === 'object') {
    return {
      ppnOptions: Array.isArray(existing.ppnOptions)
        ? sanitizeInvoiceTaxList(existing.ppnOptions)
        : defaults.ppnOptions,
      pph23Options: Array.isArray(existing.pph23Options)
        ? sanitizeInvoiceTaxList(existing.pph23Options)
        : defaults.pph23Options,
    };
  }
  return defaults;
}

export function buildAccountingConfig(existing?: Partial<AccountingConfig> | null): AccountingConfig {
  const defaults = createDefaultAccountingConfig();
  if (!existing || typeof existing !== 'object') return defaults;
  const arr = <T,>(value: unknown, fallback: T[]): T[] => (Array.isArray(value) ? (value as T[]) : fallback);
  const str = (value: unknown, fallback: string) =>
    typeof value === 'string' && value.trim() ? value : fallback;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

  return {
    coa: arr(existing.coa, defaults.coa).map((a) => ({
      ...a,
      id: str(a.id, `coa-${a.kode}`),
      saldoAwal: num(a.saldoAwal, 0),
      kasBank: bool(a.kasBank, false),
      aktif: bool(a.aktif, true),
      updatedAt: str(a.updatedAt, defaults.updatedAt),
    })),
    customers: arr(existing.customers, defaults.customers),
    vendors: arr(existing.vendors, defaults.vendors),
    cashBank: arr<CashBankTransaction>(existing.cashBank, []),
    journals: arr<JournalEntry>(existing.journals, []).map((j) => ({
      ...j,
      lines: arr<JournalLine>(j.lines, []),
    })),
    hppRules: arr(existing.hppRules, defaults.hppRules).map((r) => ({
      ...r,
      prioritas: num(r.prioritas, 100),
      aktif: bool(r.aktif, true),
    })),
    taxProfiles: arr(existing.taxProfiles, defaults.taxProfiles).map((t) => ({
      ...t,
      tarif: num(t.tarif, 0),
      aktif: bool(t.aktif, true),
    })),
    fiscalAdjustments: arr(existing.fiscalAdjustments, defaults.fiscalAdjustments).map((f) => ({
      ...f,
      nominal: num(f.nominal, 0),
    })),
    defaultAccounts: { ...defaults.defaultAccounts, ...(existing.defaultAccounts ?? {}) },
    fiscal: { ...defaults.fiscal, ...(existing.fiscal ?? {}) },
    updatedAt: str(existing.updatedAt, defaults.updatedAt),
  };
}

function normalizeLoadedDatabase(parsed: Partial<StoredDatabase>): StoredDatabase {
  const baseSnapshot = createInitialSnapshot();
  const shipments = Array.isArray(parsed.shipments) ? parsed.shipments : baseSnapshot.shipments;
  const legacySettings = { ...(parsed.settings || {}) } as Record<string, unknown>;
  delete legacySettings.gasWebAppUrl;
  delete legacySettings.autoSyncGoogleSheet;
  const { alamatPenagihan: legacyAlamatPenagihan, ...rest } = parsed as Partial<StoredDatabase> & {
    alamatPenagihan?: AlamatPenagihan[];
  };
  return {
    ...baseSnapshot,
    ...rest,
    settings: {
      ...baseSnapshot.settings,
      ...legacySettings,
      shipmentFieldOptions: buildSeededFieldOptions(
        shipments,
        parsed.settings?.shipmentFieldOptions
      ),
      invoiceTaxOptions: buildInvoiceTaxOptions(parsed.settings?.invoiceTaxOptions),
      invoiceNoteOptions: buildInvoiceNoteOptions(parsed.settings?.invoiceNoteOptions),
      invoiceServiceOptions: buildInvoiceServiceOptions(parsed.settings?.invoiceServiceOptions),
    },
    accountingAccounts: Array.isArray(parsed.accountingAccounts)
      ? parsed.accountingAccounts
      : baseSnapshot.accountingAccounts,
    accountingEntries: Array.isArray(parsed.accountingEntries)
      ? parsed.accountingEntries
      : baseSnapshot.accountingEntries,
    accounting: migrateBillingPartiesToCustomers(
      buildAccountingConfig(parsed.accounting),
      legacyAlamatPenagihan
    ),
    users: Array.isArray(parsed.users) ? parsed.users : [],
  };
}

/**
 * Migrasi sekali jalan: master "Alamat Penagihan" (cnee/npwp/alamatCnee) yang lama
 * dipindahkan menjadi entri Master Customer pada modul Accounting supaya tidak ada data
 * yang hilang setelah menu Alamat Penagihan dihapus.
 */
function migrateBillingPartiesToCustomers(
  config: AccountingConfig,
  legacy?: AlamatPenagihan[]
): AccountingConfig {
  if (!Array.isArray(legacy) || legacy.length === 0) return config;
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  const byName = new Map<string, number>();
  config.customers.forEach((c, idx) => {
    const key = normalize(c.nama || '');
    if (key) byName.set(key, idx);
  });
  const customers = [...config.customers];
  const additions: AccountingParty[] = [];
  for (const row of legacy) {
    const nama = String(row?.cnee ?? '').trim();
    if (!nama) continue;
    const npwp = String(row?.npwp ?? '').trim();
    const alamat = String(row?.alamatCnee ?? '').trim();
    const key = normalize(nama);
    const existingIndex = byName.get(key);
    if (existingIndex !== undefined) {
      const existing = customers[existingIndex];
      // Lengkapi NPWP/alamat Master Customer yang masih kosong dari data lama.
      if ((!existing.npwp && npwp) || (!existing.alamat && alamat)) {
        customers[existingIndex] = {
          ...existing,
          npwp: existing.npwp || npwp,
          alamat: existing.alamat || alamat,
        };
      }
      continue;
    }
    byName.set(key, customers.length + additions.length);
    additions.push({
      id: `C-${crypto.randomUUID().slice(0, 8)}`,
      kode: `C-${String(customers.length + additions.length + 1).padStart(4, '0')}`,
      nama,
      npwp,
      alamat,
      terminHari: 30,
      aktif: true,
      updatedAt: config.updatedAt,
    });
  }
  if (additions.length === 0 && customers.every((c, i) => c === config.customers[i])) return config;
  return { ...config, customers: [...customers, ...additions] };
}

function loadJsonDatabase(): StoredDatabase {
  if (!fs.existsSync(activeDataDir)) {
    fs.mkdirSync(activeDataDir, { recursive: true });
  }
  const sourceFile = fs.existsSync(activeDbFile)
    ? activeDbFile
    : fs.existsSync(PRIMARY_DB_FILE)
      ? PRIMARY_DB_FILE
      : null;

  if (!sourceFile) {
    const initial: StoredDatabase = {
      ...createInitialSnapshot(),
      users: [],
    };
    try {
      fs.writeFileSync(activeDbFile, JSON.stringify(initial, null, 2), 'utf8');
    } catch {
      // handled safely on save
    }
    return initial;
  }
  try {
    const raw = fs.readFileSync(sourceFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredDatabase>;
    return normalizeLoadedDatabase(parsed);
  } catch {
    return {
      ...createInitialSnapshot(),
      users: [],
    };
  }
}

function saveJsonDatabase(db: StoredDatabase): void {
  const payload = JSON.stringify(db, null, 2);
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    fs.writeFileSync(activeDbFile, payload, 'utf8');
  } catch {
    activeDataDir = FALLBACK_DATA_DIR;
    activeDbFile = path.join(FALLBACK_DATA_DIR, 'cms-db.json');
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    fs.writeFileSync(activeDbFile, payload, 'utf8');
  }
}

async function batchReplaceTable(
  conn: PoolConnection,
  tableName: string,
  columns: string[],
  rows: unknown[][]
): Promise<void> {
  await conn.query(`DELETE FROM ${tableName}`);
  if (rows.length === 0) return;

  const colList = columns.join(', ');
  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await conn.query(`INSERT INTO ${tableName} (${colList}) VALUES ?`, [chunk]);
  }
}

async function writeDatabaseToMysql(pool: Pool, db: StoredDatabase): Promise<void> {
  const conn = await pool.getConnection();
  const nowIso = new Date().toISOString();
  try {
    await conn.beginTransaction();

    await conn.execute(
      `REPLACE INTO cms_settings (id, app_title, company_name, config_json, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [
        1,
        db.settings.appTitle || 'BOKATRANS CMS',
        db.settings.companyName || '',
        JSON.stringify(db.settings),
        nowIso,
      ]
    );

    await batchReplaceTable(
      conn,
      'cms_users',
      [
        'id',
        'name',
        'username',
        'role',
        'active',
        'permissions_json',
        'crud_permissions_json',
        'password_hash',
        'salt',
        'created_at',
        'sort_order',
      ],
      db.users.map((u, idx) => [
        u.id,
        u.name,
        u.username,
        u.role,
        u.active ? 1 : 0,
        JSON.stringify(u.permissions || []),
        u.crudPermissions ? JSON.stringify(u.crudPermissions) : null,
        u.passwordHash,
        u.salt,
        u.createdAt || nowIso,
        idx,
      ])
    );

    await batchReplaceTable(
      conn,
      'cms_plan_shipments',
      [
        'id',
        'no_urut',
        'nama_importir',
        'no_invoice',
        'no_bl',
        'pod',
        'eta',
        'payload_json',
        'created_at',
        'sort_order',
      ],
      db.planShipments.map((p, idx) => [
        p.id,
        Number(p.noUrut) || 0,
        p.namaImportir || '',
        p.noInvoice || '',
        p.noBl || '',
        p.pod || '',
        p.eta || '',
        JSON.stringify(p),
        p.createdAt || nowIso,
        idx,
      ])
    );

    const containerRows: unknown[][] = [];
    const itemRows: unknown[][] = [];
    const shipmentRows = db.shipments.map((s, idx) => {
      (s.containers || []).forEach((c, cIdx) => {
        containerRows.push([
          c.id,
          s.id,
          c.noContainer || '',
          c.ukuran || '',
          c.noSeal || '',
          Number(c.pkgsCount) || 0,
          c.pkgsUnit || '',
          Number(c.kgs) || 0,
          Number(c.cbm) || 0,
          Number(c.qty) || 1,
          cIdx,
        ]);
      });
      (s.items || []).forEach((it, iIdx) => {
        itemRows.push([
          it.id,
          s.id,
          Number(it.urutan) || iIdx + 1,
          it.description || '',
          it.hsCode || '',
          it.pkgs || '',
          Number(it.grossWeight) || 0,
          Number(it.cbm) || 0,
          it.keterangan || '',
          iIdx,
        ]);
      });
      return [
        s.id,
        s.noOrder || '',
        Number(s.tahun) || new Date().getFullYear(),
        s.bulan || '',
        s.cnee || '',
        s.noInv || '',
        s.noBl || '',
        s.eta || '',
        s.status || 'DRAFT',
        s.noAju || '',
        JSON.stringify(s),
        s.createdAt || nowIso,
        s.updatedAt || nowIso,
        idx,
      ];
    });

    await batchReplaceTable(
      conn,
      'cms_shipments',
      [
        'id',
        'no_order',
        'tahun',
        'bulan',
        'cnee',
        'no_inv',
        'no_bl',
        'eta',
        'status',
        'no_aju',
        'payload_json',
        'created_at',
        'updated_at',
        'sort_order',
      ],
      shipmentRows
    );

    await batchReplaceTable(
      conn,
      'cms_shipment_containers',
      [
        'id',
        'shipment_id',
        'no_container',
        'ukuran',
        'no_seal',
        'pkgs_count',
        'pkgs_unit',
        'kgs',
        'cbm',
        'qty',
        'sort_order',
      ],
      containerRows
    );

    await batchReplaceTable(
      conn,
      'cms_shipment_items',
      [
        'id',
        'shipment_id',
        'urutan',
        'description',
        'hs_code',
        'pkgs',
        'gross_weight',
        'cbm',
        'keterangan',
        'sort_order',
      ],
      itemRows
    );

    await batchReplaceTable(
      conn,
      'cms_kepabeanan',
      [
        'id',
        'shipment_id',
        'no_order',
        'cnee',
        'no_aju',
        'respon',
        'nopen_pib',
        'payload_json',
        'updated_at',
        'sort_order',
      ],
      db.kepabeanan.map((k, idx) => [
        k.id,
        k.shipmentId || '',
        k.noOrder || '',
        k.cnee || '',
        k.noAju || '',
        k.respon || '',
        k.nopenPib || '',
        JSON.stringify(k),
        k.updatedAt || nowIso,
        idx,
      ])
    );

    await batchReplaceTable(
      conn,
      'cms_surat_jalan',
      [
        'id',
        'no_surat',
        'tanggal_surat',
        'shipment_id',
        'no_order',
        'importir',
        'no_container',
        'payload_json',
        'created_at',
        'sort_order',
      ],
      db.suratJalanList.map((sj, idx) => [
        sj.id,
        sj.noSurat || '',
        sj.tanggalSurat || '',
        sj.shipmentId || '',
        sj.noOrder || '',
        sj.importir || '',
        sj.noContainer || '',
        JSON.stringify(sj),
        sj.createdAt || nowIso,
        idx,
      ])
    );

    await batchReplaceTable(
      conn,
      'cms_invoices',
      [
        'id',
        'doc_type',
        'no_invoice',
        'tanggal_invoice',
        'jatuh_tempo',
        'shipment_id',
        'no_order',
        'cnee',
        'currency',
        'grand_total',
        'status',
        'payload_json',
        'created_at',
        'sort_order',
      ],
      db.invoices.map((inv, idx) => [
        inv.id,
        inv.docType || 'INVOICE',
        inv.noInvoice || '',
        inv.tanggalInvoice || '',
        inv.jatuhTempo || '',
        inv.shipmentId || '',
        inv.noOrder || '',
        inv.cnee || '',
        inv.currency || 'IDR',
        Number(inv.grandTotal) || 0,
        inv.status || 'DRAFT',
        JSON.stringify(inv),
        inv.createdAt || nowIso,
        idx,
      ])
    );

    await batchReplaceTable(
      conn,
      'cms_alamat_gudang',
      ['id', 'no_urut', 'nama_gudang', 'alamat_lengkap', 'pic', 'no_tlp', 'sort_order'],
      db.alamatGudang.map((ag, idx) => [
        ag.id,
        Number(ag.noUrut) || 0,
        ag.namaGudang || '',
        ag.alamatLengkap || '',
        ag.pic || '',
        ag.noTlp || '',
        idx,
      ])
    );

    const accounts = db.accountingAccounts || [];
    await batchReplaceTable(
      conn,
      'cms_accounting_accounts',
      [
        'id',
        'kode_akun',
        'nama_akun',
        'tipe',
        'nomor_rekening',
        'saldo_awal',
        'aktif',
        'payload_json',
        'updated_at',
        'sort_order',
      ],
      accounts.map((acc, idx) => [
        acc.id,
        acc.kodeAkun || '',
        acc.namaAkun || '',
        acc.tipe || 'BANK',
        acc.nomorRekening || '',
        Number(acc.saldoAwal) || 0,
        acc.aktif ? 1 : 0,
        JSON.stringify(acc),
        acc.updatedAt || nowIso,
        idx,
      ])
    );

    const entries = db.accountingEntries || [];
    await batchReplaceTable(
      conn,
      'cms_accounting_entries',
      [
        'id',
        'no_bukti',
        'tanggal',
        'tipe',
        'kategori',
        'akun_id',
        'nominal',
        'status_pembayaran',
        'no_order',
        'no_invoice',
        'payload_json',
        'updated_at',
        'sort_order',
      ],
      entries.map((en, idx) => [
        en.id,
        en.noBukti || '',
        en.tanggal || '',
        en.tipe || 'PENGELUARAN',
        en.kategori || '',
        en.akunId || '',
        Number(en.nominal) || 0,
        en.statusPembayaran || 'LUNAS',
        en.noOrder || '',
        en.noInvoice || '',
        JSON.stringify(en),
        en.updatedAt || nowIso,
        idx,
      ])
    );

    await batchReplaceTable(
      conn,
      'cms_accounting_config',
      ['id', 'payload_json', 'updated_at', 'sort_order'],
      [
        [
          'accounting-config',
          JSON.stringify(db.accounting ?? createDefaultAccountingConfig()),
          db.accounting?.updatedAt || nowIso,
          0,
        ],
      ]
    );

    await batchReplaceTable(
      conn,
      'cms_activity_logs',
      [
        'id',
        'timestamp',
        'date_str',
        'time_str',
        'username',
        'user_name',
        'role',
        'module',
        'action',
        'details',
        'sort_order',
      ],
      db.activityLogs.map((log, idx) => [
        log.id,
        log.timestamp || nowIso,
        log.dateStr || '',
        log.timeStr || '',
        log.username || '',
        log.userName || '',
        log.role || 'user',
        log.module || '',
        log.action || 'UPDATE',
        log.details || '',
        idx,
      ])
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function loadDatabaseFromMysql(pool: Pool): Promise<StoredDatabase> {
  const [settingsRows] = await pool.query<RowDataPacket[]>(
    'SELECT config_json FROM cms_settings WHERE id = 1 LIMIT 1'
  );

  if (settingsRows.length === 0) {
    const initial: StoredDatabase = {
      ...createInitialSnapshot(),
      users: [],
    };
    await writeDatabaseToMysql(pool, initial);
    return initial;
  }

  const settings = JSON.parse(String(settingsRows[0].config_json));

  const [userRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, name, username, role, active, permissions_json, crud_permissions_json, password_hash, salt, created_at FROM cms_users ORDER BY sort_order ASC'
  );
  const users: StoredUser[] = userRows.map((row) => {
    const role = String(row.role) as UserRole;
    const rawPerms = JSON.parse(String(row.permissions_json || '[]')) as ModulePermission[];
    const rawCrud = row.crud_permissions_json
      ? JSON.parse(String(row.crud_permissions_json))
      : undefined;
    const crudPermissions = sanitizeCrudMap(role, rawCrud, rawPerms);
    return {
      id: String(row.id),
      name: String(row.name),
      username: String(row.username),
      role,
      active: Boolean(row.active),
      permissions: deriveModulePermissions(crudPermissions, role),
      crudPermissions,
      passwordHash: String(row.password_hash),
      salt: String(row.salt),
      createdAt: String(row.created_at),
    };
  });

  const [planRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_plan_shipments ORDER BY sort_order ASC'
  );
  const planShipments = planRows.map((r) => JSON.parse(String(r.payload_json)) as PlanShipment);

  const [shipmentRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_shipments ORDER BY sort_order ASC'
  );
  const shipments = shipmentRows.map((r) => JSON.parse(String(r.payload_json)) as Shipment);

  const [kepRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_kepabeanan ORDER BY sort_order ASC'
  );
  const kepabeanan = kepRows.map((r) => JSON.parse(String(r.payload_json)) as KepabeananPib);

  const [sjRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_surat_jalan ORDER BY sort_order ASC'
  );
  const suratJalanList = sjRows.map((r) => JSON.parse(String(r.payload_json)) as SuratJalan);

  const [invRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_invoices ORDER BY sort_order ASC'
  );
  const invoices = invRows.map((r) => JSON.parse(String(r.payload_json)) as InvoiceRecord);

  const [agRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, no_urut, nama_gudang, alamat_lengkap, pic, no_tlp FROM cms_alamat_gudang ORDER BY sort_order ASC'
  );
  const alamatGudang: AlamatGudang[] = agRows.map((r) => ({
    id: String(r.id),
    noUrut: Number(r.no_urut) || 0,
    namaGudang: String(r.nama_gudang || ''),
    alamatLengkap: String(r.alamat_lengkap || ''),
    pic: String(r.pic || ''),
    noTlp: String(r.no_tlp || ''),
  }));

  const [apRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, no_urut, cnee, npwp, alamat_cnee FROM cms_alamat_penagihan ORDER BY sort_order ASC'
  ).catch(() => [[] as RowDataPacket[]]);
  const legacyAlamatPenagihan: AlamatPenagihan[] = apRows.map((r) => ({
    id: String(r.id),
    noUrut: Number(r.no_urut) || 0,
    cnee: String(r.cnee || ''),
    npwp: String(r.npwp || ''),
    alamatCnee: String(r.alamat_cnee || ''),
  }));

  const [accAccRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_accounting_accounts ORDER BY sort_order ASC'
  );
  const accountingAccounts = accAccRows.map(
    (r) => JSON.parse(String(r.payload_json)) as AccountingAccount
  );

  const [accEntRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_accounting_entries ORDER BY sort_order ASC'
  );
  const accountingEntries = accEntRows.map(
    (r) => JSON.parse(String(r.payload_json)) as AccountingEntry
  );

  const [accCfgRows] = await pool.query<RowDataPacket[]>(
    'SELECT payload_json FROM cms_accounting_config ORDER BY sort_order ASC LIMIT 1'
  );
  const accounting = accCfgRows.length
    ? (JSON.parse(String(accCfgRows[0].payload_json)) as AccountingConfig)
    : undefined;

  const [logRows] = await pool.query<RowDataPacket[]>(
    'SELECT id, timestamp, date_str, time_str, username, user_name, role, module, action, details FROM cms_activity_logs ORDER BY sort_order ASC'
  );
  const activityLogs: ActivityLog[] = logRows.map((r) => ({
    id: String(r.id),
    timestamp: String(r.timestamp || ''),
    dateStr: String(r.date_str || ''),
    timeStr: String(r.time_str || ''),
    username: String(r.username || ''),
    userName: String(r.user_name || ''),
    role: String(r.role || 'user') as UserRole,
    module: String(r.module || ''),
    action: String(r.action || 'UPDATE') as ActivityLog['action'],
    details: String(r.details || ''),
  }));

  return normalizeLoadedDatabase({
    settings,
    planShipments,
    shipments,
    kepabeanan,
    suratJalanList,
    invoices,
    alamatGudang,
    alamatPenagihan: legacyAlamatPenagihan,
    accountingAccounts,
    accountingEntries,
    accounting,
    activityLogs,
    users,
  } as Partial<StoredDatabase> & { alamatPenagihan?: AlamatPenagihan[] });
}

export async function initStorage(): Promise<StoredDatabase> {
  mysqlConfig = getMysqlConfigFromEnv(process.env);
  mysqlStartupError = null;

  if (mysqlConfig) {
    let candidatePool: Pool | null = null;
    try {
      candidatePool = mysql.createPool({
        host: mysqlConfig.host,
        port: mysqlConfig.port,
        user: mysqlConfig.user,
        password: mysqlConfig.password,
        database: mysqlConfig.database,
        waitForConnections: true,
        connectionLimit: 5,
        queueLimit: 0,
        connectTimeout: 5000,
        enableKeepAlive: true,
        charset: 'utf8mb4',
        ...(mysqlConfig.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
      });

      for (const ddl of MYSQL_DDL_STATEMENTS) {
        await candidatePool.query(ddl);
      }

      const loaded = await loadDatabaseFromMysql(candidatePool);
      mysqlPool = candidatePool;
      console.log(
        `[Storage] Terhubung ke MySQL (${maskHost(mysqlConfig.host)}:${mysqlConfig.port}/${mysqlConfig.database})`
      );
      return loaded;
    } catch (err) {
      mysqlStartupError = formatMysqlError(err);
      mysqlPool = null;
      if (candidatePool) {
        await candidatePool.end().catch(() => {});
      }
      console.warn(
        `[Storage] Koneksi MySQL gagal (${mysqlStartupError}). Server beralih sementara ke mode file JSON lokal (${activeDbFile}).`
      );
      return loadJsonDatabase();
    }
  }

  console.log(`[Storage] Menggunakan mode file JSON lokal (${activeDbFile})`);
  return loadJsonDatabase();
}

export async function resolveStorageSessionSecret(): Promise<string> {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;

  if (mysqlPool) {
    try {
      const [rows] = await mysqlPool.query<RowDataPacket[]>(
        'SELECT meta_value FROM cms_app_meta WHERE meta_key = ? LIMIT 1',
        ['session_secret']
      );
      if (rows.length > 0) {
        const existing = String(rows[0].meta_value || '').trim();
        if (existing.length >= 32) return existing;
      }
      const generated = crypto.randomBytes(32).toString('hex');
      await mysqlPool.execute(
        'REPLACE INTO cms_app_meta (meta_key, meta_value, updated_at) VALUES (?, ?, ?)',
        ['session_secret', generated, new Date().toISOString()]
      );
      return generated;
    } catch {
      // fall back to file / ephemeral secret
    }
  }

  const candidateDirs =
    activeDataDir === FALLBACK_DATA_DIR
      ? [FALLBACK_DATA_DIR]
      : [activeDataDir, FALLBACK_DATA_DIR];

  for (const dir of candidateDirs) {
    const secretFile = path.join(dir, '.session-secret');
    try {
      if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, 'utf8').trim();
        if (existing.length >= 32) return existing;
      }
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
      return generated;
    } catch {
      // try next candidate
    }
  }
  return crypto.randomBytes(32).toString('hex');
}

export function persistDatabase(db: StoredDatabase): Promise<void> {
  const snapshotCopy = structuredClone(db);
  const task = writeQueue.then(async () => {
    if (mysqlPool) {
      await writeDatabaseToMysql(mysqlPool, snapshotCopy);
    } else {
      saveJsonDatabase(snapshotCopy);
    }
  });
  writeQueue = task.catch(() => {
    // keep queue alive even if a write fails
  });
  return task;
}

function maskHost(host: string): string {
  if (!host) return '';
  if (host === 'localhost' || host === '127.0.0.1') return host;
  if (host.length <= 6) return '***';
  return `${host.slice(0, 3)}***${host.slice(-3)}`;
}

export async function getDatabaseStatus(db: StoredDatabase): Promise<DatabaseStatusInfo> {
  const tables: Record<string, number> = {
    cms_users: db.users.length,
    cms_plan_shipments: db.planShipments.length,
    cms_shipments: db.shipments.length,
    cms_shipment_containers: db.shipments.reduce((s, sh) => s + (sh.containers?.length || 0), 0),
    cms_shipment_items: db.shipments.reduce((s, sh) => s + (sh.items?.length || 0), 0),
    cms_kepabeanan: db.kepabeanan.length,
    cms_surat_jalan: db.suratJalanList.length,
    cms_invoices: db.invoices.length,
    cms_alamat_gudang: db.alamatGudang.length,
    cms_accounting_accounts: (db.accountingAccounts || []).length,
    cms_accounting_entries: (db.accountingEntries || []).length,
    cms_accounting_config: db.accounting ? 1 : 0,
    cms_activity_logs: db.activityLogs.length,
  };

  if (mysqlConfig && !mysqlPool) {
    return {
      driver: 'mysql',
      connected: false,
      fallbackActive: true,
      hostMasked: maskHost(mysqlConfig.host),
      port: mysqlConfig.port,
      database: mysqlConfig.database,
      ssl: mysqlConfig.ssl,
      dataFilePath: path.basename(activeDbFile),
      tables,
      error: mysqlStartupError || 'Koneksi MySQL gagal; menggunakan fallback JSON lokal.',
    };
  }

  if (mysqlPool && mysqlConfig) {
    try {
      await mysqlPool.query('SELECT 1');
      return {
        driver: 'mysql',
        connected: true,
        hostMasked: maskHost(mysqlConfig.host),
        port: mysqlConfig.port,
        database: mysqlConfig.database,
        ssl: mysqlConfig.ssl,
        tables,
      };
    } catch (err) {
      return {
        driver: 'mysql',
        connected: false,
        hostMasked: maskHost(mysqlConfig.host),
        port: mysqlConfig.port,
        database: mysqlConfig.database,
        ssl: mysqlConfig.ssl,
        tables,
        error: formatMysqlError(err),
      };
    }
  }

  return {
    driver: 'json',
    connected: true,
    dataFilePath: path.basename(activeDbFile),
    tables,
  };
}

export async function testMysqlConnection(): Promise<{
  ok: boolean;
  driver: 'mysql' | 'json';
  message: string;
  latencyMs?: number;
}> {
  if (!mysqlConfig) {
    return {
      ok: true,
      driver: 'json',
      message:
        'Server berjalan dalam mode file JSON lokal (variabel MYSQL_HOST / MYSQL_DATABASE / MYSQL_USER belum diisi di environment).',
    };
  }

  if (!mysqlPool) {
    let testConn: mysql.Connection | null = null;
    const start = Date.now();
    try {
      testConn = await mysql.createConnection({
        host: mysqlConfig.host,
        port: mysqlConfig.port,
        user: mysqlConfig.user,
        password: mysqlConfig.password,
        database: mysqlConfig.database,
        connectTimeout: 4000,
        ...(mysqlConfig.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
      });
      await testConn.query('SELECT 1 AS ping');
      const latencyMs = Date.now() - start;
      return {
        ok: true,
        driver: 'mysql',
        latencyMs,
        message: `Koneksi MySQL ke "${mysqlConfig.database}" berhasil (${latencyMs} ms). Restart server untuk mengaktifkan pool MySQL.`,
      };
    } catch (err) {
      return {
        ok: false,
        driver: 'mysql',
        message: formatMysqlError(err),
      };
    } finally {
      if (testConn) {
        await testConn.end().catch(() => {});
      }
    }
  }

  const start = Date.now();
  try {
    await mysqlPool.query('SELECT 1 AS ping');
    const latencyMs = Date.now() - start;
    return {
      ok: true,
      driver: 'mysql',
      latencyMs,
      message: `Koneksi MySQL ke database "${mysqlConfig.database}" berhasil (${latencyMs} ms).`,
    };
  } catch (err) {
    return {
      ok: false,
      driver: 'mysql',
      message: formatMysqlError(err),
    };
  }
}
