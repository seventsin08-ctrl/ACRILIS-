import { nowISO } from '@/lib/dates';
import { uuid } from '@/lib/id';
import { getDriver } from './driver';
import { emitChange, getRepoUser } from './repo';

/** Append to the recent-activity timeline shown on the dashboard. Never throws. */
export async function logActivity(action: 'created' | 'updated' | 'deleted' | 'completed' | 'paid' | 'contributed' | 'restored', entity: string, entityId: string, label: string) {
  try {
    const uid = getRepoUser();
    if (!uid) return;
    const db = await getDriver();
    await db.run('INSERT INTO activity (id, user_id, action, entity, entity_id, label, at) VALUES (?,?,?,?,?,?,?)', [uuid(), uid, action, entity, entityId, label, nowISO()]);
    // keep the timeline bounded
    await db.run('DELETE FROM activity WHERE user_id = ? AND id NOT IN (SELECT id FROM activity WHERE user_id = ? ORDER BY at DESC LIMIT 200)', [uid, uid]);
    emitChange(['activity']);
  } catch {}
}

export async function kvGet(key: string): Promise<string | null> {
  const uid = getRepoUser();
  if (!uid) return null;
  const db = await getDriver();
  const r = await db.first<{ value: string }>('SELECT value FROM kv WHERE user_id = ? AND key = ?', [uid, key]);
  return r?.value ?? null;
}
export async function kvSet(key: string, value: string) {
  const uid = getRepoUser();
  if (!uid) return;
  const db = await getDriver();
  await db.run('INSERT INTO kv (user_id, key, value) VALUES (?,?,?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value', [uid, key, value]);
}
