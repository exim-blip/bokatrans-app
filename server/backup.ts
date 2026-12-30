import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  buildMysqlDumpSql,
  getMysqlConfigFromEnv,
  type MysqlEnvConfig,
  type StoredUserForDump,
} from '../src/utils/mysqlSchema.ts';
import type { CmsDatabaseSnapshot } from '../src/types.ts';

/**
 * Backup database harian yang dijalankan dari dalam proses aplikasi.
 *
 * Dipakai sebagai mekanisme utama karena `crond` tidak berjalan di sebagian
 * paket hosting: baris cron tetap tersimpan, tetapi tidak pernah dieksekusi.
 * Passenger menjaga proses aplikasi tetap hidup, sehingga penjadwal di sini
 * selalu ikut berjalan. Skrip `scripts/backup/backup-db.sh` tetap disediakan
 * sebagai lapisan cadangan dan untuk backup manual.
 *
 * File hasil ditulis ke folder yang sama dengan skrip tersebut
 * (`~/bokatrans-backups/database`) memakai pola nama
 * `<nama-database>_YYYYMMDD-HHMMSS.sql.gz`, supaya `restore-db.sh` bisa
 * memulihkan backup dari kedua sumber tanpa perbedaan perlakuan.
 */

const DEFAULT_HOUR = 19;
const DEFAULT_MINUTE = 0;
const DEFAULT_KEEP_DAYS = 7;
const DEFAULT_PREFIX = 'bokatrans';
const CHECK_INTERVAL_MS = 60_000;
/** Jeda antar percobaan bila backup terjadwal gagal, supaya tidak diulang tiap menit. */
const RETRY_INTERVAL_MS = 30 * 60_000;
/** Batas waktu `mysqldump`; dump 16 tabel kecil jauh di bawah ini. */
const DUMP_TIMEOUT_MS = 5 * 60_000;

export interface DatabaseBackupSettings {
  enabled: boolean;
  /** Jam backup dalam waktu server (0-23). */
  hour: number;
  /** Menit backup dalam waktu server (0-59). */
  minute: number;
  /** Umur maksimal file backup dalam hari. */
  keepDays: number;
  directory: string;
  /** Awalan nama file backup; sama dengan nama database di produksi. */
  filePrefix: string;
}

export interface DatabaseBackupFile {
  name: string;
  sizeBytes: number;
  createdAt: string;
  ageDays: number;
}

export interface BackupRunResult {
  ok: boolean;
  startedAt: string;
  finishedAt: string;
  reason: 'terjadwal' | 'manual';
  /** Sumber dump: `mysqldump` (lengkap) atau `snapshot` (cadangan internal). */
  source?: 'mysqldump' | 'snapshot';
  fileName?: string;
  sizeBytes?: number;
  tableCount?: number;
  pruned: string[];
  warnings?: string[];
  error?: string;
}

export interface DatabaseBackupStatus extends DatabaseBackupSettings {
  scheduleLabel: string;
  nextRunAt: string;
  backups: DatabaseBackupFile[];
  totalSizeBytes: number;
  lastRun: BackupRunResult | null;
  lastScheduledDate: string | null;
  schedulerActive: boolean;
}

const BACKUP_FILE_PATTERN_SAFE = /[^A-Za-z0-9._-]/g;
const LOG_FILE_NAME = 'backup.log';
/** Batas ukuran log; bila lewat, file dipotong agar tidak tumbuh tanpa batas. */
const LOG_MAX_BYTES = 512 * 1024;

/**
 * Menulis catatan ke `backup.log` di folder backup.
 *
 * Passenger membuang stdout proses aplikasi, jadi `console.log` saja tidak
 * cukup: tanpa file ini tidak ada cara memeriksa apakah backup benar-benar
 * berjalan. Pesan yang sama tetap dikirim ke console untuk `npm run dev`.
 */
async function appendLog(directory: string, message: string): Promise<void> {
  console.log(`[Backup] ${message}`);
  try {
    await fsp.mkdir(directory, { recursive: true });
    const logPath = path.join(directory, LOG_FILE_NAME);
    try {
      const stat = await fsp.stat(logPath);
      if (stat.size > LOG_MAX_BYTES) {
        const kept = await fsp.readFile(logPath, 'utf8');
        await fsp.writeFile(logPath, kept.slice(-Math.floor(LOG_MAX_BYTES / 2)), 'utf8');
      }
    } catch {
      // Log belum ada.
    }
    await fsp.appendFile(logPath, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {
    // Folder tidak bisa ditulis; jangan sampai menggagalkan backup.
  }
}

function parseNumber(raw: string | undefined, fallback: number, min: number, max: number): number {
  // `Number('')` bernilai 0, jadi env yang kosong wajib ditolak lebih dulu.
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.floor(parsed);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}

/** Awalan nama file: mengikuti nama database agar identik dengan skrip bash. */
function resolveFilePrefix(): string {
  const database = (process.env.MYSQL_DATABASE || '').trim();
  const prefix = database || DEFAULT_PREFIX;
  // Nama file tidak boleh memuat pemisah jalur.
  return prefix.replace(BACKUP_FILE_PATTERN_SAFE, '_');
}

export function getDatabaseBackupSettings(): DatabaseBackupSettings {
  const env = process.env;
  const configuredDir = (env.DB_BACKUP_DIR || '').trim();
  return {
    // Default aktif: backup harian adalah pengaman utama data produksi.
    enabled: (env.DB_BACKUP_ENABLED || 'true').trim().toLowerCase() !== 'false',
    hour: parseNumber(env.DB_BACKUP_HOUR, DEFAULT_HOUR, 0, 23),
    minute: parseNumber(env.DB_BACKUP_MINUTE, DEFAULT_MINUTE, 0, 59),
    keepDays: parseNumber(env.DB_BACKUP_KEEP_DAYS, DEFAULT_KEEP_DAYS, 0, 3650),
    directory: configuredDir || path.join(process.cwd(), 'backups', 'database'),
    filePrefix: resolveFilePrefix(),
  };
}

/** `YYYYMMDD` dari sebuah Date memakai waktu lokal server. */
function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function fileStamp(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${localDateKey(date)}-${hh}${mm}${ss}`;
}

/** Pola `<prefix>_YYYYMMDD-HHMMSS.sql.gz`, sama dengan `backup-db.sh`. */
function backupFilePattern(prefix: string): RegExp {
  return new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_(\\d{8})-\\d{6}\\.sql\\.gz$`);
}

function describe(entry: { name: string; sizeBytes: number; mtimeMs: number }, now: number): DatabaseBackupFile {
  return {
    name: entry.name,
    sizeBytes: entry.sizeBytes,
    createdAt: new Date(entry.mtimeMs).toISOString(),
    ageDays: Math.floor((now - entry.mtimeMs) / 86_400_000),
  };
}

async function readBackupEntries(
  directory: string,
  prefix: string
): Promise<Array<{ name: string; sizeBytes: number; mtimeMs: number }>> {
  let names: string[];
  try {
    names = await fsp.readdir(directory);
  } catch {
    return [];
  }
  const pattern = backupFilePattern(prefix);
  const entries: Array<{ name: string; sizeBytes: number; mtimeMs: number }> = [];
  for (const name of names) {
    if (!pattern.test(name)) continue;
    try {
      const stat = await fsp.stat(path.join(directory, name));
      if (!stat.isFile()) continue;
      entries.push({ name, sizeBytes: stat.size, mtimeMs: stat.mtimeMs });
    } catch {
      // Berkas hilang di tengah pembacaan; abaikan saja.
    }
  }
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return entries;
}

/** Menghapus backup yang umurnya melewati `keepDays`. Mengembalikan nama yang terhapus. */
export async function pruneDatabaseBackups(
  directory: string,
  keepDays: number,
  now = Date.now()
): Promise<string[]> {
  const settings = getDatabaseBackupSettings();
  const entries = await readBackupEntries(directory, settings.filePrefix);
  const pruned: string[] = [];
  const limitMs = keepDays * 86_400_000;
  for (const entry of entries) {
    if (now - entry.mtimeMs <= limitMs) continue;
    try {
      await fsp.rm(path.join(directory, entry.name), { force: true });
      pruned.push(entry.name);
    } catch {
      // Gagal menghapus (izin/hak akses): biarkan, akan dicoba lagi besok.
    }
  }
  return pruned;
}

export async function listDatabaseBackups(
  directory = getDatabaseBackupSettings().directory
): Promise<DatabaseBackupFile[]> {
  const now = Date.now();
  const settings = getDatabaseBackupSettings();
  return (await readBackupEntries(directory, settings.filePrefix)).map((entry) => describe(entry, now));
}

/**
 * Mengubah nama file dari klien menjadi jalur absolut yang aman dibaca.
 *
 * Hanya nama yang cocok dengan pola backup yang diterima, sehingga parameter
 * dari peramban tidak bisa dipakai untuk membaca berkas lain di server
 * (path traversal).
 */
export async function resolveBackupFilePath(fileName: string): Promise<string | null> {
  const settings = getDatabaseBackupSettings();
  const candidate = (fileName || '').trim();
  if (!candidate || !backupFilePattern(settings.filePrefix).test(candidate)) return null;
  const target = path.join(settings.directory, candidate);
  try {
    const stat = await fsp.stat(target);
    return stat.isFile() ? target : null;
  } catch {
    return null;
  }
}

/** Menghapus satu file backup. `false` berarti nama tidak sah atau file tidak ada. */
export async function deleteDatabaseBackup(fileName: string): Promise<boolean> {
  const target = await resolveBackupFilePath(fileName);
  if (!target) return false;
  try {
    await fsp.rm(target, { force: true });
    await appendLog(getDatabaseBackupSettings().directory, `File backup dihapus: ${path.basename(target)}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Menjalankan `mysqldump` untuk seluruh database.
 *
 * `mysqldump` dipakai lebih dulu karena menangkap semua tabel yang ada di
 * MySQL, termasuk `cms_accounting_accounts`, `cms_accounting_entries`,
 * `cms_alamat_penagihan`, dan `cms_app_meta` yang tidak pernah ditulis ulang
 * oleh aplikasi.
 */
async function runMysqldump(config: MysqlEnvConfig): Promise<{ ok: true; data: Buffer } | { ok: false; error: string }> {
  const args = [
    `--host=${config.host}`,
    `--port=${config.port}`,
    `--user=${config.user}`,
    '--single-transaction',
    '--quick',
    '--skip-lock-tables',
    '--routines',
    '--events',
    '--triggers',
    '--default-character-set=utf8mb4',
    '--databases',
    config.database,
  ];

  return await new Promise((resolve) => {
    let child;
    try {
      child = spawn('mysqldump', args, {
        env: { ...process.env, MYSQL_PWD: config.password },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ ok: false, error: (err as Error)?.message || String(err) });
      return;
    }

    const stdout: Buffer[] = [];
    let stderr = '';
    let settled = false;
    let timedOut = false;

    const finish = (outcome: { ok: true; data: Buffer } | { ok: false; error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // Proses mungkin sudah selesai.
      }
    }, DUMP_TIMEOUT_MS);
    timer.unref?.();

    child.stdout?.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      finish({ ok: false, error: `mysqldump tidak bisa dijalankan: ${err.message}` });
    });
    child.on('close', (code) => {
      const data = Buffer.concat(stdout);
      if (timedOut) {
        finish({ ok: false, error: `mysqldump melebihi batas ${Math.round(DUMP_TIMEOUT_MS / 1000)} detik.` });
        return;
      }
      if (code !== 0) {
        const detail = stderr.replace(/\s+/g, ' ').trim().slice(0, 300);
        finish({ ok: false, error: `mysqldump gagal (exit ${code}): ${detail || 'tanpa pesan galat'}` });
        return;
      }
      if (data.length === 0) {
        finish({ ok: false, error: 'mysqldump menghasilkan keluaran kosong.' });
        return;
      }
      finish({ ok: true, data });
    });
  });
}

/**
 * Membuat satu file backup.
 *
 * Sumber utama `mysqldump`; bila tidak tersedia (misalnya `mysqldump` tidak ada
 * di PATH proses Passenger) barulah snapshot di memori dipakai. Snapshot
 * diambil dari `db` aplikasi supaya isi backup persis sama dengan data yang
 * sedang dipakai — termasuk `accountingAccounts`/`accountingEntries`.
 */
export async function runDatabaseBackup(options: {
  reason?: BackupRunResult['reason'];
  snapshot?: CmsDatabaseSnapshot;
  users?: StoredUserForDump[];
} = {}): Promise<BackupRunResult> {
  const reason = options.reason ?? 'terjadwal';
  const settings = getDatabaseBackupSettings();
  const startedAt = new Date();
  const result: BackupRunResult = {
    ok: false,
    startedAt: startedAt.toISOString(),
    finishedAt: startedAt.toISOString(),
    reason,
    pruned: [],
  };

  try {
    await fsp.mkdir(settings.directory, { recursive: true });

    const warnings: string[] = [];
    let sqlBuffer: Buffer | null = null;
    let source: BackupRunResult['source'];

    const mysqlConfig = getMysqlConfigFromEnv(process.env);
    if (mysqlConfig) {
      const dumped = await runMysqldump(mysqlConfig);
      if (dumped.ok) {
        sqlBuffer = dumped.data;
        source = 'mysqldump';
      } else {
        warnings.push(dumped.error);
        await appendLog(settings.directory, `mysqldump gagal, memakai snapshot aplikasi: ${dumped.error}`);
      }
    } else {
      warnings.push('Kredensial MySQL (MYSQL_HOST/MYSQL_DATABASE/MYSQL_USER) tidak lengkap.');
    }

    if (!sqlBuffer && options.snapshot) {
      const sql = buildMysqlDumpSql({
        snapshot: options.snapshot,
        users: options.users ?? [],
        includeSchema: true,
      });
      sqlBuffer = Buffer.from(sql, 'utf8');
      source = 'snapshot';
      warnings.push(
        'Backup dibuat dari snapshot aplikasi (13 tabel). Tabel cms_accounting_accounts, cms_accounting_entries, cms_alamat_penagihan, dan cms_app_meta tidak ikut tersalin.'
      );
    }

    if (!sqlBuffer) {
      throw new Error(
        warnings.length ? warnings.join(' | ') : 'Tidak ada sumber data untuk membuat backup.'
      );
    }

    // Isi backup harus benar-benar terkompresi gzip: nama file berakhiran
    // `.sql.gz` dan `restore-db.sh` menyalurkannya lewat `gzip -dc`.
    const sql = sqlBuffer.toString('utf8');
    const tableCount = (sql.match(/CREATE TABLE/gi) || []).length;
    if (tableCount < 1) {
      throw new Error('Hasil dump tidak memuat satu pun CREATE TABLE; backup dibatalkan.');
    }

    const compressed = zlib.gzipSync(sqlBuffer, { level: 9 });
    const fileName = `${settings.filePrefix}_${fileStamp(startedAt)}.sql.gz`;
    const target = path.join(settings.directory, fileName);
    // File `.part` ditulis lebih dulu agar file setengah jadi tidak pernah
    // terlihat sebagai backup yang sah.
    const temp = `${target}.part`;

    await fsp.writeFile(temp, compressed);
    await fsp.rename(temp, target);

    const stat = await fsp.stat(target);
    result.ok = true;
    result.source = source;
    result.fileName = fileName;
    result.sizeBytes = stat.size;
    result.tableCount = tableCount;

    if (warnings.length) result.warnings = warnings;

    result.pruned = await pruneDatabaseBackups(settings.directory, settings.keepDays);
    await appendLog(
      settings.directory,
      `Backup ${reason} selesai: ${fileName} (${Math.round(stat.size / 1024)} KB, ${tableCount} tabel, sumber ${source})` +
        (result.pruned.length ? `; ${result.pruned.length} backup lama dihapus: ${result.pruned.join(', ')}` : '.')
    );
  } catch (err) {
    result.error = (err as Error)?.message || String(err);
    await appendLog(settings.directory, `Backup ${reason} GAGAL: ${result.error}`);
  }

  result.finishedAt = new Date().toISOString();
  return result;
}

function computeNextRunAt(settings: DatabaseBackupSettings, from: Date): Date {
  const next = new Date(from);
  next.setHours(settings.hour, settings.minute, 0, 0);
  if (next.getTime() <= from.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

export interface DatabaseBackupScheduler {
  /** Menghentikan penjadwal; dipakai saat pengujian. */
  stop: () => void;
  /** Menjalankan pemeriksaan jadwal sekali tanpa menunggu interval. */
  tick: () => Promise<void>;
}

let lastRun: BackupRunResult | null = null;
let lastScheduledDate: string | null = null;
let schedulerActive = false;
let lastAttemptMs = 0;

/**
 * Memulai pemeriksaan jadwal tiap menit.
 *
 * "Sudah backup hari ini" ditentukan dari ada/tidaknya file bertanggal hari ini
 * di folder backup, bukan dari variabel di memori. Dengan begitu restart
 * aplikasi tidak membuat backup berjalan dua kali dalam sehari, dan backup
 * manual yang sudah dibuat hari itu juga membuat jadwal terlewat.
 */
export function startDatabaseBackupScheduler(
  getSnapshot?: () => { snapshot: CmsDatabaseSnapshot; users: StoredUserForDump[] }
): DatabaseBackupScheduler {
  const settings = getDatabaseBackupSettings();

  if (!settings.enabled) {
    console.log('[Backup] Backup database harian dinonaktifkan lewat DB_BACKUP_ENABLED=false.');
    return { stop: () => {}, tick: async () => {} };
  }

  let running = false;
  let stopped = false;

  void appendLog(
    settings.directory,
    `Penjadwal aktif: setiap hari ${String(settings.hour).padStart(2, '0')}:` +
      `${String(settings.minute).padStart(2, '0')} waktu server, retensi ${settings.keepDays} hari, ` +
      `folder ${settings.directory}, prefiks ${settings.filePrefix}`
  );

  const tick = async (): Promise<void> => {
    if (running || stopped) return;
    const now = new Date();
    const todayKey = localDateKey(now);
    const scheduledToday =
      now.getHours() > settings.hour ||
      (now.getHours() === settings.hour && now.getMinutes() >= settings.minute);
    if (!scheduledToday) {
      console.log(
        `[Backup] Belum waktunya: sekarang ${String(now.getHours()).padStart(2, '0')}:` +
          `${String(now.getMinutes()).padStart(2, '0')}, jadwal ${String(settings.hour).padStart(2, '0')}:` +
          `${String(settings.minute).padStart(2, '0')}.`
      );
      return;
    }

    // Lewati bila backup hari ini sudah ada (misalnya dari Cron Job cPanel
    // atau dari pemicu manual).
    const existing = await readBackupEntries(settings.directory, settings.filePrefix);
    if (existing.some((entry) => entry.name.startsWith(`${settings.filePrefix}_${todayKey}-`))) return;

    // Setelah percobaan gagal, tunggu RETRY_INTERVAL_MS sebelum mencoba lagi.
    if (lastAttemptMs && Date.now() - lastAttemptMs < RETRY_INTERVAL_MS) return;

    running = true;
    lastAttemptMs = Date.now();
    try {
      const payload = getSnapshot?.();
      if (!payload) {
        await appendLog(settings.directory, 'Snapshot aplikasi belum tersedia; backup ditunda.');
        return;
      }
      const result = await runDatabaseBackup({
        reason: 'terjadwal',
        snapshot: payload.snapshot,
        users: payload.users,
      });
      lastRun = result;
      if (result.ok) {
        lastScheduledDate = todayKey;
      }
    } catch (err) {
      await appendLog(settings.directory, `Backup terjadwal gagal: ${(err as Error)?.message || err}`);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, CHECK_INTERVAL_MS);
  timer.unref?.();

  // Jalankan sekali setelah aplikasi hidup supaya jadwal hari ini langsung
  // terkejar bila restart terjadi setelah jam backup lewat.
  const kickoff = setTimeout(() => {
    void tick();
  }, 15_000);
  kickoff.unref?.();

  schedulerActive = true;

  void appendLog(
    settings.directory,
    `Backup database harian aktif setiap ${String(settings.hour).padStart(2, '0')}:` +
      `${String(settings.minute).padStart(2, '0')} waktu server, retensi ${settings.keepDays} hari.`
  );

  return {
    stop: () => {
      stopped = true;
      schedulerActive = false;
      clearInterval(timer);
      clearTimeout(kickoff);
    },
    tick,
  };
}

export async function getDatabaseBackupStatus(): Promise<DatabaseBackupStatus> {
  const settings = getDatabaseBackupSettings();
  const now = new Date();
  const backups = await listDatabaseBackups(settings.directory);
  return {
    ...settings,
    scheduleLabel: `Setiap hari ${String(settings.hour).padStart(2, '0')}:${String(settings.minute).padStart(2, '0')} (waktu server)`,
    nextRunAt: computeNextRunAt(settings, now).toISOString(),
    backups,
    totalSizeBytes: backups.reduce((sum, file) => sum + file.sizeBytes, 0),
    lastRun,
    lastScheduledDate,
    schedulerActive,
  };
}
