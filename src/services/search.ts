import { kvGet, kvSet } from '@/db/activity';
import { query } from '@/db/repo';

export interface SearchHit { key: string; type: string; title: string; subtitle: string | null; icon: string; route: string }

const SOURCES: { type: string; table: string; title: string; sub: string; text: string[]; icon: string; route: (id: string, row: Record<string, unknown>) => string }[] = [
  { type: 'Vehicle', table: 'vehicles', title: 'name', sub: "COALESCE(brand,'') || ' ' || COALESCE(model,'') || ' ' || COALESCE(plate,'')", text: ['name', 'brand', 'model', 'plate', 'vin', 'notes'], icon: 'car-outline', route: (id) => `/vehicles/${id}` },
  { type: 'Service', table: 'vehicle_services', title: 'service_type', sub: "date || ' · ' || COALESCE(provider,'')", text: ['service_type', 'provider', 'notes'], icon: 'construct-outline', route: (id) => `/edit/vehicle_service?id=${id}` },
  { type: 'Bill', table: 'bills', title: 'name', sub: "'due ' || due_date", text: ['name', 'category', 'notes'], icon: 'receipt-outline', route: (id) => `/bills/${id}` },
  { type: 'Grocery', table: 'grocery_items', title: 'name', sub: "COALESCE(category,'') || ' ' || COALESCE(store,'')", text: ['name', 'category', 'store'], icon: 'cart-outline', route: (_id, r) => `/groceries/${r.list_id}` },
  { type: 'Grocery list', table: 'grocery_lists', title: 'name', sub: "COALESCE(store,'')", text: ['name', 'store', 'notes'], icon: 'list-outline', route: (id) => `/groceries/${id}` },
  { type: 'Transaction', table: 'transactions', title: "COALESCE(payee, kind)", sub: "date || ' · ' || kind", text: ['payee', 'notes'], icon: 'swap-vertical-outline', route: (id) => `/edit/transaction?id=${id}` },
  { type: 'Task', table: 'tasks', title: 'title', sub: "COALESCE(due_date,'no date')", text: ['title', 'notes', 'category'], icon: 'checkbox-outline', route: (id) => `/edit/task?id=${id}` },
  { type: 'Note', table: 'notes', title: 'title', sub: "substr(COALESCE(body,''),1,60)", text: ['title', 'body'], icon: 'document-text-outline', route: (id) => `/edit/note?id=${id}` },
  { type: 'Document', table: 'documents', title: 'title', sub: "category || ' · ' || COALESCE(file_name,'')", text: ['title', 'notes', 'file_name', 'category'], icon: 'folder-open-outline', route: (id) => `/documents/${id}` },
  { type: 'Event', table: 'events', title: 'title', sub: "kind || ' · ' || date", text: ['title', 'location', 'notes'], icon: 'calendar-outline', route: (id) => `/edit/event?id=${id}` },
  { type: 'Savings goal', table: 'goals', title: 'name', sub: "COALESCE(target_date,'')", text: ['name', 'notes'], icon: 'flag-outline', route: (id) => `/savings/${id}` },
  { type: 'Household', table: 'household_items', title: 'name', sub: "kind || ' · ' || COALESCE(location,'')", text: ['name', 'brand', 'model', 'serial', 'location', 'category', 'notes'], icon: 'home-outline', route: (id) => `/household/${id}` },
  { type: 'Debt', table: 'debts', title: 'name', sub: "COALESCE(lender,'')", text: ['name', 'lender', 'notes'], icon: 'trending-down-outline', route: (id) => `/edit/debt?id=${id}` },
  { type: 'Tracker', table: 'custom_trackers', title: 'name', sub: "'custom tracker'", text: ['name'], icon: 'grid-outline', route: (id) => `/custom/${id}` },
];

export const SEARCH_TYPES = SOURCES.map((s) => s.type);

export async function globalSearch(text: string, types?: string[], limit = 8): Promise<SearchHit[]> {
  const q = text.trim();
  if (q.length < 2) return [];
  const like = `%${q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
  const out: SearchHit[] = [];
  for (const s of SOURCES) {
    if (types?.length && !types.includes(s.type)) continue;
    const rows = await query<Record<string, unknown> & { id: string; t: string; s: string | null }>(
      `SELECT *, ${s.title} AS t, ${s.sub} AS s FROM ${s.table} WHERE user_id = ? AND deleted = 0 AND (${s.text.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ')}) ORDER BY updated_at DESC LIMIT ${limit}`,
      s.text.map(() => like));
    for (const r of rows) out.push({ key: `${s.table}:${r.id}`, type: s.type, title: String(r.t ?? ''), subtitle: r.s ?? null, icon: s.icon, route: s.route(r.id, r) });
  }
  return out;
}

export async function recentItems(): Promise<SearchHit[]> {
  try { return JSON.parse((await kvGet('search.recent')) ?? '[]'); } catch { return []; }
}
export async function pushRecent(hit: SearchHit) {
  const list = (await recentItems()).filter((h) => h.key !== hit.key);
  await kvSet('search.recent', JSON.stringify([hit, ...list].slice(0, 12)));
}
export async function clearRecent() { await kvSet('search.recent', '[]'); }
