/** Finance domain operations on top of the repositories. */
import { logActivity } from '@/db/activity';
import { db, type R, type Account, type Bill, type Category, type Transaction } from '@/db/models';
import { query, queryFirst, transaction } from '@/db/repo';
import { advance, financialMonth, todayISO, type Recurrence } from '@/lib/dates';
import { getSettings } from '@/stores/settings';

export const ACCOUNT_TYPES = [
  { value: 'cash', label: 'Cash', icon: 'cash-outline' },
  { value: 'bank', label: 'Bank account', icon: 'business-outline' },
  { value: 'ewallet', label: 'E-wallet', icon: 'phone-portrait-outline' },
  { value: 'savings', label: 'Savings', icon: 'wallet-outline' },
  { value: 'credit', label: 'Credit card', icon: 'card-outline' },
  { value: 'investment', label: 'Investment', icon: 'trending-up-outline' },
] as const;

export const DEFAULT_CATEGORIES: Pick<Category, 'name' | 'kind' | 'icon' | 'color'>[] = [
  { name: 'Salary', kind: 'income', icon: 'briefcase-outline', color: '#34C759' },
  { name: 'Business', kind: 'income', icon: 'storefront-outline', color: '#30B0C7' },
  { name: 'Other income', kind: 'income', icon: 'add-circle-outline', color: '#64D2FF' },
  { name: 'Groceries', kind: 'expense', icon: 'cart-outline', color: '#34C759' },
  { name: 'Dining', kind: 'expense', icon: 'restaurant-outline', color: '#FF9F0A' },
  { name: 'Transport', kind: 'expense', icon: 'bus-outline', color: '#0A84FF' },
  { name: 'Vehicle', kind: 'expense', icon: 'car-outline', color: '#5E5CE6' },
  { name: 'Bills & utilities', kind: 'expense', icon: 'flash-outline', color: '#FFD60A' },
  { name: 'Housing', kind: 'expense', icon: 'home-outline', color: '#A2845E' },
  { name: 'Health', kind: 'expense', icon: 'medkit-outline', color: '#FF375F' },
  { name: 'Shopping', kind: 'expense', icon: 'bag-outline', color: '#AF52DE' },
  { name: 'Entertainment', kind: 'expense', icon: 'game-controller-outline', color: '#FF2D55' },
  { name: 'Education', kind: 'expense', icon: 'school-outline', color: '#5856D6' },
  { name: 'Household', kind: 'expense', icon: 'construct-outline', color: '#8E8E93' },
  { name: 'Other', kind: 'expense', icon: 'ellipsis-horizontal-circle-outline', color: '#8E8E93' },
];

export async function accountsWithBalances(includeArchived = false) {
  const accounts = await db.accounts.list({ where: includeArchived ? undefined : 'archived = 0 OR archived IS NULL', orderBy: 'name' });
  const flows = await query<{ account_id: string; inflow: number; outflow: number }>(
    `SELECT a.id AS account_id,
      COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.user_id = a.user_id AND t.deleted = 0 AND ((t.kind = 'income' AND t.account_id = a.id) OR (t.kind = 'transfer' AND t.to_account_id = a.id))), 0) AS inflow,
      COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.user_id = a.user_id AND t.deleted = 0 AND t.kind IN ('expense','transfer') AND t.account_id = a.id), 0) AS outflow
     FROM accounts a WHERE a.user_id = ? AND a.deleted = 0`,
  );
  const map = new Map(flows.map((f) => [f.account_id, f]));
  return accounts.map((a) => ({ ...a, balance: (a.opening_balance ?? 0) + (map.get(a.id)?.inflow ?? 0) - (map.get(a.id)?.outflow ?? 0) }));
}
export type AccountWithBalance = R<Account> & { balance: number };

export function currentPeriod(ref = todayISO()) {
  return financialMonth(ref, getSettings().financialMonthStartDay);
}

export async function periodSummary(start: string, end: string) {
  const r = await queryFirst<{ income: number; expense: number }>(
    `SELECT COALESCE(SUM(CASE WHEN kind='income' THEN amount END),0) AS income, COALESCE(SUM(CASE WHEN kind='expense' THEN amount END),0) AS expense
     FROM transactions WHERE user_id = ? AND deleted = 0 AND date BETWEEN ? AND ?`, [start, end]);
  return { income: r?.income ?? 0, expense: r?.expense ?? 0, net: (r?.income ?? 0) - (r?.expense ?? 0) };
}

export async function spendingByCategory(start: string, end: string) {
  return query<{ category_id: string | null; name: string | null; color: string | null; icon: string | null; budget: number | null; total: number }>(
    `SELECT t.category_id, c.name, c.color, c.icon, c.budget, SUM(t.amount) AS total
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ? AND t.deleted = 0 AND t.kind = 'expense' AND t.date BETWEEN ? AND ?
     GROUP BY t.category_id ORDER BY total DESC`, [start, end]);
}

export async function monthlyTrend(months = 6) {
  const out: { label: string; start: string; income: number; expense: number }[] = [];
  let ref = todayISO();
  for (let i = 0; i < months; i++) {
    const p = currentPeriod(ref);
    const s = await periodSummary(p.start, p.end);
    out.unshift({ label: p.start.slice(5, 7), start: p.start, income: s.income, expense: s.expense });
    ref = advance(p.start, 'daily', -1);
  }
  return out;
}

export async function recentTransactions(limit = 8) {
  return query<R<Transaction> & { category_name: string | null; category_icon: string | null; category_color: string | null; account_name: string | null }>(
    `SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color, a.name AS account_name
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.user_id = ? AND t.deleted = 0 ORDER BY t.date DESC, t.created_at DESC LIMIT ${Math.floor(limit)}`);
}

export async function searchTransactions(opts: { text?: string; kind?: string; categoryId?: string; accountId?: string; start?: string; end?: string; limit?: number }) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.text) { where.push('(t.payee LIKE ? OR t.notes LIKE ? OR c.name LIKE ?)'); const l = `%${opts.text}%`; params.push(l, l, l); }
  if (opts.kind) { where.push('t.kind = ?'); params.push(opts.kind); }
  if (opts.categoryId) { where.push('t.category_id = ?'); params.push(opts.categoryId); }
  if (opts.accountId) { where.push('(t.account_id = ? OR t.to_account_id = ?)'); params.push(opts.accountId, opts.accountId); }
  if (opts.start) { where.push('t.date >= ?'); params.push(opts.start); }
  if (opts.end) { where.push('t.date <= ?'); params.push(opts.end); }
  return query<R<Transaction> & { category_name: string | null; category_icon: string | null; category_color: string | null; account_name: string | null }>(
    `SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color, a.name AS account_name
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.user_id = ? AND t.deleted = 0 ${where.length ? 'AND ' + where.join(' AND ') : ''}
     ORDER BY t.date DESC, t.created_at DESC LIMIT ${Math.floor(opts.limit ?? 300)}`, params);
}

/**
 * Generates transactions for recurring templates whose next_date has arrived.
 * Idempotent: next_date advances inside the same DB transaction.
 */
export async function processRecurring(today = todayISO()): Promise<number> {
  const due = await db.recurring.list({ where: 'active = 1 AND next_date <= ?', params: [today] });
  let created = 0;
  for (const r of due) {
    await transaction(async () => {
      let next = r.next_date;
      let guard = 0;
      while (next <= today && (!r.end_date || next <= r.end_date) && guard < 366) {
        await db.transactions.insert({ kind: r.kind, amount: r.amount, account_id: r.account_id, to_account_id: r.to_account_id, category_id: r.category_id, date: next, payee: r.payee, notes: r.notes, recurring_id: r.id }, { silent: true });
        created++;
        guard++;
        next = advance(next, r.recurrence as Recurrence);
      }
      await db.recurring.update(r.id, { next_date: next, active: r.end_date && next > r.end_date ? 0 : 1 }, { silent: true });
    }, ['transactions', 'recurring_transactions']);
  }
  return created;
}

export async function paidForPeriod(billId: string, period: string): Promise<number> {
  const r = await queryFirst<{ s: number }>('SELECT COALESCE(SUM(amount),0) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 AND bill_id = ? AND period_due_date = ?', [billId, period]);
  return r?.s ?? 0;
}

/**
 * Records a payment made by the owner. Optionally logs it as an expense transaction.
 * When the period is fully paid and the bill repeats, the bill rolls forward to the next due date.
 */
export async function recordBillPayment(bill: R<Bill>, p: { amount: number; paid_on: string; method?: string | null; notes?: string | null; receipt_uri?: string | null; accountId?: string | null; categoryId?: string | null; logExpense: boolean }) {
  let rolled = false;
  await transaction(async () => {
    let txId: string | null = null;
    if (p.logExpense) {
      txId = await db.transactions.insert({ kind: 'expense', amount: p.amount, account_id: p.accountId ?? null, category_id: p.categoryId ?? null, date: p.paid_on, payee: bill.name, notes: `Bill payment${p.notes ? ' · ' + p.notes : ''}`, source_type: 'bill', source_id: bill.id, receipt_uri: p.receipt_uri ?? null }, { silent: true });
    }
    await db.billPayments.insert({ bill_id: bill.id, amount: p.amount, paid_on: p.paid_on, period_due_date: bill.due_date, method: p.method ?? null, notes: p.notes ?? null, receipt_uri: p.receipt_uri ?? null, transaction_id: txId }, { silent: true });
    const total = await paidForPeriod(bill.id, bill.due_date);
    if (total >= bill.amount && bill.recurrence !== 'none') {
      await db.bills.update(bill.id, { due_date: advance(bill.due_date, bill.recurrence) }, { silent: true });
      rolled = true;
    }
  }, ['bills', 'bill_payments', 'transactions']);
  logActivity('paid', 'bill', bill.id, `Paid ${bill.name}`);
  return { rolled };
}

export async function ensureDefaults() {
  const n = await db.categories.count();
  if (n === 0) {
    for (const c of DEFAULT_CATEGORIES) await db.categories.insert({ ...c, budget: null }, { silent: true });
  }
  const a = await db.accounts.count();
  if (a === 0) {
    await db.accounts.insert({ name: 'Cash wallet', type: 'cash', opening_balance: 0, archived: 0, is_emergency: 0, currency: getSettings().currency }, { silent: true });
  }
}

export async function categoryByName(name: string, kind: 'income' | 'expense') {
  const rows = await db.categories.list({ where: 'LOWER(name) = LOWER(?) AND kind = ?', params: [name, kind], limit: 1 });
  return rows[0] ?? null;
}
