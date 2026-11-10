import * as SQLite from 'expo-sqlite';
import type { Driver, SQLValue } from './driver';

export async function createExpoDriver(name = 'acrilis.db'): Promise<Driver> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  let inTx = false;
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SQLValue[] = []) => {
      const r = await db.runAsync(sql, params);
      return { changes: r.changes };
    },
    all: (sql, params: SQLValue[] = []) => db.getAllAsync(sql, params) as never,
    first: (sql, params: SQLValue[] = []) => db.getFirstAsync(sql, params) as never,
    transaction: async (fn) => {
      // nested calls join the outer transaction
      if (inTx) return fn();
      inTx = true;
      try {
        await db.withTransactionAsync(fn);
      } finally {
        inTx = false;
      }
    },
  };
}
