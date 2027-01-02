import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Request, Response, NextFunction } from 'express';
import {
  buildInvoiceNoteOptions,
  buildInvoiceServiceOptions,
  buildInvoiceTaxOptions,
  buildSeededFieldOptions,
  ensureMysqlConnection,
  getDatabaseStatus,
  initStorage,
  persistDatabase,
  resolveStorageDocSigningSecret,
  resolveStorageSessionSecret,
  testMysqlConnection,
  type StoredDatabase,
  type StoredUser,
} from './server/storage.ts';
import type {
  AccountingConfig,
  ActivityLog,
  AlamatGudang,
  CmsDatabaseSnapshot,
  CmsSettings,
  CrudAction,
  CrudPermission,
  HeaderQuickLink,
  HeaderQuickLinkCategory,
  InvoiceNoteOptions,
  InvoiceRecord,
  InvoiceServiceOptions,
  InvoiceTaxOptions,
  KepabeananPib,
  ModuleCrudMap,
  ModulePermission,
  NotifConfig,
  NotifEventConfig,
  PlanShipment,
  Shipment,
  ShipmentFieldOptions,
  ShipmentTrackingLink,
  SuratJalan,
  UserAccount,
  UserRole,
} from './src/types.ts';
import { buildMysqlDumpSql, type StoredUserForDump } from './src/utils/mysqlSchema.ts';
import { resolveInvoiceRecordKind } from './src/utils/formatters.ts';
import { resolveDocQrToken, verifyDocQrToken } from './src/utils/docQrToken.ts';
import {
  DOC_QR_IMAGE_PATH,
  DOC_QR_LINK_PATH,
  DOC_VERIFY_PATH,
  buildInvoiceQrPayload,
  buildSuratJalanQrPayload,
  docQrKindFromCode,
} from './src/utils/docQr.ts';
import { ACCOUNTING_MODULE_KEYS } from './src/utils/accounting.ts';
import { buildAccountingConfig } from './server/storage.ts';
import {
  deriveModulePermissions,
  getModuleCrud,
  sanitizeCrudMap,
} from './src/utils/permissions.ts';
import { createInitialSnapshot } from './src/utils/seedData.ts';
import {
  buildNotifConfig,
  escapeTelegramMarkdown,
  evaluateNotifEvents,
  type PendingNotif,
} from './src/utils/notifEngine.ts';
import {
  getTelegramConfigFromEnv,
  maskChatId,
  sendTelegramMessage,
} from './server/telegram.ts';
import {
  deleteDatabaseBackup,
  getDatabaseBackupStatus,
  resolveBackupFilePath,
  runDatabaseBackup,
  startDatabaseBackupScheduler,
} from './server/backup.ts';

dotenv.config();

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const ALL_PERMISSIONS: ModulePermission[] = [
  'dashboard',
  'plan_shipment',
  'data_shipment',
  'kepabeanan',
  'penjualan',
  'rekap_penjualan',
  'pembelian',
  'rekap_pembelian',
  'generator_surat_jalan',
  'list_surat_jalan',
  'alamat_gudang',
  'excel_import_export',
  'dashboard_pembukuan',
  'pembukuan',
  ...ACCOUNTING_MODULE_KEYS,
  'manajemen_user',
  'pengaturan_cms',
];

const ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard',
  'plan_shipment',
  'data_shipment',
  'kepabeanan',
  'penjualan',
  'rekap_penjualan',
  'pembelian',
  'rekap_pembelian',
  'generator_surat_jalan',
  'list_surat_jalan',
  'alamat_gudang',
  'excel_import_export',
];

const USER_DEFAULT_PERMISSIONS: ModulePermission[] = [
  'dashboard',
  'data_shipment',
  'generator_surat_jalan',
  'list_surat_jalan',
];

const revokedTokenIds = new Set<string>();

let SESSION_SECRET = crypto.randomBytes(32).toString('hex');

/** Kunci HMAC token QR verifikasi dokumen; hanya hidup di memori server. */
let docSigningSecret = crypto.randomBytes(32).toString('hex');

/**
 * Menyiapkan (atau memakai ulang) kunci HMAC QR dokumen. Kunci disimpan di
 * `cms_app_meta` (atau berkas `<dataDir>/.doc_signing_secret`) supaya QR yang
 * sudah tercetak tetap valid setelah server restart.
 */
async function ensureDocSigningSecret(): Promise<void> {
  docSigningSecret = await resolveStorageDocSigningSecret();
}

/**
 * Kunci HMAC QR dokumen hanya boleh dipakai server, jadi setiap respons API
 * yang memuat `settings` dibersihkan di satu tempat ini.
 */
function sanitizeSettingsForClient(settings: CmsSettings): CmsSettings {
  const { docSigningSecret: _secret, ...rest } = settings;
  return rest as CmsSettings;
}

/**
 * Token QR untuk seluruh dokumen, dipetakan per id. Token yang sudah pernah
 * dibuat dipakai ulang supaya QR pada dokumen yang sudah dicetak tetap sama.
 */
function buildDocQrTokenMap(): Record<string, string> {
  const tokens: Record<string, string> = {};
  const companyName = db.settings.companyName || '';
  const now = new Date().toISOString();
  for (const sj of db.suratJalanList) {
    tokens[sj.id] = resolveDocQrToken(
      sj,
      buildSuratJalanQrPayload(sj, companyName),
      docSigningSecret,
      now
    ).qrToken;
  }
  for (const inv of db.invoices) {
    tokens[inv.id] = resolveDocQrToken(
      inv,
      buildInvoiceQrPayload(inv, companyName),
      docSigningSecret,
      now
    ).qrToken;
  }
  return tokens;
}

function issueSessionToken(userId: string): string {
  const payload = {
    uid: userId,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(
  token: string
): { uid: string; exp: number; jti: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
      jti?: string;
    };
    if (!parsed.uid || typeof parsed.exp !== 'number' || !parsed.jti) return null;
    if (parsed.exp < Date.now()) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return { uid: parsed.uid, exp: parsed.exp, jti: parsed.jti };
  } catch {
    return null;
  }
}

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!password || !hash || !salt) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(hash, 'hex');
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function sanitizeUser(u: StoredUser): UserAccount {
  const crudPermissions = sanitizeCrudMap(u.role, u.crudPermissions, u.permissions);
  const permissions = deriveModulePermissions(crudPermissions, u.role);
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    active: u.active,
    permissions,
    crudPermissions,
    createdAt: u.createdAt,
  };
}

let db: StoredDatabase = {
  ...createInitialSnapshot(),
  users: [],
};

// If SUPER_ADMIN_PASSWORD env var is set, ensure superadmin exists/syncs with env password
async function syncEnvSuperAdmin(): Promise<void> {
  const envPass = (process.env.SUPER_ADMIN_PASSWORD || '').trim();
  if (!envPass) return;
  const { hash, salt } = hashPassword(envPass);
  const existing = db.users.find((u) => u.role === 'super_admin');
  if (existing) {
    existing.passwordHash = hash;
    existing.salt = salt;
    existing.active = true;
    existing.permissions = ALL_PERMISSIONS;
  } else {
    db.users.unshift({
      id: 'usr-superadmin',
      name: 'Super Administrator',
      username: 'superadmin',
      role: 'super_admin',
      active: true,
      permissions: ALL_PERMISSIONS,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      salt,
    });
  }
  await saveDatabase();
}

function buildSyncSnapshotPayload() {
  return {
    settings: db.settings,
    planShipments: db.planShipments,
    shipments: db.shipments,
    kepabeanan: db.kepabeanan,
    suratJalanList: db.suratJalanList,
    invoices: db.invoices,
    alamatGudang: db.alamatGudang,
    activityLogs: db.activityLogs,
  };
}

// ===========================================================================
// NOTIFIKASI TELEGRAM (ALERT ETA & peristiwa operasional)
// ===========================================================================

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Tanggal berjalan menurut zona WIB dalam format YYYY-MM-DD. */
function getWibDateStr(now: Date = new Date()): string {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function getWibHour(now: Date = new Date()): number {
  return new Date(now.getTime() + WIB_OFFSET_MS).getUTCHours();
}

function buildNotifStatus() {
  const telegram = getTelegramConfigFromEnv();
  const config = db.settings.notifConfig;
  const today = getWibDateStr();
  return {
    telegramConfigured: Boolean(telegram),
    chatIdMasked: telegram ? maskChatId(telegram.chatId) : undefined,
    sendHour: config?.sendHour ?? 8,
    lastRunAt: config?.lastRunAt,
    lastRunSummary: config?.lastRunSummary,
    lastError: config?.lastError,
    sentTodayCount: (config?.sentLog || []).filter((key) => key.startsWith(`${today}|`)).length,
  };
}

/**
 * Kumpulkan notifikasi yang belum pernah dikirim, kirim ke Telegram, lalu
 * simpan kunci dedupe agar tidak terkirim ulang pada hari yang sama.
 */
async function dispatchNotif(
  actor: { username: string; name: string; role: UserRole },
  options: { onlyShipmentIds?: string[]; force?: boolean } = {}
): Promise<{ sent: number; pending: PendingNotif[]; error?: string }> {
  const config = db.settings.notifConfig;
  if (!config?.enabled && !options.force) return { sent: 0, pending: [] };

  const telegram = getTelegramConfigFromEnv();
  if (!telegram) {
    config.lastError =
      'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID belum diisi pada Environment Variables cPanel.';
    await saveDatabase();
    return { sent: 0, pending: [], error: config.lastError };
  }

  const dateStr = getWibDateStr();
  const pending = evaluateNotifEvents(
    { ...config, enabled: true },
    { shipments: db.shipments, kepabeanan: db.kepabeanan },
    { dateStr, onlyShipmentIds: options.onlyShipmentIds }
  );  if (pending.length === 0) return { sent: 0, pending: [] };

  let sent = 0;
  const failures: string[] = [];
  for (const item of pending) {
    const header = `🔔 *${escapeTelegramMarkdown(item.eventLabel)}*`;
    const result = await sendTelegramMessage(telegram, `${header}\n\n${item.message}`);
    if (result.ok) {
      sent += 1;
      config.sentLog.push(item.dedupeKey);
    } else {
      failures.push(`${item.noOrder}: ${result.error}`);
    }
  }

  if (config.sentLog.length > 2000) {
    config.sentLog = config.sentLog.slice(-2000);
  }
  config.lastRunAt = new Date().toISOString();
  config.lastRunSummary = `Terkirim ${sent} dari ${pending.length} notifikasi.`;
  config.lastError = failures.length ? failures.slice(0, 3).join(' | ') : undefined;
  appendLog(
    actor,
    'Notifikasi Telegram',
    'SYNC',
    `${config.lastRunSummary}${failures.length ? ` Gagal: ${failures.length}` : ''}`
  );
  await saveDatabase();
  return { sent, pending, error: config.lastError };
}

let lastNotifRunKey = '';
let notifSchedulerStarted = false;

/** Penjadwal harian: berjalan pada jam kirim WIB dan tidak pernah mengirim ulang. */
function startNotifScheduler(): void {
  if (notifSchedulerStarted) return;
  notifSchedulerStarted = true;
  setInterval(() => {
    const config = db.settings.notifConfig;
    if (!config?.enabled || !storageReady) return;
    if (getWibHour() !== config.sendHour) return;
    const runKey = `${getWibDateStr()}#${config.sendHour}`;
    if (lastNotifRunKey === runKey) return;
    lastNotifRunKey = runKey;
    void dispatchNotif(
      { username: 'system', name: 'Penjadwal Notifikasi', role: 'super_admin' },
      {}
    ).catch((err) => {
      console.error('[Notif] Penjadwal gagal mengirim notifikasi:', err);
    });
  }, 60_000);
}

/**
 * Kirim notifikasi real-time ketika perubahan data operasional disimpan.
 * Dipanggil dari endpoint update shipment/kepabeanan dengan daftar id yang berubah.
 */
function dispatchNotifOnSave(actor: StoredUser, shipmentIds: string[]): void {
  const config = db.settings.notifConfig;
  if (!config?.enabled || !config.realtimeOnSave || shipmentIds.length === 0) return;
  void dispatchNotif(actor, { onlyShipmentIds: shipmentIds }).catch((err) => {
    console.error('[Notif] Gagal mengirim notifikasi real-time:', err);
  });
}

async function saveDatabase(): Promise<void> {
  await persistDatabase(db);
}

function appendLog(
  user: { username: string; name: string; role: UserRole },
  module: string,
  action: ActivityLog['action'],
  details: string
): void {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 8);
  const entry: ActivityLog = {
    id: `log-${crypto.randomUUID()}`,
    timestamp: now.toISOString(),
    dateStr,
    timeStr,
    username: user.username,
    userName: user.name,
    role: user.role,
    module,
    action,
    details,
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 250) {
    db.activityLogs = db.activityLogs.slice(0, 250);
  }
}

function hasModuleAccess(
  user: StoredUser,
  modulePerm: ModulePermission,
  requiredAction: CrudAction = 'read'
): boolean {
  return getModuleCrud(user, modulePerm)[requiredAction];
}

function checkCollectionCrudDiff<T extends { id: string }>(
  user: StoredUser,
  modules: ModulePermission[],
  currentItems: T[],
  nextItems: T[]
): string | null {
  let canCreate = false;
  let canUpdate = false;
  let canDelete = false;
  for (const mod of modules) {
    const c = getModuleCrud(user, mod);
    if (c.create) canCreate = true;
    if (c.update) canUpdate = true;
    if (c.delete) canDelete = true;
  }

  const currentMap = new Map(currentItems.map((item) => [item.id, item]));
  const nextMap = new Map(nextItems.map((item) => [item.id, item]));

  for (const nextItem of nextItems) {
    const prev = currentMap.get(nextItem.id);
    if (!prev) {
      if (!canCreate) return 'Anda tidak memiliki izin Create (Tambah) pada modul ini.';
    } else if (JSON.stringify(prev) !== JSON.stringify(nextItem)) {
      if (!canUpdate) return 'Anda tidak memiliki izin Update (Ubah) pada modul ini.';
    }
  }

  for (const curItem of currentItems) {
    if (!nextMap.has(curItem.id)) {
      if (!canDelete) return 'Anda tidak memiliki izin Delete (Hapus) pada modul ini.';
    }
  }

  return null;
}

function checkObjectCrudDiff(
  user: StoredUser,
  module: ModulePermission,
  currentValue: unknown,
  nextValue: unknown
): string | null {
  if (JSON.stringify(currentValue) === JSON.stringify(nextValue)) return null;
  const crud = getModuleCrud(user, module);
  if (!crud.update) return 'Anda tidak memiliki izin Update (Ubah) pada modul ini.';
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
    return;
  }
  const user = db.users.find((u) => u.id === session.uid && u.active);
  if (!user) {
    res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

let storageReady = false;
let mysqlWatcherStarted = false;

const app = express();

app.disable('x-powered-by');

// cPanel/Passenger menaruh aplikasi di belakang reverse proxy, sehingga IP asli
// dikirim lewat header X-Forwarded-For (dipakai rate limiter).
app.set('trust proxy', 1);

// CSP dimatikan karena aplikasi memuat font dari Google Fonts; header keamanan
// lainnya tetap aktif.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

// Batasi percobaan login untuk mencegah brute-force.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.' },
});

app.use(express.json({ limit: '5mb' }));

// Selama storage belum siap, balas 503 (bukan crash) supaya Passenger bisa retry.
app.use('/api', (_req, res, next) => {
  if (!storageReady) {
    res.setHeader('Retry-After', '2');
    res.status(503).json({
      error: 'Server sedang menyiapkan koneksi database. Coba kembali sebentar lagi.',
    });
    return;
  }
  next();
});

/**
 * Kunci HMAC QR dokumen hanya boleh dipakai server. Setiap respons API yang
 * memuat `settings` dibersihkan otomatis di satu tempat ini.
 */
app.use((_req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (body && typeof body === 'object') {
      const payload = body as Record<string, unknown>;
      const settings = payload.settings;
      if (settings && typeof settings === 'object' && 'docSigningSecret' in settings) {
        payload.settings = sanitizeSettingsForClient(settings as CmsSettings);
      }
    }
    return originalJson(body);
  }) as typeof res.json;
  next();
});

// 1. Auth Status (public)
app.get('/api/auth/status', (_req, res) => {
  const hasSuperAdmin = db.users.some((u) => u.role === 'super_admin');
  res.json({
    needsBootstrap: !hasSuperAdmin,
    envControlled: Boolean((process.env.SUPER_ADMIN_PASSWORD || '').trim()),
  });
});

// 1b. Verifikasi QR dokumen (PUBLIC — hanya memeriksa token, tanpa data sensitif)
app.get('/api/verify/:token', (req, res) => {
  const result = verifyDocQrToken(req.params.token, docSigningSecret);
  if (!result.ok) {
    res.status(404).json({ valid: false, reason: result.reason });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ valid: true, payload: result.payload });
});

/**
 * Judul & logo aplikasi untuk halaman verifikasi QR (PUBLIC).
 *
 * Halaman verifikasi dirender sebelum gerbang login, sehingga tidak pernah
 * menerima `/api/snapshot`. Tanpa endpoint ini judul yang tampil di ponsel
 * selalu judul bawaan aplikasi, bukan judul yang dikonfigurasi di cPanel.
 */
app.get('/api/public-settings', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    appTitle: db.settings.appTitle || '',
    appLogoUrl: db.settings.appLogoUrl || '',
    companyName: db.settings.companyName || '',
  });
});

/**
 * Mencari dokumen dari kode jenis + id pada tautan QR pendek.
 * Payload bertanda tangan disusun ulang di server, jadi tautan QR pendek tidak
 * perlu memuat tanda tangan HMAC apa pun.
 */
function resolvePublicDocQr(kindCode: string, id: string) {
  const kind = docQrKindFromCode(kindCode);
  if (!kind) return null;
  const companyName = db.settings.companyName || '';

  if (kind === 'SURAT_JALAN') {
    const record = db.suratJalanList.find((sj) => sj.id === id);
    if (!record) return null;
    return {
      payload: buildSuratJalanQrPayload(record, companyName),
      signatureUrl: record.pengirimSignatureStampUrl || '',
      stampUrl: '',
    };
  }

  const record = db.invoices.find((inv) => inv.id === id);
  if (!record) return null;
  return {
    payload: buildInvoiceQrPayload(record, companyName),
    signatureUrl: record.signatureUrl || db.settings.defaultSignatureUrl || '',
    stampUrl: record.stampUrl || db.settings.companyStampUrl || '',
  };
}

// 1c. Metadata dokumen dari tautan QR pendek (PUBLIC)
app.get('/api/qr/:kind/:id', (req, res) => {
  const resolved = resolvePublicDocQr(req.params.kind, req.params.id);
  if (!resolved) {
    res.status(404).json({ valid: false, reason: 'NOT_FOUND' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    valid: true,
    payload: resolved.payload,
    hasSignature: Boolean(resolved.signatureUrl),
    hasStamp: Boolean(resolved.stampUrl),
  });
});

/**
 * Gambar tanda tangan / stempel dokumen (PUBLIC).
 *
 * Hanya melayani berkas milik dokumen yang id-nya benar-benar ada, dan hanya
 * bila nilai tersimpan berupa data URL gambar — bukan URL sembarang.
 */
app.get(`${DOC_QR_IMAGE_PATH}:kind/:id/:slot`, (req, res) => {
  const slot = req.params.slot;
  if (slot !== 'sig' && slot !== 'stamp') {
    res.status(400).json({ error: 'Jenis gambar tidak dikenal.' });
    return;
  }
  const resolved = resolvePublicDocQr(req.params.kind, req.params.id);
  if (!resolved) {
    res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
    return;
  }
  const dataUrl = slot === 'sig' ? resolved.signatureUrl : resolved.stampUrl;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl || '');
  if (!match) {
    res.status(404).json({ error: 'Gambar tidak tersedia.' });
    return;
  }
  res.setHeader('Content-Type', match[1]);
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(match[2], 'base64'));
});

// 2. First-run Bootstrap Super Admin (atomic one-time setup)
app.post('/api/auth/bootstrap', async (req, res, next) => {
  try {
    if (db.users.some((u) => u.role === 'super_admin')) {
      res.status(403).json({ error: 'Super Admin sudah dikonfigurasi. Gunakan halaman login.' });
      return;
    }

    const body = req.body as {
      name?: string;
      username?: string;
      password?: string;
      seedTeamAccounts?: boolean;
      teamDefaultPassword?: string;
    };

    const name = String(body.name || 'Super Administrator').trim();
    const username = String(body.username || 'superadmin').trim().toLowerCase();
    const password = String(body.password || '');

    if (username.length < 3 || password.length < 6) {
      res.status(400).json({ error: 'Username minimal 3 karakter dan password minimal 6 karakter.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const superAdminCrud = sanitizeCrudMap('super_admin');
    const superAdmin: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      name,
      username,
      role: 'super_admin',
      active: true,
      permissions: ALL_PERMISSIONS,
      crudPermissions: superAdminCrud,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      salt,
    };

    db.users.push(superAdmin);

    // Optionally create Admin + 4 User slots using the user-supplied team password
    if (body.seedTeamAccounts && body.teamDefaultPassword && body.teamDefaultPassword.length >= 6) {
      const teamPass = String(body.teamDefaultPassword);
      const adminCred = hashPassword(teamPass);
      const adminCrud = sanitizeCrudMap('admin');
      db.users.push({
        id: `usr-${crypto.randomUUID()}`,
        name: 'Admin Operasional',
        username: 'admin',
        role: 'admin',
        active: true,
        permissions: ADMIN_PERMISSIONS,
        crudPermissions: adminCrud,
        createdAt: new Date().toISOString(),
        passwordHash: adminCred.hash,
        salt: adminCred.salt,
      });

      for (let i = 1; i <= 4; i++) {
        const userCred = hashPassword(teamPass);
        const userCrud = sanitizeCrudMap('user', undefined, USER_DEFAULT_PERMISSIONS);
        db.users.push({
          id: `usr-${crypto.randomUUID()}`,
          name: `Staff Operasional ${i}`,
          username: `user${i}`,
          role: 'user',
          active: true,
          permissions: [...USER_DEFAULT_PERMISSIONS],
          crudPermissions: userCrud,
          createdAt: new Date().toISOString(),
          passwordHash: userCred.hash,
          salt: userCred.salt,
        });
      }
    }

    appendLog(superAdmin, 'Autentikasi', 'CREATE', 'Aktivasi awal akun Super Admin sistem');
    await saveDatabase();

    const token = issueSessionToken(superAdmin.id);

    res.json({
      token,
      user: sanitizeUser(superAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// 3. Login
app.post('/api/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const body = req.body as { username?: string; password?: string };
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: 'Username atau password tidak sesuai.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Super Admin.' });
      return;
    }

    const token = issueSessionToken(user.id);

    appendLog(user, 'Autentikasi', 'LOGIN', `Login berhasil sebagai ${user.role}`);
    await saveDatabase();

    res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

// 4. Logout
app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) {
    const verified = verifySessionToken(req.authToken);
    if (verified) {
      revokedTokenIds.add(verified.jti);
    }
  }
  res.json({ ok: true });
});

// 5. Get Current Snapshot
app.get('/api/snapshot', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const canReadAccounting =
    hasModuleAccess(user, 'dashboard_pembukuan', 'read') ||
    hasModuleAccess(user, 'pembukuan', 'read') ||
    ACCOUNTING_MODULE_KEYS.some((key) => hasModuleAccess(user, key, 'read'));
  const snapshot: CmsDatabaseSnapshot = {
    settings: db.settings,
    planShipments: db.planShipments,
    shipments: db.shipments,
    kepabeanan: db.kepabeanan,
    suratJalanList: db.suratJalanList,
    invoices: db.invoices,
    alamatGudang: db.alamatGudang,
    accounting: canReadAccounting ? db.accounting : undefined,
    activityLogs: db.activityLogs,
    notifStatus: user.role === 'super_admin' ? buildNotifStatus() : undefined,
    docQrTokens: buildDocQrTokenMap(),
  };
  res.json({
    user: sanitizeUser(user),
    snapshot,
  });
});

// 6. User Management (STRICTLY SUPER ADMIN)
app.get('/api/users', requireAuth, (req: AuthedRequest, res) => {
  if (req.authUser!.role !== 'super_admin') {
    res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola data pengguna.' });
    return;
  }
  res.json({ users: db.users.map(sanitizeUser) });
});

app.post('/api/users', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin') {
    res.status(403).json({ error: 'Hanya Super Admin yang dapat menambah pengguna.' });
    return;
  }
  const body = req.body as {
    name?: string;
    username?: string;
    password?: string;
    role?: UserRole;
    active?: boolean;
    permissions?: ModulePermission[];
    crudPermissions?: ModuleCrudMap;
  };

  const name = String(body.name || '').trim();
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '').trim();
  const role: UserRole =
    body.role === 'super_admin' || body.role === 'admin' || body.role === 'user'
      ? body.role
      : 'user';

  if (!name || username.length < 3 || password.length < 6) {
    res.status(400).json({ error: 'Nama, username (min 3 karakter), dan password (min 6 karakter) wajib diisi.' });
    return;
  }
  if (/\s/.test(username)) {
    res.status(400).json({ error: 'User Login (username) tidak boleh mengandung spasi.' });
    return;
  }
  if (db.users.some((u) => u.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'Username sudah terdaftar.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const crudPermissions = sanitizeCrudMap(
    role,
    body.crudPermissions,
    body.permissions || (role === 'user' ? USER_DEFAULT_PERMISSIONS : undefined)
  );
  const permissions = deriveModulePermissions(crudPermissions, role);

  const newUser: StoredUser = {
    id: `usr-${crypto.randomUUID()}`,
    name,
    username,
    role,
    active: body.active !== false,
    permissions,
    crudPermissions,
    createdAt: new Date().toISOString(),
    passwordHash: hash,
    salt,
  };

  db.users.push(newUser);
  const prevLogs = [...db.activityLogs];
  appendLog(actor, 'Manajemen User', 'CREATE', `Menambah user ${newUser.name} (${newUser.username}) sebagai ${newUser.role}`);
  try {
    await saveDatabase();
  } catch (err) {
    db.users = db.users.filter((u) => u.id !== newUser.id);
    db.activityLogs = prevLogs;
    res.status(500).json({ error: `Gagal menyimpan user ke database server: ${(err as Error).message}` });
    return;
  }
  res.json({ user: sanitizeUser(newUser), users: db.users.map(sanitizeUser) });
});

app.put('/api/users/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah data pengguna.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const body = req.body as {
      name?: string;
      username?: string;
      password?: string;
      role?: UserRole;
      active?: boolean;
      permissions?: ModulePermission[];
      crudPermissions?: ModuleCrudMap;
    };

    if (body.name) target.name = String(body.name).trim();
    if (body.username) {
      const clean = String(body.username).trim().toLowerCase();
      if (clean !== target.username && db.users.some((u) => u.username.toLowerCase() === clean)) {
        res.status(409).json({ error: 'Username sudah dipakai pengguna lain.' });
        return;
      }
      target.username = clean;
    }
    if (body.password && body.password.trim().length > 0) {
      if (body.password.trim().length < 6) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const { hash, salt } = hashPassword(body.password.trim());
      target.passwordHash = hash;
      target.salt = salt;
    }
    if (body.role && ['super_admin', 'admin', 'user'].includes(body.role)) {
      target.role = body.role;
    }
    if (typeof body.active === 'boolean') {
      if (target.id === actor.id && !body.active) {
        res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Super Admin yang sedang login.' });
        return;
      }
      target.active = body.active;
    }

    target.crudPermissions = sanitizeCrudMap(
      target.role,
      body.crudPermissions ?? target.crudPermissions,
      body.permissions ?? target.permissions
    );
    target.permissions = deriveModulePermissions(target.crudPermissions, target.role);

    appendLog(actor, 'Manajemen User', 'UPDATE', `Memperbarui akses CRUD/profil user ${target.name} (${target.username})`);
    await saveDatabase();
    res.json({ user: sanitizeUser(target), users: db.users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/users/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus pengguna.' });
      return;
    }
    if (req.params.id === actor.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== req.params.id);
    appendLog(actor, 'Manajemen User', 'DELETE', `Menghapus user ${target.name} (${target.username})`);
    await saveDatabase();
    res.json({ users: db.users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});

// 7. CMS Settings (STRICTLY SUPER ADMIN)
app.put('/api/settings', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Pengaturan dasar CMS hanya dapat diubah oleh Super Admin.' });
      return;
    }
    const nextSettings = req.body as Partial<CmsSettings>;
    db.settings = {
      ...db.settings,
      ...nextSettings,
      customShipmentColumns: Array.isArray(nextSettings.customShipmentColumns)
        ? nextSettings.customShipmentColumns
        : db.settings.customShipmentColumns,
      shipmentFieldOptions: nextSettings.shipmentFieldOptions
        ? buildSeededFieldOptions(db.shipments, nextSettings.shipmentFieldOptions)
        : db.settings.shipmentFieldOptions,
      invoiceTaxOptions: nextSettings.invoiceTaxOptions
        ? buildInvoiceTaxOptions(nextSettings.invoiceTaxOptions)
        : db.settings.invoiceTaxOptions,
      invoiceNoteOptions: nextSettings.invoiceNoteOptions
        ? buildInvoiceNoteOptions(nextSettings.invoiceNoteOptions)
        : db.settings.invoiceNoteOptions,
      invoiceServiceOptions: nextSettings.invoiceServiceOptions
        ? buildInvoiceServiceOptions(nextSettings.invoiceServiceOptions)
        : db.settings.invoiceServiceOptions,
      notifConfig: nextSettings.notifConfig
        ? buildNotifConfig(nextSettings.notifConfig)
        : db.settings.notifConfig,
    };
    appendLog(actor, 'Pengaturan CMS', 'SETTINGS', 'Memperbarui konfigurasi judul/logo/kop surat CMS');
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 7b. Shipment Tracking Links (STRICTLY SUPER ADMIN)
app.put('/api/settings/shipment-tracking-links', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola tautan tracking shipment.' });
      return;
    }
    const { links } = req.body as { links?: unknown };
    if (!Array.isArray(links) || links.length > 100) {
      res.status(400).json({ error: 'Daftar tautan tracking shipment tidak valid.' });
      return;
    }
    const ids = new Set<string>();
    const names = new Set<string>();
    const normalizedLinks: ShipmentTrackingLink[] = [];
    for (const rawLink of links as Partial<ShipmentTrackingLink>[]) {
      if (!rawLink || typeof rawLink !== 'object') {
        res.status(400).json({ error: 'Data tautan tracking shipment tidak valid.' });
        return;
      }
      const id = typeof rawLink.id === 'string' ? rawLink.id.trim() : '';
      const name = typeof rawLink.name === 'string' ? rawLink.name.trim() : '';
      const url = typeof rawLink.url === 'string' ? rawLink.url.trim() : '';
      if (!id || id.length > 100 || !name || name.length > 80 || !url || url.length > 2048) {
        res.status(400).json({ error: 'Nama, ID, atau URL tautan tracking tidak valid.' });
        return;
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        res.status(400).json({ error: `URL tracking untuk ${name} tidak valid.` });
        return;
      }
      if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
        res.status(400).json({ error: `URL tracking untuk ${name} harus menggunakan HTTPS yang valid.` });
        return;
      }
      const normalizedName = name.toLocaleLowerCase();
      if (ids.has(id) || names.has(normalizedName)) {
        res.status(400).json({ error: 'ID dan nama tautan tracking harus unik.' });
        return;
      }
      ids.add(id);
      names.add(normalizedName);
      normalizedLinks.push({ id, name, url: parsedUrl.toString() });
    }
    db.settings.shipmentTrackingLinks = normalizedLinks;
    appendLog(actor, 'Pengaturan CMS', 'SETTINGS', 'Memperbarui daftar tautan tracking shipment');
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 7c. Header Quick Links: Storage & Depo (STRICTLY SUPER ADMIN)
app.put('/api/settings/header-quick-links', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengelola tautan Storage dan Depo.' });
      return;
    }
    const { links } = req.body as { links?: unknown };
    if (!Array.isArray(links) || links.length > 100) {
      res.status(400).json({ error: 'Daftar tautan Storage dan Depo tidak valid.' });
      return;
    }
    const allowedCategories = new Set<HeaderQuickLinkCategory>([
      'storage',
      'depo-jakarta',
      'depo-semarang',
      'depo-surabaya',
    ]);
    const ids = new Set<string>();
    const names = new Set<string>();
    const normalizedLinks: HeaderQuickLink[] = [];
    for (const rawLink of links as Partial<HeaderQuickLink>[]) {
      if (!rawLink || typeof rawLink !== 'object') {
        res.status(400).json({ error: 'Data tautan Storage dan Depo tidak valid.' });
        return;
      }
      const id = typeof rawLink.id === 'string' ? rawLink.id.trim() : '';
      const name = typeof rawLink.name === 'string' ? rawLink.name.trim() : '';
      const url = typeof rawLink.url === 'string' ? rawLink.url.trim() : '';
      const category = rawLink.category;
      if (
        !id ||
        id.length > 100 ||
        !name ||
        name.length > 80 ||
        !url ||
        url.length > 2048 ||
        !category ||
        !allowedCategories.has(category)
      ) {
        res.status(400).json({ error: 'Nama, kategori, ID, atau URL tautan tidak valid.' });
        return;
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        res.status(400).json({ error: `URL tautan untuk ${name} tidak valid.` });
        return;
      }
      if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
        res.status(400).json({ error: `URL tautan untuk ${name} harus menggunakan HTTPS yang valid.` });
        return;
      }
      const normalizedName = `${category}:${name.toLocaleLowerCase()}`;
      if (ids.has(id) || names.has(normalizedName)) {
        res.status(400).json({ error: 'ID harus unik dan nama tautan harus unik dalam kategorinya.' });
        return;
      }
      ids.add(id);
      names.add(normalizedName);
      normalizedLinks.push({ id, name, url: parsedUrl.toString(), category });
    }
    db.settings.headerQuickLinks = normalizedLinks;
    appendLog(actor, 'Pengaturan CMS', 'SETTINGS', 'Memperbarui tautan Storage dan Depo');
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 7c. Notifikasi Telegram — status, konfigurasi (CRUD peristiwa), uji, dan jalankan manual
app.get('/api/settings/notif', requireAuth, (req: AuthedRequest, res) => {
  if (req.authUser!.role !== 'super_admin') {
    res.status(403).json({ error: 'Hanya Super Admin yang dapat melihat pengaturan notifikasi.' });
    return;
  }
  res.json({ notifConfig: db.settings.notifConfig, notifStatus: buildNotifStatus() });
});

const NOTIF_TRIGGER_KINDS = new Set([
  'ETA_LESS_THAN',
  'ETA_OVERDUE',
  'STATUS_IS',
  'RESPON_IS',
  'DAYS_SINCE_STATUS_OVER',
]);

const SHIPMENT_STATUSES = new Set([
  'DRAFT',
  'SPJM',
  'SPJK',
  'SPPB',
  'DELIVERY',
  'INVOICE',
  'SELESAI',
]);

app.put('/api/settings/notif', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah pengaturan notifikasi.' });
      return;
    }
    const body = req.body as Partial<NotifConfig> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Data konfigurasi notifikasi tidak valid.' });
      return;
    }

    const current = buildNotifConfig(db.settings.notifConfig);
    const nextEvents = Array.isArray(body.events) ? body.events : current.events;

    if (nextEvents.length > 50) {
      res.status(400).json({ error: 'Jumlah peristiwa notifikasi maksimal 50.' });
      return;
    }

    const seenIds = new Set<string>();
    for (const rawEvent of nextEvents as Partial<NotifEventConfig>[]) {
      if (!rawEvent || typeof rawEvent !== 'object') {
        res.status(400).json({ error: 'Data peristiwa notifikasi tidak valid.' });
        return;
      }
      const id = typeof rawEvent.id === 'string' ? rawEvent.id.trim() : '';
      const label = typeof rawEvent.label === 'string' ? rawEvent.label.trim() : '';
      const trigger = rawEvent.trigger as string;
      const template = typeof rawEvent.template === 'string' ? rawEvent.template : '';
      if (!id || id.length > 80 || seenIds.has(id)) {
        res.status(400).json({ error: 'ID peristiwa notifikasi harus unik dan tidak boleh kosong.' });
        return;
      }
      if (!label || label.length > 120) {
        res.status(400).json({ error: 'Nama peristiwa notifikasi wajib diisi (maksimal 120 karakter).' });
        return;
      }
      if (!trigger || !NOTIF_TRIGGER_KINDS.has(trigger)) {
        res.status(400).json({ error: `Jenis pemicu "${label}" tidak dikenal.` });
        return;
      }
      if (!template.trim() || template.length > 2000) {
        res.status(400).json({ error: `Template pesan "${label}" wajib diisi (maksimal 2000 karakter).` });
        return;
      }
      if (trigger === 'STATUS_IS' || trigger === 'DAYS_SINCE_STATUS_OVER') {
        if (!rawEvent.status || !SHIPMENT_STATUSES.has(rawEvent.status)) {
          res.status(400).json({ error: `Peristiwa "${label}" memerlukan status shipment yang valid.` });
          return;
        }
      }
      if (trigger === 'DAYS_SINCE_STATUS_OVER') {
        const days = Number(rawEvent.thresholdDays);
        if (!Number.isFinite(days) || days < 0 || days > 365) {
          res.status(400).json({ error: `Ambang hari untuk "${label}" harus antara 0 dan 365.` });
          return;
        }
      }
      if (trigger === 'RESPON_IS') {
        const respon = typeof rawEvent.respon === 'string' ? rawEvent.respon.trim() : '';
        if (!respon || respon.length > 60) {
          res.status(400).json({ error: `Peristiwa "${label}" memerlukan respon kepabeanan.` });
          return;
        }
      }
      seenIds.add(id);
    }

    const sendHour = Number(body.sendHour);
    db.settings.notifConfig = buildNotifConfig({
      ...current,
      ...body,
      sendHour: Number.isInteger(sendHour) && sendHour >= 0 && sendHour <= 23 ? sendHour : current.sendHour,
      events: nextEvents,
      sentLog: current.sentLog,
    });

    appendLog(actor, 'Pengaturan CMS', 'SETTINGS', 'Memperbarui pengaturan notifikasi Telegram');
    await saveDatabase();
    res.json({ notifConfig: db.settings.notifConfig, notifStatus: buildNotifStatus() });
  } catch (err) {
    next(err);
  }
});

app.post('/api/settings/notif/test', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengirim pesan uji.' });
      return;
    }
    const telegram = getTelegramConfigFromEnv();
    if (!telegram) {
      res.status(400).json({
        error:
          'TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID belum diisi pada Environment Variables cPanel.',
      });
      return;
    }
    const result = await sendTelegramMessage(
      telegram,
      `🔔 *Uji Notifikasi BOKATRANS*\n\nIntegrasi Telegram aktif. Notifikasi ALERT ETA akan dikirim ke grup ini.\nWaktu: ${new Date().toLocaleString('id-ID')}`
    );
    if (!result.ok) {
      db.settings.notifConfig = buildNotifConfig({
        ...db.settings.notifConfig,
        lastError: result.error,
      });
      await saveDatabase();
      res.status(502).json({ error: result.error || 'Gagal mengirim pesan uji ke Telegram.' });
      return;
    }
    appendLog(actor, 'Notifikasi Telegram', 'SYNC', 'Mengirim pesan uji ke grup Telegram');
    db.settings.notifConfig = buildNotifConfig({
      ...db.settings.notifConfig,
      lastError: undefined,
    });
    await saveDatabase();
    res.json({ ok: true, notifStatus: buildNotifStatus() });
  } catch (err) {
    next(err);
  }
});

app.post('/api/settings/notif/run', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menjalankan notifikasi.' });
      return;
    }
    const result = await dispatchNotif(actor, { force: true });
    if (result.error && result.sent === 0) {
      res.status(502).json({ error: result.error, notifStatus: buildNotifStatus() });
      return;
    }
    res.json({
      ok: true,
      sent: result.sent,
      total: result.pending.length,
      notifStatus: buildNotifStatus(),
      activityLogs: db.activityLogs,
    });
  } catch (err) {
    next(err);
  }
});

// 8. Custom Shipment Columns (requires update access on Data Shipment)
app.put('/api/shipments/columns', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (!hasModuleAccess(actor, 'data_shipment', 'update')) {
      res.status(403).json({ error: 'Anda tidak memiliki izin Update kolom pada Data Shipment.' });
      return;
    }
    const { customShipmentColumns } = req.body as { customShipmentColumns: CmsSettings['customShipmentColumns'] };
    if (!Array.isArray(customShipmentColumns)) {
      res.status(400).json({ error: 'Format kolom kustom tidak valid.' });
      return;
    }
    db.settings.customShipmentColumns = customShipmentColumns;
    appendLog(actor, 'Data Shipment', 'SETTINGS', `Mengubah struktur kolom kustom (${customShipmentColumns.length} kolom)`);
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 8b. Shipment Dropdown Reference Options (User, PPJK, POD, Work Type, Vendor)
app.put('/api/shipments/field-options', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      !hasModuleAccess(actor, 'data_shipment', 'update') &&
      !hasModuleAccess(actor, 'data_shipment', 'create')
    ) {
      res.status(403).json({
        error: 'Anda tidak memiliki izin untuk mengatur pilihan kolom Data Shipment.',
      });
      return;
    }
    const { shipmentFieldOptions } = req.body as {
      shipmentFieldOptions?: Partial<ShipmentFieldOptions>;
    };
    if (!shipmentFieldOptions || typeof shipmentFieldOptions !== 'object') {
      res.status(400).json({ error: 'Format pengaturan pilihan kolom tidak valid.' });
      return;
    }
    db.settings.shipmentFieldOptions = buildSeededFieldOptions(db.shipments, shipmentFieldOptions);
    appendLog(
      actor,
      'Data Shipment',
      'SETTINGS',
      'Memperbarui daftar pilihan kolom (User, PPJK, POD, Work Type, Vendor)'
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 8c. Customizable Invoice PPN & PPh 23 Dropdown Options
app.put('/api/invoices/tax-options', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      actor.role !== 'super_admin' &&
      !hasModuleAccess(actor, 'penjualan', 'create') &&
      !hasModuleAccess(actor, 'penjualan', 'update') &&
      !hasModuleAccess(actor, 'rekap_penjualan', 'update') &&
      !hasModuleAccess(actor, 'acc_sales_invoice', 'update') &&
      !hasModuleAccess(actor, 'acc_purchase_invoice', 'update')
    ) {
      res.status(403).json({
        error: 'Anda tidak memiliki izin untuk mengatur daftar pilihan PPN & PPh 23.',
      });
      return;
    }
    const { invoiceTaxOptions } = req.body as {
      invoiceTaxOptions?: Partial<InvoiceTaxOptions>;
    };
    if (!invoiceTaxOptions || typeof invoiceTaxOptions !== 'object') {
      res.status(400).json({ error: 'Format daftar PPN & PPh 23 tidak valid.' });
      return;
    }
    db.settings.invoiceTaxOptions = buildInvoiceTaxOptions(invoiceTaxOptions);
    appendLog(
      actor,
      'Finance Invoice',
      'SETTINGS',
      'Memperbarui daftar pilihan dropdown PPN & Potongan PPh 23'
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 8d. Customizable Invoice Note / Billing Information Dropdown Options
app.put('/api/invoices/note-options', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      actor.role !== 'super_admin' &&
      !hasModuleAccess(actor, 'penjualan', 'create') &&
      !hasModuleAccess(actor, 'penjualan', 'update') &&
      !hasModuleAccess(actor, 'rekap_penjualan', 'update') &&
      !hasModuleAccess(actor, 'acc_sales_invoice', 'update') &&
      !hasModuleAccess(actor, 'acc_purchase_invoice', 'update')
    ) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk mengatur daftar pilihan invoice.' });
      return;
    }
    const { invoiceNoteOptions } = req.body as {
      invoiceNoteOptions?: Partial<InvoiceNoteOptions>;
    };
    if (!invoiceNoteOptions || typeof invoiceNoteOptions !== 'object') {
      res.status(400).json({ error: 'Format daftar pilihan informasi invoice tidak valid.' });
      return;
    }
    db.settings.invoiceNoteOptions = buildInvoiceNoteOptions(invoiceNoteOptions);
    appendLog(
      actor,
      'Finance Invoice',
      'SETTINGS',
      'Memperbarui daftar pilihan Informasi Mengenai Tagihan dan Keterangan invoice'
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 8e. Customizable Invoice "Uraian Jasa" Dropdown Options (terpisah Penjualan & Pembelian)
app.put('/api/invoices/service-options', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      actor.role !== 'super_admin' &&
      !hasModuleAccess(actor, 'penjualan', 'create') &&
      !hasModuleAccess(actor, 'penjualan', 'update') &&
      !hasModuleAccess(actor, 'rekap_penjualan', 'update') &&
      !hasModuleAccess(actor, 'pembelian', 'create') &&
      !hasModuleAccess(actor, 'pembelian', 'update') &&
      !hasModuleAccess(actor, 'rekap_pembelian', 'update') &&
      !hasModuleAccess(actor, 'acc_sales_invoice', 'update') &&
      !hasModuleAccess(actor, 'acc_purchase_invoice', 'update')
    ) {
      res.status(403).json({
        error: 'Anda tidak memiliki izin untuk mengatur daftar pilihan Uraian Jasa.',
      });
      return;
    }
    const { invoiceServiceOptions } = req.body as {
      invoiceServiceOptions?: Partial<InvoiceServiceOptions>;
    };
    if (!invoiceServiceOptions || typeof invoiceServiceOptions !== 'object') {
      res.status(400).json({ error: 'Format daftar pilihan Uraian Jasa tidak valid.' });
      return;
    }
    db.settings.invoiceServiceOptions = buildInvoiceServiceOptions(invoiceServiceOptions);
    appendLog(
      actor,
      'Finance Invoice',
      'SETTINGS',
      'Memperbarui daftar pilihan Uraian Jasa Penjualan & Pembelian'
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 9. Operational Resource Mutators (Granular CRUD RBAC Enforced)
app.put('/api/plan-shipments', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, action, details } = req.body as {
      items: PlanShipment[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Plan Shipment tidak valid.' });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ['plan_shipment'], db.planShipments, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.planShipments = items;
    appendLog(actor, 'Plan Shipment', action || 'UPDATE', details || 'Memperbarui daftar Plan Shipment');
    await saveDatabase();
    res.json({ planShipments: db.planShipments, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

app.put('/api/shipments', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, planShipments, kepabeanan, action, details } = req.body as {
      items: Shipment[];
      planShipments?: PlanShipment[];
      kepabeanan?: KepabeananPib[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Shipment tidak valid.' });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ['data_shipment'], db.shipments, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.shipments = items;
    if (Array.isArray(planShipments)) db.planShipments = planShipments;
    if (Array.isArray(kepabeanan)) db.kepabeanan = kepabeanan;
    appendLog(actor, 'Data Shipment', action || 'UPDATE', details || 'Memperbarui database Shipment');
    await saveDatabase();
    res.json({
      shipments: db.shipments,
      planShipments: db.planShipments,
      kepabeanan: db.kepabeanan,
      activityLogs: db.activityLogs,
    });
    dispatchNotifOnSave(actor, items.map((item) => item.id));
  } catch (err) {
    next(err);
  }
});

app.put('/api/kepabeanan', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, shipments, action, details } = req.body as {
      items: KepabeananPib[];
      shipments?: Shipment[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Kepabeanan tidak valid.' });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ['kepabeanan'], db.kepabeanan, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.kepabeanan = items;
    if (Array.isArray(shipments)) db.shipments = shipments;
    appendLog(actor, 'Kepabeanan (PIB)', action || 'UPDATE', details || 'Memperbarui data Kepabeanan PIB');
    await saveDatabase();
    res.json({
      kepabeanan: db.kepabeanan,
      shipments: db.shipments,
      activityLogs: db.activityLogs,
    });
    dispatchNotifOnSave(actor, items.map((item) => item.shipmentId).filter(Boolean));
  } catch (err) {
    next(err);
  }
});

// 9b. Customizable Kepabeanan Response Dropdown Options
app.put('/api/kepabeanan/respon-options', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (
      !hasModuleAccess(actor, 'kepabeanan', 'create') &&
      !hasModuleAccess(actor, 'kepabeanan', 'update')
    ) {
      res.status(403).json({
        error: 'Anda tidak memiliki izin untuk mengatur daftar pilihan Respon Kepabeanan.',
      });
      return;
    }
    const { options } = req.body as { options?: unknown };
    if (
      !Array.isArray(options) ||
      options.length === 0 ||
      options.length > 100 ||
      options.some((option) => typeof option !== 'string')
    ) {
      res.status(400).json({ error: 'Daftar pilihan Respon Kepabeanan tidak valid.' });
      return;
    }
    const normalizedOptions = Array.from(
      new Set(
        (options as string[]).map((option) => option.trim().toUpperCase()).filter(Boolean)
      )
    );
    if (normalizedOptions.length === 0) {
      res.status(400).json({ error: 'Daftar Respon Kepabeanan harus memiliki minimal satu pilihan.' });
      return;
    }
    if (normalizedOptions.some((option) => option.length > 50)) {
      res.status(400).json({ error: 'Nama pilihan Respon Kepabeanan maksimal 50 karakter.' });
      return;
    }
    db.settings.kepabeananResponOptions = normalizedOptions;
    appendLog(
      actor,
      'Kepabeanan (PIB)',
      'SETTINGS',
      'Memperbarui daftar pilihan Respon Kepabeanan (PIB)'
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

app.put('/api/surat-jalan', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, action, details } = req.body as {
      items: SuratJalan[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Surat Jalan tidak valid.' });
      return;
    }
    const errMsg = checkCollectionCrudDiff(
      actor,
      ['generator_surat_jalan', 'list_surat_jalan'],
      db.suratJalanList,
      items
    );
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.suratJalanList = items;
    appendLog(actor, 'Surat Jalan', action || 'UPDATE', details || 'Memperbarui data Surat Jalan');
    await saveDatabase();
    res.json({
      suratJalanList: db.suratJalanList,
      activityLogs: db.activityLogs,
      // Dokumen baru belum punya token; sertakan peta terbaru supaya QR pada
      // preview & hasil cetak langsung tersedia tanpa muat ulang snapshot.
      docQrTokens: buildDocQrTokenMap(),
    });
  } catch (err) {
    next(err);
  }
});

app.put('/api/invoices', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, shipments, action, details } = req.body as {
      items: InvoiceRecord[];
      shipments?: Shipment[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Invoice tidak valid.' });
      return;
    }
    // Penjualan & Pembelian berbagi koleksi invoices, izin dicek per jenis record.
    const saleItems = items.filter((i) => resolveInvoiceRecordKind(i) === 'SALE');
    const purchaseItems = items.filter((i) => resolveInvoiceRecordKind(i) === 'PURCHASE');
    const currentSales = db.invoices.filter((i) => resolveInvoiceRecordKind(i) === 'SALE');
    const currentPurchases = db.invoices.filter((i) => resolveInvoiceRecordKind(i) === 'PURCHASE');
    const saleErr = checkCollectionCrudDiff(
      actor,
      ['penjualan', 'rekap_penjualan', 'acc_sales_invoice'],
      currentSales,
      saleItems
    );
    if (saleErr) {
      res.status(403).json({ error: saleErr });
      return;
    }
    const purchaseErr = checkCollectionCrudDiff(
      actor,
      ['pembelian', 'rekap_pembelian', 'acc_purchase_invoice'],
      currentPurchases,
      purchaseItems
    );
    if (purchaseErr) {
      res.status(403).json({ error: purchaseErr });
      return;
    }
    db.invoices = items;
    if (Array.isArray(shipments)) db.shipments = shipments;
    appendLog(actor, 'Finance Invoice', action || 'UPDATE', details || 'Memperbarui daftar Invoice Jasa Import');
    await saveDatabase();
    res.json({
      invoices: db.invoices,
      shipments: db.shipments,
      activityLogs: db.activityLogs,
      // Invoice baru belum punya token; sertakan peta terbaru supaya QR pada
      // preview & hasil cetak langsung tersedia tanpa muat ulang snapshot.
      docQrTokens: buildDocQrTokenMap(),
    });
  } catch (err) {
    next(err);
  }
});

app.put('/api/alamat-gudang', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const { items, action, details } = req.body as {
      items: AlamatGudang[];
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'Data Alamat Gudang tidak valid.' });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ['alamat_gudang'], db.alamatGudang, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.alamatGudang = items;
    appendLog(actor, 'Alamat Gudang', action || 'UPDATE', details || 'Memperbarui daftar Alamat Gudang');
    await saveDatabase();
    res.json({ alamatGudang: db.alamatGudang, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 9b. Struktur Pembukuan Accounting (14 sheet) — kustomisasi penuh
app.put('/api/accounting/config', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    const body = req.body as {
      config?: Partial<AccountingConfig>;
      action?: ActivityLog['action'];
      details?: string;
    };
    if (!body?.config || typeof body.config !== 'object') {
      res.status(400).json({ error: 'Struktur pembukuan tidak valid.' });
      return;
    }

    const next = buildAccountingConfig({ ...db.accounting, ...body.config });
    const current = db.accounting ?? buildAccountingConfig(undefined);

    const sections: Array<{ key: keyof AccountingConfig; module: ModulePermission }> = [
      { key: 'coa', module: 'acc_coa' },
      { key: 'customers', module: 'acc_customer' },
      { key: 'vendors', module: 'acc_vendor' },
      { key: 'cashBank', module: 'acc_kas_bank' },
      { key: 'journals', module: 'acc_jurnal_umum' },
      { key: 'hppRules', module: 'acc_pengaturan' },
      { key: 'taxProfiles', module: 'acc_pengaturan' },
      { key: 'fiscalAdjustments', module: 'acc_rekonsiliasi_fiskal' },
      { key: 'defaultAccounts', module: 'acc_pengaturan' },
      { key: 'fiscal', module: 'acc_pengaturan' },
    ];

    for (const section of sections) {
      const currentList = current[section.key];
      const nextList = next[section.key];
      if (JSON.stringify(currentList) === JSON.stringify(nextList)) continue;
      const items = Array.isArray(currentList) && Array.isArray(nextList)
        ? checkCollectionCrudDiff(
            actor,
            [section.module],
            currentList as Array<{ id: string }>,
            nextList as Array<{ id: string }>
          )
        : null;
      const err = items ?? checkObjectCrudDiff(actor, section.module, currentList, nextList);
      if (err) {
        res.status(403).json({ error: err });
        return;
      }
    }

    next.updatedAt = new Date().toISOString();
    db.accounting = next;

    appendLog(
      actor,
      'Accounting',
      body.action || 'UPDATE',
      body.details || 'Memperbarui struktur pembukuan accounting 14 sheet'
    );
    await saveDatabase();
    res.json({ accounting: db.accounting, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});

// 9c. Pengaturan Akses User Khusus Accounting (STRICTLY SUPER ADMIN)
app.put('/api/accounting/access', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const actor = req.authUser!;
    if (actor.role !== 'super_admin') {
      res.status(403).json({
        error: 'Hanya Super Admin yang dapat mengatur hak akses Dashboard & Modul Accounting.',
      });
      return;
    }

    const { updates } = req.body as {
      updates?: Array<{
        userId: string;
        dashboardPembukuanRead: boolean;
        pembukuan: Partial<CrudPermission>;
      }>;
    };

    if (!Array.isArray(updates)) {
      res.status(400).json({ error: 'Format pengaturan akses accounting tidak valid.' });
      return;
    }

    const changedNames: string[] = [];
    for (const item of updates) {
      if (!item || typeof item.userId !== 'string') continue;
      const target = db.users.find((u) => u.id === item.userId);
      if (!target || target.role === 'super_admin') continue;

      const baseCrud = sanitizeCrudMap(target.role, target.crudPermissions, target.permissions);
      const nextPembukuan: CrudPermission = {
        create: Boolean(item.pembukuan?.create),
        read: Boolean(
          item.pembukuan?.read ||
            item.pembukuan?.create ||
            item.pembukuan?.update ||
            item.pembukuan?.delete
        ),
        update: Boolean(item.pembukuan?.update),
        delete: Boolean(item.pembukuan?.delete),
      };
      const nextDashboardRead = Boolean(item.dashboardPembukuanRead || nextPembukuan.read);

      baseCrud.dashboard_pembukuan = {
        create: false,
        read: nextDashboardRead,
        update: false,
        delete: false,
      };
      baseCrud.pembukuan = nextPembukuan;

      target.crudPermissions = sanitizeCrudMap(target.role, baseCrud, target.permissions);
      target.permissions = deriveModulePermissions(target.crudPermissions, target.role);
      changedNames.push(target.name);
    }

    appendLog(
      actor,
      'Accounting',
      'SETTINGS',
      `Memperbarui pengaturan akses Dashboard & Modul Accounting (${changedNames.length} user)`
    );
    await saveDatabase();
    res.json({
      users: db.users.map(sanitizeUser),
      activityLogs: db.activityLogs,
    });
  } catch (err) {
    next(err);
  }
});

// 10. Database cPanel & MySQL Status / Test / Export (STRICTLY SUPER ADMIN)
app.get('/api/database/status', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat melihat status database.' });
      return;
    }
    const mysql = await ensureMysqlConnection(db);
    if (mysql) db = mysql.database;
    const status = await getDatabaseStatus(db);
    res.json(status);
  } catch (err) {
    next(err);
  }
});

// Backup database harian: status, riwayat file, dan pemicu manual (SUPER ADMIN).
app.get('/api/database/backup', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat melihat status backup.' });
      return;
    }
    res.json(await getDatabaseBackupStatus());
  } catch (err) {
    next(err);
  }
});

app.post('/api/database/backup', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menjalankan backup.' });
      return;
    }
    const result = await runDatabaseBackup({
      reason: 'manual',
      snapshot: buildSyncSnapshotPayload(),
      users: db.users as StoredUserForDump[],
    });
    res.status(result.ok ? 200 : 500).json(result);
  } catch (err) {
    next(err);
  }
});

// Unduh satu file backup dari server (SUPER ADMIN). Nama file divalidasi ketat
// terhadap pola backup sehingga tidak bisa dipakai membaca berkas lain.
app.get('/api/database/backup/download', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat mengunduh backup.' });
      return;
    }
    const target = await resolveBackupFilePath(String(req.query.file ?? ''));
    if (!target) {
      res.status(404).json({ error: 'File backup tidak ditemukan.' });
      return;
    }
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(target)}"`);
    res.sendFile(target);
  } catch (err) {
    next(err);
  }
});

// Hapus satu file backup dari server (SUPER ADMIN).
app.delete('/api/database/backup', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus backup.' });
      return;
    }
    const fileName = String(req.query.file ?? '');
    const removed = await deleteDatabaseBackup(fileName);
    if (!removed) {
      res.status(404).json({ error: 'File backup tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, removed: fileName, status: await getDatabaseBackupStatus() });
  } catch (err) {
    next(err);
  }
});

app.post('/api/database/test', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menguji koneksi database.' });
      return;
    }
    const result = await testMysqlConnection();
    if (result.ok && result.driver === 'mysql') {
      const mysql = await ensureMysqlConnection(db);
      if (mysql) db = mysql.database;
    }
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err) {
    next(err);
  }
});

app.get('/api/database/export-sql', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  if (actor.role !== 'super_admin') {
    res.status(403).json({ error: 'Hanya Super Admin yang dapat mengekspor dump SQL.' });
    return;
  }
  const includeUsers = req.query.includeUsers !== '0';
  const sql = buildMysqlDumpSql({
    snapshot: buildSyncSnapshotPayload(),
    users: includeUsers ? db.users : [],
    includeSchema: true,
  });
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bokatrans-cpanel-mysql.sql"');
  res.send(sql);
});

// 404 JSON for unknown /api/* routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Global API JSON Error Handler so client never receives HTML 500 pages on /api/*
app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API Error:', err);
  res.status(500).json({ error: err?.message || 'Terjadi kesalahan internal pada server.' });
});

async function initializeStorage(): Promise<void> {
  db = await initStorage();
  SESSION_SECRET = await resolveStorageSessionSecret();
  await ensureDocSigningSecret();
  await syncEnvSuperAdmin();
  storageReady = true;
  startMysqlReconnectWatcher();
  startDatabaseBackupScheduler(() => ({
    snapshot: buildSyncSnapshotPayload(),
    users: db.users as StoredUserForDump[],
  }));
  console.log('[Startup] Database dan autentikasi siap.');
}

// Bila MySQL sedang mati, server tetap melayani dari JSON dan menyambung ulang
// sendiri begitu MySQL kembali hidup — tanpa perlu restart aplikasi.
const MYSQL_WATCHER_INTERVAL_MS = 60_000;

function startMysqlReconnectWatcher(): void {
  if (mysqlWatcherStarted) return;
  mysqlWatcherStarted = true;
  let wasConnected = false;
  let announcedDown = false;
  const timer = setInterval(() => {
    void (async () => {
      try {
        const pool = await ensureMysqlConnection(db);
        if (!pool) {
          wasConnected = false;
          if (!announcedDown) {
            announcedDown = true;
            console.warn(
              '[Storage] MySQL masih belum tersedia; percobaan sambung ulang otomatis setiap 60 detik.'
            );
          }
          return;
        }
        // Adopsi snapshot hasil penggabungan hanya saat transisi dari mati ke
        // hidup; pada kondisi sudah terhubung, `db` di memori selalu lebih baru
        // sehingga tidak boleh ditimpa snapshot storage yang bisa lebih tua.
        announcedDown = false;
        if (wasConnected) return;
        db = pool.database;
        wasConnected = true;
        // Sinkronkan sekali setiap kali koneksi baru pulih, supaya data yang
        // dibuat selama fallback JSON ikut tersimpan ke MySQL.
        await persistDatabase(db);
        console.log('[Storage] MySQL kembali tersedia; data JSON disinkronkan ke MySQL.');
      } catch (err) {
        wasConnected = false;
        console.warn('[Storage] Penyambungan ulang MySQL gagal:', (err as Error)?.message);
      }
    })();
  }, MYSQL_WATCHER_INTERVAL_MS);
  timer.unref?.();
}

async function startServer() {
  const rawPort = process.env.PORT;
  const port: number | string =
    rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3001;

  const useViteMiddleware = process.env.NODE_ENV !== 'production' && !rawPort;

  if (useViteMiddleware) {
    await initializeStorage();
    startNotifScheduler();

    let viteMiddleware: express.RequestHandler | null = null;
    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
      } else if (req.path.startsWith('/api/')) {
        next();
      } else {
        res.status(503).send('Menyiapkan aplikasi, silakan muat ulang sebentar lagi...');
      }
    });

    app.listen(typeof port === 'number' ? port : 3000, '0.0.0.0', () => {
      console.log(`BOKATRANS Operational CMS running on http://0.0.0.0:${port}`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteMiddleware = vite.middlewares;
  } else {
    const currentFileDir = path.dirname(fileURLToPath(import.meta.url));
    const distCandidates = [
      path.resolve(currentFileDir, 'dist'),
      path.resolve(process.cwd(), 'dist'),
    ];
    const distDir = distCandidates.find((dir) => fs.existsSync(dir)) || distCandidates[1];

    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          // index.html tidak boleh di-cache, supaya user selalu dapat asset terbaru.
          if (path.basename(filePath) === 'index.html') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
        return;
      }
      // Halaman verifikasi QR memakai token bertitik (`<body>.<signature>`),
      // jadi rute ini harus dilayani sebelum pemeriksaan ekstensi berkas.
      if (req.path.startsWith(DOC_VERIFY_PATH) || req.path.startsWith(DOC_QR_LINK_PATH)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      // Asset yang sudah tidak ada (hash lama) jangan dibalas index.html,
      // karena browser akan gagal mem-parse HTML sebagai JavaScript.
      if (path.extname(req.path)) {
        res
          .status(404)
          .type('text/plain')
          .send('Asset tidak ditemukan. Muat ulang aplikasi untuk mengambil versi terbaru.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });

    const server =
      typeof port === 'string'
        ? app.listen(port, () => {
            console.log(`BOKATRANS Operational CMS running on socket ${port}`);
          })
        : app.listen(port, '0.0.0.0', () => {
            console.log(`BOKATRANS Operational CMS running on http://0.0.0.0:${port}`);
          });

    void initializeStorage().catch((err) => {
      console.error('Gagal menyiapkan storage BOKATRANS CMS:', err);
      server.close(() => process.exit(1));
    });
    startNotifScheduler();
  }
}

startServer().catch((err) => {
  console.error('Gagal memulai server BOKATRANS CMS:', err);
  process.exit(1);
});
