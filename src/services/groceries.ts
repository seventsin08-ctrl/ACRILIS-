import { logActivity } from '@/db/activity';
import { db } from '@/db/models';
import { query, transaction } from '@/db/repo';
import { todayISO } from '@/lib/dates';

/** Case/space/plural-insensitive key used for duplicate detection. */
export function normalizeItem(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(es|s)$/, '');
}

export async function frequentItems(limit = 12) {
  return query<{ name: string; n: number; last_price: number | null; unit: string | null; category: string | null }>(
    `SELECT name, COUNT(*) AS n, MAX(actual_price) AS last_price, MAX(unit) AS unit, MAX(category) AS category
     FROM grocery_items WHERE user_id = ? AND deleted = 0 AND (purchased = 1 OR recurring = 1 OR favorite = 1)
     GROUP BY LOWER(TRIM(name)) ORDER BY favorite DESC, n DESC LIMIT ${Math.floor(limit)}`);
}

export async function createFromTemplate(templateId: string, name?: string) {
  const tpl = await db.groceryLists.get(templateId);
  if (!tpl) throw new Error('Template not found');
  const items = await db.groceryItems.list({ where: 'list_id = ?', params: [templateId] });
  let id = '';
  await transaction(async () => {
    id = await db.groceryLists.insert({ name: name ?? `${tpl.name} – ${todayISO()}`, store: tpl.store, is_template: 0, shop_date: null, notes: tpl.notes, completed_at: null }, { silent: true });
    for (const it of items) {
      await db.groceryItems.insert({ list_id: id, name: it.name, quantity: it.quantity, unit: it.unit, est_price: it.est_price, actual_price: null, store: it.store, category: it.category, priority: it.priority, purchased: 0, purchased_at: null, recurring: it.recurring, favorite: it.favorite }, { silent: true });
    }
  }, ['grocery_lists', 'grocery_items']);
  return id;
}

export async function saveAsTemplate(listId: string) {
  const l = await db.groceryLists.get(listId);
  if (!l) return;
  const items = await db.groceryItems.list({ where: 'list_id = ?', params: [listId] });
  await transaction(async () => {
    const id = await db.groceryLists.insert({ name: `${l.name} (template)`, store: l.store, is_template: 1, shop_date: null, notes: l.notes, completed_at: null }, { silent: true });
    for (const it of items) await db.groceryItems.insert({ list_id: id, name: it.name, quantity: it.quantity, unit: it.unit, est_price: it.est_price, actual_price: null, store: it.store, category: it.category, priority: it.priority, purchased: 0, purchased_at: null, recurring: it.recurring, favorite: it.favorite }, { silent: true });
  }, ['grocery_lists', 'grocery_items']);
}

/** Marks a trip complete; optionally records the actual total as a Groceries expense. */
export async function completeShopping(listId: string, opts: { logExpense: boolean; accountId: string | null; amount: number }) {
  const l = await db.groceryLists.get(listId);
  if (!l) return;
  await transaction(async () => {
    await db.groceryLists.update(listId, { completed_at: new Date().toISOString() }, { silent: true });
    if (opts.logExpense && opts.amount > 0) {
      const cat = (await db.categories.list({ where: "name = 'Groceries' AND kind = 'expense'", limit: 1 }))[0];
      await db.transactions.insert({ kind: 'expense', amount: opts.amount, account_id: opts.accountId, category_id: cat?.id ?? null, date: todayISO(), payee: l.store ?? l.name, notes: `Groceries · ${l.name}`, source_type: 'grocery_list', source_id: listId }, { silent: true });
    }
  }, ['grocery_lists', 'transactions']);
  logActivity('completed', 'grocery_list', listId, `Finished shopping: ${l.name}`);
}

export async function grocerySpendHistory(months = 6) {
  return query<{ month: string; total: number }>(
    `SELECT substr(t.date,1,7) AS month, SUM(t.amount) AS total FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ? AND t.deleted = 0 AND t.kind = 'expense' AND LOWER(c.name) = 'groceries' AND t.date >= date('now', ?)
     GROUP BY month ORDER BY month`, [`-${months} months`]);
}
