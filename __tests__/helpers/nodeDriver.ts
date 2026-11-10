/** Test driver backed by Node's built-in SQLite so repository/migration tests hit a real engine. */
import type { Driver, SQLValue } from '@/db/driver';

export function createNodeDriver(): Driver {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  let depth = 0;
  return {
    exec: async (sql) => { db.exec(sql); },
    run: async (sql, params: SQLValue[] = []) => { const r = db.prepare(sql).run(...params); return { changes: Number(r.changes) }; },
    all: async (sql, params: SQLValue[] = []) => db.prepare(sql).all(...params) as never,
    first: async (sql, params: SQLValue[] = []) => (db.prepare(sql).get(...params) ?? null) as never,
    transaction: async (fn) => {
      if (depth > 0) return fn();
      depth++;
      db.exec('BEGIN');
      try { await fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
    },
  };
}
