import type { CmsDatabaseSnapshot, UserAccount } from '../types.ts';

export interface MysqlEnvConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
}

export interface StoredUserForDump extends UserAccount {
  passwordHash: string;
  salt: string;
}

export interface MysqlTableDoc {
  tableName: string;
  primaryKey: string;
  description: string;
}

export const MYSQL_TABLES_DOC: MysqlTableDoc[] = [
  { tableName: 'cms_app_meta', primaryKey: 'meta_key', description: 'Metadata sistem internal (misal session secret)' },
  { tableName: 'cms_settings', primaryKey: 'id', description: 'Konfigurasi CMS, kop surat, pajak, dan opsi dropdown' },
  { tableName: 'cms_users', primaryKey: 'id', description: 'Akun pengguna, hash password scrypt, dan hak akses CRUD' },
  { tableName: 'cms_plan_shipments', primaryKey: 'id', description: 'Perencanaan shipment & checklist pra-clearance' },
  { tableName: 'cms_shipments', primaryKey: 'id', description: 'Master data shipment operasional' },
  { tableName: 'cms_shipment_containers', primaryKey: 'id', description: 'Detail multi-container per shipment (FK: shipment_id)' },
  { tableName: 'cms_shipment_items', primaryKey: 'id', description: 'Detail item barang & HS Code per shipment (FK: shipment_id)' },
  { tableName: 'cms_kepabeanan', primaryKey: 'id', description: 'Tracking dokumen kepabeanan PIB & respon Bea Cukai' },
  { tableName: 'cms_surat_jalan', primaryKey: 'id', description: 'Arsip & nomor Surat Jalan pengiriman' },
  { tableName: 'cms_invoices', primaryKey: 'id', description: 'Arsip Invoice & Debit Note penagihan' },
  { tableName: 'cms_alamat_gudang', primaryKey: 'id', description: 'Master data alamat gudang bongkar' },
  { tableName: 'cms_alamat_penagihan', primaryKey: 'id', description: 'Master data alamat penagihan / NPWP' },
  { tableName: 'cms_accounting_accounts', primaryKey: 'id', description: 'Daftar akun Kas & Bank accounting' },
  { tableName: 'cms_accounting_entries', primaryKey: 'id', description: 'Transaksi pemasukan, pengeluaran, mutasi & pelunasan' },
  { tableName: 'cms_accounting_config', primaryKey: 'id', description: 'Struktur pembukuan 14 sheet: COA, customer/vendor, jurnal, HPP, pajak (payload JSON)' },
  { tableName: 'cms_activity_logs', primaryKey: 'id', description: 'Jejak audit aktivitas pengguna sistem' },
];

export const MYSQL_DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS cms_app_meta (
  meta_key VARCHAR(100) NOT NULL,
  meta_value LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (meta_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_settings (
  id INT NOT NULL,
  app_title VARCHAR(191) NOT NULL,
  company_name VARCHAR(191) NOT NULL,
  config_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_users (
  id VARCHAR(191) NOT NULL,
  name VARCHAR(191) NOT NULL,
  username VARCHAR(191) NOT NULL,
  role VARCHAR(32) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  permissions_json LONGTEXT NOT NULL,
  crud_permissions_json LONGTEXT NULL,
  password_hash VARCHAR(255) NOT NULL,
  salt VARCHAR(128) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cms_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_plan_shipments (
  id VARCHAR(191) NOT NULL,
  no_urut INT NOT NULL DEFAULT 0,
  nama_importir VARCHAR(191) NOT NULL DEFAULT '',
  no_invoice VARCHAR(191) NOT NULL DEFAULT '',
  no_bl VARCHAR(191) NOT NULL DEFAULT '',
  pod VARCHAR(100) NOT NULL DEFAULT '',
  eta VARCHAR(40) NOT NULL DEFAULT '',
  payload_json LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_plan_eta (eta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_shipments (
  id VARCHAR(191) NOT NULL,
  no_order VARCHAR(64) NOT NULL,
  tahun INT NOT NULL,
  bulan VARCHAR(32) NOT NULL DEFAULT '',
  cnee VARCHAR(191) NOT NULL DEFAULT '',
  no_inv VARCHAR(191) NOT NULL DEFAULT '',
  no_bl VARCHAR(191) NOT NULL DEFAULT '',
  eta VARCHAR(40) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  no_aju VARCHAR(100) NOT NULL DEFAULT '',
  payload_json LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL DEFAULT '',
  updated_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_shipments_order (no_order),
  KEY idx_shipments_tahun (tahun),
  KEY idx_shipments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_shipment_containers (
  id VARCHAR(191) NOT NULL,
  shipment_id VARCHAR(191) NOT NULL,
  no_container VARCHAR(100) NOT NULL DEFAULT '',
  ukuran VARCHAR(32) NOT NULL DEFAULT '',
  no_seal VARCHAR(100) NOT NULL DEFAULT '',
  pkgs_count DECIMAL(14,2) NOT NULL DEFAULT 0,
  pkgs_unit VARCHAR(64) NOT NULL DEFAULT '',
  kgs DECIMAL(14,2) NOT NULL DEFAULT 0,
  cbm DECIMAL(14,2) NOT NULL DEFAULT 0,
  qty INT NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_containers_shipment (shipment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_shipment_items (
  id VARCHAR(191) NOT NULL,
  shipment_id VARCHAR(191) NOT NULL,
  urutan INT NOT NULL DEFAULT 1,
  description VARCHAR(255) NOT NULL DEFAULT '',
  hs_code VARCHAR(64) NOT NULL DEFAULT '',
  pkgs VARCHAR(100) NOT NULL DEFAULT '',
  gross_weight DECIMAL(14,2) NOT NULL DEFAULT 0,
  cbm DECIMAL(14,2) NOT NULL DEFAULT 0,
  keterangan VARCHAR(255) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_items_shipment (shipment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_kepabeanan (
  id VARCHAR(191) NOT NULL,
  shipment_id VARCHAR(191) NOT NULL,
  no_order VARCHAR(64) NOT NULL DEFAULT '',
  cnee VARCHAR(191) NOT NULL DEFAULT '',
  no_aju VARCHAR(100) NOT NULL DEFAULT '',
  respon VARCHAR(64) NOT NULL DEFAULT '',
  nopen_pib VARCHAR(100) NOT NULL DEFAULT '',
  payload_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_kepabeanan_shipment (shipment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_surat_jalan (
  id VARCHAR(191) NOT NULL,
  no_surat VARCHAR(191) NOT NULL,
  tanggal_surat VARCHAR(40) NOT NULL DEFAULT '',
  shipment_id VARCHAR(191) NOT NULL DEFAULT '',
  no_order VARCHAR(64) NOT NULL DEFAULT '',
  importir VARCHAR(191) NOT NULL DEFAULT '',
  no_container VARCHAR(100) NOT NULL DEFAULT '',
  payload_json LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_sj_shipment (shipment_id),
  KEY idx_sj_no_surat (no_surat)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_invoices (
  id VARCHAR(191) NOT NULL,
  doc_type VARCHAR(32) NOT NULL DEFAULT 'INVOICE',
  no_invoice VARCHAR(191) NOT NULL,
  tanggal_invoice VARCHAR(40) NOT NULL DEFAULT '',
  jatuh_tempo VARCHAR(40) NOT NULL DEFAULT '',
  shipment_id VARCHAR(191) NOT NULL DEFAULT '',
  no_order VARCHAR(64) NOT NULL DEFAULT '',
  cnee VARCHAR(191) NOT NULL DEFAULT '',
  currency VARCHAR(16) NOT NULL DEFAULT 'IDR',
  grand_total DECIMAL(18,2) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  payload_json LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_inv_shipment (shipment_id),
  KEY idx_inv_no (no_invoice),
  KEY idx_inv_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_alamat_gudang (
  id VARCHAR(191) NOT NULL,
  no_urut INT NOT NULL DEFAULT 0,
  nama_gudang VARCHAR(191) NOT NULL DEFAULT '',
  alamat_lengkap TEXT NOT NULL,
  pic VARCHAR(191) NOT NULL DEFAULT '',
  no_tlp VARCHAR(100) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_alamat_penagihan (
  id VARCHAR(191) NOT NULL,
  no_urut INT NOT NULL DEFAULT 0,
  cnee VARCHAR(191) NOT NULL DEFAULT '',
  npwp VARCHAR(100) NOT NULL DEFAULT '',
  alamat_cnee TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_accounting_accounts (
  id VARCHAR(191) NOT NULL,
  kode_akun VARCHAR(64) NOT NULL DEFAULT '',
  nama_akun VARCHAR(191) NOT NULL DEFAULT '',
  tipe VARCHAR(32) NOT NULL DEFAULT 'BANK',
  nomor_rekening VARCHAR(100) NOT NULL DEFAULT '',
  saldo_awal DECIMAL(18,2) NOT NULL DEFAULT 0,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  payload_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_accounting_entries (
  id VARCHAR(191) NOT NULL,
  no_bukti VARCHAR(191) NOT NULL DEFAULT '',
  tanggal VARCHAR(40) NOT NULL DEFAULT '',
  tipe VARCHAR(32) NOT NULL DEFAULT 'PENGELUARAN',
  kategori VARCHAR(191) NOT NULL DEFAULT '',
  akun_id VARCHAR(191) NOT NULL DEFAULT '',
  nominal DECIMAL(18,2) NOT NULL DEFAULT 0,
  status_pembayaran VARCHAR(32) NOT NULL DEFAULT 'LUNAS',
  no_order VARCHAR(64) NOT NULL DEFAULT '',
  no_invoice VARCHAR(191) NOT NULL DEFAULT '',
  payload_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_acc_tanggal (tanggal),
  KEY idx_acc_akun (akun_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_accounting_config (
  id VARCHAR(191) NOT NULL,
  payload_json LONGTEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS cms_activity_logs (
  id VARCHAR(191) NOT NULL,
  timestamp VARCHAR(40) NOT NULL DEFAULT '',
  date_str VARCHAR(20) NOT NULL DEFAULT '',
  time_str VARCHAR(20) NOT NULL DEFAULT '',
  username VARCHAR(191) NOT NULL DEFAULT '',
  user_name VARCHAR(191) NOT NULL DEFAULT '',
  role VARCHAR(32) NOT NULL DEFAULT '',
  module VARCHAR(100) NOT NULL DEFAULT '',
  action VARCHAR(32) NOT NULL DEFAULT '',
  details TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_logs_timestamp (timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
];

export const MYSQL_SCHEMA_SQL_TEXT = [
  '-- BOKATRANS CMS - Skema MySQL Relasional (Kompatibel MySQL 5.7+ / 8.0 & MariaDB cPanel)',
  '-- Jalankan melalui menu phpMyAdmin -> Import atau tab SQL di cPanel',
  '',
  'SET NAMES utf8mb4;',
  '',
  ...MYSQL_DDL_STATEMENTS,
].join('\n\n');

export function getMysqlConfigFromEnv(
  env: Record<string, string | undefined>
): MysqlEnvConfig | null {
  const host = (env.MYSQL_HOST || '').trim();
  const database = (env.MYSQL_DATABASE || '').trim();
  const user = (env.MYSQL_USER || '').trim();
  if (!host || !database || !user) {
    return null;
  }
  const parsedPort = Number(env.MYSQL_PORT || '3306');
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? Math.floor(parsedPort) : 3306;
  const password = env.MYSQL_PASSWORD ?? '';
  const sslRaw = (env.MYSQL_SSL || '').trim().toLowerCase();
  const ssl = sslRaw === 'true' || sslRaw === '1' || sslRaw === 'yes';

  return {
    host,
    port,
    database,
    user,
    password,
    ssl,
  };
}

export function escapeSqlLiteral(value: unknown): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const str = String(value);
  let escaped = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    switch (ch) {
      case '\0':
        escaped += '\\0';
        break;
      case '\n':
        escaped += '\\n';
        break;
      case '\r':
        escaped += '\\r';
        break;
      case '\\':
        escaped += '\\\\';
        break;
      case "'":
        escaped += "\\'";
        break;
      case '"':
        escaped += '\\"';
        break;
      case '\x1a':
        escaped += '\\Z';
        break;
      default:
        escaped += ch;
    }
  }
  return `'${escaped}'`;
}

function buildReplaceRow(table: string, columns: string[], values: unknown[]): string {
  const colsSql = columns.join(', ');
  const valsSql = values.map(escapeSqlLiteral).join(', ');
  return `REPLACE INTO ${table} (${colsSql}) VALUES (${valsSql});`;
}

export function buildMysqlDumpSql(params: {
  snapshot: CmsDatabaseSnapshot;
  users?: StoredUserForDump[];
  includeSchema?: boolean;
}): string {
  const { snapshot, users = [], includeSchema = true } = params;
  const nowIso = new Date().toISOString();
  const lines: string[] = [
    '-- BOKATRANS CMS - Full MySQL Export (phpMyAdmin Ready)',
    `-- Generated at: ${nowIso}`,
    '',
    'SET NAMES utf8mb4;',
    'SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";',
    '',
  ];

  if (includeSchema) {
    lines.push(...MYSQL_DDL_STATEMENTS, '');
  }

  lines.push(
    '-- 1. Pengaturan CMS',
    buildReplaceRow(
      'cms_settings',
      ['id', 'app_title', 'company_name', 'config_json', 'updated_at'],
      [
        1,
        snapshot.settings.appTitle || 'BOKATRANS CMS',
        snapshot.settings.companyName || '',
        JSON.stringify(snapshot.settings),
        nowIso,
      ]
    ),
    ''
  );

  if (users.length > 0) {
    lines.push('-- 2. Pengguna Sistem');
    users.forEach((u, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.planShipments.length > 0) {
    lines.push('-- 3. Plan Shipments');
    snapshot.planShipments.forEach((p, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.shipments.length > 0) {
    lines.push('-- 4. Data Shipments, Containers & Items');
    snapshot.shipments.forEach((s, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
      (s.containers || []).forEach((c, cIdx) => {
        lines.push(
          buildReplaceRow(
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
            [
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
            ]
          )
        );
      });
      (s.items || []).forEach((it, iIdx) => {
        lines.push(
          buildReplaceRow(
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
            [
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
            ]
          )
        );
      });
    });
    lines.push('');
  }

  if (snapshot.kepabeanan.length > 0) {
    lines.push('-- 5. Kepabeanan PIB');
    snapshot.kepabeanan.forEach((k, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.suratJalanList.length > 0) {
    lines.push('-- 6. Surat Jalan');
    snapshot.suratJalanList.forEach((sj, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.invoices.length > 0) {
    lines.push('-- 7. Invoices & Debit Notes');
    snapshot.invoices.forEach((inv, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.alamatGudang.length > 0) {
    lines.push('-- 8. Alamat Gudang');
    snapshot.alamatGudang.forEach((ag, idx) => {
      lines.push(
        buildReplaceRow(
          'cms_alamat_gudang',
          ['id', 'no_urut', 'nama_gudang', 'alamat_lengkap', 'pic', 'no_tlp', 'sort_order'],
          [
            ag.id,
            Number(ag.noUrut) || 0,
            ag.namaGudang || '',
            ag.alamatLengkap || '',
            ag.pic || '',
            ag.noTlp || '',
            idx,
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.alamatPenagihan.length > 0) {
    lines.push('-- 9. Alamat Penagihan');
    snapshot.alamatPenagihan.forEach((ap, idx) => {
      lines.push(
        buildReplaceRow(
          'cms_alamat_penagihan',
          ['id', 'no_urut', 'cnee', 'npwp', 'alamat_cnee', 'sort_order'],
          [
            ap.id,
            Number(ap.noUrut) || 0,
            ap.cnee || '',
            ap.npwp || '',
            ap.alamatCnee || '',
            idx,
          ]
        )
      );
    });
    lines.push('');
  }

  const accounts = snapshot.accountingAccounts || [];
  if (accounts.length > 0) {
    lines.push('-- 10. Akun Kas & Bank Accounting');
    accounts.forEach((acc, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  const entries = snapshot.accountingEntries || [];
  if (entries.length > 0) {
    lines.push('-- 11. Transaksi Accounting');
    entries.forEach((en, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  if (snapshot.accounting) {
    lines.push('-- 12. Konfigurasi Struktur Accounting (14 sheet)');
    lines.push(
      buildReplaceRow(
        'cms_accounting_config',
        ['id', 'payload_json', 'updated_at', 'sort_order'],
        [
          'accounting-config',
          JSON.stringify(snapshot.accounting),
          snapshot.accounting.updatedAt || nowIso,
          0,
        ]
      )
    );
    lines.push('');
  }

  if (snapshot.activityLogs.length > 0) {
    lines.push('-- 13. Log Aktivitas');
    snapshot.activityLogs.forEach((log, idx) => {
      lines.push(
        buildReplaceRow(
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
          [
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
          ]
        )
      );
    });
    lines.push('');
  }

  return lines.join('\n');
}
