import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MYSQL_DDL_STATEMENTS,
  MYSQL_TABLES_DOC,
  buildMysqlDumpSql,
  escapeSqlLiteral,
  getMysqlConfigFromEnv,
} from './mysqlSchema.ts';
import { createInitialSnapshot } from './seedData.ts';

test('getMysqlConfigFromEnv returns null when required vars are missing', () => {
  assert.equal(getMysqlConfigFromEnv({}), null);
  assert.equal(getMysqlConfigFromEnv({ MYSQL_HOST: 'localhost', MYSQL_DATABASE: 'db' }), null);
});

test('getMysqlConfigFromEnv parses valid env variables with defaults', () => {
  const cfg = getMysqlConfigFromEnv({
    MYSQL_HOST: 'localhost',
    MYSQL_DATABASE: 'cpanel_bokatrans',
    MYSQL_USER: 'cpanel_user',
    MYSQL_PASSWORD: 'secret-password',
    MYSQL_PORT: '3307',
    MYSQL_SSL: 'true',
  });
  assert.deepEqual(cfg, {
    host: 'localhost',
    port: 3307,
    database: 'cpanel_bokatrans',
    user: 'cpanel_user',
    password: 'secret-password',
    ssl: true,
  });
});

test('MYSQL_DDL_STATEMENTS defines all 15 tables with utf8mb4 and InnoDB', () => {
  assert.equal(MYSQL_DDL_STATEMENTS.length, 15);
  assert.equal(MYSQL_TABLES_DOC.length, 15);
  for (const tbl of MYSQL_TABLES_DOC) {
    const matched = MYSQL_DDL_STATEMENTS.some((ddl) =>
      ddl.includes(`CREATE TABLE IF NOT EXISTS ${tbl.tableName} `)
    );
    assert.equal(matched, true, `Missing DDL for ${tbl.tableName}`);
  }
  for (const ddl of MYSQL_DDL_STATEMENTS) {
    assert.equal(ddl.includes('ENGINE=InnoDB'), true);
    assert.equal(ddl.includes('utf8mb4'), true);
  }
});

test('escapeSqlLiteral safely escapes quotes, backslashes, newlines, and null values', () => {
  assert.equal(escapeSqlLiteral(null), 'NULL');
  assert.equal(escapeSqlLiteral(undefined), 'NULL');
  assert.equal(escapeSqlLiteral(true), '1');
  assert.equal(escapeSqlLiteral(false), '0');
  assert.equal(escapeSqlLiteral(42.5), '42.5');
  assert.equal(
    escapeSqlLiteral("PT. O'Reilly \\ \"Demo\"\nLine2"),
    "'PT. O\\'Reilly \\\\ \\\"Demo\\\"\\nLine2'"
  );
});

test('buildMysqlDumpSql generates importable schema and data statements', () => {
  const snapshot = createInitialSnapshot();
  snapshot.settings.companyName = "PT. Uji 'Quote' & \\ Slash";
  const sql = buildMysqlDumpSql({
    snapshot,
    includeSchema: true,
    users: [
      {
        id: 'usr-1',
        name: 'Super Admin',
        username: 'superadmin',
        role: 'super_admin',
        active: true,
        permissions: ['dashboard', 'pengaturan_cms'],
        createdAt: '2026-12-14T00:00:00.000Z',
        passwordHash: 'hash123',
        salt: 'salt123',
      },
    ],
  });

  assert.equal(sql.includes('CREATE TABLE IF NOT EXISTS cms_shipments'), true);
  assert.equal(sql.includes('REPLACE INTO cms_settings'), true);
  assert.equal(sql.includes('REPLACE INTO cms_users'), true);
  assert.equal(sql.includes('REPLACE INTO cms_shipments'), true);
  assert.equal(sql.includes("PT. Uji \\'Quote\\' & \\\\ Slash"), true);
});
