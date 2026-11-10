import { getDriver } from '@/db/driver';
import { db } from '@/db/models';
import { getRepoUser, query } from '@/db/repo';
import { billStatus } from '@/lib/bills';
import { addDaysISO, nextOccurrence, occurrencesBetween, todayISO, type Recurrence } from '@/lib/dates';
import { getSettings } from '@/stores/settings';
import { currentPeriod, periodSummary, recentTransactions, spendingByCategory } from './finance';

export async function loadDashboard() {
  const today = todayISO();
  const week = addDaysISO(today, 7);
  const month = addDaysISO(today, 30);
  const period = currentPeriod();

  const tasks = await db.tasks.list({ where: 'completed_at IS NULL AND due_date IS NOT NULL AND due_date <= ?', params: [today], orderBy: 'priority DESC, due_time' });
  const priorities = tasks.filter((t) => t.due_date === today);
  const overdue = tasks.filter((t) => (t.due_date ?? '') < today);

  const events = await db.events.list();
  const upcoming = events
    .flatMap((e) => occurrencesBetween(e.date, e.recurrence as Recurrence, today, week, 3).map((d) => ({ ...e, on: d })))
    .filter((e) => e.kind === 'appointment' || e.kind === 'event' || e.kind === 'reminder')
    .sort((a, b) => (a.on + (a.start_time ?? '')).localeCompare(b.on + (b.start_time ?? '')))
    .slice(0, 5);
  const celebrations = events
    .filter((e) => e.kind === 'birthday' || e.kind === 'anniversary')
    .map((e) => ({ ...e, on: nextOccurrence(e.date, e.recurrence as Recurrence, today) }))
    .filter((e) => e.on <= month)
    .sort((a, b) => a.on.localeCompare(b.on))
    .slice(0, 4);

  const bills = await db.bills.list({ where: 'active = 1 AND due_date <= ?', params: [addDaysISO(today, 14)], orderBy: 'due_date' });
  const paid = await query<{ bill_id: string; period: string; s: number }>('SELECT bill_id, period_due_date AS period, SUM(amount) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 GROUP BY bill_id, period_due_date');
  const billsDue = bills
    .map((b) => { const p = paid.find((x) => x.bill_id === b.id && x.period === b.due_date)?.s ?? 0; return { ...b, paid: p, status: billStatus(b, p) }; })
    .filter((b) => b.status !== 'paid')
    .slice(0, 5);

  const vehicleReminders = await query<{ id: string; vehicle_id: string; vehicle_name: string; service_type: string; next_date: string | null; next_mileage: number | null; mileage: number | null }>(
    `SELECT s.id, s.vehicle_id, v.name AS vehicle_name, s.service_type, s.next_date, s.next_mileage, v.mileage FROM vehicle_services s JOIN vehicles v ON v.id = s.vehicle_id AND v.deleted = 0
     WHERE s.user_id = ? AND s.deleted = 0 AND (s.next_date IS NOT NULL OR s.next_mileage IS NOT NULL)
       AND s.date = (SELECT MAX(s2.date) FROM vehicle_services s2 WHERE s2.vehicle_id = s.vehicle_id AND s2.service_type = s.service_type AND s2.deleted = 0)
       AND (s.next_date <= ? OR (s.next_mileage IS NOT NULL AND v.mileage IS NOT NULL AND s.next_mileage - v.mileage <= 1000))
     ORDER BY s.next_date LIMIT 4`, [month]);

  const groceryLists = await query<{ id: string; name: string; shop_date: string | null; total: number; done: number; est: number }>(
    `SELECT l.id, l.name, l.shop_date, COUNT(i.id) AS total, COALESCE(SUM(i.purchased),0) AS done, COALESCE(SUM(i.est_price),0) AS est
     FROM grocery_lists l LEFT JOIN grocery_items i ON i.list_id = l.id AND i.deleted = 0
     WHERE l.user_id = ? AND l.deleted = 0 AND l.is_template = 0 AND l.completed_at IS NULL GROUP BY l.id ORDER BY l.shop_date IS NULL, l.shop_date LIMIT 3`);

  const summary = await periodSummary(period.start, period.end);
  const byCat = await spendingByCategory(period.start, period.end);

  const goals = await query<{ id: string; name: string; target: number; color: string | null; saved: number }>(
    `SELECT g.id, g.name, g.target, g.color, COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id AND c.deleted = 0),0) AS saved
     FROM goals g WHERE g.user_id = ? AND g.deleted = 0 AND g.completed_at IS NULL ORDER BY g.target_date IS NULL, g.target_date LIMIT 3`);

  const household = await db.household.list({ where: 'next_due IS NOT NULL AND next_due <= ?', params: [addDaysISO(today, 14)], orderBy: 'next_due', limit: 4 });

  const d = await getDriver();
  const activity = await d.all<{ id: string; action: string; entity: string; label: string; at: string }>('SELECT * FROM activity WHERE user_id = ? ORDER BY at DESC LIMIT 6', [getRepoUser()!]);
  const unread = await d.first<{ n: number }>("SELECT COUNT(*) AS n FROM notification_log WHERE user_id = ? AND status = 'delivered'", [getRepoUser()!]);

  return {
    priorities, overdue, upcoming, celebrations, billsDue, vehicleReminders, groceryLists, summary, byCat, goals, household,
    transactions: await recentTransactions(5), activity, unread: unread?.n ?? 0,
    budget: getSettings().monthlyBudgetMinor || (await query<{ b: number }>("SELECT COALESCE(SUM(budget),0) AS b FROM categories WHERE user_id = ? AND deleted = 0 AND kind = 'expense'"))[0]?.b || 0, period,
  };
}
export type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
