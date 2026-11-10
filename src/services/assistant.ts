/** Gathers data for the suggestion engine and applies the owner's dismiss/snooze choices. */
import { logActivity } from '@/db/activity';
import { getDriver } from '@/db/driver';
import { db } from '@/db/models';
import { emitChange, getRepoUser, query } from '@/db/repo';
import { addDaysISO, todayISO } from '@/lib/dates';
import { money } from '@/lib/format';
import { buildSuggestions, type Suggestion } from '@/lib/suggestions';
import { getSettings } from '@/stores/settings';
import { accountsWithBalances, currentPeriod, monthlyTrend, periodSummary, spendingByCategory } from './finance';

export async function loadSuggestions(opts: { includeHidden?: boolean } = {}): Promise<(Suggestion & { hidden?: boolean })[]> {
  const today = todayISO();
  const period = currentPeriod();
  const bills = await db.bills.list({ where: 'active = 1' });
  const paid = await query<{ bill_id: string; period: string; s: number }>('SELECT bill_id, period_due_date AS period, SUM(amount) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 GROUP BY bill_id, period_due_date');
  const services = await query<{ vehicle_id: string; service_type: string; next_date: string | null; next_mileage: number | null }>(
    `SELECT s.vehicle_id, s.service_type, s.next_date, s.next_mileage FROM vehicle_services s
     WHERE s.user_id = ? AND s.deleted = 0 AND (s.next_date IS NOT NULL OR s.next_mileage IS NOT NULL)
       AND s.date = (SELECT MAX(s2.date) FROM vehicle_services s2 WHERE s2.vehicle_id = s.vehicle_id AND s2.service_type = s.service_type AND s2.deleted = 0)`);
  const goals = await db.goals.list();
  const contribs = await db.goalContributions.list();
  const cats = await spendingByCategory(period.start, period.end);
  const allCats = await db.categories.list({ where: "kind = 'expense'" });
  const summary = await periodSummary(period.start, period.end);
  const trend = await monthlyTrend(4);
  const past = trend.slice(0, -1).filter((t) => t.expense > 0);
  const avgExpense = past.length ? past.reduce((s, t) => s + t.expense, 0) / past.length : 0;
  const accounts = await accountsWithBalances();
  const emergency = accounts.filter((a) => a.is_emergency);
  const grocery = cats.find((c) => (c.name ?? '').toLowerCase() === 'groceries');
  const overdue = await db.tasks.count('completed_at IS NULL AND due_date < ?', [today]);

  const list = buildSuggestions({
    today,
    bills: bills.map((b) => ({ ...b, paid: paid.find((p) => p.bill_id === b.id && p.period === b.due_date)?.s ?? 0 })),
    vehicles: await db.vehicles.list(),
    services,
    groceryBudget: getSettings().groceryBudgetMinor,
    grocerySpent: grocery?.total ?? 0,
    goals: goals.map((g) => {
      const cs = contribs.filter((c) => c.goal_id === g.id);
      return { ...g, saved: cs.reduce((s, c) => s + c.amount, 0), contributions: cs };
    }),
    overdueTasks: overdue,
    documents: await db.documents.list({ where: 'expiry_date IS NOT NULL' }),
    household: await db.household.list(),
    categories: allCats.map((c) => ({ id: c.id, name: c.name, budget: c.budget, spent: cats.find((x) => x.category_id === c.id)?.total ?? 0 })),
    monthIncome: summary.income,
    monthExpense: summary.expense,
    emergencyBalance: emergency.reduce((s, a) => s + a.balance, 0),
    avgMonthlyExpense: avgExpense,
    hasEmergencyAccount: emergency.length > 0 || goals.some((g) => g.kind === 'emergency'),
    format: (m) => money(m, { ignorePrivacy: true }),
  });

  const d = await getDriver();
  const states = await d.all<{ key: string; status: string; until: string | null }>('SELECT key, status, until FROM suggestion_state WHERE user_id = ?', [getRepoUser()!]);
  const hiddenKeys = new Set(states.filter((s) => s.status === 'dismissed' || (s.status === 'snoozed' && (s.until ?? '') > today)).map((s) => s.key));
  return list
    .map((s) => ({ ...s, hidden: hiddenKeys.has(s.key) }))
    .filter((s) => opts.includeHidden || !s.hidden);
}

async function setState(key: string, status: 'dismissed' | 'snoozed', until: string | null) {
  const d = await getDriver();
  await d.run('INSERT INTO suggestion_state (user_id, key, status, until) VALUES (?,?,?,?) ON CONFLICT(user_id, key) DO UPDATE SET status = excluded.status, until = excluded.until', [getRepoUser()!, key, status, until]);
  emitChange(['suggestion_state']);
}

export const dismissSuggestion = (key: string) => setState(key, 'dismissed', null);
export const snoozeSuggestion = (key: string, days = 3) => setState(key, 'snoozed', addDaysISO(todayISO(), days));
export async function restoreSuggestion(key: string) {
  const d = await getDriver();
  await d.run('DELETE FROM suggestion_state WHERE user_id = ? AND key = ?', [getRepoUser()!, key]);
  emitChange(['suggestion_state']);
}

export async function suggestionToTask(s: Suggestion) {
  const id = await db.tasks.insert({ title: s.taskTitle ?? s.title, notes: `${s.body}\n\nWhy: ${s.reason}`, due_date: s.taskDue ?? todayISO(), priority: s.severity === 'critical' ? 3 : 2, recurrence: 'none', category: 'Personal', source_type: 'suggestion', source_id: s.key });
  await dismissSuggestion(s.key);
  logActivity('created', 'task', id, `Task from suggestion: ${s.taskTitle ?? s.title}`);
  return id;
}
