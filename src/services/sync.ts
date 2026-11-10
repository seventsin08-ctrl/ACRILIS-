/**
 * Optional Supabase synchronization (local-first).
 *
 * Cloud model: one `records` table (user_id, table_name, id, data jsonb, deleted, updated_at)
 * with Row Level Security (auth.uid() = user_id). The server owns `updated_at`.
 *
 * Push: each pending local row is sent via the `push_record` RPC with the server timestamp we
 *   last saw (`remote_updated_at`). The server updates atomically only if the cloud copy hasn't
 *   changed since; otherwise it returns 'conflict' and we store both versions for the owner.
 * Pull: rows with updated_at > last pull cursor. Local rows with unsynced edits are never
 *   overwritten — they become conflicts instead.
 * Attachments/document files stay on the device (only their metadata syncs).
 */
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { kvGet, kvSet } from '@/db/activity';
import { getDriver, type SQLValue } from '@/db/driver';
import { emitChange, getRepoUser, onDataChange } from '@/db/repo';
import { TABLES, TABLE_NAMES, type TableName, type TableSpec } from '@/db/schema';
import { nowISO } from '@/lib/dates';
import { uuid } from '@/lib/id';
import { useAuth } from '@/stores/auth';
import { getSettings, useSettings } from '@/stores/settings';
import { supabase } from './supabase';

export interface SyncResult { pushed: number; pulled: number; conflicts: number }
type RemoteRow = { table_name: string; id: string; data: Record<string, unknown>; deleted: boolean; updated_at: string };

const PAYLOAD_EXCLUDE = new Set(['user_id', 'deleted', 'sync_status', 'remote_updated_at']);

function payload(table: TableName, row: Record<string, unknown>) {
  const spec: TableSpec = TABLES[table];
  const out: Record<string, unknown> = { created_at: row.created_at, updated_at: row.updated_at };
  for (const c of Object.keys(spec.columns)) if (!PAYLOAD_EXCLUDE.has(c)) out[c] = row[c] ?? null;
  return out;
}

export function canSync() {
  const u = useAuth.getState().user;
  return !!supabase && u?.mode === 'cloud' && getSettings().syncEnabled;
}

let inFlight: Promise<SyncResult> | null = null;
export const syncState = { running: false, lastError: null as string | null };

export function syncNow(): Promise<SyncResult> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    syncState.running = true;
    try {
      if (!canSync()) throw new Error('Sync is available for signed-in cloud accounts with sync turned on.');
      const net = await NetInfo.fetch();
      if (net.isConnected === false) throw new Error("You're offline. Changes are saved on this device and will sync when you're back online.");
      const pushed = await push();
      const { pulled, conflicts } = await pull();
      const pushConflicts = await countConflicts();
      useSettings.getState().set({ lastSyncAt: nowISO() });
      syncState.lastError = null;
      return { pushed, pulled, conflicts: Math.max(conflicts, pushConflicts) };
    } catch (e) {
      syncState.lastError = (e as Error).message;
      throw e;
    } finally {
      syncState.running = false;
      inFlight = null;
    }
  })();
  return inFlight;
}

async function push(): Promise<number> {
  const d = await getDriver();
  const uid = getRepoUser()!;
  let n = 0;
  for (const t of TABLE_NAMES) {
    const rows = await d.all<Record<string, unknown>>(`SELECT * FROM ${t} WHERE user_id = ? AND sync_status = 'pending' LIMIT 500`, [uid]);
    for (const row of rows) {
      const { data, error } = await supabase!.rpc('push_record', {
        p_table: t, p_id: row.id as string, p_data: payload(t, row), p_deleted: !!row.deleted, p_base: (row.remote_updated_at as string | null) ?? null,
      });
      if (error) throw new Error(`Sync failed: ${error.message}`);
      const res = (Array.isArray(data) ? data[0] : data) as { status: string; updated_at: string; data: Record<string, unknown> | null; deleted: boolean };
      if (res.status === 'ok') {
        // Only mark synced if the row wasn't edited again while we were uploading.
        await d.run(`UPDATE ${t} SET sync_status = 'synced', remote_updated_at = ? WHERE id = ? AND user_id = ? AND updated_at = ?`, [res.updated_at, row.id as string, uid, row.updated_at as string]);
        n++;
      } else if (res.status === 'conflict') {
        await recordConflict(t, row, { table_name: t, id: row.id as string, data: res.data ?? {}, deleted: res.deleted, updated_at: res.updated_at });
      }
    }
  }
  return n;
}

async function pull(): Promise<{ pulled: number; conflicts: number }> {
  const d = await getDriver();
  const uid = getRepoUser()!;
  let cursor = (await kvGet('sync.pullCursor')) ?? '1970-01-01T00:00:00Z';
  let pulled = 0;
  let conflicts = 0;
  for (let page = 0; page < 50; page++) {
    const { data, error } = await supabase!.from('records').select('table_name,id,data,deleted,updated_at').gt('updated_at', cursor).order('updated_at', { ascending: true }).limit(500);
    if (error) throw new Error(`Sync failed: ${error.message}`);
    const rows = (data ?? []) as RemoteRow[];
    if (!rows.length) break;
    const touched = new Set<TableName>();
    await d.transaction(async () => {
      for (const r of rows) {
        if (!(TABLE_NAMES as string[]).includes(r.table_name)) continue;
        const t = r.table_name as TableName;
        const local = await d.first<Record<string, unknown>>(`SELECT * FROM ${t} WHERE id = ?`, [r.id]);
        if (local && local.user_id !== uid) continue; // never cross accounts
        if (local && (local.sync_status === 'pending' || local.sync_status === 'conflict')) {
          // Unsynced local edits (or an unresolved conflict) are never overwritten.
          if (local.remote_updated_at === r.updated_at) continue;
          const open = local.sync_status === 'conflict'
            ? await d.first<{ remote_updated_at: string }>('SELECT remote_updated_at FROM sync_conflicts WHERE user_id = ? AND table_name = ? AND record_id = ?', [uid, t, r.id])
            : null;
          if (open?.remote_updated_at === r.updated_at) continue;
          await recordConflict(t, local, r);
          conflicts++;
          continue;
        }
        await applyRemote(t, r, !!local);
        touched.add(t);
        pulled++;
      }
    });
    cursor = rows[rows.length - 1].updated_at;
    await kvSet('sync.pullCursor', cursor);
    if (touched.size) emitChange([...touched]);
    if (rows.length < 500) break;
  }
  return { pulled, conflicts };
}

async function applyRemote(t: TableName, r: RemoteRow, exists: boolean) {
  const d = await getDriver();
  const uid = getRepoUser()!;
  const spec: TableSpec = TABLES[t];
  const cols = Object.keys(spec.columns).filter((c) => c in r.data);
  const vals = cols.map((c) => r.data[c] as SQLValue);
  const created = (r.data.created_at as string) ?? r.updated_at;
  const updated = (r.data.updated_at as string) ?? r.updated_at;
  if (exists) {
    await d.run(`UPDATE ${t} SET ${[...cols.map((c) => `${c} = ?`), 'deleted = ?', 'updated_at = ?', "sync_status = 'synced'", 'remote_updated_at = ?'].join(', ')} WHERE id = ? AND user_id = ?`,
      [...vals, r.deleted ? 1 : 0, updated, r.updated_at, r.id, uid]);
  } else {
    const all = ['id', 'user_id', 'created_at', 'updated_at', 'deleted', 'sync_status', 'remote_updated_at', ...cols];
    await d.run(`INSERT INTO ${t} (${all.join(',')}) VALUES (${all.map(() => '?').join(',')})`, [r.id, uid, created, updated, r.deleted ? 1 : 0, 'synced', r.updated_at, ...vals]);
  }
}

async function recordConflict(t: TableName, local: Record<string, unknown>, remote: RemoteRow) {
  const d = await getDriver();
  const uid = getRepoUser()!;
  await d.run(`DELETE FROM sync_conflicts WHERE user_id = ? AND table_name = ? AND record_id = ?`, [uid, t, local.id as string]);
  await d.run(`INSERT INTO sync_conflicts (id,user_id,table_name,record_id,local_data,remote_data,remote_updated_at,created_at) VALUES (?,?,?,?,?,?,?,?)`,
    [uuid(), uid, t, local.id as string, JSON.stringify({ ...payload(t, local), deleted: !!local.deleted }), JSON.stringify({ ...remote.data, deleted: remote.deleted }), remote.updated_at, nowISO()]);
  await d.run(`UPDATE ${t} SET sync_status = 'conflict' WHERE id = ? AND user_id = ?`, [local.id as string, uid]);
  emitChange(['sync_conflicts']);
}

export async function countConflicts(): Promise<number> {
  const uid = getRepoUser();
  if (!uid) return 0;
  const d = await getDriver();
  const r = await d.first<{ n: number }>('SELECT COUNT(*) AS n FROM sync_conflicts WHERE user_id = ?', [uid]);
  return r?.n ?? 0;
}

export async function listConflicts() {
  const d = await getDriver();
  return d.all<{ id: string; table_name: TableName; record_id: string; local_data: string; remote_data: string; remote_updated_at: string; created_at: string }>(
    'SELECT * FROM sync_conflicts WHERE user_id = ? ORDER BY created_at DESC', [getRepoUser()!]);
}

/** Owner picks a side. 'local' re-queues our version against the newest cloud timestamp. */
export async function resolveConflict(conflictId: string, keep: 'local' | 'remote') {
  const d = await getDriver();
  const uid = getRepoUser()!;
  const c = await d.first<{ table_name: TableName; record_id: string; remote_data: string; remote_updated_at: string }>('SELECT * FROM sync_conflicts WHERE id = ? AND user_id = ?', [conflictId, uid]);
  if (!c) return;
  await d.transaction(async () => {
    if (keep === 'local') {
      await d.run(`UPDATE ${c.table_name} SET sync_status = 'pending', remote_updated_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`, [c.remote_updated_at, nowISO(), c.record_id, uid]);
    } else {
      const data = JSON.parse(c.remote_data) as Record<string, unknown> & { deleted?: boolean };
      const exists = !!(await d.first(`SELECT id FROM ${c.table_name} WHERE id = ?`, [c.record_id]));
      await applyRemote(c.table_name, { table_name: c.table_name, id: c.record_id, data, deleted: !!data.deleted, updated_at: c.remote_updated_at }, exists);
    }
    await d.run('DELETE FROM sync_conflicts WHERE id = ?', [conflictId]);
  });
  emitChange([c.table_name, 'sync_conflicts']);
}

export async function pendingCount(): Promise<number> {
  const uid = getRepoUser();
  if (!uid) return 0;
  const d = await getDriver();
  let n = 0;
  for (const t of TABLE_NAMES) {
    const r = await d.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ? AND sync_status = 'pending'`, [uid]);
    n += r?.n ?? 0;
  }
  return n;
}

let autoStarted = false;
export function startAutoSync() {
  if (autoStarted) return;
  autoStarted = true;
  const quiet = () => { if (canSync()) syncNow().catch(() => {}); };
  quiet();
  AppState.addEventListener('change', (s) => { if (s === 'active') quiet(); });
  let wasOffline = false;
  NetInfo.addEventListener((s) => {
    if (s.isConnected === false) wasOffline = true;
    else if (wasOffline && s.isConnected) { wasOffline = false; quiet(); }
  });
  let timer: ReturnType<typeof setTimeout> | null = null;
  onDataChange((tables) => {
    if (!tables.some((t) => (TABLE_NAMES as string[]).includes(t))) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(quiet, 20000);
  });
}
