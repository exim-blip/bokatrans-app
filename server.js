// server.ts
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";

// server/storage.ts
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mysql from "mysql2/promise";

// src/utils/mysqlSchema.ts
var MYSQL_DDL_STATEMENTS = [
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
];
var MYSQL_SCHEMA_SQL_TEXT = [
  "-- BOKATRANS CMS - Skema MySQL Relasional (Kompatibel MySQL 5.7+ / 8.0 & MariaDB cPanel)",
  "-- Jalankan melalui menu phpMyAdmin -> Import atau tab SQL di cPanel",
  "",
  "SET NAMES utf8mb4;",
  "",
  ...MYSQL_DDL_STATEMENTS
].join("\n\n");
function getMysqlConfigFromEnv(env) {
  const host = (env.MYSQL_HOST || "").trim();
  const database = (env.MYSQL_DATABASE || "").trim();
  const user = (env.MYSQL_USER || "").trim();
  if (!host || !database || !user) {
    return null;
  }
  const parsedPort = Number(env.MYSQL_PORT || "3306");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? Math.floor(parsedPort) : 3306;
  const password = env.MYSQL_PASSWORD ?? "";
  const sslRaw = (env.MYSQL_SSL || "").trim().toLowerCase();
  const ssl = sslRaw === "true" || sslRaw === "1" || sslRaw === "yes";
  return {
    host,
    port,
    database,
    user,
    password,
    ssl
  };
}
function escapeSqlLiteral(value) {
  if (value === null || value === void 0) {
    return "NULL";
  }
  if (typeof value === "boolean") {
    return value ? "1" : "0";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "0";
  }
  const str = String(value);
  let escaped = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    switch (ch) {
      case "\0":
        escaped += "\\0";
        break;
      case "\n":
        escaped += "\\n";
        break;
      case "\r":
        escaped += "\\r";
        break;
      case "\\":
        escaped += "\\\\";
        break;
      case "'":
        escaped += "\\'";
        break;
      case '"':
        escaped += '\\"';
        break;
      case "":
        escaped += "\\Z";
        break;
      default:
        escaped += ch;
    }
  }
  return `'${escaped}'`;
}
function buildReplaceRow(table, columns, values) {
  const colsSql = columns.join(", ");
  const valsSql = values.map(escapeSqlLiteral).join(", ");
  return `REPLACE INTO ${table} (${colsSql}) VALUES (${valsSql});`;
}
function buildMysqlDumpSql(params) {
  const { snapshot, users = [], includeSchema = true } = params;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const lines = [
    "-- BOKATRANS CMS - Full MySQL Export (phpMyAdmin Ready)",
    `-- Generated at: ${nowIso}`,
    "",
    "SET NAMES utf8mb4;",
    'SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";',
    ""
  ];
  if (includeSchema) {
    lines.push(...MYSQL_DDL_STATEMENTS, "");
  }
  lines.push(
    "-- 1. Pengaturan CMS",
    buildReplaceRow(
      "cms_settings",
      ["id", "app_title", "company_name", "config_json", "updated_at"],
      [
        1,
        snapshot.settings.appTitle || "BOKATRANS CMS",
        snapshot.settings.companyName || "",
        JSON.stringify(snapshot.settings),
        nowIso
      ]
    ),
    ""
  );
  if (users.length > 0) {
    lines.push("-- 2. Pengguna Sistem");
    users.forEach((u, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_users",
          [
            "id",
            "name",
            "username",
            "role",
            "active",
            "permissions_json",
            "crud_permissions_json",
            "password_hash",
            "salt",
            "created_at",
            "sort_order"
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
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.planShipments.length > 0) {
    lines.push("-- 3. Plan Shipments");
    snapshot.planShipments.forEach((p, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_plan_shipments",
          [
            "id",
            "no_urut",
            "nama_importir",
            "no_invoice",
            "no_bl",
            "pod",
            "eta",
            "payload_json",
            "created_at",
            "sort_order"
          ],
          [
            p.id,
            Number(p.noUrut) || 0,
            p.namaImportir || "",
            p.noInvoice || "",
            p.noBl || "",
            p.pod || "",
            p.eta || "",
            JSON.stringify(p),
            p.createdAt || nowIso,
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.shipments.length > 0) {
    lines.push("-- 4. Data Shipments, Containers & Items");
    snapshot.shipments.forEach((s, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_shipments",
          [
            "id",
            "no_order",
            "tahun",
            "bulan",
            "cnee",
            "no_inv",
            "no_bl",
            "eta",
            "status",
            "no_aju",
            "payload_json",
            "created_at",
            "updated_at",
            "sort_order"
          ],
          [
            s.id,
            s.noOrder || "",
            Number(s.tahun) || (/* @__PURE__ */ new Date()).getFullYear(),
            s.bulan || "",
            s.cnee || "",
            s.noInv || "",
            s.noBl || "",
            s.eta || "",
            s.status || "DRAFT",
            s.noAju || "",
            JSON.stringify(s),
            s.createdAt || nowIso,
            s.updatedAt || nowIso,
            idx
          ]
        )
      );
      (s.containers || []).forEach((c, cIdx) => {
        lines.push(
          buildReplaceRow(
            "cms_shipment_containers",
            [
              "id",
              "shipment_id",
              "no_container",
              "ukuran",
              "no_seal",
              "pkgs_count",
              "pkgs_unit",
              "kgs",
              "cbm",
              "qty",
              "sort_order"
            ],
            [
              c.id,
              s.id,
              c.noContainer || "",
              c.ukuran || "",
              c.noSeal || "",
              Number(c.pkgsCount) || 0,
              c.pkgsUnit || "",
              Number(c.kgs) || 0,
              Number(c.cbm) || 0,
              Number(c.qty) || 1,
              cIdx
            ]
          )
        );
      });
      (s.items || []).forEach((it, iIdx) => {
        lines.push(
          buildReplaceRow(
            "cms_shipment_items",
            [
              "id",
              "shipment_id",
              "urutan",
              "description",
              "hs_code",
              "pkgs",
              "gross_weight",
              "cbm",
              "keterangan",
              "sort_order"
            ],
            [
              it.id,
              s.id,
              Number(it.urutan) || iIdx + 1,
              it.description || "",
              it.hsCode || "",
              it.pkgs || "",
              Number(it.grossWeight) || 0,
              Number(it.cbm) || 0,
              it.keterangan || "",
              iIdx
            ]
          )
        );
      });
    });
    lines.push("");
  }
  if (snapshot.kepabeanan.length > 0) {
    lines.push("-- 5. Kepabeanan PIB");
    snapshot.kepabeanan.forEach((k, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_kepabeanan",
          [
            "id",
            "shipment_id",
            "no_order",
            "cnee",
            "no_aju",
            "respon",
            "nopen_pib",
            "payload_json",
            "updated_at",
            "sort_order"
          ],
          [
            k.id,
            k.shipmentId || "",
            k.noOrder || "",
            k.cnee || "",
            k.noAju || "",
            k.respon || "",
            k.nopenPib || "",
            JSON.stringify(k),
            k.updatedAt || nowIso,
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.suratJalanList.length > 0) {
    lines.push("-- 6. Surat Jalan");
    snapshot.suratJalanList.forEach((sj, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_surat_jalan",
          [
            "id",
            "no_surat",
            "tanggal_surat",
            "shipment_id",
            "no_order",
            "importir",
            "no_container",
            "payload_json",
            "created_at",
            "sort_order"
          ],
          [
            sj.id,
            sj.noSurat || "",
            sj.tanggalSurat || "",
            sj.shipmentId || "",
            sj.noOrder || "",
            sj.importir || "",
            sj.noContainer || "",
            JSON.stringify(sj),
            sj.createdAt || nowIso,
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.invoices.length > 0) {
    lines.push("-- 7. Invoices & Debit Notes");
    snapshot.invoices.forEach((inv, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_invoices",
          [
            "id",
            "doc_type",
            "no_invoice",
            "tanggal_invoice",
            "jatuh_tempo",
            "shipment_id",
            "no_order",
            "cnee",
            "currency",
            "grand_total",
            "status",
            "payload_json",
            "created_at",
            "sort_order"
          ],
          [
            inv.id,
            inv.docType || "INVOICE",
            inv.noInvoice || "",
            inv.tanggalInvoice || "",
            inv.jatuhTempo || "",
            inv.shipmentId || "",
            inv.noOrder || "",
            inv.cnee || "",
            inv.currency || "IDR",
            Number(inv.grandTotal) || 0,
            inv.status || "DRAFT",
            JSON.stringify(inv),
            inv.createdAt || nowIso,
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.alamatGudang.length > 0) {
    lines.push("-- 8. Alamat Gudang");
    snapshot.alamatGudang.forEach((ag, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_alamat_gudang",
          ["id", "no_urut", "nama_gudang", "alamat_lengkap", "pic", "no_tlp", "sort_order"],
          [
            ag.id,
            Number(ag.noUrut) || 0,
            ag.namaGudang || "",
            ag.alamatLengkap || "",
            ag.pic || "",
            ag.noTlp || "",
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  if (snapshot.accounting) {
    lines.push("-- 9. Konfigurasi Struktur Accounting (14 sheet)");
    lines.push(
      buildReplaceRow(
        "cms_accounting_config",
        ["id", "payload_json", "updated_at", "sort_order"],
        [
          "accounting-config",
          JSON.stringify(snapshot.accounting),
          snapshot.accounting.updatedAt || nowIso,
          0
        ]
      )
    );
    lines.push("");
  }
  if (snapshot.activityLogs.length > 0) {
    lines.push("-- 10. Log Aktivitas");
    snapshot.activityLogs.forEach((log, idx) => {
      lines.push(
        buildReplaceRow(
          "cms_activity_logs",
          [
            "id",
            "timestamp",
            "date_str",
            "time_str",
            "username",
            "user_name",
            "role",
            "module",
            "action",
            "details",
            "sort_order"
          ],
          [
            log.id,
            log.timestamp || nowIso,
            log.dateStr || "",
            log.timeStr || "",
            log.username || "",
            log.userName || "",
            log.role || "user",
            log.module || "",
            log.action || "UPDATE",
            log.details || "",
            idx
          ]
        )
      );
    });
    lines.push("");
  }
  return lines.join("\n");
}

// src/utils/permissions.ts
var FULL_CRUD = {
  create: true,
  read: true,
  update: true,
  delete: true
};
var NO_CRUD = {
  create: false,
  read: false,
  update: false,
  delete: false
};
var OPERATIONAL_MODULE_DEFS = [
  { key: "dashboard", label: "Dashboard Operational", readOnlyModule: true },
  { key: "plan_shipment", label: "Job Control: Plan Shipment" },
  { key: "data_shipment", label: "Job Control: Data Shipment" },
  { key: "kepabeanan", label: "Job Control: Data Kepabeanan (PIB)" },
  { key: "penjualan", label: "Finance: Sales Invoice" },
  { key: "rekap_penjualan", label: "Finance: Rekap Sales Invoice" },
  { key: "pembelian", label: "Finance: Purchase Invoice" },
  { key: "rekap_pembelian", label: "Finance: Rekap Purchase Invoice" },
  { key: "generator_surat_jalan", label: "Surat Jalan: Generator" },
  { key: "list_surat_jalan", label: "Surat Jalan: List" },
  { key: "alamat_gudang", label: "Alamat: Gudang" },
  { key: "excel_import_export", label: "Export & Import Excel" },
  {
    key: "dashboard_pembukuan",
    label: "Accounting: Dashboard Accounting",
    readOnlyModule: true,
    restrictedByDefault: true
  },
  { key: "acc_coa", label: "Accounting 01: Master COA", restrictedByDefault: true },
  { key: "acc_customer", label: "Accounting 02: Master Customer", restrictedByDefault: true },
  { key: "acc_vendor", label: "Accounting 03: Master Vendor", restrictedByDefault: true },
  { key: "acc_sales_invoice", label: "Accounting 04: Sales Invoice", restrictedByDefault: true },
  {
    key: "acc_purchase_invoice",
    label: "Accounting 05: Purchase Invoice",
    restrictedByDefault: true
  },
  { key: "acc_kas_bank", label: "Accounting 06: Kas & Bank", restrictedByDefault: true },
  { key: "acc_jurnal_umum", label: "Accounting 07: Jurnal Umum", restrictedByDefault: true },
  { key: "acc_buku_besar", label: "Accounting 08: Buku Besar", restrictedByDefault: true },
  { key: "acc_rekap_hpp", label: "Accounting 09: Rekap HPP", restrictedByDefault: true },
  {
    key: "acc_neraca_lajur",
    label: "Accounting 10: Neraca Lajur",
    readOnlyModule: true,
    restrictedByDefault: true
  },
  {
    key: "acc_laba_rugi",
    label: "Accounting 11: Laba Rugi",
    readOnlyModule: true,
    restrictedByDefault: true
  },
  {
    key: "acc_neraca",
    label: "Accounting 12: Neraca",
    readOnlyModule: true,
    restrictedByDefault: true
  },
  {
    key: "acc_rekonsiliasi_fiskal",
    label: "Accounting 13: Rekonsiliasi Fiskal",
    restrictedByDefault: true
  },
  {
    key: "acc_laporan_pajak",
    label: "Accounting 14: Laporan Pajak",
    restrictedByDefault: true
  },
  { key: "acc_pengaturan", label: "Accounting: Pengaturan Struktur & Pemetaan", restrictedByDefault: true },
  {
    key: "pembukuan",
    label: "Accounting: Transaksi & Buku Besar (Legacy)",
    restrictedByDefault: true
  }
];
var LEGACY_MODULE_ALIASES = {
  generator_invoice: "penjualan",
  list_invoice: "rekap_penjualan"
};
function normalizeModuleKey(key) {
  return LEGACY_MODULE_ALIASES[key] ?? key;
}
function migrateLegacyMap(inputMap) {
  if (!inputMap) return inputMap;
  const migrated = {};
  for (const [key, value] of Object.entries(inputMap)) {
    if (!value) continue;
    migrated[normalizeModuleKey(key)] = value;
  }
  return migrated;
}
function migrateLegacyPermissions(list) {
  if (!Array.isArray(list)) return list;
  return list.map((p) => normalizeModuleKey(p));
}
function sanitizeCrudMap(role, inputMap, fallbackPermissions) {
  const result = {};
  const normalizedMap = migrateLegacyMap(inputMap);
  const normalizedFallback = migrateLegacyPermissions(fallbackPermissions);
  if (role === "super_admin") {
    for (const m of OPERATIONAL_MODULE_DEFS) {
      result[m.key] = m.readOnlyModule ? { create: false, read: true, update: false, delete: false } : { ...FULL_CRUD };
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
        delete: m.readOnlyModule ? false : Boolean(raw.delete)
      };
    } else if (role === "admin" && !normalizedMap && !m.restrictedByDefault) {
      result[m.key] = m.readOnlyModule ? { create: false, read: true, update: false, delete: false } : { ...FULL_CRUD };
    } else if (normalizedFallback && normalizedFallback.includes(m.key)) {
      result[m.key] = m.readOnlyModule ? { create: false, read: true, update: false, delete: false } : { ...FULL_CRUD };
    } else {
      result[m.key] = { ...NO_CRUD };
    }
  }
  return result;
}
function deriveModulePermissions(crudMap, role) {
  if (role === "super_admin") {
    return [
      ...OPERATIONAL_MODULE_DEFS.map((m) => m.key),
      "manajemen_user",
      "pengaturan_cms"
    ];
  }
  const list = [];
  for (const m of OPERATIONAL_MODULE_DEFS) {
    const c = crudMap[m.key];
    if (c && (c.read || c.create || c.update || c.delete)) {
      list.push(m.key);
    }
  }
  return list;
}
function getModuleCrud(user, module) {
  if (!user) return NO_CRUD;
  if (user.role === "super_admin") return FULL_CRUD;
  if (module === "manajemen_user" || module === "pengaturan_cms") return NO_CRUD;
  if (user.crudPermissions && typeof user.crudPermissions === "object") {
    const explicit = user.crudPermissions[module];
    if (explicit) {
      return {
        create: Boolean(explicit.create),
        read: Boolean(explicit.read || explicit.create || explicit.update || explicit.delete),
        update: Boolean(explicit.update),
        delete: Boolean(explicit.delete)
      };
    }
    return NO_CRUD;
  }
  const def = OPERATIONAL_MODULE_DEFS.find((m) => m.key === module);
  if (user.role === "admin" && !def?.restrictedByDefault) return FULL_CRUD;
  if (Array.isArray(user.permissions) && user.permissions.some((p) => normalizeModuleKey(p) === module)) {
    return def?.readOnlyModule ? { create: false, read: true, update: false, delete: false } : FULL_CRUD;
  }
  return NO_CRUD;
}

// src/utils/accountingDefaults.ts
var DEFAULT_NORMAL_BALANCE = {
  ASET: "DEBIT",
  KEWAJIBAN: "KREDIT",
  EKUITAS: "KREDIT",
  PENDAPATAN: "KREDIT",
  HPP: "DEBIT",
  BIAYA: "DEBIT",
  PENDAPATAN_LAIN: "KREDIT",
  BIAYA_LAIN: "DEBIT"
};
function coa(kode, nama, tipe, kelompok, saldoAwal = 0, kasBank = false) {
  return {
    id: `coa-${kode}`,
    kode,
    nama,
    tipe,
    kelompok,
    saldoNormal: DEFAULT_NORMAL_BALANCE[tipe],
    saldoAwal,
    kasBank,
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  };
}
var DEFAULT_COA = [
  coa("1101", "Kas Kecil Operasional", "ASET", "Aset Lancar", 25e6, true),
  coa("1102", "Bank Mandiri KCP Sunter", "ASET", "Aset Lancar", 185e6, true),
  coa("1103", "Bank BCA Operasional", "ASET", "Aset Lancar", 645e5, true),
  coa("1201", "Piutang Usaha \u2014 Jasa EMKL", "ASET", "Piutang", 0),
  coa("1202", "Piutang Karyawan", "ASET", "Piutang", 0),
  coa("1301", "Uang Muka Vendor", "ASET", "Uang Muka", 0),
  coa("1302", "PPN Masukan", "ASET", "Pajak Dibayar Dimuka", 0),
  coa("1303", "PPh 23 Dibayar Dimuka", "ASET", "Pajak Dibayar Dimuka", 0),
  coa("1304", "PPh 25 Dibayar Dimuka", "ASET", "Pajak Dibayar Dimuka", 0),
  coa("1401", "Perlengkapan Kantor", "ASET", "Aset Lancar Lainnya", 0),
  coa("1501", "Peralatan Operasional", "ASET", "Aset Tetap", 0),
  coa("1502", "Akumulasi Penyusutan Peralatan", "ASET", "Akumulasi Penyusutan", 0),
  coa("1503", "Kendaraan Operasional", "ASET", "Aset Tetap", 0),
  coa("1504", "Akumulasi Penyusutan Kendaraan", "ASET", "Akumulasi Penyusutan", 0),
  coa("2101", "Hutang Usaha \u2014 Vendor", "KEWAJIBAN", "Hutang Lancar", 0),
  coa("2102", "Hutang Pelayaran & DO", "KEWAJIBAN", "Hutang Lancar", 0),
  coa("2103", "Hutang Gaji & Tunjangan", "KEWAJIBAN", "Hutang Lancar", 0),
  coa("2201", "PPN Keluaran", "KEWAJIBAN", "Hutang Pajak", 0),
  coa("2202", "PPh 23 Dipungut", "KEWAJIBAN", "Hutang Pajak", 0),
  coa("2203", "PPh 21 Karyawan", "KEWAJIBAN", "Hutang Pajak", 0),
  coa("2204", "PPh 29 Badan", "KEWAJIBAN", "Hutang Pajak", 0),
  coa("2301", "Pendapatan Diterima Dimuka", "KEWAJIBAN", "Pendapatan Diterima Dimuka", 0),
  coa("3101", "Modal Disetor", "EKUITAS", "Modal", 0),
  coa("3201", "Laba Ditahan", "EKUITAS", "Laba Ditahan", 0),
  coa("3301", "Ikhtisar Laba Rugi", "EKUITAS", "Laba Ditahan", 0),
  coa("3401", "Prive / Penarikan Pemilik", "EKUITAS", "Prive", 0),
  coa("4101", "Pendapatan Jasa Customs Clearance (PPJK)", "PENDAPATAN", "Pendapatan Jasa EMKL", 0),
  coa("4102", "Pendapatan Trucking & Handling", "PENDAPATAN", "Pendapatan Jasa EMKL", 0),
  coa("4103", "Pendapatan Reimbursement", "PENDAPATAN", "Pendapatan Jasa EMKL", 0),
  coa("4104", "Pendapatan Lain-lain", "PENDAPATAN", "Pendapatan Jasa EMKL", 0),
  coa("5101", "HPP \u2014 Biaya Pelayaran, DO & Port Charges", "HPP", "Biaya Langsung Jasa", 0),
  coa("5102", "HPP \u2014 Biaya Trucking & Armada", "HPP", "Biaya Langsung Jasa", 0),
  coa("5103", "HPP \u2014 Biaya Handling & Dokumentasi", "HPP", "Biaya Langsung Jasa", 0),
  coa("5104", "HPP \u2014 Biaya Storage & Penumpukan", "HPP", "Biaya Langsung Jasa", 0),
  coa("5105", "HPP \u2014 Bea Masuk, PDRI & Pajak Impor", "HPP", "Biaya Langsung Jasa", 0),
  coa("5106", "HPP \u2014 Reimbursement ke Vendor", "HPP", "Biaya Langsung Jasa", 0),
  coa("6101", "Beban Gaji & Tunjangan", "BIAYA", "Beban Operasional", 0),
  coa("6102", "Beban Sewa Kantor & Gudang", "BIAYA", "Beban Operasional", 0),
  coa("6103", "Beban Listrik, Air & Internet", "BIAYA", "Beban Operasional", 0),
  coa("6104", "Beban Telekomunikasi & Komunikasi", "BIAYA", "Beban Operasional", 0),
  coa("6105", "Beban Transportasi & Perjalanan Dinas", "BIAYA", "Beban Operasional", 0),
  coa("6106", "Beban Perlengkapan & ATK", "BIAYA", "Beban Operasional", 0),
  coa("6107", "Beban Penyusutan", "BIAYA", "Beban Operasional", 0),
  coa("6108", "Beban Jasa Profesional & Perizinan", "BIAYA", "Beban Operasional", 0),
  coa("6109", "Beban Pelatihan & Sertifikasi", "BIAYA", "Beban Operasional", 0),
  coa("6110", "Beban Asuransi", "BIAYA", "Beban Operasional", 0),
  coa("7101", "Pendapatan Bunga Bank", "PENDAPATAN_LAIN", "Pendapatan Lain-lain", 0),
  coa("7102", "Laba Selisih Kurs", "PENDAPATAN_LAIN", "Pendapatan Lain-lain", 0),
  coa("8101", "Beban Bunga & Administrasi Bank", "BIAYA_LAIN", "Biaya Lain-lain", 0),
  coa("8102", "Beban Pajak Final & Denda Pajak", "BIAYA_LAIN", "Biaya Lain-lain", 0),
  coa("8103", "Rugi Selisih Kurs", "BIAYA_LAIN", "Biaya Lain-lain", 0)
];
function party(kode, nama, npwp, alamat, kota, terminHari, akunKode) {
  return {
    id: `party-${kode}`,
    kode,
    nama,
    npwp,
    alamat,
    kota,
    kontak: "",
    telepon: "",
    email: "",
    terminHari,
    akunKode,
    saldoAwal: 0,
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  };
}
var DEFAULT_CUSTOMERS = [
  party(
    "C-0001",
    "PT. NUSANTARA ELEKTRONIK MAJU",
    "01.432.891.2-054.000",
    "Jl. Industri Selatan Blok GG No. 5, Kawasan Industri Jababeka",
    "Cikarang",
    30,
    "1201"
  ),
  party(
    "C-0002",
    "PT. JAVA MESIN INDUSTRI",
    "03.671.228.5-614.000",
    "Jl. Rungkut Industri III No. 62, SIER",
    "Surabaya",
    45,
    "1201"
  ),
  party(
    "C-0003",
    "PT. SINAR TEKSTIL MANDIRI",
    "02.119.540.8-503.000",
    "Jl. Raya Semarang - Kendal KM 12, Kawasan Industri Kendal",
    "Semarang",
    30,
    "1201"
  )
];
var DEFAULT_VENDORS = [
  party(
    "V-0001",
    "PT. ARTHA LOGISTIK PRIMA",
    "04.221.776.3-017.000",
    "Jl. Raya Cakung Cilincing No. 88",
    "Jakarta Utara",
    30,
    "2101"
  ),
  party(
    "V-0002",
    "CV. SURYA TRANS NUSANTARA",
    "05.883.410.7-608.000",
    "Jl. Tambak Osowilangun No. 21",
    "Surabaya",
    30,
    "2101"
  ),
  party(
    "V-0003",
    "COSCO SHIPPING LINES INDONESIA",
    "06.117.884.9-041.000",
    "Menara Global Lantai 12, Jl. Jend. Gatot Subroto Kav. 27",
    "Jakarta Selatan",
    14,
    "2102"
  ),
  party(
    "V-0004",
    "MAERSK INDONESIA",
    "07.334.209.1-042.000",
    "Jakarta International Container Terminal Building",
    "Jakarta Utara",
    14,
    "2102"
  )
];
var DEFAULT_HPP_RULES = [
  {
    id: "hpp-rule-1",
    nama: "Pelayaran, DO & Port Charges",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Pelayaran",
    coaKode: "5101",
    coaNama: "HPP \u2014 Biaya Pelayaran, DO & Port Charges",
    prioritas: 1,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-2",
    nama: "Trucking & Armada",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Trucking",
    coaKode: "5102",
    coaNama: "HPP \u2014 Biaya Trucking & Armada",
    prioritas: 2,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-3",
    nama: "Handling & Dokumentasi",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Handling",
    coaKode: "5103",
    coaNama: "HPP \u2014 Biaya Handling & Dokumentasi",
    prioritas: 3,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-4",
    nama: "Storage & Penumpukan",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Storage",
    coaKode: "5104",
    coaNama: "HPP \u2014 Biaya Storage & Penumpukan",
    prioritas: 4,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-5",
    nama: "Bea Masuk & PDRI",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Bea Masuk",
    coaKode: "5105",
    coaNama: "HPP \u2014 Bea Masuk, PDRI & Pajak Impor",
    prioritas: 5,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-6",
    nama: "Reimbursement",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Reimbursement",
    coaKode: "5106",
    coaNama: "HPP \u2014 Reimbursement ke Vendor",
    prioritas: 6,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-7",
    nama: "Gaji & Tunjangan (bukan HPP)",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Gaji",
    coaKode: "6101",
    coaNama: "Beban Gaji & Tunjangan",
    prioritas: 7,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "hpp-rule-8",
    nama: "Operasional Lapangan",
    aktif: true,
    matchField: "kategori",
    matchOperator: "MENGANDUNG",
    matchValue: "Operasional",
    coaKode: "6106",
    coaNama: "Beban Perlengkapan & ATK",
    prioritas: 8,
    updatedAt: "2026-01-01T00:00:00Z"
  }
];
var DEFAULT_TAX_PROFILES = [
  {
    id: "tax-1",
    kode: "PPN-OUT",
    nama: "PPN Keluaran 11%",
    jenis: "PPN_KELUARAN",
    tarif: 11,
    coaKode: "2201",
    coaNama: "PPN Keluaran",
    deskripsi: "PPN atas penyerahan jasa EMKL kepada customer",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-2",
    kode: "PPN-IN",
    nama: "PPN Masukan 11%",
    jenis: "PPN_MASUKAN",
    tarif: 11,
    coaKode: "1302",
    coaNama: "PPN Masukan",
    deskripsi: "PPN atas perolehan barang/jasa dari vendor",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-3",
    kode: "PPH23-POT",
    nama: "PPh 23 Dipotong Customer (2%)",
    jenis: "PPH_23_DIPOTONG",
    tarif: 2,
    coaKode: "1303",
    coaNama: "PPh 23 Dibayar Dimuka",
    deskripsi: "PPh 23 yang dipotong customer atas jasa kita",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-4",
    kode: "PPH23-PUNG",
    nama: "PPh 23 Dipungut dari Vendor (2%)",
    jenis: "PPH_23_DIPUNGUT",
    tarif: 2,
    coaKode: "2202",
    coaNama: "PPh 23 Dipungut",
    deskripsi: "PPh 23 yang kita potong atas jasa vendor",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-5",
    kode: "PPH21",
    nama: "PPh 21 Karyawan",
    jenis: "PPH_21",
    tarif: 5,
    coaKode: "2203",
    coaNama: "PPh 21 Karyawan",
    deskripsi: "Pemotongan PPh 21 atas penghasilan karyawan",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-6",
    kode: "PPH42",
    nama: "PPh 4 ayat (2) Final",
    jenis: "PPH_4_2",
    tarif: 10,
    coaKode: "8102",
    coaNama: "Beban Pajak Final & Denda Pajak",
    deskripsi: "PPh final atas sewa/pengalihan hak atas tanah & bangunan",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-7",
    kode: "PPH25",
    nama: "PPh 25 Angsuran Bulanan",
    jenis: "PPH_25",
    tarif: 22,
    coaKode: "1304",
    coaNama: "PPh 25 Dibayar Dimuka",
    deskripsi: "Angsuran PPh 25 bulanan",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "tax-8",
    kode: "PPH29",
    nama: "PPh 29 Badan Kurang Bayar",
    jenis: "PPH_29",
    tarif: 22,
    coaKode: "2204",
    coaNama: "PPh 29 Badan",
    deskripsi: "PPh badan kurang bayar akhir tahun",
    aktif: true,
    updatedAt: "2026-01-01T00:00:00Z"
  }
];
var DEFAULT_FISCAL_ADJUSTMENTS = [
  {
    id: "fiskal-1",
    nama: "Beban Jamuan & Entertain Tanpa Daftar Nominatif",
    jenis: "KOREKSI_POSITIF",
    coaKode: "6105",
    coaNama: "Beban Transportasi & Perjalanan Dinas",
    nominal: 0,
    keterangan: "Koreksi positif sesuai Pasal 6 & 9 UU PPh",
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "fiskal-2",
    nama: "Penyusutan Kendaraan Non-Komersial",
    jenis: "KOREKSI_POSITIF",
    coaKode: "6107",
    coaNama: "Beban Penyusutan",
    nominal: 0,
    keterangan: "Pembebanan penyusutan di atas tarif fiskal",
    updatedAt: "2026-01-01T00:00:00Z"
  },
  {
    id: "fiskal-3",
    nama: "Penghasilan Bunga Bank (PPh Final)",
    jenis: "KOREKSI_NEGATIF",
    coaKode: "7101",
    coaNama: "Pendapatan Bunga Bank",
    nominal: 0,
    keterangan: "Penghasilan yang sudah dikenakan PPh final dikeluarkan dari DPP",
    updatedAt: "2026-01-01T00:00:00Z"
  }
];
var DEFAULT_ACCOUNTING_DEFAULT_ACCOUNTS = {
  piutangUsaha: "1201",
  hutangUsaha: "2101",
  ppnKeluaran: "2201",
  ppnMasukan: "1302",
  pph23Dipungut: "2202",
  pendapatanJasa: "4101",
  hppJasa: "5101",
  kas: "1101",
  bank: "1102",
  labaDitahan: "3201",
  modal: "3101",
  biayaOperasional: "6101"
};
function createDefaultAccountingConfig() {
  return {
    coa: DEFAULT_COA.map((a) => ({ ...a })),
    customers: DEFAULT_CUSTOMERS.map((p) => ({ ...p })),
    vendors: DEFAULT_VENDORS.map((p) => ({ ...p })),
    cashBank: [],
    journals: [],
    hppRules: DEFAULT_HPP_RULES.map((r) => ({ ...r })),
    taxProfiles: DEFAULT_TAX_PROFILES.map((t) => ({ ...t })),
    fiscalAdjustments: DEFAULT_FISCAL_ADJUSTMENTS.map((f) => ({ ...f })),
    defaultAccounts: { ...DEFAULT_ACCOUNTING_DEFAULT_ACCOUNTS },
    fiscal: {
      tahunPajak: (/* @__PURE__ */ new Date()).getFullYear(),
      tarifPphBadan: 22,
      ppnTarif: 11,
      metodeHpp: "FULL_COSTING"
    },
    updatedAt: "2026-01-01T00:00:00Z"
  };
}

// src/utils/formatters.ts
function resolveInvoiceRecordKind(inv) {
  return inv.recordKind === "PURCHASE" ? "PURCHASE" : "SALE";
}
function getDaysUntilEta(etaStr) {
  if (!etaStr) return null;
  const now = /* @__PURE__ */ new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const etaParts = etaStr.split("-").map(Number);
  if (etaParts.length !== 3 || etaParts.some(Number.isNaN)) return null;
  const etaUtc = Date.UTC(etaParts[0], etaParts[1] - 1, etaParts[2]);
  return Math.round((etaUtc - todayUtc) / (1e3 * 60 * 60 * 24));
}

// src/utils/notifEngine.ts
var DEFAULT_NOTIF_EVENTS = [
  {
    id: "eta-h4",
    label: "ETA < 4 Hari",
    enabled: true,
    trigger: "ETA_LESS_THAN",
    thresholdDays: 4,
    template: "\u23F0 *ALERT ETA < {{threshold}} HARI*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nETA: {{eta}} ({{etaTag}})\nStatus: {{status}}",
    builtIn: true
  },
  {
    id: "eta-overdue",
    label: "ETA Terlewat / Kapal Delay",
    enabled: true,
    trigger: "ETA_OVERDUE",
    template: "\u{1F6A8} *ETA TERLEWAT*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nETA: {{eta}} (terlewat {{overdueDays}} hari)\nStatus: {{status}}",
    builtIn: true
  },
  {
    id: "status-spjm",
    label: "Shipment Berstatus SPJM",
    enabled: true,
    trigger: "STATUS_IS",
    status: "SPJM",
    template: "\u{1F4CC} *STATUS SHIPMENT: {{status}}*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nETA: {{eta}}\nNo. AJU: {{noAju}}",
    builtIn: true
  },
  {
    id: "respon-sppb",
    label: "Dokumen PIB/SPPB Terbit",
    enabled: true,
    trigger: "RESPON_IS",
    respon: "SPPB",
    template: "\u2705 *DOKUMEN SPPB TERBIT*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nNo. AJU: {{noAju}}\nNopen PIB: {{nopenPib}}\nRespon: {{respon}}\nTgl SPPB: {{tglSppb}}",
    builtIn: true
  },
  {
    id: "sppb-lama-belum-delivery",
    label: "SPPB > 1 Hari Belum Delivery",
    enabled: true,
    trigger: "DAYS_SINCE_STATUS_OVER",
    status: "SPPB",
    thresholdDays: 1,
    template: "\u26A0\uFE0F *PERHATIAN: SPPB SUDAH {{daysSince}} HARI, BELUM DELIVERY*\nOrder: {{noOrder}}\nCNEE: {{cnee}}\nVessel: {{vessel}}\nPOD: {{pod}}\nTgl SPPB: {{tglSppb}}\nStatus sekarang: {{status}}",
    builtIn: true
  }
];
function buildNotifConfig(existing) {
  const existingEvents = Array.isArray(existing?.events) ? existing.events : [];
  const byId = new Map(existingEvents.filter((e) => e && e.id).map((e) => [e.id, e]));
  const events = DEFAULT_NOTIF_EVENTS.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return { ...def };
    byId.delete(def.id);
    return {
      ...def,
      label: typeof saved.label === "string" && saved.label.trim() ? saved.label : def.label,
      enabled: saved.enabled !== false,
      thresholdDays: typeof saved.thresholdDays === "number" && Number.isFinite(saved.thresholdDays) ? saved.thresholdDays : def.thresholdDays,
      status: saved.status ?? def.status,
      respon: typeof saved.respon === "string" ? saved.respon : def.respon,
      template: typeof saved.template === "string" && saved.template.trim() ? saved.template : def.template
    };
  });
  for (const custom of byId.values()) {
    events.push({ ...custom, builtIn: false });
  }
  const hour = Number(existing?.sendHour);
  return {
    enabled: Boolean(existing?.enabled),
    sendHour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 8,
    realtimeOnSave: Boolean(existing?.realtimeOnSave),
    events,
    sentLog: Array.isArray(existing?.sentLog) ? existing.sentLog.slice(-2e3) : [],
    lastRunAt: existing?.lastRunAt,
    lastRunSummary: existing?.lastRunSummary,
    lastError: existing?.lastError
  };
}
function formatDateId(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function buildNotifContext(shipment, pib, thresholdDays) {
  const days = getDaysUntilEta(shipment.eta);
  let etaTag = "-";
  if (days !== null) {
    if (days < 0) etaTag = `TERLEWAT ${Math.abs(days)} HARI`;
    else if (days === 0) etaTag = "HARI INI";
    else if (days === 1) etaTag = "BESOK";
    else etaTag = `${days} HARI LAGI`;
  }
  const statusChangedAt = shipment.updatedAt || shipment.createdAt || "";
  let daysSince = "-";
  if (statusChangedAt) {
    const started = new Date(statusChangedAt);
    if (!Number.isNaN(started.getTime())) {
      const today = /* @__PURE__ */ new Date();
      const diff = Math.floor(
        (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(started.getFullYear(), started.getMonth(), started.getDate())) / 864e5
      );
      daysSince = String(Math.max(diff, 0));
    }
  }
  return {
    noOrder: shipment.noOrder || "-",
    cnee: shipment.cnee || "-",
    vessel: shipment.vessel || "-",
    pol: shipment.pol || "-",
    pod: shipment.pod || "-",
    eta: formatDateId(shipment.eta),
    status: shipment.status || "-",
    noAju: shipment.noAju || "-",
    nopenPib: pib?.nopenPib || "-",
    respon: pib?.respon || "-",
    tglSppb: formatDateId(pib?.tglSppb || ""),
    threshold: String(thresholdDays),
    etaTag,
    overdueDays: days !== null && days < 0 ? String(Math.abs(days)) : "0",
    daysSince,
    containers: String(shipment.containers?.length || 0)
  };
}
function escapeTelegramMarkdown(text) {
  return text.replace(/([_*[\]`])/g, "\\$1");
}
function renderNotifTemplate(template, ctx) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    const value = ctx[key];
    return value === void 0 ? match : escapeTelegramMarkdown(value);
  });
}
function matchesNotifEvent(event, shipment, pib) {
  if (!event.enabled) return false;
  switch (event.trigger) {
    case "ETA_LESS_THAN": {
      if (shipment.status === "SELESAI") return false;
      const days = getDaysUntilEta(shipment.eta);
      const limit = event.thresholdDays ?? 4;
      return days !== null && days >= 0 && days < limit;
    }
    case "ETA_OVERDUE": {
      if (shipment.status === "SELESAI") return false;
      const days = getDaysUntilEta(shipment.eta);
      return days !== null && days < 0;
    }
    case "STATUS_IS":
      return Boolean(event.status) && shipment.status === event.status;
    case "RESPON_IS":
      return Boolean(event.respon) && (pib?.respon || "") === event.respon;
    case "DAYS_SINCE_STATUS_OVER": {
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
function buildNotifDedupeKey(dateStr, eventId, shipmentId) {
  return `${dateStr}|${eventId}|${shipmentId}`;
}
function evaluateNotifEvents(config, snapshot, options) {
  if (!config.enabled) return [];
  const sent = new Set(options.sentLog ?? config.sentLog ?? []);
  const only = options.onlyShipmentIds ? new Set(options.onlyShipmentIds) : null;
  const pibByShipment = /* @__PURE__ */ new Map();
  const pibByNoOrder = /* @__PURE__ */ new Map();
  for (const pib of snapshot.kepabeanan || []) {
    if (pib.shipmentId) pibByShipment.set(pib.shipmentId, pib);
    if (pib.noOrder) pibByNoOrder.set(pib.noOrder, pib);
  }
  const pending = [];
  const seen = /* @__PURE__ */ new Set();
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
        message: renderNotifTemplate(event.template, ctx)
      });
    }
  }
  return pending;
}

// src/utils/seedData.ts
function addDaysIso(baseDate, days) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function createInitialSnapshot() {
  const now = /* @__PURE__ */ new Date();
  const eta1 = addDaysIso(now, 1);
  const eta2 = addDaysIso(now, 2);
  const eta3 = addDaysIso(now, 3);
  const eta5 = addDaysIso(now, 6);
  const todayStr = now.toISOString().slice(0, 10);
  return {
    settings: {
      appTitle: "BOKATRANS CMS",
      appLogoUrl: "/assets/aistudio/BOKA_TRANS_icon_animated_e1566d79.gif",
      companyName: "PT. BOKA TRANS MARITIM",
      companyAddress: "Jl. Yos Sudarso Kav. 88, Sunter Jaya, Tanjung Priok, Jakarta Utara 14350",
      companyPhone: "(021) 6530-8841",
      companyEmail: "exim@bokatrans.com",
      companyNpwp: "02.845.192.4-043.000",
      companyCity: "Jakarta",
      kopLogoUrl: "/assets/aistudio/Logo_BOKA_TRANS_f495ddaa.png",
      bankCompanyName: "PT. BOKA TRANS MARITIM",
      bankName: "Bank Mandiri KCP Sunter",
      bankAddress: "Jl. Yos Sudarso Kav. 88, Sunter Jaya, Jakarta Utara 14350",
      bankAccountNumber: "120-00-8841299-1",
      companyStampUrl: "",
      defaultSignatureUrl: "",
      suratJalanQrSignatureUrl: "",
      suratJalanQrStampUrl: "",
      invoiceTaxOptions: {
        ppnOptions: [
          { id: "ppn-0", rate: 0, label: "0% (Non PPN)" },
          { id: "ppn-1_1", rate: 1.1, label: "1.1% (Freight/Jasa)" },
          { id: "ppn-11", rate: 11, label: "11% (PPN Umum)" }
        ],
        pph23Options: [
          { id: "pph-0", rate: 0, label: "0% (Tanpa PPh 23)" },
          { id: "pph-2", rate: 2, label: "2% (Jasa Non-Reimburse)" }
        ]
      },
      invoiceNoteOptions: {
        billingNoteOptions: [
          "Pembayaran ditujukan ke rekening perusahaan sebelum jatuh tempo.",
          "Mohon melakukan pembayaran sebelum tanggal jatuh tempo sesuai nominal tagihan."
        ],
        catatanOptions: [
          "Bukti transfer harap dikirimkan ke email finance dengan mencantumkan No. Invoice / Debit Note.",
          "Bukti transfer harap dikirimkan ke email exim@bokatrans.com dengan mencantumkan No. Invoice."
        ]
      },
      invoiceServiceOptions: {
        salesOptions: [
          "Jasa Customs Clearance Import (PPJK)",
          "Reimbursement Biaya Pelayaran / Kepabeanan",
          "Trucking / Pengiriman Door to Door",
          "Handling & Dokumentasi Kepabeanan",
          "Biaya Storage / Penumpukan"
        ],
        purchaseOptions: [
          "Jasa Customs Clearance Import (PPJK)",
          "Reimbursement Biaya Pelayaran / Kepabeanan",
          "Trucking / Pengiriman Door to Door",
          "Handling & Dokumentasi Kepabeanan",
          "Biaya Storage / Penumpukan"
        ]
      },
      customShipmentColumns: [
        { id: "col-1", key: "no_aju_asuransi", label: "No. Polis Asuransi", type: "text" }
      ],
      shipmentFieldOptions: {
        users: ["Bpk. Darmawan (SCM)", "Ibu Clarissa (Import)", "Ibu Novi (Exim)"],
        ppjk: ["PT. BOKA TRANS MARITIM"],
        pods: ["JAKARTA", "SEMARANG", "SURABAYA"],
        workTypes: [
          "Customs Clearance",
          "Trucking",
          "Undername / QQ",
          "All-In Import Door to Door",
          "Customs Clearance (Jalur Merah)",
          "Customs Clearance + Trucking"
        ],
        vendors: [
          "PT. ARTHA LOGISTIK PRIMA",
          "CV. SURYA TRANS NUSANTARA",
          "PT. SEMARANG PORT TRANS"
        ]
      },
      kepabeananResponOptions: ["SPJH", "SPJM", "SPJK", "SPPB", "NPD/DNP", "SPTNP"],
      notifConfig: buildNotifConfig(void 0),
      shipmentTrackingLinks: [
        {
          id: "tracking-cosco",
          name: "COSCO",
          url: "https://elines.coscoshipping.com/ebusiness/cargotracking"
        }
      ],
      headerQuickLinks: [
        {
          id: "storage-npct1",
          name: "NPCT1",
          url: "https://econ.npct1.co.id/",
          category: "storage"
        },
        {
          id: "depo-jakarta-jict",
          name: "JICT",
          url: "https://www.jict.co.id/index.php/container-tracking",
          category: "depo-jakarta"
        },
        {
          id: "depo-semarang-tpks",
          name: "TPKS",
          url: "https://ibstpks.pelindo.co.id/webaccess/Home",
          category: "depo-semarang"
        },
        {
          id: "depo-surabaya-tps",
          name: "TPS",
          url: "https://webaccess.tps.co.id/webaccess/",
          category: "depo-surabaya"
        }
      ]
    },
    alamatGudang: [
      {
        id: "wh-1",
        noUrut: 1,
        namaGudang: "Gudang Utama Cikarang (Cikarang Dry Port)",
        alamatLengkap: "Kawasan Industri Jababeka Tahap III, Jl. Tekno Boulevard Blok B2 No. 14, Cikarang, Bekasi 17530",
        pic: "Bpk. Hendra Kusuma",
        noTlp: "0812-8840-1122"
      },
      {
        id: "wh-2",
        noUrut: 2,
        namaGudang: "Gudang Marunda Center Blok E",
        alamatLengkap: "Jl. Marunda Makmur Blok E-09, Tarumajaya, Kab. Bekasi, Jawa Barat 17214",
        pic: "Ibu Ratna Sari",
        noTlp: "0813-9021-4455"
      },
      {
        id: "wh-3",
        noUrut: 3,
        namaGudang: "Gudang Kendal Industrial Park",
        alamatLengkap: "Kawasan Industri Kendal Jl. Arteri Utama Kav. 18, Brangsong, Kendal, Jawa Tengah 51371",
        pic: "Bpk. Agung Wibowo",
        noTlp: "0856-4112-7788"
      }
    ],
    planShipments: [
      {
        id: "plan-1",
        noUrut: 1,
        tglEmailDiterima: "2026-12-04",
        namaImportir: "PT. NUSANTARA ELEKTRONIK MAJU",
        noInvoice: "INV-SH-2026/881",
        tglInvoice: "2026-12-02",
        party: "2x40ft",
        noBl: "COSU6391827410",
        tglBl: "2026-12-03",
        pod: "JAKARTA",
        eta: eta1,
        docChecked: true,
        docDate: "2026-12-04",
        pabeanChecked: true,
        pabeanDate: "2026-12-06",
        reqPibChecked: true,
        reqPibDate: "2026-12-07",
        pengirimanChecked: true,
        pengirimanDate: "2026-12-08",
        createdAt: "2026-12-04T09:15:00Z"
      },
      {
        id: "plan-2",
        noUrut: 2,
        tglEmailDiterima: "2026-12-06",
        namaImportir: "PT. SINAR TEKSTIL MANDIRI",
        noInvoice: "INV-NS-2026/409",
        tglInvoice: "2026-12-05",
        party: "1x40ft",
        noBl: "OOLU2719044120",
        tglBl: "2026-12-05",
        pod: "SEMARANG",
        eta: eta2,
        docChecked: true,
        docDate: "2026-12-07",
        pabeanChecked: true,
        pabeanDate: "2026-12-09",
        reqPibChecked: true,
        reqPibDate: "2026-12-10",
        pengirimanChecked: false,
        pengirimanDate: "",
        createdAt: "2026-12-06T11:20:00Z"
      },
      {
        id: "plan-3",
        noUrut: 3,
        tglEmailDiterima: "2026-12-08",
        namaImportir: "PT. JAVA MESIN INDUSTRI",
        noInvoice: "INV-NB-2026/552",
        tglInvoice: "2026-12-07",
        party: "1x20ft",
        noBl: "MAEU912837461",
        tglBl: "2026-12-07",
        pod: "SURABAYA",
        eta: eta3,
        docChecked: true,
        docDate: "2026-12-09",
        pabeanChecked: true,
        pabeanDate: "2026-12-11",
        reqPibChecked: false,
        reqPibDate: "",
        pengirimanChecked: false,
        pengirimanDate: "",
        createdAt: "2026-12-08T14:00:00Z"
      },
      {
        id: "plan-4",
        noUrut: 4,
        tglEmailDiterima: "2026-12-10",
        namaImportir: "PT. NUSANTARA ELEKTRONIK MAJU",
        noInvoice: "INV-GZ-2026/918",
        tglInvoice: "2026-12-09",
        party: "LCL",
        noBl: "SITU261209881",
        tglBl: "2026-12-09",
        pod: "JAKARTA",
        eta: eta5,
        docChecked: true,
        docDate: "2026-12-11",
        pabeanChecked: false,
        pabeanDate: "",
        reqPibChecked: false,
        reqPibDate: "",
        pengirimanChecked: false,
        pengirimanDate: "",
        createdAt: "2026-12-10T08:40:00Z"
      }
    ],
    shipments: [
      {
        id: "shp-1",
        noOrder: "26001",
        tahun: 2026,
        bulan: "Oktober",
        userPemberiKerja: "Bpk. Darmawan (SCM)",
        cnee: "PT. NUSANTARA ELEKTRONIK MAJU",
        noInv: "INV-SH-2026/710",
        noBl: "COSU6391002211",
        tglBl: "2026-10-02",
        eta: "2026-10-12",
        status: "SELESAI",
        noAju: "000020-010293-20261009-001102",
        doStatus: "Release",
        ppjk: "PT. BOKA TRANS MARITIM",
        vessel: "MV. WAN HAI 512 / V.084S",
        pol: "SHANGHAI, CHINA",
        pod: "JAKARTA",
        acceptDocDate: "2026-10-05",
        receivedDocDate: "2026-10-06",
        deliveryDate: "2026-10-15",
        workType: "Customs Clearance + Trucking",
        vendor: "PT. ARTHA LOGISTIK PRIMA",
        containers: [
          {
            id: "cnt-101",
            shipmentId: "shp-1",
            noContainer: "CSNU7182930",
            ukuran: "40ft",
            noSeal: "CN884120",
            pkgsCount: 420,
            pkgsUnit: "Cartons",
            kgs: 14200,
            cbm: 54.5,
            qty: 1
          }
        ],
        items: [
          {
            id: "itm-101",
            shipmentId: "shp-1",
            urutan: 1,
            description: "LED Display Panel Module 24 Inch",
            hsCode: "8528.59.10",
            pkgs: "420 Cartons",
            grossWeight: 14200,
            cbm: 54.5,
            keterangan: "Fragile / Palletized"
          }
        ],
        customFields: { no_aju_asuransi: "POL-2026-9910" },
        createdAt: "2026-10-05T09:00:00Z",
        updatedAt: "2026-10-16T10:30:00Z"
      },
      {
        id: "shp-2",
        noOrder: "26002",
        tahun: 2026,
        bulan: "November",
        userPemberiKerja: "Ibu Clarissa (Import)",
        cnee: "PT. JAVA MESIN INDUSTRI",
        noInv: "INV-NB-2026/312",
        noBl: "MAEU908172635",
        tglBl: "2026-11-04",
        eta: "2026-11-16",
        status: "INVOICE",
        noAju: "000020-010293-20261112-004418",
        doStatus: "Release",
        ppjk: "PT. BOKA TRANS MARITIM",
        vessel: "MV. MAERSK SENTOSA / V.644E",
        pol: "NINGBO, CHINA",
        pod: "SURABAYA",
        acceptDocDate: "2026-11-08",
        receivedDocDate: "2026-11-09",
        deliveryDate: "2026-11-20",
        workType: "All-In Import Door to Door",
        vendor: "CV. SURYA TRANS NUSANTARA",
        containers: [
          {
            id: "cnt-201",
            shipmentId: "shp-2",
            noContainer: "MSKU4419082",
            ukuran: "20ft",
            noSeal: "MK552019",
            pkgsCount: 18,
            pkgsUnit: "Crates",
            kgs: 11800,
            cbm: 26.4,
            qty: 1
          }
        ],
        items: [
          {
            id: "itm-201",
            shipmentId: "shp-2",
            urutan: 1,
            description: "CNC Milling Machine Components & Servo Motor",
            hsCode: "8459.61.00",
            pkgs: "18 Crates",
            grossWeight: 11800,
            cbm: 26.4,
            keterangan: "Wooden Case ISPM-15"
          }
        ],
        customFields: { no_aju_asuransi: "POL-2026-1044" },
        createdAt: "2026-11-08T10:15:00Z",
        updatedAt: "2026-11-22T16:10:00Z"
      },
      {
        id: "shp-3",
        noOrder: "26003",
        tahun: 2026,
        bulan: "",
        userPemberiKerja: "Bpk. Darmawan (SCM)",
        cnee: "PT. NUSANTARA ELEKTRONIK MAJU",
        noInv: "INV-SH-2026/881",
        noBl: "COSU6391827410",
        tglBl: "2026-12-03",
        eta: eta1,
        status: "SPPB",
        noAju: "000020-010293-20261208-008812",
        doStatus: "Release",
        ppjk: "PT. BOKA TRANS MARITIM",
        vessel: "MV. COSCO JAKARTA / V.119W",
        pol: "NANSHA, CHINA",
        pod: "JAKARTA",
        acceptDocDate: "2026-12-04",
        receivedDocDate: "2026-12-05",
        deliveryDate: "",
        workType: "Customs Clearance + Trucking",
        vendor: "PT. ARTHA LOGISTIK PRIMA",
        containers: [
          {
            id: "cnt-301",
            shipmentId: "shp-3",
            noContainer: "CBHU8819204",
            ukuran: "40ft",
            noSeal: "CS991021",
            pkgsCount: 310,
            pkgsUnit: "Cartons",
            kgs: 12400,
            cbm: 58,
            qty: 1
          },
          {
            id: "cnt-302",
            shipmentId: "shp-3",
            noContainer: "CBHU8819205",
            ukuran: "40ft",
            noSeal: "CS991022",
            pkgsCount: 280,
            pkgsUnit: "Cartons",
            kgs: 11100,
            cbm: 52.2,
            qty: 1
          }
        ],
        items: [
          {
            id: "itm-301",
            shipmentId: "shp-3",
            urutan: 1,
            description: "Smart Inverter Power Board PCB Assembly",
            hsCode: "8537.10.99",
            pkgs: "350 Cartons",
            grossWeight: 13200,
            cbm: 62,
            keterangan: "Anti-static packaging"
          },
          {
            id: "itm-302",
            shipmentId: "shp-3",
            urutan: 2,
            description: "Aluminum Heat Sink Extrusion Profile",
            hsCode: "7604.29.90",
            pkgs: "240 Cartons",
            grossWeight: 10300,
            cbm: 48.2,
            keterangan: "Strapped on pallets"
          }
        ],
        customFields: { no_aju_asuransi: "POL-2026-1188" },
        createdAt: "2026-12-07T11:00:00Z",
        updatedAt: "2026-12-11T14:20:00Z"
      },
      {
        id: "shp-4",
        noOrder: "26004",
        tahun: 2026,
        bulan: "",
        userPemberiKerja: "Ibu Novi (Exim)",
        cnee: "PT. SINAR TEKSTIL MANDIRI",
        noInv: "INV-NS-2026/409",
        noBl: "OOLU2719044120",
        tglBl: "2026-12-05",
        eta: eta2,
        status: "SPJM",
        noAju: "000020-010293-20261210-009105",
        doStatus: "On Proses",
        ppjk: "PT. BOKA TRANS MARITIM",
        vessel: "MV. OOCL INDONESIA / V.042S",
        pol: "QINGDAO, CHINA",
        pod: "SEMARANG",
        acceptDocDate: "2026-12-06",
        receivedDocDate: "2026-12-07",
        deliveryDate: "",
        workType: "Customs Clearance (Jalur Merah)",
        vendor: "PT. SEMARANG PORT TRANS",
        containers: [
          {
            id: "cnt-401",
            shipmentId: "shp-4",
            noContainer: "OOLU7712093",
            ukuran: "40ft",
            noSeal: "OL441982",
            pkgsCount: 195,
            pkgsUnit: "Roll",
            kgs: 16500,
            cbm: 61.5,
            qty: 1
          }
        ],
        items: [
          {
            id: "itm-401",
            shipmentId: "shp-4",
            urutan: 1,
            description: "Polyester Filament Woven Fabric Dyed",
            hsCode: "5407.52.00",
            pkgs: "195 Roll",
            grossWeight: 16500,
            cbm: 61.5,
            keterangan: "Moisture barrier wrap"
          }
        ],
        customFields: { no_aju_asuransi: "POL-2026-1204" },
        createdAt: "2026-12-10T08:30:00Z",
        updatedAt: "2026-12-11T17:00:00Z"
      },
      {
        id: "shp-5",
        noOrder: "25089",
        tahun: 2025,
        bulan: "Desember",
        userPemberiKerja: "Ibu Clarissa (Import)",
        cnee: "PT. JAVA MESIN INDUSTRI",
        noInv: "INV-NB-2025/991",
        noBl: "MAEU881002914",
        tglBl: "2025-12-01",
        eta: "2025-12-12",
        status: "SELESAI",
        noAju: "000020-010293-20251209-009812",
        doStatus: "Release",
        ppjk: "PT. BOKA TRANS MARITIM",
        vessel: "MV. MAERSK KOBE / V.550E",
        pol: "BUSAN, KOREA",
        pod: "SURABAYA",
        acceptDocDate: "2025-12-03",
        receivedDocDate: "2025-12-04",
        deliveryDate: "2025-12-16",
        workType: "Customs Clearance + Trucking",
        vendor: "CV. SURYA TRANS NUSANTARA",
        containers: [
          {
            id: "cnt-501",
            shipmentId: "shp-5",
            noContainer: "MSKU9901234",
            ukuran: "20ft",
            noSeal: "MK102938",
            pkgsCount: 12,
            pkgsUnit: "Pallet",
            kgs: 9800,
            cbm: 22,
            qty: 1
          }
        ],
        items: [
          {
            id: "itm-501",
            shipmentId: "shp-5",
            urutan: 1,
            description: "Industrial Hydraulic Press Valve Assembly",
            hsCode: "8481.20.90",
            pkgs: "12 Pallet",
            grossWeight: 9800,
            cbm: 22,
            keterangan: "Heavy machinery parts"
          }
        ],
        customFields: { no_aju_asuransi: "POL-2025-8812" },
        createdAt: "2025-12-03T10:00:00Z",
        updatedAt: "2025-12-18T12:00:00Z"
      }
    ],
    kepabeanan: [
      {
        id: "pib-1",
        shipmentId: "shp-1",
        noOrder: "26001",
        cnee: "PT. NUSANTARA ELEKTRONIK MAJU",
        noAju: "000020-010293-20261009-001102",
        respon: "SPPB",
        tglNhi: "",
        nopenPib: "412091",
        tglPib: "2026-10-09",
        tglResponPib: "2026-10-10",
        tglPemeriksaan: "",
        tglNpdDnp: "",
        tglSubmitNpdDnp: "",
        tglSptnp: "",
        tglSppb: "2026-10-11",
        updatedAt: "2026-10-11T15:00:00Z"
      },
      {
        id: "pib-2",
        shipmentId: "shp-2",
        noOrder: "26002",
        cnee: "PT. JAVA MESIN INDUSTRI",
        noAju: "000020-010293-20261112-004418",
        respon: "SPJK",
        tglNhi: "",
        nopenPib: "509182",
        tglPib: "2026-11-12",
        tglResponPib: "2026-11-13",
        tglPemeriksaan: "",
        tglNpdDnp: "2026-11-14",
        tglSubmitNpdDnp: "2026-11-15",
        tglSptnp: "",
        tglSppb: "2026-11-17",
        updatedAt: "2026-11-17T14:20:00Z"
      },
      {
        id: "pib-3",
        shipmentId: "shp-3",
        noOrder: "26003",
        cnee: "PT. NUSANTARA ELEKTRONIK MAJU",
        noAju: "000020-010293-20261208-008812",
        respon: "SPPB",
        tglNhi: "",
        nopenPib: "618902",
        tglPib: "2026-12-08",
        tglResponPib: "2026-12-09",
        tglPemeriksaan: "",
        tglNpdDnp: "",
        tglSubmitNpdDnp: "",
        tglSptnp: "",
        tglSppb: "2026-12-10",
        updatedAt: "2026-12-10T11:30:00Z"
      },
      {
        id: "pib-4",
        shipmentId: "shp-4",
        noOrder: "26004",
        cnee: "PT. SINAR TEKSTIL MANDIRI",
        noAju: "000020-010293-20261210-009105",
        respon: "SPJM",
        tglNhi: "",
        nopenPib: "620114",
        tglPib: "2026-12-10",
        tglResponPib: "2026-12-11",
        tglPemeriksaan: "2026-12-12",
        tglNpdDnp: "",
        tglSubmitNpdDnp: "",
        tglSptnp: "",
        tglSppb: "",
        updatedAt: "2026-12-11T17:00:00Z"
      }
    ],
    suratJalanList: [
      {
        id: "sj-1",
        noSurat: "SJ/26003-A/BOKAMT/XII/2026",
        tanggalSurat: todayStr,
        shipmentId: "shp-3",
        noOrder: "26003",
        containerId: "cnt-301",
        importir: "PT. NUSANTARA ELEKTRONIK MAJU",
        pol: "NANSHA, CHINA",
        vessel: "MV. COSCO JAKARTA / V.119W",
        eta: eta1,
        noAju: "000020-010293-20261208-008812",
        noPolisiTruck: "B 9412 UXZ",
        noContainer: "CBHU8819204",
        noSeal: "CS991021",
        noBl: "COSU6391827410",
        party: "1x40ft",
        pkgsSummary: "310 Cartons",
        gwSummary: "12400 KGS",
        cbmSummary: "58.0 CBM",
        warehouseId: "wh-1",
        tujuanBongkarNama: "Gudang Utama Cikarang (Cikarang Dry Port)",
        tujuanBongkarAlamat: "Kawasan Industri Jababeka Tahap III, Jl. Tekno Boulevard Blok B2 No. 14, Cikarang, Bekasi 17530",
        tujuanBongkarPic: "Bpk. Hendra Kusuma (0812-8840-1122)",
        items: [
          {
            description: "Smart Inverter Power Board PCB Assembly",
            hsCode: "8537.10.99",
            pkgs: "200 Cartons",
            grossWeight: "7200",
            cbm: "33.0",
            keterangan: "Container 1/2"
          },
          {
            description: "Aluminum Heat Sink Extrusion Profile",
            hsCode: "7604.29.90",
            pkgs: "110 Cartons",
            grossWeight: "5200",
            cbm: "25.0",
            keterangan: "Palletized"
          },
          { description: "", hsCode: "", pkgs: "", grossWeight: "", cbm: "", keterangan: "" },
          { description: "", hsCode: "", pkgs: "", grossWeight: "", cbm: "", keterangan: "" },
          { description: "", hsCode: "", pkgs: "", grossWeight: "", cbm: "", keterangan: "" }
        ],
        pengirim: "PT. BOKA TRANS MARITIM",
        supirTruck: "Suherman",
        penerima: "Bpk. Hendra Kusuma",
        createdBy: "System",
        createdAt: "2026-12-11T14:45:00Z"
      }
    ],
    invoices: [
      {
        id: "inv-1",
        docType: "INVOICE",
        noInvoice: "INV/BKM/XI/2026/002",
        tanggalInvoice: "2026-11-22",
        jatuhTempo: "2026-12-06",
        shipmentId: "shp-2",
        noOrder: "26002",
        refNoInvoice: "INV-NB-2026/312",
        refDate: "2026-11-04",
        noBl: "MAEU908172635",
        noAju: "000020-010293-20261112-004418",
        vessel: "MV. MAERSK SENTOSA / V.644E",
        pol: "NINGBO, CHINA",
        pod: "SURABAYA",
        cargoType: "FCL (1x20ft)",
        gwKgs: "11.800 KGS",
        cbm: "26.4 CBM",
        party: "1x20ft",
        billingId: "C-0002",
        cnee: "PT. JAVA MESIN INDUSTRI",
        npwp: "03.671.228.5-614.000",
        alamatCnee: "Kawasan Industri SIER, Jl. Rungkut Industri III No. 27, Surabaya 60293",
        shippingCnee: "PT. JAVA MESIN INDUSTRI",
        shippingAddress: "Kawasan Industri SIER, Jl. Rungkut Industri III No. 27, Surabaya 60293",
        currency: "IDR",
        items: [
          {
            id: "inv-itm-1",
            deskripsi: "Jasa Customs Clearance Import (PPJK) 1x20ft",
            kategori: "Jasa Import / Clearance",
            qty: 1,
            satuan: "Job",
            hargaSatuan: 35e5,
            jumlah: 35e5
          },
          {
            id: "inv-itm-2",
            deskripsi: "Trucking Trailer Surabaya Port - SIER Rungkut",
            kategori: "Trucking & Handling",
            qty: 1,
            satuan: "Rit",
            hargaSatuan: 275e4,
            jumlah: 275e4
          },
          {
            id: "inv-itm-3",
            deskripsi: "Biaya Penebusan DO & Admin Pelayaran (Reimbursement)",
            kategori: "Reimbursement",
            qty: 1,
            satuan: "Doc",
            hargaSatuan: 185e4,
            jumlah: 185e4
          }
        ],
        subtotal: 81e5,
        ppnRate: 1.1,
        ppnAmount: 89100,
        pph23Rate: 2,
        pph23Amount: 125e3,
        grandTotal: 8064100,
        status: "UNPAID",
        bankCompanyName: "PT. BOKA TRANS MARITIM",
        bankName: "Bank Mandiri KCP Sunter",
        bankAddress: "Jl. Yos Sudarso Kav. 88, Sunter Jaya, Jakarta Utara 14350",
        bankAccountNumber: "120-00-8841299-1",
        makerName: "System",
        signatureUrl: "",
        stampUrl: "",
        billingNote: "Mohon melakukan pembayaran sebelum tanggal jatuh tempo sesuai nominal tagihan.",
        catatan: "Bukti transfer harap dikirimkan ke email exim@bokatrans.com dengan mencantumkan No. Invoice.",
        createdBy: "System",
        createdAt: "2026-11-22T16:15:00Z"
      }
    ],
    activityLogs: [
      {
        id: "log-1",
        timestamp: "2026-12-11T17:00:00Z",
        dateStr: "2026-12-11",
        timeStr: "17:00:00",
        username: "system",
        userName: "Inisialisasi Sistem",
        role: "super_admin",
        module: "Kepabeanan (PIB)",
        action: "UPDATE",
        details: "Update respon PIB No. Order 26004 menjadi SPJM (Pemeriksaan 12 Des 2026)"
      },
      {
        id: "log-2",
        timestamp: "2026-12-11T14:45:00Z",
        dateStr: "2026-12-11",
        timeStr: "14:45:00",
        username: "system",
        userName: "Inisialisasi Sistem",
        role: "super_admin",
        module: "Surat Jalan",
        action: "CREATE",
        details: "Terbitkan Surat Jalan SJ/26003-A/BOKAMT/XII/2026 untuk CBHU8819204"
      }
    ],
    accounting: createDefaultAccountingConfig()
  };
}

// server/storage.ts
function mergeDatabases(jsonDb, mysqlDb) {
  const mergeList = (jsonList, mysqlList, getId, preferJson = true, richer) => {
    const result = /* @__PURE__ */ new Map();
    const order = [];
    const add = (item) => {
      const key = getId(item);
      if (!result.has(key)) order.push(key);
      result.set(key, item);
    };
    (jsonList || []).forEach(add);
    (mysqlList || []).forEach((item) => {
      const key = getId(item);
      if (!result.has(key)) {
        add(item);
        return;
      }
      if (richer) {
        const current = result.get(key);
        if (richer(item) > richer(current)) {
          result.set(key, item);
          return;
        }
        if (richer(item) < richer(current)) return;
      }
      if (!preferJson) result.set(key, item);
    });
    return order.map((key) => result.get(key));
  };
  const updatedAt = (value) => {
    const time = Date.parse(String(value || ""));
    return Number.isNaN(time) ? 0 : time;
  };
  const mergeTimestamped = (jsonList, mysqlList, richer) => {
    const result = /* @__PURE__ */ new Map();
    const order = [];
    const add = (item) => {
      if (!result.has(item.id)) order.push(item.id);
      result.set(item.id, item);
    };
    (jsonList || []).forEach(add);
    (mysqlList || []).forEach((item) => {
      const current = result.get(item.id);
      if (!current) {
        add(item);
        return;
      }
      const mysqlTime = updatedAt(item.updatedAt);
      const jsonTime = updatedAt(current.updatedAt);
      if (mysqlTime > jsonTime) {
        result.set(item.id, item);
        return;
      }
      if (mysqlTime === jsonTime && richer && richer(item) > richer(current)) {
        result.set(item.id, item);
      }
    });
    return order.map((key) => result.get(key));
  };
  const byId = (item) => item.id;
  const logs = mergeList(jsonDb.activityLogs, mysqlDb.activityLogs, byId);
  logs.sort((a, b) => updatedAt(b.timestamp) - updatedAt(a.timestamp));
  const fillScore = (item) => Object.values(item).filter(
    (value) => value !== null && value !== void 0 && String(value).trim() !== ""
  ).length;
  const userScore = (user) => fillScore(user) + (user.passwordHash ? 10 : 0) + (user.salt ? 5 : 0);
  return {
    ...mysqlDb,
    users: mergeList(jsonDb.users, mysqlDb.users, byId, true, userScore),
    shipments: mergeTimestamped(jsonDb.shipments, mysqlDb.shipments),
    planShipments: mergeTimestamped(jsonDb.planShipments, mysqlDb.planShipments, fillScore),
    kepabeanan: mergeTimestamped(jsonDb.kepabeanan, mysqlDb.kepabeanan),
    suratJalanList: mergeTimestamped(jsonDb.suratJalanList, mysqlDb.suratJalanList, fillScore),
    invoices: mergeTimestamped(jsonDb.invoices, mysqlDb.invoices, fillScore),
    alamatGudang: mergeList(jsonDb.alamatGudang, mysqlDb.alamatGudang, byId, true, fillScore),
    activityLogs: logs.slice(0, 250)
  };
}
var PRIMARY_DATA_DIR = path.resolve(process.cwd(), "data");
var PRIMARY_DB_FILE = path.join(PRIMARY_DATA_DIR, "cms-db.json");
var FALLBACK_DATA_DIR = path.join(os.tmpdir(), "bokatrans-cms-data");
function isDirWritable(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.accessSync(dirPath, fs.constants.R_OK | fs.constants.W_OK);
    const dbCandidate = path.join(dirPath, "cms-db.json");
    if (fs.existsSync(dbCandidate)) {
      fs.accessSync(dbCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
    const secretCandidate = path.join(dirPath, ".session-secret");
    if (fs.existsSync(secretCandidate)) {
      fs.accessSync(secretCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
    return true;
  } catch {
    return false;
  }
}
var activeDataDir = isDirWritable(PRIMARY_DATA_DIR) ? PRIMARY_DATA_DIR : FALLBACK_DATA_DIR;
var activeDbFile = path.join(activeDataDir, "cms-db.json");
if (activeDataDir !== PRIMARY_DATA_DIR) {
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    if (!fs.existsSync(activeDbFile) && fs.existsSync(PRIMARY_DB_FILE)) {
      fs.copyFileSync(PRIMARY_DB_FILE, activeDbFile);
    }
  } catch {
  }
}
var mysqlConfig = null;
var mysqlPool = null;
var mysqlPoolPromise = null;
var mysqlStartupError = null;
var mysqlNextRetryAt = 0;
var writeQueue = Promise.resolve();
var lastConnectedDatabase = null;
var MYSQL_RETRY_COOLDOWN_MS = 3e4;
function formatMysqlError(err) {
  const e = err;
  if (e?.code === "ENOTFOUND") {
    return "Host MySQL tidak ditemukan (ENOTFOUND). Periksa kembali nilai MYSQL_HOST di Environment Variables / Secrets.";
  }
  if (e?.code === "ECONNREFUSED") {
    return "Layanan MySQL di server tidak berjalan (ECONNREFUSED). MYSQL_HOST/MYSQL_PORT sudah benar \u2014 nyalakan ulang layanan MySQL dari WHM \u2192 SQL Services, lalu aplikasi akan menyambung otomatis.";
  }
  if (e?.code === "ETIMEDOUT" || e?.code === "CONNECT_TIMEOUT") {
    return "Koneksi ke MySQL timeout. Pastikan host MySQL mengizinkan koneksi dari server aplikasi.";
  }
  if (e?.code === "ER_ACCESS_DENIED_ERROR") {
    return "Akses MySQL ditolak (ER_ACCESS_DENIED_ERROR). Periksa MYSQL_USER, MYSQL_PASSWORD, dan hak akses database.";
  }
  if (e?.code === "ER_BAD_DB_ERROR") {
    return "Database MySQL tidak ditemukan (ER_BAD_DB_ERROR). Periksa nama MYSQL_DATABASE.";
  }
  return e?.message || "Gagal terhubung ke server MySQL.";
}
function sanitizeOptionArray(values, uppercase = false) {
  if (!Array.isArray(values)) return [];
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const raw of values) {
    if (typeof raw !== "string") continue;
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
function buildSeededFieldOptions(shipments, existing) {
  const defaults = createInitialSnapshot().settings.shipmentFieldOptions;
  if (existing) {
    return {
      users: Array.isArray(existing.users) ? sanitizeOptionArray(existing.users) : defaults.users,
      ppjk: Array.isArray(existing.ppjk) ? sanitizeOptionArray(existing.ppjk) : defaults.ppjk,
      pods: Array.isArray(existing.pods) ? sanitizeOptionArray(existing.pods, true) : defaults.pods,
      workTypes: Array.isArray(existing.workTypes) ? sanitizeOptionArray(existing.workTypes) : defaults.workTypes,
      vendors: Array.isArray(existing.vendors) ? sanitizeOptionArray(existing.vendors) : defaults.vendors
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
      s.workType.split(",").map((w) => w.trim()).filter(Boolean).forEach((w) => workTypes.push(w));
    }
  }
  return {
    users: sanitizeOptionArray(users),
    ppjk: sanitizeOptionArray(ppjk),
    pods: sanitizeOptionArray(pods, true),
    workTypes: sanitizeOptionArray(workTypes),
    vendors: sanitizeOptionArray(vendors)
  };
}
function sanitizeInvoiceTaxList(arr) {
  if (!Array.isArray(arr)) return [];
  const result = [];
  const seenIds = /* @__PURE__ */ new Set();
  for (let i = 0; i < arr.length; i++) {
    const raw = arr[i];
    if (!raw || typeof raw !== "object") continue;
    const rateNum = Number(raw.rate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) continue;
    const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : `${rateNum}%`;
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `tax-${i}-${rateNum}`;
    if (seenIds.has(id)) {
      id = `${id}-${i}`;
    }
    seenIds.add(id);
    result.push({ id, rate: rateNum, label });
  }
  return result;
}
function buildInvoiceNoteOptions(existing) {
  const defaults = createInitialSnapshot().settings.invoiceNoteOptions;
  const sanitize = (values, fallback) => Array.isArray(values) ? [
    ...new Set(
      values.filter((value) => typeof value === "string").map((value) => value.trim()).filter(Boolean)
    )
  ] : fallback;
  return {
    billingNoteOptions: sanitize(existing?.billingNoteOptions, defaults.billingNoteOptions),
    catatanOptions: sanitize(existing?.catatanOptions, defaults.catatanOptions)
  };
}
function buildInvoiceServiceOptions(existing) {
  const defaults = createInitialSnapshot().settings.invoiceServiceOptions;
  const sanitize = (values, fallback) => Array.isArray(values) ? [
    ...new Set(
      values.filter((value) => typeof value === "string").map((value) => value.trim()).filter(Boolean)
    )
  ] : fallback;
  return {
    salesOptions: sanitize(existing?.salesOptions, defaults.salesOptions),
    purchaseOptions: sanitize(existing?.purchaseOptions, defaults.purchaseOptions)
  };
}
function buildInvoiceTaxOptions(existing) {
  const defaults = createInitialSnapshot().settings.invoiceTaxOptions;
  if (existing && typeof existing === "object") {
    return {
      ppnOptions: Array.isArray(existing.ppnOptions) ? sanitizeInvoiceTaxList(existing.ppnOptions) : defaults.ppnOptions,
      pph23Options: Array.isArray(existing.pph23Options) ? sanitizeInvoiceTaxList(existing.pph23Options) : defaults.pph23Options
    };
  }
  return defaults;
}
function buildAccountingConfig(existing) {
  const defaults = createDefaultAccountingConfig();
  if (!existing || typeof existing !== "object") return defaults;
  const arr = (value, fallback) => Array.isArray(value) ? value : fallback;
  const str = (value, fallback) => typeof value === "string" && value.trim() ? value : fallback;
  const num = (value, fallback) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const bool = (value, fallback) => typeof value === "boolean" ? value : fallback;
  return {
    coa: arr(existing.coa, defaults.coa).map((a) => ({
      ...a,
      id: str(a.id, `coa-${a.kode}`),
      saldoAwal: num(a.saldoAwal, 0),
      kasBank: bool(a.kasBank, false),
      aktif: bool(a.aktif, true),
      updatedAt: str(a.updatedAt, defaults.updatedAt)
    })),
    customers: arr(existing.customers, defaults.customers),
    vendors: arr(existing.vendors, defaults.vendors),
    cashBank: arr(existing.cashBank, []),
    journals: arr(existing.journals, []).map((j) => ({
      ...j,
      lines: arr(j.lines, [])
    })),
    hppRules: arr(existing.hppRules, defaults.hppRules).map((r) => ({
      ...r,
      prioritas: num(r.prioritas, 100),
      aktif: bool(r.aktif, true)
    })),
    taxProfiles: arr(existing.taxProfiles, defaults.taxProfiles).map((t) => ({
      ...t,
      tarif: num(t.tarif, 0),
      aktif: bool(t.aktif, true)
    })),
    fiscalAdjustments: arr(existing.fiscalAdjustments, defaults.fiscalAdjustments).map((f) => ({
      ...f,
      nominal: num(f.nominal, 0)
    })),
    defaultAccounts: { ...defaults.defaultAccounts, ...existing.defaultAccounts ?? {} },
    fiscal: { ...defaults.fiscal, ...existing.fiscal ?? {} },
    updatedAt: str(existing.updatedAt, defaults.updatedAt)
  };
}
function normalizeLoadedDatabase(parsed) {
  const baseSnapshot = createInitialSnapshot();
  const shipments = Array.isArray(parsed.shipments) ? parsed.shipments : baseSnapshot.shipments;
  const legacySettings = { ...parsed.settings || {} };
  delete legacySettings.gasWebAppUrl;
  delete legacySettings.autoSyncGoogleSheet;
  const { alamatPenagihan: legacyAlamatPenagihan, ...rest } = parsed;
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
      notifConfig: buildNotifConfig(parsed.settings?.notifConfig)
    },
    accounting: migrateBillingPartiesToCustomers(
      buildAccountingConfig(parsed.accounting),
      legacyAlamatPenagihan
    ),
    users: Array.isArray(parsed.users) ? parsed.users : []
  };
}
function migrateBillingPartiesToCustomers(config, legacy) {
  if (!Array.isArray(legacy) || legacy.length === 0) return config;
  const normalize = (value) => value.trim().toLowerCase().replace(/\s+/g, " ");
  const byName = /* @__PURE__ */ new Map();
  config.customers.forEach((c, idx) => {
    const key = normalize(c.nama || "");
    if (key) byName.set(key, idx);
  });
  const customers = [...config.customers];
  const additions = [];
  for (const row of legacy) {
    const nama = String(row?.cnee ?? "").trim();
    if (!nama) continue;
    const npwp = String(row?.npwp ?? "").trim();
    const alamat = String(row?.alamatCnee ?? "").trim();
    const key = normalize(nama);
    const existingIndex = byName.get(key);
    if (existingIndex !== void 0) {
      const existing = customers[existingIndex];
      if (!existing.npwp && npwp || !existing.alamat && alamat) {
        customers[existingIndex] = {
          ...existing,
          npwp: existing.npwp || npwp,
          alamat: existing.alamat || alamat
        };
      }
      continue;
    }
    byName.set(key, customers.length + additions.length);
    additions.push({
      id: `C-${crypto.randomUUID().slice(0, 8)}`,
      kode: `C-${String(customers.length + additions.length + 1).padStart(4, "0")}`,
      nama,
      npwp,
      alamat,
      terminHari: 30,
      aktif: true,
      updatedAt: config.updatedAt
    });
  }
  if (additions.length === 0 && customers.every((c, i) => c === config.customers[i])) return config;
  return { ...config, customers: [...customers, ...additions] };
}
function loadJsonDatabase() {
  if (!fs.existsSync(activeDataDir)) {
    fs.mkdirSync(activeDataDir, { recursive: true });
  }
  const sourceFile = fs.existsSync(activeDbFile) ? activeDbFile : fs.existsSync(PRIMARY_DB_FILE) ? PRIMARY_DB_FILE : null;
  if (!sourceFile) {
    const initial = {
      ...createInitialSnapshot(),
      users: []
    };
    try {
      fs.writeFileSync(activeDbFile, JSON.stringify(initial, null, 2), "utf8");
    } catch {
    }
    return initial;
  }
  try {
    const raw = fs.readFileSync(sourceFile, "utf8");
    const parsed = JSON.parse(raw);
    return normalizeLoadedDatabase(parsed);
  } catch {
    return {
      ...createInitialSnapshot(),
      users: []
    };
  }
}
function saveJsonDatabase(db2) {
  const payload = JSON.stringify(db2, null, 2);
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    fs.writeFileSync(activeDbFile, payload, "utf8");
  } catch {
    activeDataDir = FALLBACK_DATA_DIR;
    activeDbFile = path.join(FALLBACK_DATA_DIR, "cms-db.json");
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true });
    }
    fs.writeFileSync(activeDbFile, payload, "utf8");
  }
}
async function batchReplaceTable(conn, tableName, columns, rows) {
  await conn.query(`DELETE FROM ${tableName}`);
  if (rows.length === 0) return;
  const colList = columns.join(", ");
  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    await conn.query(`INSERT INTO ${tableName} (${colList}) VALUES ?`, [chunk]);
  }
}
async function writeDatabaseToMysql(pool, db2) {
  const conn = await pool.getConnection();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `REPLACE INTO cms_settings (id, app_title, company_name, config_json, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [
        1,
        db2.settings.appTitle || "BOKATRANS CMS",
        db2.settings.companyName || "",
        JSON.stringify(db2.settings),
        nowIso
      ]
    );
    await batchReplaceTable(
      conn,
      "cms_users",
      [
        "id",
        "name",
        "username",
        "role",
        "active",
        "permissions_json",
        "crud_permissions_json",
        "password_hash",
        "salt",
        "created_at",
        "sort_order"
      ],
      db2.users.map((u, idx) => [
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
        idx
      ])
    );
    await batchReplaceTable(
      conn,
      "cms_plan_shipments",
      [
        "id",
        "no_urut",
        "nama_importir",
        "no_invoice",
        "no_bl",
        "pod",
        "eta",
        "payload_json",
        "created_at",
        "sort_order"
      ],
      db2.planShipments.map((p, idx) => [
        p.id,
        Number(p.noUrut) || 0,
        p.namaImportir || "",
        p.noInvoice || "",
        p.noBl || "",
        p.pod || "",
        p.eta || "",
        JSON.stringify(p),
        p.createdAt || nowIso,
        idx
      ])
    );
    const containerRows = [];
    const itemRows = [];
    const shipmentRows = db2.shipments.map((s, idx) => {
      (s.containers || []).forEach((c, cIdx) => {
        containerRows.push([
          c.id,
          s.id,
          c.noContainer || "",
          c.ukuran || "",
          c.noSeal || "",
          Number(c.pkgsCount) || 0,
          c.pkgsUnit || "",
          Number(c.kgs) || 0,
          Number(c.cbm) || 0,
          Number(c.qty) || 1,
          cIdx
        ]);
      });
      (s.items || []).forEach((it, iIdx) => {
        itemRows.push([
          it.id,
          s.id,
          Number(it.urutan) || iIdx + 1,
          it.description || "",
          it.hsCode || "",
          it.pkgs || "",
          Number(it.grossWeight) || 0,
          Number(it.cbm) || 0,
          it.keterangan || "",
          iIdx
        ]);
      });
      return [
        s.id,
        s.noOrder || "",
        Number(s.tahun) || (/* @__PURE__ */ new Date()).getFullYear(),
        s.bulan || "",
        s.cnee || "",
        s.noInv || "",
        s.noBl || "",
        s.eta || "",
        s.status || "DRAFT",
        s.noAju || "",
        JSON.stringify(s),
        s.createdAt || nowIso,
        s.updatedAt || nowIso,
        idx
      ];
    });
    await batchReplaceTable(
      conn,
      "cms_shipments",
      [
        "id",
        "no_order",
        "tahun",
        "bulan",
        "cnee",
        "no_inv",
        "no_bl",
        "eta",
        "status",
        "no_aju",
        "payload_json",
        "created_at",
        "updated_at",
        "sort_order"
      ],
      shipmentRows
    );
    await batchReplaceTable(
      conn,
      "cms_shipment_containers",
      [
        "id",
        "shipment_id",
        "no_container",
        "ukuran",
        "no_seal",
        "pkgs_count",
        "pkgs_unit",
        "kgs",
        "cbm",
        "qty",
        "sort_order"
      ],
      containerRows
    );
    await batchReplaceTable(
      conn,
      "cms_shipment_items",
      [
        "id",
        "shipment_id",
        "urutan",
        "description",
        "hs_code",
        "pkgs",
        "gross_weight",
        "cbm",
        "keterangan",
        "sort_order"
      ],
      itemRows
    );
    await batchReplaceTable(
      conn,
      "cms_kepabeanan",
      [
        "id",
        "shipment_id",
        "no_order",
        "cnee",
        "no_aju",
        "respon",
        "nopen_pib",
        "payload_json",
        "updated_at",
        "sort_order"
      ],
      db2.kepabeanan.map((k, idx) => [
        k.id,
        k.shipmentId || "",
        k.noOrder || "",
        k.cnee || "",
        k.noAju || "",
        k.respon || "",
        k.nopenPib || "",
        JSON.stringify(k),
        k.updatedAt || nowIso,
        idx
      ])
    );
    await batchReplaceTable(
      conn,
      "cms_surat_jalan",
      [
        "id",
        "no_surat",
        "tanggal_surat",
        "shipment_id",
        "no_order",
        "importir",
        "no_container",
        "payload_json",
        "created_at",
        "sort_order"
      ],
      db2.suratJalanList.map((sj, idx) => [
        sj.id,
        sj.noSurat || "",
        sj.tanggalSurat || "",
        sj.shipmentId || "",
        sj.noOrder || "",
        sj.importir || "",
        sj.noContainer || "",
        JSON.stringify(sj),
        sj.createdAt || nowIso,
        idx
      ])
    );
    await batchReplaceTable(
      conn,
      "cms_invoices",
      [
        "id",
        "doc_type",
        "no_invoice",
        "tanggal_invoice",
        "jatuh_tempo",
        "shipment_id",
        "no_order",
        "cnee",
        "currency",
        "grand_total",
        "status",
        "payload_json",
        "created_at",
        "sort_order"
      ],
      db2.invoices.map((inv, idx) => [
        inv.id,
        inv.docType || "INVOICE",
        inv.noInvoice || "",
        inv.tanggalInvoice || "",
        inv.jatuhTempo || "",
        inv.shipmentId || "",
        inv.noOrder || "",
        inv.cnee || "",
        inv.currency || "IDR",
        Number(inv.grandTotal) || 0,
        inv.status || "DRAFT",
        JSON.stringify(inv),
        inv.createdAt || nowIso,
        idx
      ])
    );
    await batchReplaceTable(
      conn,
      "cms_alamat_gudang",
      ["id", "no_urut", "nama_gudang", "alamat_lengkap", "pic", "no_tlp", "sort_order"],
      db2.alamatGudang.map((ag, idx) => [
        ag.id,
        Number(ag.noUrut) || 0,
        ag.namaGudang || "",
        ag.alamatLengkap || "",
        ag.pic || "",
        ag.noTlp || "",
        idx
      ])
    );
    await batchReplaceTable(
      conn,
      "cms_accounting_config",
      ["id", "payload_json", "updated_at", "sort_order"],
      [
        [
          "accounting-config",
          JSON.stringify(db2.accounting ?? createDefaultAccountingConfig()),
          db2.accounting?.updatedAt || nowIso,
          0
        ]
      ]
    );
    await batchReplaceTable(
      conn,
      "cms_activity_logs",
      [
        "id",
        "timestamp",
        "date_str",
        "time_str",
        "username",
        "user_name",
        "role",
        "module",
        "action",
        "details",
        "sort_order"
      ],
      db2.activityLogs.map((log, idx) => [
        log.id,
        log.timestamp || nowIso,
        log.dateStr || "",
        log.timeStr || "",
        log.username || "",
        log.userName || "",
        log.role || "user",
        log.module || "",
        log.action || "UPDATE",
        log.details || "",
        idx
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
async function loadDatabaseFromMysql(pool) {
  const [settingsRows] = await pool.query(
    "SELECT config_json FROM cms_settings WHERE id = 1 LIMIT 1"
  );
  if (settingsRows.length === 0) {
    const initial = {
      ...createInitialSnapshot(),
      users: []
    };
    await writeDatabaseToMysql(pool, initial);
    return initial;
  }
  const settings = JSON.parse(String(settingsRows[0].config_json));
  const [userRows] = await pool.query(
    "SELECT id, name, username, role, active, permissions_json, crud_permissions_json, password_hash, salt, created_at FROM cms_users ORDER BY sort_order ASC"
  );
  const users = userRows.map((row) => {
    const role = String(row.role);
    const rawPerms = JSON.parse(String(row.permissions_json || "[]"));
    const rawCrud = row.crud_permissions_json ? JSON.parse(String(row.crud_permissions_json)) : void 0;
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
      createdAt: String(row.created_at)
    };
  });
  const [planRows] = await pool.query(
    "SELECT payload_json FROM cms_plan_shipments ORDER BY sort_order ASC"
  );
  const planShipments = planRows.map((r) => JSON.parse(String(r.payload_json)));
  const [shipmentRows] = await pool.query(
    "SELECT payload_json FROM cms_shipments ORDER BY sort_order ASC"
  );
  const shipments = shipmentRows.map((r) => JSON.parse(String(r.payload_json)));
  const [kepRows] = await pool.query(
    "SELECT payload_json FROM cms_kepabeanan ORDER BY sort_order ASC"
  );
  const kepabeanan = kepRows.map((r) => JSON.parse(String(r.payload_json)));
  const [sjRows] = await pool.query(
    "SELECT payload_json FROM cms_surat_jalan ORDER BY sort_order ASC"
  );
  const suratJalanList = sjRows.map((r) => JSON.parse(String(r.payload_json)));
  const [invRows] = await pool.query(
    "SELECT payload_json FROM cms_invoices ORDER BY sort_order ASC"
  );
  const invoices = invRows.map((r) => JSON.parse(String(r.payload_json)));
  const [agRows] = await pool.query(
    "SELECT id, no_urut, nama_gudang, alamat_lengkap, pic, no_tlp FROM cms_alamat_gudang ORDER BY sort_order ASC"
  );
  const alamatGudang = agRows.map((r) => ({
    id: String(r.id),
    noUrut: Number(r.no_urut) || 0,
    namaGudang: String(r.nama_gudang || ""),
    alamatLengkap: String(r.alamat_lengkap || ""),
    pic: String(r.pic || ""),
    noTlp: String(r.no_tlp || "")
  }));
  const [apRows] = await pool.query(
    "SELECT id, no_urut, cnee, npwp, alamat_cnee FROM cms_alamat_penagihan ORDER BY sort_order ASC"
  ).catch(() => [[]]);
  const legacyAlamatPenagihan = apRows.map((r) => ({
    id: String(r.id),
    noUrut: Number(r.no_urut) || 0,
    cnee: String(r.cnee || ""),
    npwp: String(r.npwp || ""),
    alamatCnee: String(r.alamat_cnee || "")
  }));
  const [accCfgRows] = await pool.query(
    "SELECT payload_json FROM cms_accounting_config ORDER BY sort_order ASC LIMIT 1"
  );
  const accounting = accCfgRows.length ? JSON.parse(String(accCfgRows[0].payload_json)) : void 0;
  const [logRows] = await pool.query(
    "SELECT id, timestamp, date_str, time_str, username, user_name, role, module, action, details FROM cms_activity_logs ORDER BY sort_order ASC"
  );
  const activityLogs = logRows.map((r) => ({
    id: String(r.id),
    timestamp: String(r.timestamp || ""),
    dateStr: String(r.date_str || ""),
    timeStr: String(r.time_str || ""),
    username: String(r.username || ""),
    userName: String(r.user_name || ""),
    role: String(r.role || "user"),
    module: String(r.module || ""),
    action: String(r.action || "UPDATE"),
    details: String(r.details || "")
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
    accounting,
    activityLogs,
    users
  });
}
function createMysqlPool(config) {
  return mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    connectTimeout: 5e3,
    enableKeepAlive: true,
    charset: "utf8mb4",
    ...config.ssl ? { ssl: { rejectUnauthorized: true } } : {}
  });
}
async function connectMysql(seed) {
  if (!mysqlConfig) return null;
  if (mysqlPoolPromise) return mysqlPoolPromise;
  if (mysqlPool && lastConnectedDatabase) {
    return { pool: mysqlPool, database: lastConnectedDatabase };
  }
  if (mysqlPool && mysqlPoolPromise === null && !lastConnectedDatabase) {
    const existing = await loadDatabaseFromMysql(mysqlPool);
    lastConnectedDatabase = existing;
    return { pool: mysqlPool, database: existing };
  }
  if (Date.now() < mysqlNextRetryAt) return null;
  mysqlPoolPromise = (async () => {
    let candidatePool = null;
    try {
      candidatePool = createMysqlPool(mysqlConfig);
      for (const ddl of MYSQL_DDL_STATEMENTS) {
        await candidatePool.query(ddl);
      }
      const existing = await loadDatabaseFromMysql(candidatePool);
      const mysqlIsEmpty = existing.users.length === 0 && existing.shipments.length === 0;
      const chosen = mysqlIsEmpty ? seed : mergeDatabases(seed, existing);
      await writeDatabaseToMysql(candidatePool, chosen);
      mysqlPool = candidatePool;
      lastConnectedDatabase = chosen;
      mysqlStartupError = null;
      mysqlNextRetryAt = 0;
      console.log(
        `[Storage] Terhubung ke MySQL (${maskHost(mysqlConfig.host)}:${mysqlConfig.port}/${mysqlConfig.database})`
      );
      return { pool: candidatePool, database: chosen };
    } catch (err) {
      mysqlStartupError = formatMysqlError(err);
      mysqlPool = null;
      lastConnectedDatabase = null;
      mysqlNextRetryAt = Date.now() + MYSQL_RETRY_COOLDOWN_MS;
      if (candidatePool) {
        await candidatePool.end().catch(() => {
        });
      }
      console.warn(`[Storage] Koneksi MySQL gagal (${mysqlStartupError}).`);
      return null;
    } finally {
      mysqlPoolPromise = null;
    }
  })();
  return mysqlPoolPromise;
}
async function ensureMysqlPool(seed) {
  const result = await ensureMysqlConnection(seed);
  return result?.pool ?? null;
}
async function ensureMysqlConnection(seed) {
  if (mysqlPool && lastConnectedDatabase) {
    return { pool: mysqlPool, database: lastConnectedDatabase };
  }
  if (!mysqlConfig) return null;
  if (mysqlPoolPromise) return mysqlPoolPromise;
  if (Date.now() < mysqlNextRetryAt) return null;
  return connectMysql(seed);
}
async function initStorage() {
  mysqlConfig = getMysqlConfigFromEnv(process.env);
  mysqlStartupError = null;
  mysqlNextRetryAt = 0;
  const localSnapshot = loadJsonDatabase();
  if (mysqlConfig) {
    const connected = await connectMysql(localSnapshot);
    if (connected) return connected.database;
    console.warn(
      `[Storage] Server beralih sementara ke mode file JSON lokal (${activeDbFile}).`
    );
  } else {
    console.log(`[Storage] Menggunakan mode file JSON lokal (${activeDbFile})`);
  }
  return localSnapshot;
}
async function resolveStoragePersistentSecret(metaKey, envVarName, fileName) {
  const envSecret = (process.env[envVarName] || "").trim();
  if (envSecret.length >= 16) return envSecret;
  if (mysqlPool) {
    try {
      const [rows] = await mysqlPool.query(
        "SELECT meta_value FROM cms_app_meta WHERE meta_key = ? LIMIT 1",
        [metaKey]
      );
      if (rows.length > 0) {
        const existing = String(rows[0].meta_value || "").trim();
        if (existing.length >= 32) return existing;
      }
      const generated = crypto.randomBytes(32).toString("hex");
      await mysqlPool.execute(
        "REPLACE INTO cms_app_meta (meta_key, meta_value, updated_at) VALUES (?, ?, ?)",
        [metaKey, generated, (/* @__PURE__ */ new Date()).toISOString()]
      );
      return generated;
    } catch {
    }
  }
  const candidateDirs = activeDataDir === FALLBACK_DATA_DIR ? [FALLBACK_DATA_DIR] : [activeDataDir, FALLBACK_DATA_DIR];
  for (const dir of candidateDirs) {
    const secretFile = path.join(dir, fileName);
    try {
      if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, "utf8").trim();
        if (existing.length >= 32) return existing;
      }
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const generated = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretFile, generated, { encoding: "utf8", mode: 384 });
      return generated;
    } catch {
    }
  }
  return crypto.randomBytes(32).toString("hex");
}
async function resolveStorageSessionSecret() {
  return resolveStoragePersistentSecret("session_secret", "SESSION_SECRET", ".session-secret");
}
async function resolveStorageDocSigningSecret() {
  return resolveStoragePersistentSecret(
    "doc_signing_secret",
    "DOC_SIGNING_SECRET",
    ".doc-signing-secret"
  );
}
function persistDatabase(db2) {
  const snapshotCopy = structuredClone(db2);
  const task = writeQueue.then(async () => {
    const pool = mysqlPool ?? await ensureMysqlPool(snapshotCopy);
    if (pool) {
      try {
        await writeDatabaseToMysql(pool, snapshotCopy);
        lastConnectedDatabase = snapshotCopy;
      } catch (err) {
        mysqlStartupError = formatMysqlError(err);
        mysqlPool = null;
        lastConnectedDatabase = null;
        mysqlNextRetryAt = Date.now() + MYSQL_RETRY_COOLDOWN_MS;
        await pool.end().catch(() => {
        });
        console.warn(
          `[Storage] Gagal menulis ke MySQL (${mysqlStartupError}). Perubahan disimpan ke file JSON lokal.`
        );
      }
    }
    saveJsonDatabase(snapshotCopy);
  });
  writeQueue = task.catch(() => {
  });
  return task;
}
function maskHost(host) {
  if (!host) return "";
  if (host === "localhost" || host === "127.0.0.1") return host;
  if (host.length <= 6) return "***";
  return `${host.slice(0, 3)}***${host.slice(-3)}`;
}
async function getDatabaseStatus(db2) {
  const tables = {
    cms_users: db2.users.length,
    cms_plan_shipments: db2.planShipments.length,
    cms_shipments: db2.shipments.length,
    cms_shipment_containers: db2.shipments.reduce((s, sh) => s + (sh.containers?.length || 0), 0),
    cms_shipment_items: db2.shipments.reduce((s, sh) => s + (sh.items?.length || 0), 0),
    cms_kepabeanan: db2.kepabeanan.length,
    cms_surat_jalan: db2.suratJalanList.length,
    cms_invoices: db2.invoices.length,
    cms_alamat_gudang: db2.alamatGudang.length,
    cms_accounting_config: db2.accounting ? 1 : 0,
    cms_activity_logs: db2.activityLogs.length
  };
  if (mysqlConfig && !mysqlPool) {
    const waitingRetry = Date.now() < mysqlNextRetryAt;
    return {
      driver: "mysql",
      connected: false,
      fallbackActive: true,
      hostMasked: maskHost(mysqlConfig.host),
      port: mysqlConfig.port,
      database: mysqlConfig.database,
      ssl: mysqlConfig.ssl,
      dataFilePath: path.basename(activeDbFile),
      tables,
      error: waitingRetry ? `${mysqlStartupError || "Koneksi MySQL gagal."} (mode JSON; percobaan sambung ulang otomatis dalam ${Math.ceil(
        (mysqlNextRetryAt - Date.now()) / 1e3
      )} detik)` : mysqlStartupError || "Koneksi MySQL gagal; menggunakan fallback JSON lokal."
    };
  }
  if (mysqlPool && mysqlConfig) {
    try {
      await mysqlPool.query("SELECT 1");
      return {
        driver: "mysql",
        connected: true,
        hostMasked: maskHost(mysqlConfig.host),
        port: mysqlConfig.port,
        database: mysqlConfig.database,
        ssl: mysqlConfig.ssl,
        tables
      };
    } catch (err) {
      return {
        driver: "mysql",
        connected: false,
        hostMasked: maskHost(mysqlConfig.host),
        port: mysqlConfig.port,
        database: mysqlConfig.database,
        ssl: mysqlConfig.ssl,
        tables,
        error: formatMysqlError(err)
      };
    }
  }
  return {
    driver: "json",
    connected: true,
    dataFilePath: path.basename(activeDbFile),
    tables
  };
}
async function testMysqlConnection() {
  if (!mysqlConfig) {
    return {
      ok: true,
      driver: "json",
      message: "Server berjalan dalam mode file JSON lokal (variabel MYSQL_HOST / MYSQL_DATABASE / MYSQL_USER belum diisi di environment)."
    };
  }
  if (!mysqlPool) {
    const start2 = Date.now();
    try {
      const testConn = await mysql.createConnection({
        host: mysqlConfig.host,
        port: mysqlConfig.port,
        user: mysqlConfig.user,
        password: mysqlConfig.password,
        database: mysqlConfig.database,
        connectTimeout: 4e3,
        ...mysqlConfig.ssl ? { ssl: { rejectUnauthorized: true } } : {}
      });
      await testConn.query("SELECT 1 AS ping");
      await testConn.end().catch(() => {
      });
      const latencyMs = Date.now() - start2;
      mysqlNextRetryAt = 0;
      return {
        ok: true,
        driver: "mysql",
        latencyMs,
        message: `Koneksi MySQL ke "${mysqlConfig.database}" berhasil (${latencyMs} ms). Pool MySQL diaktifkan otomatis pada penyimpanan berikutnya.`
      };
    } catch (err) {
      mysqlStartupError = formatMysqlError(err);
      mysqlNextRetryAt = Date.now() + MYSQL_RETRY_COOLDOWN_MS;
      return {
        ok: false,
        driver: "mysql",
        message: mysqlStartupError
      };
    }
  }
  const start = Date.now();
  try {
    await mysqlPool.query("SELECT 1 AS ping");
    const latencyMs = Date.now() - start;
    return {
      ok: true,
      driver: "mysql",
      latencyMs,
      message: `Koneksi MySQL ke database "${mysqlConfig.database}" berhasil (${latencyMs} ms).`
    };
  } catch (err) {
    return {
      ok: false,
      driver: "mysql",
      message: formatMysqlError(err)
    };
  }
}

// src/utils/docQrToken.ts
import crypto2 from "node:crypto";
var HMAC_ALGO = "sha256";
function canonicalize(payload) {
  const lines = [
    String(payload.v),
    payload.kind,
    payload.doc,
    payload.date,
    payload.party,
    payload.ref,
    payload.sign,
    payload.issuer
  ];
  for (const field of payload.extra || []) {
    lines.push(field.label, field.value);
  }
  return lines.join("\n");
}
function computeSignature(payload, secret) {
  return crypto2.createHmac(HMAC_ALGO, secret).update(canonicalize(payload)).digest("base64url");
}
function createDocQrToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${computeSignature(payload, secret)}`;
}
function verifyDocQrToken(token, secret) {
  const raw = String(token || "").trim();
  const separator = raw.lastIndexOf(".");
  if (separator <= 0 || separator === raw.length - 1) {
    return { ok: false, reason: "MALFORMED" };
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(raw.slice(0, separator), "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "MALFORMED" };
  }
  if (!parsed || typeof parsed !== "object" || typeof parsed.doc !== "string") {
    return { ok: false, reason: "MALFORMED" };
  }
  if (parsed.v !== 1) {
    return { ok: false, reason: "UNSUPPORTED_VERSION" };
  }
  const expected = Buffer.from(computeSignature(parsed, secret), "utf8");
  const actual = Buffer.from(raw.slice(separator + 1), "utf8");
  if (expected.length !== actual.length || !crypto2.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: "INVALID_SIGNATURE" };
  }
  return { ok: true, payload: parsed };
}
function resolveDocQrToken(record, payload, secret, now = (/* @__PURE__ */ new Date()).toISOString()) {
  if (record.qrToken) {
    const existing = verifyDocQrToken(record.qrToken, secret);
    if (existing.ok && existing.payload.doc === payload.doc) {
      return { qrToken: record.qrToken, qrIssuedAt: record.qrIssuedAt || now };
    }
  }
  return { qrToken: createDocQrToken(payload, secret), qrIssuedAt: now };
}

// src/utils/docQr.ts
var DOC_VERIFY_PATH = "/verify/";
var DOC_QR_LINK_PATH = "/v/";
var DOC_QR_IMAGE_PATH = "/api/qr-image/";
function docQrKindFromCode(kindCode) {
  if (kindCode === "sj") return "SURAT_JALAN";
  if (kindCode === "inv") return "INVOICE";
  return null;
}
function buildDocQrPayload(input) {
  return { v: 1, ...input };
}
function buildSuratJalanQrPayload(sj, companyName) {
  return buildDocQrPayload({
    kind: "SURAT_JALAN",
    doc: sj.noSurat || "-",
    date: sj.tanggalSurat || "",
    party: sj.importir || "",
    ref: [sj.noOrder, sj.noContainer].filter(Boolean).join(" / "),
    sign: sj.pengirim || companyName || "",
    issuer: companyName || "",
    extra: [
      { label: "No. Polisi Truck", value: sj.noPolisiTruck || "" },
      { label: "Tujuan Bongkar", value: sj.tujuanBongkarNama || "" }
    ]
  });
}
function buildInvoiceQrPayload(inv, companyName) {
  return buildDocQrPayload({
    kind: "INVOICE",
    doc: inv.noInvoice || "-",
    date: inv.tanggalInvoice || "",
    party: inv.cnee || "",
    ref: inv.noOrder || "",
    sign: inv.makerName || inv.createdBy || companyName || "",
    issuer: companyName || "",
    extra: [
      { label: "Status", value: inv.status || "" },
      { label: "Total", value: `${inv.currency || "IDR"} ${Number(inv.grandTotal) || 0}` }
    ]
  });
}
function resolveSuratJalanQrImages(record, settings) {
  const legacySignatureUrl = settings.suratJalanQrStampUrl ? "" : settings.suratJalanQrSignatureStampUrl || record.pengirimSignatureStampUrl || "";
  return {
    signatureUrl: settings.suratJalanQrSignatureUrl || legacySignatureUrl,
    stampUrl: settings.suratJalanQrStampUrl || ""
  };
}
function resolveInvoiceQrImages(record, settings) {
  return {
    signatureUrl: settings.defaultSignatureUrl || record.signatureUrl || "",
    stampUrl: settings.companyStampUrl || record.stampUrl || ""
  };
}

// src/utils/accounting.ts
var ACCOUNTING_SHEET_DEFS = [
  { key: "acc_coa", no: "01", title: "Master COA", subtitle: "Daftar kode akun", group: "MASTER", icon: "\u{1F4D2}" },
  { key: "acc_customer", no: "02", title: "Master Customer", subtitle: "Data pelanggan", group: "MASTER", icon: "\u{1F465}" },
  { key: "acc_vendor", no: "03", title: "Master Vendor", subtitle: "Data pemasok", group: "MASTER", icon: "\u{1F3ED}" },
  { key: "acc_sales_invoice", no: "04", title: "Sales Invoice", subtitle: "Tagihan pelanggan", group: "TRANSAKSI", icon: "\u{1F9FE}" },
  { key: "acc_purchase_invoice", no: "05", title: "Purchase Invoice", subtitle: "Tagihan vendor", group: "TRANSAKSI", icon: "\u{1F4E5}" },
  { key: "acc_kas_bank", no: "06", title: "Kas & Bank", subtitle: "Penerimaan dan pembayaran", group: "TRANSAKSI", icon: "\u{1F3E6}" },
  { key: "acc_jurnal_umum", no: "07", title: "Jurnal Umum", subtitle: "Pencatatan transaksi", group: "TRANSAKSI", icon: "\u270D\uFE0F" },
  { key: "acc_buku_besar", no: "08", title: "Buku Besar", subtitle: "Mutasi setiap akun", group: "LAPORAN", icon: "\u{1F4DA}" },
  { key: "acc_rekap_hpp", no: "09", title: "Rekap HPP", subtitle: "Biaya per nomor JO", group: "LAPORAN", icon: "\u{1F4E6}" },
  { key: "acc_neraca_lajur", no: "10", title: "Neraca Lajur", subtitle: "Kertas kerja akuntansi", group: "LAPORAN", icon: "\u{1F5C2}\uFE0F" },
  { key: "acc_laba_rugi", no: "11", title: "Laba Rugi", subtitle: "Laporan komersial", group: "LAPORAN", icon: "\u{1F4C8}" },
  { key: "acc_neraca", no: "12", title: "Neraca", subtitle: "Posisi keuangan", group: "LAPORAN", icon: "\u2696\uFE0F" },
  { key: "acc_rekonsiliasi_fiskal", no: "13", title: "Rekonsiliasi Fiskal", subtitle: "Koreksi fiskal", group: "LAPORAN", icon: "\u{1F501}" },
  { key: "acc_laporan_pajak", no: "14", title: "Laporan Pajak", subtitle: "Perhitungan pajak", group: "LAPORAN", icon: "\u{1F3DB}\uFE0F" },
  { key: "acc_pengaturan", no: "15", title: "Pengaturan Struktur", subtitle: "Kustomisasi & pemetaan", group: "PENGATURAN", icon: "\u2699\uFE0F" }
];
var ACCOUNTING_MODULE_KEYS = ACCOUNTING_SHEET_DEFS.map((s) => s.key);

// server/telegram.ts
var TELEGRAM_API_BASE = "https://api.telegram.org";
var MAX_MESSAGE_LENGTH = 4096;
var REQUEST_TIMEOUT_MS = 15e3;
function getTelegramConfigFromEnv(env = process.env) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (env.TELEGRAM_CHAT_ID || "").trim();
  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}
function maskChatId(chatId) {
  if (chatId.length <= 4) return "****";
  return `${chatId.slice(0, 3)}****${chatId.slice(-3)}`;
}
function formatTelegramError(json, status) {
  const base = json?.description || `Telegram menolak permintaan (HTTP ${status}).`;
  const migratedTo = json?.parameters?.migrate_to_chat_id;
  if (migratedTo !== void 0) {
    return `${base}

Grup tujuan sudah di-upgrade menjadi supergroup, sehingga chat_id lama tidak berlaku lagi. Ganti TELEGRAM_CHAT_ID menjadi ${migratedTo} di Environment Variables cPanel (~/.cl.selector/node-selector.json dan .htaccess), lalu Restart aplikasi.`;
  }
  if (/upgraded to a supergroup/i.test(base)) {
    return `${base}

Grup tujuan sudah di-upgrade menjadi supergroup. Kirim satu pesan di grup, buka https://api.telegram.org/bot<TOKEN>/getUpdates, lalu salin nilai chat.id yang baru (berawalan -100) ke TELEGRAM_CHAT_ID dan Restart aplikasi.`;
  }
  return base;
}
function splitMessage(text) {
  if (text.length <= MAX_MESSAGE_LENGTH) return [text];
  const chunks = [];
  let remaining = text;
  while (remaining.length > MAX_MESSAGE_LENGTH) {
    let cut = remaining.lastIndexOf("\n", MAX_MESSAGE_LENGTH);
    if (cut < MAX_MESSAGE_LENGTH / 2) cut = MAX_MESSAGE_LENGTH;
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}
async function sendTelegramMessage(config, text, options = {}) {
  const parseMode = options.parseMode ?? "Markdown";
  const body = text.trim() || "(pesan kosong)";
  const chunks = splitMessage(body);
  for (const chunk of chunks) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const payload = {
        chat_id: config.chatId,
        text: chunk,
        disable_web_page_preview: true
      };
      if (parseMode !== "none") payload.parse_mode = parseMode;
      if (options.disableNotification) payload.disable_notification = true;
      const res = await fetch(
        `${TELEGRAM_API_BASE}/bot${config.botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        return { ok: false, error: formatTelegramError(json, res.status) };
      }
    } catch (err) {
      const e = err;
      if (e?.name === "AbortError") {
        return { ok: false, error: "Timeout saat menghubungi Telegram Bot API." };
      }
      return { ok: false, error: e?.message || "Gagal mengirim pesan Telegram." };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: true };
}

// server/backup.ts
import { spawn } from "node:child_process";
import fsp from "node:fs/promises";
import path2 from "node:path";
import zlib from "node:zlib";
var DEFAULT_HOUR = 19;
var DEFAULT_MINUTE = 0;
var DEFAULT_KEEP_DAYS = 7;
var DEFAULT_PREFIX = "bokatrans";
var CHECK_INTERVAL_MS = 6e4;
var RETRY_INTERVAL_MS = 30 * 6e4;
var DUMP_TIMEOUT_MS = 5 * 6e4;
var BACKUP_FILE_PATTERN_SAFE = /[^A-Za-z0-9._-]/g;
var LOG_FILE_NAME = "backup.log";
var LOG_MAX_BYTES = 512 * 1024;
async function appendLog(directory, message) {
  console.log(`[Backup] ${message}`);
  try {
    await fsp.mkdir(directory, { recursive: true });
    const logPath = path2.join(directory, LOG_FILE_NAME);
    try {
      const stat = await fsp.stat(logPath);
      if (stat.size > LOG_MAX_BYTES) {
        const kept = await fsp.readFile(logPath, "utf8");
        await fsp.writeFile(logPath, kept.slice(-Math.floor(LOG_MAX_BYTES / 2)), "utf8");
      }
    } catch {
    }
    await fsp.appendFile(logPath, `[${(/* @__PURE__ */ new Date()).toISOString()}] ${message}
`, "utf8");
  } catch {
  }
}
function parseNumber(raw, fallback, min, max) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.floor(parsed);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}
function resolveFilePrefix() {
  const database = (process.env.MYSQL_DATABASE || "").trim();
  const prefix = database || DEFAULT_PREFIX;
  return prefix.replace(BACKUP_FILE_PATTERN_SAFE, "_");
}
function getDatabaseBackupSettings() {
  const env = process.env;
  const configuredDir = (env.DB_BACKUP_DIR || "").trim();
  return {
    // Default aktif: backup harian adalah pengaman utama data produksi.
    enabled: (env.DB_BACKUP_ENABLED || "true").trim().toLowerCase() !== "false",
    hour: parseNumber(env.DB_BACKUP_HOUR, DEFAULT_HOUR, 0, 23),
    minute: parseNumber(env.DB_BACKUP_MINUTE, DEFAULT_MINUTE, 0, 59),
    keepDays: parseNumber(env.DB_BACKUP_KEEP_DAYS, DEFAULT_KEEP_DAYS, 0, 3650),
    directory: configuredDir || path2.join(process.cwd(), "backups", "database"),
    filePrefix: resolveFilePrefix()
  };
}
function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}
function fileStamp(date) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${localDateKey(date)}-${hh}${mm}${ss}`;
}
function backupFilePattern(prefix) {
  return new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}_(\\d{8})-\\d{6}\\.sql\\.gz$`);
}
function describe(entry, now) {
  return {
    name: entry.name,
    sizeBytes: entry.sizeBytes,
    createdAt: new Date(entry.mtimeMs).toISOString(),
    ageDays: Math.floor((now - entry.mtimeMs) / 864e5)
  };
}
async function readBackupEntries(directory, prefix) {
  let names;
  try {
    names = await fsp.readdir(directory);
  } catch {
    return [];
  }
  const pattern = backupFilePattern(prefix);
  const entries = [];
  for (const name of names) {
    if (!pattern.test(name)) continue;
    try {
      const stat = await fsp.stat(path2.join(directory, name));
      if (!stat.isFile()) continue;
      entries.push({ name, sizeBytes: stat.size, mtimeMs: stat.mtimeMs });
    } catch {
    }
  }
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return entries;
}
async function pruneDatabaseBackups(directory, keepDays, now = Date.now()) {
  const settings = getDatabaseBackupSettings();
  const entries = await readBackupEntries(directory, settings.filePrefix);
  const pruned = [];
  const limitMs = keepDays * 864e5;
  for (const entry of entries) {
    if (now - entry.mtimeMs <= limitMs) continue;
    try {
      await fsp.rm(path2.join(directory, entry.name), { force: true });
      pruned.push(entry.name);
    } catch {
    }
  }
  return pruned;
}
async function listDatabaseBackups(directory = getDatabaseBackupSettings().directory) {
  const now = Date.now();
  const settings = getDatabaseBackupSettings();
  return (await readBackupEntries(directory, settings.filePrefix)).map((entry) => describe(entry, now));
}
async function resolveBackupFilePath(fileName) {
  const settings = getDatabaseBackupSettings();
  const candidate = (fileName || "").trim();
  if (!candidate || !backupFilePattern(settings.filePrefix).test(candidate)) return null;
  const target = path2.join(settings.directory, candidate);
  try {
    const stat = await fsp.stat(target);
    return stat.isFile() ? target : null;
  } catch {
    return null;
  }
}
async function deleteDatabaseBackup(fileName) {
  const target = await resolveBackupFilePath(fileName);
  if (!target) return false;
  try {
    await fsp.rm(target, { force: true });
    await appendLog(getDatabaseBackupSettings().directory, `File backup dihapus: ${path2.basename(target)}`);
    return true;
  } catch {
    return false;
  }
}
async function runMysqldump(config) {
  const args = [
    `--host=${config.host}`,
    `--port=${config.port}`,
    `--user=${config.user}`,
    "--single-transaction",
    "--quick",
    "--skip-lock-tables",
    "--routines",
    "--events",
    "--triggers",
    "--default-character-set=utf8mb4",
    "--databases",
    config.database
  ];
  return await new Promise((resolve) => {
    let child;
    try {
      child = spawn("mysqldump", args, {
        env: { ...process.env, MYSQL_PWD: config.password },
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (err) {
      resolve({ ok: false, error: err?.message || String(err) });
      return;
    }
    const stdout = [];
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
      }
    }, DUMP_TIMEOUT_MS);
    timer.unref?.();
    child.stdout?.on("data", (chunk) => stdout.push(chunk));
    child.stderr?.on("data", (chunk) => {
      if (stderr.length < 4e3) stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      finish({ ok: false, error: `mysqldump tidak bisa dijalankan: ${err.message}` });
    });
    child.on("close", (code) => {
      const data = Buffer.concat(stdout);
      if (timedOut) {
        finish({ ok: false, error: `mysqldump melebihi batas ${Math.round(DUMP_TIMEOUT_MS / 1e3)} detik.` });
        return;
      }
      if (code !== 0) {
        const detail = stderr.replace(/\s+/g, " ").trim().slice(0, 300);
        finish({ ok: false, error: `mysqldump gagal (exit ${code}): ${detail || "tanpa pesan galat"}` });
        return;
      }
      if (data.length === 0) {
        finish({ ok: false, error: "mysqldump menghasilkan keluaran kosong." });
        return;
      }
      finish({ ok: true, data });
    });
  });
}
async function runDatabaseBackup(options = {}) {
  const reason = options.reason ?? "terjadwal";
  const settings = getDatabaseBackupSettings();
  const startedAt = /* @__PURE__ */ new Date();
  const result = {
    ok: false,
    startedAt: startedAt.toISOString(),
    finishedAt: startedAt.toISOString(),
    reason,
    pruned: []
  };
  try {
    await fsp.mkdir(settings.directory, { recursive: true });
    const warnings = [];
    let sqlBuffer = null;
    let source;
    const mysqlConfig2 = getMysqlConfigFromEnv(process.env);
    if (mysqlConfig2) {
      const dumped = await runMysqldump(mysqlConfig2);
      if (dumped.ok) {
        sqlBuffer = dumped.data;
        source = "mysqldump";
      } else {
        warnings.push(dumped.error);
        await appendLog(settings.directory, `mysqldump gagal, memakai snapshot aplikasi: ${dumped.error}`);
      }
    } else {
      warnings.push("Kredensial MySQL (MYSQL_HOST/MYSQL_DATABASE/MYSQL_USER) tidak lengkap.");
    }
    if (!sqlBuffer && options.snapshot) {
      const sql2 = buildMysqlDumpSql({
        snapshot: options.snapshot,
        users: options.users ?? [],
        includeSchema: true
      });
      sqlBuffer = Buffer.from(sql2, "utf8");
      source = "snapshot";
      warnings.push(
        "Backup dibuat dari snapshot aplikasi (13 tabel). Tabel cms_accounting_accounts, cms_accounting_entries, cms_alamat_penagihan, dan cms_app_meta tidak ikut tersalin."
      );
    }
    if (!sqlBuffer) {
      throw new Error(
        warnings.length ? warnings.join(" | ") : "Tidak ada sumber data untuk membuat backup."
      );
    }
    const sql = sqlBuffer.toString("utf8");
    const tableCount = (sql.match(/CREATE TABLE/gi) || []).length;
    if (tableCount < 1) {
      throw new Error("Hasil dump tidak memuat satu pun CREATE TABLE; backup dibatalkan.");
    }
    const compressed = zlib.gzipSync(sqlBuffer, { level: 9 });
    const fileName = `${settings.filePrefix}_${fileStamp(startedAt)}.sql.gz`;
    const target = path2.join(settings.directory, fileName);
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
      `Backup ${reason} selesai: ${fileName} (${Math.round(stat.size / 1024)} KB, ${tableCount} tabel, sumber ${source})` + (result.pruned.length ? `; ${result.pruned.length} backup lama dihapus: ${result.pruned.join(", ")}` : ".")
    );
  } catch (err) {
    result.error = err?.message || String(err);
    await appendLog(settings.directory, `Backup ${reason} GAGAL: ${result.error}`);
  }
  result.finishedAt = (/* @__PURE__ */ new Date()).toISOString();
  return result;
}
function computeNextRunAt(settings, from) {
  const next = new Date(from);
  next.setHours(settings.hour, settings.minute, 0, 0);
  if (next.getTime() <= from.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}
var lastRun = null;
var lastScheduledDate = null;
var schedulerActive = false;
var lastAttemptMs = 0;
function startDatabaseBackupScheduler(getSnapshot) {
  const settings = getDatabaseBackupSettings();
  if (!settings.enabled) {
    console.log("[Backup] Backup database harian dinonaktifkan lewat DB_BACKUP_ENABLED=false.");
    return { stop: () => {
    }, tick: async () => {
    } };
  }
  let running = false;
  let stopped = false;
  void appendLog(
    settings.directory,
    `Penjadwal aktif: setiap hari ${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")} waktu server, retensi ${settings.keepDays} hari, folder ${settings.directory}, prefiks ${settings.filePrefix}`
  );
  const tick = async () => {
    if (running || stopped) return;
    const now = /* @__PURE__ */ new Date();
    const todayKey = localDateKey(now);
    const scheduledToday = now.getHours() > settings.hour || now.getHours() === settings.hour && now.getMinutes() >= settings.minute;
    if (!scheduledToday) {
      console.log(
        `[Backup] Belum waktunya: sekarang ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}, jadwal ${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")}.`
      );
      return;
    }
    const existing = await readBackupEntries(settings.directory, settings.filePrefix);
    if (existing.some((entry) => entry.name.startsWith(`${settings.filePrefix}_${todayKey}-`))) return;
    if (lastAttemptMs && Date.now() - lastAttemptMs < RETRY_INTERVAL_MS) return;
    running = true;
    lastAttemptMs = Date.now();
    try {
      const payload = getSnapshot?.();
      if (!payload) {
        await appendLog(settings.directory, "Snapshot aplikasi belum tersedia; backup ditunda.");
        return;
      }
      const result = await runDatabaseBackup({
        reason: "terjadwal",
        snapshot: payload.snapshot,
        users: payload.users
      });
      lastRun = result;
      if (result.ok) {
        lastScheduledDate = todayKey;
      }
    } catch (err) {
      await appendLog(settings.directory, `Backup terjadwal gagal: ${err?.message || err}`);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => {
    void tick();
  }, CHECK_INTERVAL_MS);
  timer.unref?.();
  const kickoff = setTimeout(() => {
    void tick();
  }, 15e3);
  kickoff.unref?.();
  schedulerActive = true;
  void appendLog(
    settings.directory,
    `Backup database harian aktif setiap ${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")} waktu server, retensi ${settings.keepDays} hari.`
  );
  return {
    stop: () => {
      stopped = true;
      schedulerActive = false;
      clearInterval(timer);
      clearTimeout(kickoff);
    },
    tick
  };
}
async function getDatabaseBackupStatus() {
  const settings = getDatabaseBackupSettings();
  const now = /* @__PURE__ */ new Date();
  const backups = await listDatabaseBackups(settings.directory);
  return {
    ...settings,
    scheduleLabel: `Setiap hari ${String(settings.hour).padStart(2, "0")}:${String(settings.minute).padStart(2, "0")} (waktu server)`,
    nextRunAt: computeNextRunAt(settings, now).toISOString(),
    backups,
    totalSizeBytes: backups.reduce((sum, file) => sum + file.sizeBytes, 0),
    lastRun,
    lastScheduledDate,
    schedulerActive
  };
}

// server.ts
dotenv.config();
var SESSION_TTL_MS = 1e3 * 60 * 60 * 12;
var ALL_PERMISSIONS = [
  "dashboard",
  "plan_shipment",
  "data_shipment",
  "kepabeanan",
  "penjualan",
  "rekap_penjualan",
  "pembelian",
  "rekap_pembelian",
  "generator_surat_jalan",
  "list_surat_jalan",
  "alamat_gudang",
  "excel_import_export",
  "dashboard_pembukuan",
  "pembukuan",
  ...ACCOUNTING_MODULE_KEYS,
  "manajemen_user",
  "pengaturan_cms"
];
var ADMIN_PERMISSIONS = [
  "dashboard",
  "plan_shipment",
  "data_shipment",
  "kepabeanan",
  "penjualan",
  "rekap_penjualan",
  "pembelian",
  "rekap_pembelian",
  "generator_surat_jalan",
  "list_surat_jalan",
  "alamat_gudang",
  "excel_import_export"
];
var USER_DEFAULT_PERMISSIONS = [
  "dashboard",
  "data_shipment",
  "generator_surat_jalan",
  "list_surat_jalan"
];
var revokedTokenIds = /* @__PURE__ */ new Set();
var SESSION_SECRET = crypto3.randomBytes(32).toString("hex");
var docSigningSecret = crypto3.randomBytes(32).toString("hex");
async function ensureDocSigningSecret() {
  docSigningSecret = await resolveStorageDocSigningSecret();
}
function sanitizeSettingsForClient(settings) {
  const { docSigningSecret: _secret, ...rest } = settings;
  return rest;
}
function buildDocQrTokenMap() {
  const tokens = {};
  const companyName = db.settings.companyName || "";
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
function issueSessionToken(userId) {
  const payload = {
    uid: userId,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto3.randomUUID()
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto3.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto3.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto3.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.uid || typeof parsed.exp !== "number" || !parsed.jti) return null;
    if (parsed.exp < Date.now()) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return { uid: parsed.uid, exp: parsed.exp, jti: parsed.jti };
  } catch {
    return null;
  }
}
function hashPassword(password, existingSalt) {
  const salt = existingSalt || crypto3.randomBytes(16).toString("hex");
  const hash = crypto3.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}
function verifyPassword(password, hash, salt) {
  if (!password || !hash || !salt) return false;
  const candidate = crypto3.scryptSync(password, salt, 64);
  const target = Buffer.from(hash, "hex");
  if (candidate.length !== target.length) return false;
  return crypto3.timingSafeEqual(candidate, target);
}
function sanitizeUser(u) {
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
    createdAt: u.createdAt
  };
}
var db = {
  ...createInitialSnapshot(),
  users: []
};
async function syncEnvSuperAdmin() {
  const envPass = (process.env.SUPER_ADMIN_PASSWORD || "").trim();
  if (!envPass) return;
  const { hash, salt } = hashPassword(envPass);
  const existing = db.users.find((u) => u.role === "super_admin");
  if (existing) {
    existing.passwordHash = hash;
    existing.salt = salt;
    existing.active = true;
    existing.permissions = ALL_PERMISSIONS;
  } else {
    db.users.unshift({
      id: "usr-superadmin",
      name: "Super Administrator",
      username: "superadmin",
      role: "super_admin",
      active: true,
      permissions: ALL_PERMISSIONS,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      passwordHash: hash,
      salt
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
    activityLogs: db.activityLogs
  };
}
var WIB_OFFSET_MS = 7 * 60 * 60 * 1e3;
function getWibDateStr(now = /* @__PURE__ */ new Date()) {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
function getWibHour(now = /* @__PURE__ */ new Date()) {
  return new Date(now.getTime() + WIB_OFFSET_MS).getUTCHours();
}
function buildNotifStatus() {
  const telegram = getTelegramConfigFromEnv();
  const config = db.settings.notifConfig;
  const today = getWibDateStr();
  return {
    telegramConfigured: Boolean(telegram),
    chatIdMasked: telegram ? maskChatId(telegram.chatId) : void 0,
    sendHour: config?.sendHour ?? 8,
    lastRunAt: config?.lastRunAt,
    lastRunSummary: config?.lastRunSummary,
    lastError: config?.lastError,
    sentTodayCount: (config?.sentLog || []).filter((key) => key.startsWith(`${today}|`)).length
  };
}
async function dispatchNotif(actor, options = {}) {
  const config = db.settings.notifConfig;
  if (!config?.enabled && !options.force) return { sent: 0, pending: [] };
  const telegram = getTelegramConfigFromEnv();
  if (!telegram) {
    config.lastError = "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID belum diisi pada Environment Variables cPanel.";
    await saveDatabase();
    return { sent: 0, pending: [], error: config.lastError };
  }
  const dateStr = getWibDateStr();
  const pending = evaluateNotifEvents(
    { ...config, enabled: true },
    { shipments: db.shipments, kepabeanan: db.kepabeanan },
    { dateStr, onlyShipmentIds: options.onlyShipmentIds }
  );
  if (pending.length === 0) return { sent: 0, pending: [] };
  let sent = 0;
  const failures = [];
  for (const item of pending) {
    const header = `\u{1F514} *${escapeTelegramMarkdown(item.eventLabel)}*`;
    const result = await sendTelegramMessage(telegram, `${header}

${item.message}`);
    if (result.ok) {
      sent += 1;
      config.sentLog.push(item.dedupeKey);
    } else {
      failures.push(`${item.noOrder}: ${result.error}`);
    }
  }
  if (config.sentLog.length > 2e3) {
    config.sentLog = config.sentLog.slice(-2e3);
  }
  config.lastRunAt = (/* @__PURE__ */ new Date()).toISOString();
  config.lastRunSummary = `Terkirim ${sent} dari ${pending.length} notifikasi.`;
  config.lastError = failures.length ? failures.slice(0, 3).join(" | ") : void 0;
  appendLog2(
    actor,
    "Notifikasi Telegram",
    "SYNC",
    `${config.lastRunSummary}${failures.length ? ` Gagal: ${failures.length}` : ""}`
  );
  await saveDatabase();
  return { sent, pending, error: config.lastError };
}
var lastNotifRunKey = "";
var notifSchedulerStarted = false;
function startNotifScheduler() {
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
      { username: "system", name: "Penjadwal Notifikasi", role: "super_admin" },
      {}
    ).catch((err) => {
      console.error("[Notif] Penjadwal gagal mengirim notifikasi:", err);
    });
  }, 6e4);
}
function dispatchNotifOnSave(actor, shipmentIds) {
  const config = db.settings.notifConfig;
  if (!config?.enabled || !config.realtimeOnSave || shipmentIds.length === 0) return;
  void dispatchNotif(actor, { onlyShipmentIds: shipmentIds }).catch((err) => {
    console.error("[Notif] Gagal mengirim notifikasi real-time:", err);
  });
}
async function saveDatabase() {
  await persistDatabase(db);
}
function appendLog2(user, module, action, details) {
  const now = /* @__PURE__ */ new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 8);
  const entry = {
    id: `log-${crypto3.randomUUID()}`,
    timestamp: now.toISOString(),
    dateStr,
    timeStr,
    username: user.username,
    userName: user.name,
    role: user.role,
    module,
    action,
    details
  };
  db.activityLogs.unshift(entry);
  if (db.activityLogs.length > 250) {
    db.activityLogs = db.activityLogs.slice(0, 250);
  }
}
function hasModuleAccess(user, modulePerm, requiredAction = "read") {
  return getModuleCrud(user, modulePerm)[requiredAction];
}
function checkCollectionCrudDiff(user, modules, currentItems, nextItems) {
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
      if (!canCreate) return "Anda tidak memiliki izin Create (Tambah) pada modul ini.";
    } else if (JSON.stringify(prev) !== JSON.stringify(nextItem)) {
      if (!canUpdate) return "Anda tidak memiliki izin Update (Ubah) pada modul ini.";
    }
  }
  for (const curItem of currentItems) {
    if (!nextMap.has(curItem.id)) {
      if (!canDelete) return "Anda tidak memiliki izin Delete (Hapus) pada modul ini.";
    }
  }
  return null;
}
function checkObjectCrudDiff(user, module, currentValue, nextValue) {
  if (JSON.stringify(currentValue) === JSON.stringify(nextValue)) return null;
  const crud = getModuleCrud(user, module);
  if (!crud.update) return "Anda tidak memiliki izin Update (Ubah) pada modul ini.";
  return null;
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "Sesi tidak ditemukan. Silakan login terlebih dahulu." });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: "Sesi telah berakhir. Silakan login kembali." });
    return;
  }
  const user = db.users.find((u) => u.id === session.uid && u.active);
  if (!user) {
    res.status(401).json({ error: "Akun tidak aktif atau tidak ditemukan." });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}
var storageReady = false;
var mysqlWatcherStarted = false;
var app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);
var loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit." }
});
app.use(express.json({ limit: "5mb" }));
app.use("/api", (_req, res, next) => {
  if (!storageReady) {
    res.setHeader("Retry-After", "2");
    res.status(503).json({
      error: "Server sedang menyiapkan koneksi database. Coba kembali sebentar lagi."
    });
    return;
  }
  next();
});
app.use((_req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = ((body) => {
    if (body && typeof body === "object") {
      const payload = body;
      const settings = payload.settings;
      if (settings && typeof settings === "object" && "docSigningSecret" in settings) {
        payload.settings = sanitizeSettingsForClient(settings);
      }
    }
    return originalJson(body);
  });
  next();
});
app.get("/api/auth/status", (_req, res) => {
  const hasSuperAdmin = db.users.some((u) => u.role === "super_admin");
  res.json({
    needsBootstrap: !hasSuperAdmin,
    envControlled: Boolean((process.env.SUPER_ADMIN_PASSWORD || "").trim())
  });
});
app.get("/api/verify/:token", (req, res) => {
  const result = verifyDocQrToken(req.params.token, docSigningSecret);
  if (!result.ok) {
    res.status(404).json({ valid: false, reason: result.reason });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ valid: true, payload: result.payload });
});
app.get("/api/public-settings", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    appTitle: db.settings.appTitle || "",
    appLogoUrl: db.settings.appLogoUrl || "",
    companyName: db.settings.companyName || ""
  });
});
function resolvePublicDocQr(kindCode, id) {
  const kind = docQrKindFromCode(kindCode);
  if (!kind) return null;
  const companyName = db.settings.companyName || "";
  if (kind === "SURAT_JALAN") {
    const record2 = db.suratJalanList.find((sj) => sj.id === id);
    if (!record2) return null;
    return {
      payload: buildSuratJalanQrPayload(record2, companyName),
      ...resolveSuratJalanQrImages(record2, db.settings)
    };
  }
  const record = db.invoices.find((inv) => inv.id === id);
  if (!record) return null;
  return {
    payload: buildInvoiceQrPayload(record, companyName),
    ...resolveInvoiceQrImages(record, db.settings)
  };
}
app.get("/api/qr/:kind/:id", (req, res) => {
  const resolved = resolvePublicDocQr(req.params.kind, req.params.id);
  if (!resolved) {
    res.status(404).json({ valid: false, reason: "NOT_FOUND" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({
    valid: true,
    payload: resolved.payload,
    hasSignature: Boolean(resolved.signatureUrl),
    hasStamp: Boolean(resolved.stampUrl)
  });
});
app.get(`${DOC_QR_IMAGE_PATH}:kind/:id/:slot`, (req, res) => {
  const slot = req.params.slot;
  if (slot !== "sig" && slot !== "stamp") {
    res.status(400).json({ error: "Jenis gambar tidak dikenal." });
    return;
  }
  const resolved = resolvePublicDocQr(req.params.kind, req.params.id);
  if (!resolved) {
    res.status(404).json({ error: "Dokumen tidak ditemukan." });
    return;
  }
  const dataUrl = slot === "sig" ? resolved.signatureUrl : resolved.stampUrl;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl || "");
  if (!match) {
    res.status(404).json({ error: "Gambar tidak tersedia." });
    return;
  }
  res.setHeader("Content-Type", match[1]);
  res.setHeader("Cache-Control", "no-store");
  res.send(Buffer.from(match[2], "base64"));
});
app.post("/api/auth/bootstrap", async (req, res, next) => {
  try {
    if (db.users.some((u) => u.role === "super_admin")) {
      res.status(403).json({ error: "Super Admin sudah dikonfigurasi. Gunakan halaman login." });
      return;
    }
    const body = req.body;
    const name = String(body.name || "Super Administrator").trim();
    const username = String(body.username || "superadmin").trim().toLowerCase();
    const password = String(body.password || "");
    if (username.length < 3 || password.length < 6) {
      res.status(400).json({ error: "Username minimal 3 karakter dan password minimal 6 karakter." });
      return;
    }
    const { hash, salt } = hashPassword(password);
    const superAdminCrud = sanitizeCrudMap("super_admin");
    const superAdmin = {
      id: `usr-${crypto3.randomUUID()}`,
      name,
      username,
      role: "super_admin",
      active: true,
      permissions: ALL_PERMISSIONS,
      crudPermissions: superAdminCrud,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      passwordHash: hash,
      salt
    };
    db.users.push(superAdmin);
    if (body.seedTeamAccounts && body.teamDefaultPassword && body.teamDefaultPassword.length >= 6) {
      const teamPass = String(body.teamDefaultPassword);
      const adminCred = hashPassword(teamPass);
      const adminCrud = sanitizeCrudMap("admin");
      db.users.push({
        id: `usr-${crypto3.randomUUID()}`,
        name: "Admin Operasional",
        username: "admin",
        role: "admin",
        active: true,
        permissions: ADMIN_PERMISSIONS,
        crudPermissions: adminCrud,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        passwordHash: adminCred.hash,
        salt: adminCred.salt
      });
      for (let i = 1; i <= 4; i++) {
        const userCred = hashPassword(teamPass);
        const userCrud = sanitizeCrudMap("user", void 0, USER_DEFAULT_PERMISSIONS);
        db.users.push({
          id: `usr-${crypto3.randomUUID()}`,
          name: `Staff Operasional ${i}`,
          username: `user${i}`,
          role: "user",
          active: true,
          permissions: [...USER_DEFAULT_PERMISSIONS],
          crudPermissions: userCrud,
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          passwordHash: userCred.hash,
          salt: userCred.salt
        });
      }
    }
    appendLog2(superAdmin, "Autentikasi", "CREATE", "Aktivasi awal akun Super Admin sistem");
    await saveDatabase();
    const token = issueSessionToken(superAdmin.id);
    res.json({
      token,
      user: sanitizeUser(superAdmin)
    });
  } catch (err) {
    next(err);
  }
});
app.post("/api/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const body = req.body;
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
      res.status(401).json({ error: "Username atau password tidak sesuai." });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: "Akun Anda sedang dinonaktifkan oleh Super Admin." });
      return;
    }
    const token = issueSessionToken(user.id);
    appendLog2(user, "Autentikasi", "LOGIN", `Login berhasil sebagai ${user.role}`);
    await saveDatabase();
    res.json({
      token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    next(err);
  }
});
app.post("/api/auth/logout", requireAuth, (req, res) => {
  if (req.authToken) {
    const verified = verifySessionToken(req.authToken);
    if (verified) {
      revokedTokenIds.add(verified.jti);
    }
  }
  res.json({ ok: true });
});
app.get("/api/snapshot", requireAuth, (req, res) => {
  const user = req.authUser;
  const canReadAccounting = hasModuleAccess(user, "dashboard_pembukuan", "read") || hasModuleAccess(user, "pembukuan", "read") || ACCOUNTING_MODULE_KEYS.some((key) => hasModuleAccess(user, key, "read"));
  const snapshot = {
    settings: db.settings,
    planShipments: db.planShipments,
    shipments: db.shipments,
    kepabeanan: db.kepabeanan,
    suratJalanList: db.suratJalanList,
    invoices: db.invoices,
    alamatGudang: db.alamatGudang,
    accounting: canReadAccounting ? db.accounting : void 0,
    activityLogs: db.activityLogs,
    notifStatus: user.role === "super_admin" ? buildNotifStatus() : void 0,
    docQrTokens: buildDocQrTokenMap()
  };
  res.json({
    user: sanitizeUser(user),
    snapshot
  });
});
app.get("/api/users", requireAuth, (req, res) => {
  if (req.authUser.role !== "super_admin") {
    res.status(403).json({ error: "Hanya Super Admin yang dapat mengelola data pengguna." });
    return;
  }
  res.json({ users: db.users.map(sanitizeUser) });
});
app.post("/api/users", requireAuth, async (req, res) => {
  const actor = req.authUser;
  if (actor.role !== "super_admin") {
    res.status(403).json({ error: "Hanya Super Admin yang dapat menambah pengguna." });
    return;
  }
  const body = req.body;
  const name = String(body.name || "").trim();
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "").trim();
  const role = body.role === "super_admin" || body.role === "admin" || body.role === "user" ? body.role : "user";
  if (!name || username.length < 3 || password.length < 6) {
    res.status(400).json({ error: "Nama, username (min 3 karakter), dan password (min 6 karakter) wajib diisi." });
    return;
  }
  if (/\s/.test(username)) {
    res.status(400).json({ error: "User Login (username) tidak boleh mengandung spasi." });
    return;
  }
  if (db.users.some((u) => u.username.toLowerCase() === username)) {
    res.status(409).json({ error: "Username sudah terdaftar." });
    return;
  }
  const { hash, salt } = hashPassword(password);
  const crudPermissions = sanitizeCrudMap(
    role,
    body.crudPermissions,
    body.permissions || (role === "user" ? USER_DEFAULT_PERMISSIONS : void 0)
  );
  const permissions = deriveModulePermissions(crudPermissions, role);
  const newUser = {
    id: `usr-${crypto3.randomUUID()}`,
    name,
    username,
    role,
    active: body.active !== false,
    permissions,
    crudPermissions,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    passwordHash: hash,
    salt
  };
  db.users.push(newUser);
  const prevLogs = [...db.activityLogs];
  appendLog2(actor, "Manajemen User", "CREATE", `Menambah user ${newUser.name} (${newUser.username}) sebagai ${newUser.role}`);
  try {
    await saveDatabase();
  } catch (err) {
    db.users = db.users.filter((u) => u.id !== newUser.id);
    db.activityLogs = prevLogs;
    res.status(500).json({ error: `Gagal menyimpan user ke database server: ${err.message}` });
    return;
  }
  res.json({ user: sanitizeUser(newUser), users: db.users.map(sanitizeUser) });
});
app.put("/api/users/:id", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengubah data pengguna." });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    const body = req.body;
    if (body.name) target.name = String(body.name).trim();
    if (body.username) {
      const clean = String(body.username).trim().toLowerCase();
      if (clean !== target.username && db.users.some((u) => u.username.toLowerCase() === clean)) {
        res.status(409).json({ error: "Username sudah dipakai pengguna lain." });
        return;
      }
      target.username = clean;
    }
    if (body.password && body.password.trim().length > 0) {
      if (body.password.trim().length < 6) {
        res.status(400).json({ error: "Password baru minimal 6 karakter." });
        return;
      }
      const { hash, salt } = hashPassword(body.password.trim());
      target.passwordHash = hash;
      target.salt = salt;
    }
    if (body.role && ["super_admin", "admin", "user"].includes(body.role)) {
      target.role = body.role;
    }
    if (typeof body.active === "boolean") {
      if (target.id === actor.id && !body.active) {
        res.status(400).json({ error: "Tidak dapat menonaktifkan akun Super Admin yang sedang login." });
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
    appendLog2(actor, "Manajemen User", "UPDATE", `Memperbarui akses CRUD/profil user ${target.name} (${target.username})`);
    await saveDatabase();
    res.json({ user: sanitizeUser(target), users: db.users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});
app.delete("/api/users/:id", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menghapus pengguna." });
      return;
    }
    if (req.params.id === actor.id) {
      res.status(400).json({ error: "Tidak dapat menghapus akun yang sedang aktif digunakan." });
      return;
    }
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    db.users = db.users.filter((u) => u.id !== req.params.id);
    appendLog2(actor, "Manajemen User", "DELETE", `Menghapus user ${target.name} (${target.username})`);
    await saveDatabase();
    res.json({ users: db.users.map(sanitizeUser) });
  } catch (err) {
    next(err);
  }
});
app.put("/api/settings", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Pengaturan dasar CMS hanya dapat diubah oleh Super Admin." });
      return;
    }
    const nextSettings = req.body;
    db.settings = {
      ...db.settings,
      ...nextSettings,
      customShipmentColumns: Array.isArray(nextSettings.customShipmentColumns) ? nextSettings.customShipmentColumns : db.settings.customShipmentColumns,
      shipmentFieldOptions: nextSettings.shipmentFieldOptions ? buildSeededFieldOptions(db.shipments, nextSettings.shipmentFieldOptions) : db.settings.shipmentFieldOptions,
      invoiceTaxOptions: nextSettings.invoiceTaxOptions ? buildInvoiceTaxOptions(nextSettings.invoiceTaxOptions) : db.settings.invoiceTaxOptions,
      invoiceNoteOptions: nextSettings.invoiceNoteOptions ? buildInvoiceNoteOptions(nextSettings.invoiceNoteOptions) : db.settings.invoiceNoteOptions,
      invoiceServiceOptions: nextSettings.invoiceServiceOptions ? buildInvoiceServiceOptions(nextSettings.invoiceServiceOptions) : db.settings.invoiceServiceOptions,
      notifConfig: nextSettings.notifConfig ? buildNotifConfig(nextSettings.notifConfig) : db.settings.notifConfig
    };
    appendLog2(actor, "Pengaturan CMS", "SETTINGS", "Memperbarui konfigurasi judul/logo/kop surat CMS");
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/settings/shipment-tracking-links", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengelola tautan tracking shipment." });
      return;
    }
    const { links } = req.body;
    if (!Array.isArray(links) || links.length > 100) {
      res.status(400).json({ error: "Daftar tautan tracking shipment tidak valid." });
      return;
    }
    const ids = /* @__PURE__ */ new Set();
    const names = /* @__PURE__ */ new Set();
    const normalizedLinks = [];
    for (const rawLink of links) {
      if (!rawLink || typeof rawLink !== "object") {
        res.status(400).json({ error: "Data tautan tracking shipment tidak valid." });
        return;
      }
      const id = typeof rawLink.id === "string" ? rawLink.id.trim() : "";
      const name = typeof rawLink.name === "string" ? rawLink.name.trim() : "";
      const url = typeof rawLink.url === "string" ? rawLink.url.trim() : "";
      if (!id || id.length > 100 || !name || name.length > 80 || !url || url.length > 2048) {
        res.status(400).json({ error: "Nama, ID, atau URL tautan tracking tidak valid." });
        return;
      }
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        res.status(400).json({ error: `URL tracking untuk ${name} tidak valid.` });
        return;
      }
      if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
        res.status(400).json({ error: `URL tracking untuk ${name} harus menggunakan HTTPS yang valid.` });
        return;
      }
      const normalizedName = name.toLocaleLowerCase();
      if (ids.has(id) || names.has(normalizedName)) {
        res.status(400).json({ error: "ID dan nama tautan tracking harus unik." });
        return;
      }
      ids.add(id);
      names.add(normalizedName);
      normalizedLinks.push({ id, name, url: parsedUrl.toString() });
    }
    db.settings.shipmentTrackingLinks = normalizedLinks;
    appendLog2(actor, "Pengaturan CMS", "SETTINGS", "Memperbarui daftar tautan tracking shipment");
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/settings/header-quick-links", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengelola tautan Storage dan Depo." });
      return;
    }
    const { links } = req.body;
    if (!Array.isArray(links) || links.length > 100) {
      res.status(400).json({ error: "Daftar tautan Storage dan Depo tidak valid." });
      return;
    }
    const allowedCategories = /* @__PURE__ */ new Set([
      "storage",
      "depo-jakarta",
      "depo-semarang",
      "depo-surabaya"
    ]);
    const ids = /* @__PURE__ */ new Set();
    const names = /* @__PURE__ */ new Set();
    const normalizedLinks = [];
    for (const rawLink of links) {
      if (!rawLink || typeof rawLink !== "object") {
        res.status(400).json({ error: "Data tautan Storage dan Depo tidak valid." });
        return;
      }
      const id = typeof rawLink.id === "string" ? rawLink.id.trim() : "";
      const name = typeof rawLink.name === "string" ? rawLink.name.trim() : "";
      const url = typeof rawLink.url === "string" ? rawLink.url.trim() : "";
      const category = rawLink.category;
      if (!id || id.length > 100 || !name || name.length > 80 || !url || url.length > 2048 || !category || !allowedCategories.has(category)) {
        res.status(400).json({ error: "Nama, kategori, ID, atau URL tautan tidak valid." });
        return;
      }
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch {
        res.status(400).json({ error: `URL tautan untuk ${name} tidak valid.` });
        return;
      }
      if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
        res.status(400).json({ error: `URL tautan untuk ${name} harus menggunakan HTTPS yang valid.` });
        return;
      }
      const normalizedName = `${category}:${name.toLocaleLowerCase()}`;
      if (ids.has(id) || names.has(normalizedName)) {
        res.status(400).json({ error: "ID harus unik dan nama tautan harus unik dalam kategorinya." });
        return;
      }
      ids.add(id);
      names.add(normalizedName);
      normalizedLinks.push({ id, name, url: parsedUrl.toString(), category });
    }
    db.settings.headerQuickLinks = normalizedLinks;
    appendLog2(actor, "Pengaturan CMS", "SETTINGS", "Memperbarui tautan Storage dan Depo");
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.get("/api/settings/notif", requireAuth, (req, res) => {
  if (req.authUser.role !== "super_admin") {
    res.status(403).json({ error: "Hanya Super Admin yang dapat melihat pengaturan notifikasi." });
    return;
  }
  res.json({ notifConfig: db.settings.notifConfig, notifStatus: buildNotifStatus() });
});
var NOTIF_TRIGGER_KINDS = /* @__PURE__ */ new Set([
  "ETA_LESS_THAN",
  "ETA_OVERDUE",
  "STATUS_IS",
  "RESPON_IS",
  "DAYS_SINCE_STATUS_OVER"
]);
var SHIPMENT_STATUSES = /* @__PURE__ */ new Set([
  "DRAFT",
  "SPJM",
  "SPJK",
  "SPPB",
  "DELIVERY",
  "INVOICE",
  "SELESAI"
]);
app.put("/api/settings/notif", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengubah pengaturan notifikasi." });
      return;
    }
    const body = req.body;
    if (!body || typeof body !== "object") {
      res.status(400).json({ error: "Data konfigurasi notifikasi tidak valid." });
      return;
    }
    const current = buildNotifConfig(db.settings.notifConfig);
    const nextEvents = Array.isArray(body.events) ? body.events : current.events;
    if (nextEvents.length > 50) {
      res.status(400).json({ error: "Jumlah peristiwa notifikasi maksimal 50." });
      return;
    }
    const seenIds = /* @__PURE__ */ new Set();
    for (const rawEvent of nextEvents) {
      if (!rawEvent || typeof rawEvent !== "object") {
        res.status(400).json({ error: "Data peristiwa notifikasi tidak valid." });
        return;
      }
      const id = typeof rawEvent.id === "string" ? rawEvent.id.trim() : "";
      const label = typeof rawEvent.label === "string" ? rawEvent.label.trim() : "";
      const trigger = rawEvent.trigger;
      const template = typeof rawEvent.template === "string" ? rawEvent.template : "";
      if (!id || id.length > 80 || seenIds.has(id)) {
        res.status(400).json({ error: "ID peristiwa notifikasi harus unik dan tidak boleh kosong." });
        return;
      }
      if (!label || label.length > 120) {
        res.status(400).json({ error: "Nama peristiwa notifikasi wajib diisi (maksimal 120 karakter)." });
        return;
      }
      if (!trigger || !NOTIF_TRIGGER_KINDS.has(trigger)) {
        res.status(400).json({ error: `Jenis pemicu "${label}" tidak dikenal.` });
        return;
      }
      if (!template.trim() || template.length > 2e3) {
        res.status(400).json({ error: `Template pesan "${label}" wajib diisi (maksimal 2000 karakter).` });
        return;
      }
      if (trigger === "STATUS_IS" || trigger === "DAYS_SINCE_STATUS_OVER") {
        if (!rawEvent.status || !SHIPMENT_STATUSES.has(rawEvent.status)) {
          res.status(400).json({ error: `Peristiwa "${label}" memerlukan status shipment yang valid.` });
          return;
        }
      }
      if (trigger === "DAYS_SINCE_STATUS_OVER") {
        const days = Number(rawEvent.thresholdDays);
        if (!Number.isFinite(days) || days < 0 || days > 365) {
          res.status(400).json({ error: `Ambang hari untuk "${label}" harus antara 0 dan 365.` });
          return;
        }
      }
      if (trigger === "RESPON_IS") {
        const respon = typeof rawEvent.respon === "string" ? rawEvent.respon.trim() : "";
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
      sentLog: current.sentLog
    });
    appendLog2(actor, "Pengaturan CMS", "SETTINGS", "Memperbarui pengaturan notifikasi Telegram");
    await saveDatabase();
    res.json({ notifConfig: db.settings.notifConfig, notifStatus: buildNotifStatus() });
  } catch (err) {
    next(err);
  }
});
app.post("/api/settings/notif/test", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengirim pesan uji." });
      return;
    }
    const telegram = getTelegramConfigFromEnv();
    if (!telegram) {
      res.status(400).json({
        error: "TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID belum diisi pada Environment Variables cPanel."
      });
      return;
    }
    const result = await sendTelegramMessage(
      telegram,
      `\u{1F514} *Uji Notifikasi BOKATRANS*

Integrasi Telegram aktif. Notifikasi ALERT ETA akan dikirim ke grup ini.
Waktu: ${(/* @__PURE__ */ new Date()).toLocaleString("id-ID")}`
    );
    if (!result.ok) {
      db.settings.notifConfig = buildNotifConfig({
        ...db.settings.notifConfig,
        lastError: result.error
      });
      await saveDatabase();
      res.status(502).json({ error: result.error || "Gagal mengirim pesan uji ke Telegram." });
      return;
    }
    appendLog2(actor, "Notifikasi Telegram", "SYNC", "Mengirim pesan uji ke grup Telegram");
    db.settings.notifConfig = buildNotifConfig({
      ...db.settings.notifConfig,
      lastError: void 0
    });
    await saveDatabase();
    res.json({ ok: true, notifStatus: buildNotifStatus() });
  } catch (err) {
    next(err);
  }
});
app.post("/api/settings/notif/run", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menjalankan notifikasi." });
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
      activityLogs: db.activityLogs
    });
  } catch (err) {
    next(err);
  }
});
app.put("/api/shipments/columns", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (!hasModuleAccess(actor, "data_shipment", "update")) {
      res.status(403).json({ error: "Anda tidak memiliki izin Update kolom pada Data Shipment." });
      return;
    }
    const { customShipmentColumns } = req.body;
    if (!Array.isArray(customShipmentColumns)) {
      res.status(400).json({ error: "Format kolom kustom tidak valid." });
      return;
    }
    db.settings.customShipmentColumns = customShipmentColumns;
    appendLog2(actor, "Data Shipment", "SETTINGS", `Mengubah struktur kolom kustom (${customShipmentColumns.length} kolom)`);
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/shipments/field-options", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (!hasModuleAccess(actor, "data_shipment", "update") && !hasModuleAccess(actor, "data_shipment", "create")) {
      res.status(403).json({
        error: "Anda tidak memiliki izin untuk mengatur pilihan kolom Data Shipment."
      });
      return;
    }
    const { shipmentFieldOptions } = req.body;
    if (!shipmentFieldOptions || typeof shipmentFieldOptions !== "object") {
      res.status(400).json({ error: "Format pengaturan pilihan kolom tidak valid." });
      return;
    }
    db.settings.shipmentFieldOptions = buildSeededFieldOptions(db.shipments, shipmentFieldOptions);
    appendLog2(
      actor,
      "Data Shipment",
      "SETTINGS",
      "Memperbarui daftar pilihan kolom (User, PPJK, POD, Work Type, Vendor)"
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/invoices/tax-options", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin" && !hasModuleAccess(actor, "penjualan", "create") && !hasModuleAccess(actor, "penjualan", "update") && !hasModuleAccess(actor, "rekap_penjualan", "update") && !hasModuleAccess(actor, "acc_sales_invoice", "update") && !hasModuleAccess(actor, "acc_purchase_invoice", "update")) {
      res.status(403).json({
        error: "Anda tidak memiliki izin untuk mengatur daftar pilihan PPN & PPh 23."
      });
      return;
    }
    const { invoiceTaxOptions } = req.body;
    if (!invoiceTaxOptions || typeof invoiceTaxOptions !== "object") {
      res.status(400).json({ error: "Format daftar PPN & PPh 23 tidak valid." });
      return;
    }
    db.settings.invoiceTaxOptions = buildInvoiceTaxOptions(invoiceTaxOptions);
    appendLog2(
      actor,
      "Finance Invoice",
      "SETTINGS",
      "Memperbarui daftar pilihan dropdown PPN & Potongan PPh 23"
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/invoices/note-options", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin" && !hasModuleAccess(actor, "penjualan", "create") && !hasModuleAccess(actor, "penjualan", "update") && !hasModuleAccess(actor, "rekap_penjualan", "update") && !hasModuleAccess(actor, "acc_sales_invoice", "update") && !hasModuleAccess(actor, "acc_purchase_invoice", "update")) {
      res.status(403).json({ error: "Anda tidak memiliki izin untuk mengatur daftar pilihan invoice." });
      return;
    }
    const { invoiceNoteOptions } = req.body;
    if (!invoiceNoteOptions || typeof invoiceNoteOptions !== "object") {
      res.status(400).json({ error: "Format daftar pilihan informasi invoice tidak valid." });
      return;
    }
    db.settings.invoiceNoteOptions = buildInvoiceNoteOptions(invoiceNoteOptions);
    appendLog2(
      actor,
      "Finance Invoice",
      "SETTINGS",
      "Memperbarui daftar pilihan Informasi Mengenai Tagihan dan Keterangan invoice"
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/invoices/service-options", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin" && !hasModuleAccess(actor, "penjualan", "create") && !hasModuleAccess(actor, "penjualan", "update") && !hasModuleAccess(actor, "rekap_penjualan", "update") && !hasModuleAccess(actor, "pembelian", "create") && !hasModuleAccess(actor, "pembelian", "update") && !hasModuleAccess(actor, "rekap_pembelian", "update") && !hasModuleAccess(actor, "acc_sales_invoice", "update") && !hasModuleAccess(actor, "acc_purchase_invoice", "update")) {
      res.status(403).json({
        error: "Anda tidak memiliki izin untuk mengatur daftar pilihan Uraian Jasa."
      });
      return;
    }
    const { invoiceServiceOptions } = req.body;
    if (!invoiceServiceOptions || typeof invoiceServiceOptions !== "object") {
      res.status(400).json({ error: "Format daftar pilihan Uraian Jasa tidak valid." });
      return;
    }
    db.settings.invoiceServiceOptions = buildInvoiceServiceOptions(invoiceServiceOptions);
    appendLog2(
      actor,
      "Finance Invoice",
      "SETTINGS",
      "Memperbarui daftar pilihan Uraian Jasa Penjualan & Pembelian"
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/plan-shipments", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Plan Shipment tidak valid." });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ["plan_shipment"], db.planShipments, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.planShipments = items;
    appendLog2(actor, "Plan Shipment", action || "UPDATE", details || "Memperbarui daftar Plan Shipment");
    await saveDatabase();
    res.json({ planShipments: db.planShipments, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/shipments", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, planShipments, kepabeanan, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Shipment tidak valid." });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ["data_shipment"], db.shipments, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.shipments = items;
    if (Array.isArray(planShipments)) db.planShipments = planShipments;
    if (Array.isArray(kepabeanan)) db.kepabeanan = kepabeanan;
    appendLog2(actor, "Data Shipment", action || "UPDATE", details || "Memperbarui database Shipment");
    await saveDatabase();
    res.json({
      shipments: db.shipments,
      planShipments: db.planShipments,
      kepabeanan: db.kepabeanan,
      activityLogs: db.activityLogs
    });
    dispatchNotifOnSave(actor, items.map((item) => item.id));
  } catch (err) {
    next(err);
  }
});
app.put("/api/kepabeanan", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, shipments, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Kepabeanan tidak valid." });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ["kepabeanan"], db.kepabeanan, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.kepabeanan = items;
    if (Array.isArray(shipments)) db.shipments = shipments;
    appendLog2(actor, "Kepabeanan (PIB)", action || "UPDATE", details || "Memperbarui data Kepabeanan PIB");
    await saveDatabase();
    res.json({
      kepabeanan: db.kepabeanan,
      shipments: db.shipments,
      activityLogs: db.activityLogs
    });
    dispatchNotifOnSave(actor, items.map((item) => item.shipmentId).filter(Boolean));
  } catch (err) {
    next(err);
  }
});
app.put("/api/kepabeanan/respon-options", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (!hasModuleAccess(actor, "kepabeanan", "create") && !hasModuleAccess(actor, "kepabeanan", "update")) {
      res.status(403).json({
        error: "Anda tidak memiliki izin untuk mengatur daftar pilihan Respon Kepabeanan."
      });
      return;
    }
    const { options } = req.body;
    if (!Array.isArray(options) || options.length === 0 || options.length > 100 || options.some((option) => typeof option !== "string")) {
      res.status(400).json({ error: "Daftar pilihan Respon Kepabeanan tidak valid." });
      return;
    }
    const normalizedOptions = Array.from(
      new Set(
        options.map((option) => option.trim().toUpperCase()).filter(Boolean)
      )
    );
    if (normalizedOptions.length === 0) {
      res.status(400).json({ error: "Daftar Respon Kepabeanan harus memiliki minimal satu pilihan." });
      return;
    }
    if (normalizedOptions.some((option) => option.length > 50)) {
      res.status(400).json({ error: "Nama pilihan Respon Kepabeanan maksimal 50 karakter." });
      return;
    }
    db.settings.kepabeananResponOptions = normalizedOptions;
    appendLog2(
      actor,
      "Kepabeanan (PIB)",
      "SETTINGS",
      "Memperbarui daftar pilihan Respon Kepabeanan (PIB)"
    );
    await saveDatabase();
    res.json({ settings: db.settings, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/surat-jalan", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Surat Jalan tidak valid." });
      return;
    }
    const errMsg = checkCollectionCrudDiff(
      actor,
      ["generator_surat_jalan", "list_surat_jalan"],
      db.suratJalanList,
      items
    );
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.suratJalanList = items;
    appendLog2(actor, "Surat Jalan", action || "UPDATE", details || "Memperbarui data Surat Jalan");
    await saveDatabase();
    res.json({
      suratJalanList: db.suratJalanList,
      activityLogs: db.activityLogs,
      // Dokumen baru belum punya token; sertakan peta terbaru supaya QR pada
      // preview & hasil cetak langsung tersedia tanpa muat ulang snapshot.
      docQrTokens: buildDocQrTokenMap()
    });
  } catch (err) {
    next(err);
  }
});
app.put("/api/invoices", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, shipments, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Invoice tidak valid." });
      return;
    }
    const saleItems = items.filter((i) => resolveInvoiceRecordKind(i) === "SALE");
    const purchaseItems = items.filter((i) => resolveInvoiceRecordKind(i) === "PURCHASE");
    const currentSales = db.invoices.filter((i) => resolveInvoiceRecordKind(i) === "SALE");
    const currentPurchases = db.invoices.filter((i) => resolveInvoiceRecordKind(i) === "PURCHASE");
    const saleErr = checkCollectionCrudDiff(
      actor,
      ["penjualan", "rekap_penjualan", "acc_sales_invoice"],
      currentSales,
      saleItems
    );
    if (saleErr) {
      res.status(403).json({ error: saleErr });
      return;
    }
    const purchaseErr = checkCollectionCrudDiff(
      actor,
      ["pembelian", "rekap_pembelian", "acc_purchase_invoice"],
      currentPurchases,
      purchaseItems
    );
    if (purchaseErr) {
      res.status(403).json({ error: purchaseErr });
      return;
    }
    db.invoices = items;
    if (Array.isArray(shipments)) db.shipments = shipments;
    appendLog2(actor, "Finance Invoice", action || "UPDATE", details || "Memperbarui daftar Invoice Jasa Import");
    await saveDatabase();
    res.json({
      invoices: db.invoices,
      shipments: db.shipments,
      activityLogs: db.activityLogs,
      // Invoice baru belum punya token; sertakan peta terbaru supaya QR pada
      // preview & hasil cetak langsung tersedia tanpa muat ulang snapshot.
      docQrTokens: buildDocQrTokenMap()
    });
  } catch (err) {
    next(err);
  }
});
app.put("/api/alamat-gudang", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const { items, action, details } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "Data Alamat Gudang tidak valid." });
      return;
    }
    const errMsg = checkCollectionCrudDiff(actor, ["alamat_gudang"], db.alamatGudang, items);
    if (errMsg) {
      res.status(403).json({ error: errMsg });
      return;
    }
    db.alamatGudang = items;
    appendLog2(actor, "Alamat Gudang", action || "UPDATE", details || "Memperbarui daftar Alamat Gudang");
    await saveDatabase();
    res.json({ alamatGudang: db.alamatGudang, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/accounting/config", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    const body = req.body;
    if (!body?.config || typeof body.config !== "object") {
      res.status(400).json({ error: "Struktur pembukuan tidak valid." });
      return;
    }
    const next2 = buildAccountingConfig({ ...db.accounting, ...body.config });
    const current = db.accounting ?? buildAccountingConfig(void 0);
    const sections = [
      { key: "coa", module: "acc_coa" },
      { key: "customers", module: "acc_customer" },
      { key: "vendors", module: "acc_vendor" },
      { key: "cashBank", module: "acc_kas_bank" },
      { key: "journals", module: "acc_jurnal_umum" },
      { key: "hppRules", module: "acc_pengaturan" },
      { key: "taxProfiles", module: "acc_pengaturan" },
      { key: "fiscalAdjustments", module: "acc_rekonsiliasi_fiskal" },
      { key: "defaultAccounts", module: "acc_pengaturan" },
      { key: "fiscal", module: "acc_pengaturan" }
    ];
    for (const section of sections) {
      const currentList = current[section.key];
      const nextList = next2[section.key];
      if (JSON.stringify(currentList) === JSON.stringify(nextList)) continue;
      const items = Array.isArray(currentList) && Array.isArray(nextList) ? checkCollectionCrudDiff(
        actor,
        [section.module],
        currentList,
        nextList
      ) : null;
      const err = items ?? checkObjectCrudDiff(actor, section.module, currentList, nextList);
      if (err) {
        res.status(403).json({ error: err });
        return;
      }
    }
    next2.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    db.accounting = next2;
    appendLog2(
      actor,
      "Accounting",
      body.action || "UPDATE",
      body.details || "Memperbarui struktur pembukuan accounting 14 sheet"
    );
    await saveDatabase();
    res.json({ accounting: db.accounting, activityLogs: db.activityLogs });
  } catch (err) {
    next(err);
  }
});
app.put("/api/accounting/access", requireAuth, async (req, res, next) => {
  try {
    const actor = req.authUser;
    if (actor.role !== "super_admin") {
      res.status(403).json({
        error: "Hanya Super Admin yang dapat mengatur hak akses Dashboard & Modul Accounting."
      });
      return;
    }
    const { updates } = req.body;
    if (!Array.isArray(updates)) {
      res.status(400).json({ error: "Format pengaturan akses accounting tidak valid." });
      return;
    }
    const changedNames = [];
    for (const item of updates) {
      if (!item || typeof item.userId !== "string") continue;
      const target = db.users.find((u) => u.id === item.userId);
      if (!target || target.role === "super_admin") continue;
      const baseCrud = sanitizeCrudMap(target.role, target.crudPermissions, target.permissions);
      const nextPembukuan = {
        create: Boolean(item.pembukuan?.create),
        read: Boolean(
          item.pembukuan?.read || item.pembukuan?.create || item.pembukuan?.update || item.pembukuan?.delete
        ),
        update: Boolean(item.pembukuan?.update),
        delete: Boolean(item.pembukuan?.delete)
      };
      const nextDashboardRead = Boolean(item.dashboardPembukuanRead || nextPembukuan.read);
      baseCrud.dashboard_pembukuan = {
        create: false,
        read: nextDashboardRead,
        update: false,
        delete: false
      };
      baseCrud.pembukuan = nextPembukuan;
      target.crudPermissions = sanitizeCrudMap(target.role, baseCrud, target.permissions);
      target.permissions = deriveModulePermissions(target.crudPermissions, target.role);
      changedNames.push(target.name);
    }
    appendLog2(
      actor,
      "Accounting",
      "SETTINGS",
      `Memperbarui pengaturan akses Dashboard & Modul Accounting (${changedNames.length} user)`
    );
    await saveDatabase();
    res.json({
      users: db.users.map(sanitizeUser),
      activityLogs: db.activityLogs
    });
  } catch (err) {
    next(err);
  }
});
app.get("/api/database/status", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat melihat status database." });
      return;
    }
    const mysql2 = await ensureMysqlConnection(db);
    if (mysql2) db = mysql2.database;
    const status = await getDatabaseStatus(db);
    res.json(status);
  } catch (err) {
    next(err);
  }
});
app.get("/api/database/backup", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat melihat status backup." });
      return;
    }
    res.json(await getDatabaseBackupStatus());
  } catch (err) {
    next(err);
  }
});
app.post("/api/database/backup", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menjalankan backup." });
      return;
    }
    const result = await runDatabaseBackup({
      reason: "manual",
      snapshot: buildSyncSnapshotPayload(),
      users: db.users
    });
    res.status(result.ok ? 200 : 500).json(result);
  } catch (err) {
    next(err);
  }
});
app.get("/api/database/backup/download", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat mengunduh backup." });
      return;
    }
    const target = await resolveBackupFilePath(String(req.query.file ?? ""));
    if (!target) {
      res.status(404).json({ error: "File backup tidak ditemukan." });
      return;
    }
    res.setHeader("Content-Type", "application/gzip");
    res.setHeader("Content-Disposition", `attachment; filename="${path3.basename(target)}"`);
    res.sendFile(target);
  } catch (err) {
    next(err);
  }
});
app.delete("/api/database/backup", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menghapus backup." });
      return;
    }
    const fileName = String(req.query.file ?? "");
    const removed = await deleteDatabaseBackup(fileName);
    if (!removed) {
      res.status(404).json({ error: "File backup tidak ditemukan." });
      return;
    }
    res.json({ ok: true, removed: fileName, status: await getDatabaseBackupStatus() });
  } catch (err) {
    next(err);
  }
});
app.post("/api/database/test", requireAuth, async (req, res, next) => {
  try {
    if (req.authUser.role !== "super_admin") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menguji koneksi database." });
      return;
    }
    const result = await testMysqlConnection();
    if (result.ok && result.driver === "mysql") {
      const mysql2 = await ensureMysqlConnection(db);
      if (mysql2) db = mysql2.database;
    }
    res.status(result.ok ? 200 : 502).json(result);
  } catch (err) {
    next(err);
  }
});
app.get("/api/database/export-sql", requireAuth, (req, res) => {
  const actor = req.authUser;
  if (actor.role !== "super_admin") {
    res.status(403).json({ error: "Hanya Super Admin yang dapat mengekspor dump SQL." });
    return;
  }
  const includeUsers = req.query.includeUsers !== "0";
  const sql = buildMysqlDumpSql({
    snapshot: buildSyncSnapshotPayload(),
    users: includeUsers ? db.users : [],
    includeSchema: true
  });
  res.setHeader("Content-Type", "application/sql; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="bokatrans-cpanel-mysql.sql"');
  res.send(sql);
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Endpoint API tidak ditemukan." });
});
app.use("/api", (err, _req, res, _next) => {
  console.error("API Error:", err);
  res.status(500).json({ error: err?.message || "Terjadi kesalahan internal pada server." });
});
async function initializeStorage() {
  db = await initStorage();
  SESSION_SECRET = await resolveStorageSessionSecret();
  await ensureDocSigningSecret();
  await syncEnvSuperAdmin();
  storageReady = true;
  startMysqlReconnectWatcher();
  startDatabaseBackupScheduler(() => ({
    snapshot: buildSyncSnapshotPayload(),
    users: db.users
  }));
  console.log("[Startup] Database dan autentikasi siap.");
}
var MYSQL_WATCHER_INTERVAL_MS = 6e4;
function startMysqlReconnectWatcher() {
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
              "[Storage] MySQL masih belum tersedia; percobaan sambung ulang otomatis setiap 60 detik."
            );
          }
          return;
        }
        announcedDown = false;
        if (wasConnected) return;
        db = pool.database;
        wasConnected = true;
        await persistDatabase(db);
        console.log("[Storage] MySQL kembali tersedia; data JSON disinkronkan ke MySQL.");
      } catch (err) {
        wasConnected = false;
        console.warn("[Storage] Penyambungan ulang MySQL gagal:", err?.message);
      }
    })();
  }, MYSQL_WATCHER_INTERVAL_MS);
  timer.unref?.();
}
async function startServer() {
  const rawPort = process.env.PORT;
  const port = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3001;
  const useViteMiddleware = process.env.NODE_ENV !== "production" && !rawPort;
  if (useViteMiddleware) {
    await initializeStorage();
    startNotifScheduler();
    let viteMiddleware = null;
    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
      } else if (req.path.startsWith("/api/")) {
        next();
      } else {
        res.status(503).send("Menyiapkan aplikasi, silakan muat ulang sebentar lagi...");
      }
    });
    app.listen(typeof port === "number" ? port : 3e3, "0.0.0.0", () => {
      console.log(`BOKATRANS Operational CMS running on http://0.0.0.0:${port}`);
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    viteMiddleware = vite.middlewares;
  } else {
    const currentFileDir = path3.dirname(fileURLToPath(import.meta.url));
    const distCandidates = [
      path3.resolve(currentFileDir, "dist"),
      path3.resolve(process.cwd(), "dist")
    ];
    const distDir = distCandidates.find((dir) => fs2.existsSync(dir)) || distCandidates[1];
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (path3.basename(filePath) === "index.html") {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          }
        }
      })
    );
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "Endpoint API tidak ditemukan." });
        return;
      }
      if (req.path.startsWith(DOC_VERIFY_PATH) || req.path.startsWith(DOC_QR_LINK_PATH)) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.sendFile(path3.join(distDir, "index.html"));
        return;
      }
      if (path3.extname(req.path)) {
        res.status(404).type("text/plain").send("Asset tidak ditemukan. Muat ulang aplikasi untuk mengambil versi terbaru.");
        return;
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.sendFile(path3.join(distDir, "index.html"));
    });
    const server = typeof port === "string" ? app.listen(port, () => {
      console.log(`BOKATRANS Operational CMS running on socket ${port}`);
    }) : app.listen(port, "0.0.0.0", () => {
      console.log(`BOKATRANS Operational CMS running on http://0.0.0.0:${port}`);
    });
    void initializeStorage().catch((err) => {
      console.error("Gagal menyiapkan storage BOKATRANS CMS:", err);
      server.close(() => process.exit(1));
    });
    startNotifScheduler();
  }
}
startServer().catch((err) => {
  console.error("Gagal memulai server BOKATRANS CMS:", err);
  process.exit(1);
});
