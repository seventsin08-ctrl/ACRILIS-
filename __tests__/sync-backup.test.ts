import { setDriverFactory, getDriver } from '@/db/driver';
import { migrate } from '@/db/migrations';
import { db } from '@/db/models';
import { setRepoUser } from '@/db/repo';
import { createNodeDriver } from './helpers/nodeDriver';

/* ---- fake Supabase "records" backend with the same semantics as supabase/migrations push_record ---- */
type Rec = { table_name: string; id: string; data: Record<string, unknown>; deleted: boolean; updated_at: string };
const mockServer = new Map<string, Rec>();
let mockTick = 0;
const mockClock = () => new Date(Date.UTC(2026, 10, 10, 0, 0, mockTick++)).toISOString();
const serverEdit = (table: string, id: string, patch: Record<string, unknown>) => {
  const r = mockServer.get(`${table}|${id}`)!;
  mockServer.set(`${table}|${id}`, { ...r, data: { ...r.data, ...patch }, updated_at: mockClock() });
};

jest.mock('@/services/supabase', () => ({
  isCloudConfigured: true,
  AUTH_REDIRECT: 'acrilis://auth-callback',
  supabase: {
    rpc: async (_fn: string, a: { p_table: string; p_id: string; p_data: Record<string, unknown>; p_deleted: boolean; p_base: string | null }) => {
      const key = `${a.p_table}|${a.p_id}`;
      const r = mockServer.get(key);
      if (!r) {
        const n = { table_name: a.p_table, id: a.p_id, data: a.p_data, deleted: a.p_deleted, updated_at: mockClock() };
        mockServer.set(key, n);
        return { data: [{ status: 'ok', updated_at: n.updated_at, data: null, deleted: n.deleted }], error: null };
      }
      if (!a.p_base || r.updated_at > a.p_base) {
        if (JSON.stringify(r.data) === JSON.stringify(a.p_data) && r.deleted === a.p_deleted) return { data: [{ status: 'ok', updated_at: r.updated_at, data: null, deleted: r.deleted }], error: null };
        return { data: [{ status: 'conflict', updated_at: r.updated_at, data: r.data, deleted: r.deleted }], error: null };
      }
      const n = { ...r, data: a.p_data, deleted: a.p_deleted, updated_at: mockClock() };
      mockServer.set(key, n);
      return { data: [{ status: 'ok', updated_at: n.updated_at, data: null, deleted: n.deleted }], error: null };
    },
    from: () => {
      let cursor = '';
      let lim = 500;
      const q = {
        select: () => q,
        gt: (_c: string, v: string) => { cursor = v; return q; },
        order: () => q,
        limit: (n: number) => { lim = n; return q; },
        then: (res: (v: { data: Rec[]; error: null }) => void) => res({ data: [...mockServer.values()].filter((r) => r.updated_at > cursor).sort((a, b) => a.updated_at.localeCompare(b.updated_at)).slice(0, lim), error: null }),
      };
      return q;
    },
    auth: { onAuthStateChange: jest.fn(), getSession: jest.fn() },
  },
}));
jest.mock('@react-native-community/netinfo', () => ({ fetch: async () => ({ isConnected: true }), addEventListener: jest.fn() }));

import { listConflicts, pendingCount, resolveConflict, syncNow } from '@/services/sync';
import { useAuth } from '@/stores/auth';
import { restoreBackup, wipeLocalUserData } from '@/services/dataTransfer';

jest.mock('expo-print', () => ({}));
jest.mock('expo-sharing', () => ({}));

async function freshDevice(user = 'u1') {
  setDriverFactory(async () => createNodeDriver());
  await migrate(await getDriver());
  setRepoUser(user);
  useAuth.setState({ status: 'signedIn', user: { id: user, email: 'o@example.com', name: 'Owner', mode: 'cloud', emailVerified: true, avatarUri: null } });
}

beforeEach(() => { mockServer.clear(); mockTick = 0; });

describe('cloud sync', () => {
  test('pushes pending rows, then a second device pulls them', async () => {
    await freshDevice();
    await db.vehicles.insert({ name: 'Civic', mileage: 42000 });
    await db.bills.insert({ name: 'Water', amount: 500_00, category: 'water', due_date: '2026-11-20', recurrence: 'monthly', active: 1 });
    expect(await pendingCount()).toBe(2);
    const r1 = await syncNow();
    expect(r1.pushed).toBe(2);
    expect(await pendingCount()).toBe(0);

    await freshDevice(); // phone #2, empty DB, same account
    const r2 = await syncNow();
    expect(r2.pulled).toBe(2);
    expect((await db.vehicles.list())[0]).toMatchObject({ name: 'Civic', mileage: 42000, sync_status: 'synced' });
  });

  test('concurrent edits become a conflict (no silent overwrite) and the owner can choose', async () => {
    await freshDevice();
    const id = await db.vehicles.insert({ name: 'Civic', mileage: 42000 });
    await syncNow();
    serverEdit('vehicles', id, { mileage: 43000 }); // other phone changed the cloud copy
    await db.vehicles.update(id, { mileage: 42500 }); // this phone changed it too
    const r = await syncNow();
    expect(r.conflicts).toBe(1);
    expect((await db.vehicles.get(id))!.mileage).toBe(42500); // local value untouched
    expect((mockServer.get(`vehicles|${id}`)!.data as { mileage: number }).mileage).toBe(43000); // cloud untouched
    const [c] = await listConflicts();
    await resolveConflict(c.id, 'remote');
    expect((await db.vehicles.get(id))!.mileage).toBe(43000);
    expect(await listConflicts()).toHaveLength(0);
  });

  test('keeping the local version re-uploads it over the newer cloud copy', async () => {
    await freshDevice();
    const id = await db.notes.insert({ title: 'Mine', body: 'a', pinned: 0 });
    await syncNow();
    serverEdit('notes', id, { title: 'Theirs' });
    await db.notes.update(id, { title: 'Mine v2' });
    await syncNow();
    const [c] = await listConflicts();
    await resolveConflict(c.id, 'local');
    await syncNow();
    expect((mockServer.get(`notes|${id}`)!.data as { title: string }).title).toBe('Mine v2');
  });

  test('remote changes apply to unmodified local rows; deletions propagate as tombstones', async () => {
    await freshDevice();
    const id = await db.notes.insert({ title: 'Shared', body: '', pinned: 0 });
    await syncNow();
    serverEdit('notes', id, { title: 'Edited elsewhere' });
    await syncNow();
    expect((await db.notes.get(id))!.title).toBe('Edited elsewhere');
    await db.notes.remove(id);
    await syncNow();
    expect(mockServer.get(`notes|${id}`)!.deleted).toBe(true);
  });
});

describe('backup & restore', () => {
  const backup = (rows: Record<string, unknown>[]) => ({ app: 'acrilis' as const, format: 1 as const, schemaVersion: 1, exportedAt: '2026-11-10T00:00:00Z', settings: {}, tables: { vehicles: rows } });
  test('merges: inserts missing, updates older, keeps newer local edits', async () => {
    await freshDevice('local-1');
    const keep = await db.vehicles.insert({ name: 'Local newer', mileage: 1 });
    const res = await restoreBackup(backup([
      { id: 'v-new', name: 'From backup', mileage: 10, created_at: '2026-01-01', updated_at: '2026-01-01', deleted: 0 },
      { id: keep, name: 'Old backup copy', mileage: 0, created_at: '2026-01-01', updated_at: '2020-01-01', deleted: 0 },
      { name: 'no id' },
    ]), { restoreSettings: false });
    expect(res).toEqual({ inserted: 1, updated: 0, skipped: 2 });
    expect((await db.vehicles.get(keep))!.name).toBe('Local newer');
    expect((await db.vehicles.get('v-new'))!.user_id).toBe('local-1');
  });
  test('never modifies rows that belong to another account', async () => {
    await freshDevice('owner-a');
    const id = await db.vehicles.insert({ name: 'A' });
    setRepoUser('owner-b');
    const res = await restoreBackup(backup([{ id, name: 'B overwrite', created_at: 'x', updated_at: '2099-01-01', deleted: 0 }]), { restoreSettings: false });
    expect(res.skipped).toBe(1);
    setRepoUser('owner-a');
    expect((await db.vehicles.get(id))!.name).toBe('A');
  });
  test('wipe removes only the current user', async () => {
    await freshDevice('owner-a');
    await db.vehicles.insert({ name: 'A' });
    setRepoUser('owner-b');
    await db.vehicles.insert({ name: 'B' });
    await wipeLocalUserData();
    expect(await db.vehicles.count()).toBe(0);
    setRepoUser('owner-a');
    expect(await db.vehicles.count()).toBe(1);
  });
});
