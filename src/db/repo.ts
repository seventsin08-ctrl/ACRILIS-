/**
 * Generic user-scoped repository over the tables declared in schema.ts.
 * - Every query is filtered by the signed-in user's id (account isolation).
 * - Column names are whitelisted against the schema (no SQL from user input).
 * - Deletes are soft (tombstones) so sync can propagate them; `purge` hard-deletes.
 * - Writes mark rows `sync_status = 'pending'` and bump the reactive data version.
 */
import { nowISO } from '@/lib/dates';
import { uuid } from '@/lib/id';
import { getDriver, type SQLValue } from './driver';
import { TABLES, type TableName, type TableSpec } from './schema';

export type Row = { id: string; user_id: string; created_at: string; updated_at: string; deleted: number; sync_status: string; remote_updated_at: string | null } & Record<string, unknown>;

export type ChangeKey = TableName | 'activity' | 'notification_log' | 'sync_conflicts' | 'suggestion_state';
type Listener = (tables: ChangeKey[]) => void;
const listeners = new Set<Listener>();
export function onDataChange(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function emitChange(tables: ChangeKey[]) {
  listeners.forEach((l) => l(tables));
}

let currentUserId: string | null = null;
export const setRepoUser = (id: string | null) => {
  currentUserId = id;
};
export function requireUser(): string {
  if (!currentUserId) throw new Error('No signed-in user');
  return currentUserId;
}
export const getRepoUser = () => currentUserId;

function cleanValues(table: TableName, values: Record<string, unknown>): Record<string, SQLValue> {
  const spec: TableSpec = TABLES[table];
  const out: Record<string, SQLValue> = {};
  for (const [k, v] of Object.entries(values)) {
    if (!(k in spec.columns)) continue;
    if (v === undefined) continue;
    if (typeof v === 'boolean') out[k] = v ? 1 : 0;
    else if (v !== null && typeof v === 'object') out[k] = JSON.stringify(v);
    else if (typeof v === 'number' && !Number.isFinite(v)) out[k] = null;
    else out[k] = v as SQLValue;
  }
  return out;
}

export interface ListOptions {
  where?: string; // SQL fragment using ? placeholders — developer-authored only
  params?: SQLValue[];
  orderBy?: string;
  limit?: number;
  includeDeleted?: boolean;
}

export function repo<T extends Record<string, unknown>>(table: TableName) {
  type Full = Row & T;
  return {
    table,
    async list(opts: ListOptions = {}): Promise<Full[]> {
      const db = await getDriver();
      const uid = requireUser();
      const where = [`user_id = ?`, opts.includeDeleted ? '1=1' : 'deleted = 0', opts.where ? `(${opts.where})` : '1=1'].join(' AND ');
      const sql = `SELECT * FROM ${table} WHERE ${where}${opts.orderBy ? ` ORDER BY ${opts.orderBy}` : ''}${opts.limit ? ` LIMIT ${Math.floor(opts.limit)}` : ''}`;
      return db.all<Full>(sql, [uid, ...(opts.params ?? [])]);
    },
    async get(id: string): Promise<Full | null> {
      const db = await getDriver();
      return db.first<Full>(`SELECT * FROM ${table} WHERE id = ? AND user_id = ? AND deleted = 0`, [id, requireUser()]);
    },
    async insert(values: Partial<T> & { id?: string }, opts: { silent?: boolean } = {}): Promise<string> {
      const db = await getDriver();
      const id = values.id ?? uuid();
      const now = nowISO();
      const data = { ...cleanValues(table, values), id, user_id: requireUser(), created_at: now, updated_at: now, deleted: 0, sync_status: 'pending' };
      const cols = Object.keys(data);
      await db.run(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, Object.values(data));
      if (!opts.silent) emitChange([table]);
      return id;
    },
    async update(id: string, patch: Partial<T>, opts: { silent?: boolean } = {}): Promise<void> {
      const db = await getDriver();
      const data = cleanValues(table, patch);
      const cols = Object.keys(data);
      const sets = [...cols.map((c) => `${c} = ?`), 'updated_at = ?', "sync_status = 'pending'"];
      await db.run(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, [...Object.values(data), nowISO(), id, requireUser()]);
      if (!opts.silent) emitChange([table]);
    },
    async remove(id: string): Promise<void> {
      const db = await getDriver();
      await db.run(`UPDATE ${table} SET deleted = 1, updated_at = ?, sync_status = 'pending' WHERE id = ? AND user_id = ?`, [nowISO(), id, requireUser()]);
      emitChange([table]);
    },
    async removeWhere(where: string, params: SQLValue[]): Promise<void> {
      const db = await getDriver();
      await db.run(`UPDATE ${table} SET deleted = 1, updated_at = ?, sync_status = 'pending' WHERE user_id = ? AND (${where})`, [nowISO(), requireUser(), ...params]);
      emitChange([table]);
    },
    async count(where?: string, params: SQLValue[] = []): Promise<number> {
      const db = await getDriver();
      const r = await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ? AND deleted = 0${where ? ` AND (${where})` : ''}`, [requireUser(), ...params]);
      return r?.n ?? 0;
    },
  };
}

/** Raw, user-scoped read helper for aggregate queries. The SQL must include `user_id = ?` as the first placeholder. */
export async function query<T = Record<string, unknown>>(sql: string, params: SQLValue[] = []): Promise<T[]> {
  const db = await getDriver();
  return db.all<T>(sql, [requireUser(), ...params]);
}
export async function queryFirst<T = Record<string, unknown>>(sql: string, params: SQLValue[] = []): Promise<T | null> {
  const db = await getDriver();
  return db.first<T>(sql, [requireUser(), ...params]);
}

export async function transaction(fn: () => Promise<void>, tables: TableName[] = []) {
  const db = await getDriver();
  await db.transaction(fn);
  if (tables.length) emitChange(tables);
}
