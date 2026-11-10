import type { Driver } from './driver';
import { createTableSQL, LOCAL_TABLES_SQL, TABLES, TABLE_NAMES, type TableName, type TableSpec } from './schema';

/**
 * Versioned migrations, tracked with PRAGMA user_version.
 * Add new steps to the end — never edit a shipped step. After the steps run,
 * `reconcileColumns` adds any column declared in schema.ts but missing on disk
 * (additive only), so app updates never drop or rewrite user data.
 */
export const MIGRATIONS: { version: number; name: string; up: (db: Driver) => Promise<void> }[] = [
  {
    version: 1,
    name: 'initial schema',
    up: async (db) => {
      for (const t of TABLE_NAMES) await db.exec(createTableSQL(t));
      await db.exec(LOCAL_TABLES_SQL);
    },
  },
];

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export async function migrate(db: Driver): Promise<{ from: number; to: number }> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version > from) {
      await db.transaction(async () => {
        await m.up(db);
        await db.exec(`PRAGMA user_version = ${m.version}`);
      });
    }
  }
  await reconcileColumns(db);
  return { from, to: Math.max(from, LATEST_VERSION) };
}

async function reconcileColumns(db: Driver) {
  for (const t of TABLE_NAMES) {
    // a table introduced in schema.ts after the last migration
    await db.exec(createTableSQL(t));
    const info = await db.all<{ name: string }>(`PRAGMA table_info(${t})`);
    const have = new Set(info.map((c) => c.name));
    const spec: TableSpec = TABLES[t as TableName];
    for (const [col, type] of Object.entries(spec.columns)) {
      if (!have.has(col)) await db.exec(`ALTER TABLE ${t} ADD COLUMN ${col} ${type}`);
    }
  }
}
