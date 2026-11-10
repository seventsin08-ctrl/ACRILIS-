import { setDriverFactory, getDriver } from '@/db/driver';
import { LATEST_VERSION, migrate } from '@/db/migrations';
import { db } from '@/db/models';
import { onDataChange, setRepoUser } from '@/db/repo';
import { TABLE_NAMES } from '@/db/schema';
import { ENTITIES } from '@/features/entities';
import { accountsWithBalances, ensureDefaults, paidForPeriod, periodSummary, processRecurring, recordBillPayment, searchTransactions, spendingByCategory } from '@/services/finance';
import { completeTaskFromNotification } from '@/services/notifications';
import { createNodeDriver } from './helpers/nodeDriver';

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn(), SchedulableTriggerInputTypes: {}, AndroidImportance: {}, AndroidNotificationVisibility: {}, IosAuthorizationStatus: {} }));

beforeEach(async () => {
  setDriverFactory(async () => createNodeDriver());
  await migrate(await getDriver());
  setRepoUser('user-a');
});

describe('migrations', () => {
  test('creates every table and records the schema version', async () => {
    const d = await getDriver();
    const v = await d.first<{ user_version: number }>('PRAGMA user_version');
    expect(v?.user_version).toBe(LATEST_VERSION);
    const tables = (await d.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")).map((t) => t.name);
    for (const t of [...TABLE_NAMES, 'notification_log', 'suggestion_state', 'activity', 'sync_conflicts', 'kv']) expect(tables).toContain(t);
  });
  test('re-running is idempotent and keeps data (app update)', async () => {
    const id = await db.vehicles.insert({ name: 'Civic', mileage: 42000 });
    await migrate(await getDriver());
    expect((await db.vehicles.get(id))?.mileage).toBe(42000);
  });
  test('adds columns declared later without losing rows', async () => {
    const d = await getDriver();
    await d.exec('CREATE TABLE tmp AS SELECT * FROM notes; DROP TABLE notes; CREATE TABLE notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, sync_status TEXT NOT NULL DEFAULT \'pending\', remote_updated_at TEXT, title TEXT)');
    await d.run("INSERT INTO notes (id,user_id,created_at,updated_at,title) VALUES ('n1','user-a','x','x','Old note')");
    await migrate(d);
    const cols = (await d.all<{ name: string }>('PRAGMA table_info(notes)')).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['body', 'pinned']));
    expect((await db.notes.get('n1'))?.title).toBe('Old note');
  });
});

describe('repository', () => {
  test('CRUD with soft delete and change events', async () => {
    const seen: string[] = [];
    const off = onDataChange((t) => seen.push(...t));
    const id = await db.bills.insert({ name: 'Internet', amount: 1699_00, category: 'internet', due_date: '2026-11-20', recurrence: 'monthly', active: 1 });
    await db.bills.update(id, { amount: 1799_00 });
    expect((await db.bills.get(id))?.amount).toBe(1799_00);
    expect((await db.bills.get(id))?.sync_status).toBe('pending');
    await db.bills.remove(id);
    expect(await db.bills.get(id)).toBeNull();
    expect(await db.bills.list({ includeDeleted: true })).toHaveLength(1);
    expect(seen).toEqual(['bills', 'bills', 'bills']);
    off();
  });
  test('ignores unknown columns (no SQL injection through keys)', async () => {
    const id = await db.notes.insert({ title: 'x', ['title) VALUES (1); DROP TABLE notes; --' as never]: 'evil' } as never);
    expect((await db.notes.get(id))?.title).toBe('x');
  });
  test('accounts are isolated between users', async () => {
    await db.vehicles.insert({ name: 'A car' });
    setRepoUser('user-b');
    expect(await db.vehicles.list()).toHaveLength(0);
    const bId = await db.vehicles.insert({ name: 'B car' });
    setRepoUser('user-a');
    expect((await db.vehicles.list()).map((v) => v.name)).toEqual(['A car']);
    expect(await db.vehicles.get(bId)).toBeNull();
    await db.vehicles.update(bId, { name: 'hacked' });
    setRepoUser('user-b');
    expect((await db.vehicles.get(bId))?.name).toBe('B car');
  });
  test('throws when nobody is signed in', async () => {
    setRepoUser(null);
    await expect(db.vehicles.list()).rejects.toThrow('No signed-in user');
  });
});

describe('finance', () => {
  async function setup() {
    await ensureDefaults();
    const cash = (await db.accounts.list())[0];
    const bank = await db.accounts.insert({ name: 'BDO', type: 'bank', opening_balance: 50000_00, archived: 0, is_emergency: 1 });
    const cat = (n: string) => db.categories.list({ where: 'name = ?', params: [n] }).then((r) => r[0].id);
    return { cash: cash.id, bank, groceries: await cat('Groceries'), salary: await cat('Salary') };
  }
  test('seeds default categories and a cash wallet once', async () => {
    await ensureDefaults(); await ensureDefaults();
    expect(await db.accounts.count()).toBe(1);
    expect(await db.categories.count()).toBeGreaterThan(10);
  });
  test('balances, monthly summary and category spending', async () => {
    const a = await setup();
    await db.transactions.insert({ kind: 'income', amount: 82000_00, account_id: a.bank, category_id: a.salary, date: '2026-11-01', payee: 'Employer' });
    await db.transactions.insert({ kind: 'expense', amount: 8659, account_id: a.bank, category_id: a.groceries, date: '2026-11-03', payee: 'Amazon.com' });
    await db.transactions.insert({ kind: 'expense', amount: 3045, account_id: a.cash, category_id: a.groceries, date: '2026-11-04', payee: 'Flipkart.com' });
    await db.transactions.insert({ kind: 'transfer', amount: 5000_00, account_id: a.bank, to_account_id: a.cash, date: '2026-11-05' });
    await db.transactions.insert({ kind: 'expense', amount: 999_00, account_id: a.bank, date: '2026-10-31', payee: 'Last month' });
    const bal = Object.fromEntries((await accountsWithBalances()).map((x) => [x.name, x.balance]));
    expect(bal.BDO).toBe(50000_00 + 82000_00 - 8659 - 5000_00 - 999_00);
    expect(bal['Cash wallet']).toBe(5000_00 - 3045);
    expect(await periodSummary('2026-11-01', '2026-11-30')).toEqual({ income: 82000_00, expense: 11704, net: 82000_00 - 11704 });
    const cats = await spendingByCategory('2026-11-01', '2026-11-30');
    expect(cats[0]).toMatchObject({ name: 'Groceries', total: 11704 });
    expect((await searchTransactions({ text: 'amazon' })).map((t) => t.payee)).toEqual(['Amazon.com']);
    expect(await searchTransactions({ kind: 'transfer', accountId: a.cash })).toHaveLength(1);
  });
  test('recurring transactions materialize once per period and are idempotent', async () => {
    const a = await setup();
    await db.recurring.insert({ kind: 'expense', amount: 549_00, account_id: a.bank, payee: 'Netflix', recurrence: 'monthly', next_date: '2026-09-15', active: 1 });
    expect(await processRecurring('2026-11-10')).toBe(2);
    expect(await processRecurring('2026-11-10')).toBe(0);
    expect((await db.transactions.list({ orderBy: 'date' })).map((t) => t.date)).toEqual(['2026-09-15', '2026-10-15']);
    expect((await db.recurring.list())[0].next_date).toBe('2026-11-15');
  });
  test('bill payments: partial then full rolls the bill to the next period and logs expenses', async () => {
    const a = await setup();
    const id = await db.bills.insert({ name: 'Electricity', amount: 3500_00, category: 'electricity', due_date: '2026-11-15', recurrence: 'monthly', active: 1 });
    let bill = (await db.bills.get(id))!;
    expect((await recordBillPayment(bill, { amount: 1500_00, paid_on: '2026-11-10', accountId: a.bank, logExpense: true })).rolled).toBe(false);
    expect(await paidForPeriod(id, '2026-11-15')).toBe(1500_00);
    bill = (await db.bills.get(id))!;
    expect((await recordBillPayment(bill, { amount: 2000_00, paid_on: '2026-11-12', accountId: a.bank, logExpense: false })).rolled).toBe(true);
    expect((await db.bills.get(id))!.due_date).toBe('2026-12-15');
    expect(await paidForPeriod(id, '2026-12-15')).toBe(0);
    expect(await db.transactions.count("source_type = 'bill'")).toBe(1);
  });
});

describe('entity side effects', () => {
  const save = async (entity: string, values: Record<string, unknown>, params: Record<string, string> = {}) => {
    const cfg = ENTITIES[entity];
    let rec: Record<string, unknown> = { ...values, ...(cfg.extra?.(params, values as never) ?? {}) };
    if (cfg.transform) rec = await cfg.transform(rec, values as never, true);
    const id = await cfg.repo.insert(rec);
    await cfg.afterSave?.(id, rec, true);
    return id;
  };
  test('goal completes when contributions reach the target, and reopens after withdrawal', async () => {
    const g = await save('goal', { name: 'Laptop', kind: 'electronics', target: 60000_00 });
    await save('contribution', { amount: 40000_00, date: '2026-11-01', withdraw: false }, { goal_id: g });
    expect((await db.goals.get(g))!.completed_at).toBeNull();
    await save('contribution', { amount: 20000_00, date: '2026-11-05', withdraw: false }, { goal_id: g });
    expect((await db.goals.get(g))!.completed_at).not.toBeNull();
    await save('contribution', { amount: 5000_00, date: '2026-11-06', withdraw: true }, { goal_id: g });
    expect((await db.goals.get(g))!.completed_at).toBeNull();
  });
  test('debt payment reduces balance and deleting it restores the balance', async () => {
    const d = await save('debt', { name: 'Car loan', kind: 'loan', principal: 500000_00, balance: 300000_00 });
    const p = await save('debt_payment', { amount: 15000_00, date: '2026-11-10', log_expense: true }, { debt_id: d });
    expect((await db.debts.get(d))!.balance).toBe(285000_00);
    expect(await db.transactions.count("source_type = 'debt_payment'")).toBe(1);
    await ENTITIES.debt_payment.beforeDelete!(p);
    expect((await db.debts.get(d))!.balance).toBe(300000_00);
  });
  test('vehicle service fills next date/mileage from interval and bumps odometer', async () => {
    const v = await save('vehicle', { name: 'Civic', mileage: 40000 });
    const s = await save('vehicle_service', { vehicle_id: v, service_type: 'Engine oil change', date: '2026-11-10', mileage: 42000, cost: 3500_00, log_expense: false });
    const row = (await db.vehicleServices.get(s))!;
    expect(row.next_date).toBe('2027-05-10');
    expect(row.next_mileage).toBe(47000);
    expect((await db.vehicles.get(v))!.mileage).toBe(42000);
  });
  test('recurring task completion records history and advances the due date', async () => {
    const t = await save('task', { title: 'Water plants', due_date: '2026-11-10', recurrence: 'weekly', priority: '1', checklist_text: 'Front\n[x] Back' });
    expect(JSON.parse((await db.tasks.get(t))!.checklist!)).toEqual([{ t: 'Front', d: false }, { t: 'Back', d: true }]);
    await completeTaskFromNotification(t);
    expect((await db.tasks.get(t))!.due_date).toBe('2026-11-17');
    expect((await db.tasks.get(t))!.completed_at).toBeNull();
    expect(await db.taskCompletions.count('task_id = ?', [t])).toBe(1);
  });
  test('transfer validation rejects same account', () => {
    expect(ENTITIES.transaction.validate!({ kind: 'transfer', account_id: 'a', to_account_id: 'a' })).toEqual({ to_account_id: expect.any(String) });
    expect(ENTITIES.transaction.validate!({ kind: 'expense', account_id: 'a', to_account_id: null })).toBeNull();
  });
});
