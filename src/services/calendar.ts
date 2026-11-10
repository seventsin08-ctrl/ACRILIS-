/** Aggregates everything with a date (events, tasks, bills, vehicle services, household) into one timeline. */
import { db } from '@/db/models';
import { query } from '@/db/repo';
import { occurrencesBetween, type Recurrence } from '@/lib/dates';

export type CalKind = 'event' | 'task' | 'bill' | 'vehicle' | 'household' | 'celebration';
export interface CalItem {
  key: string;
  date: string;
  time: string | null;
  endTime?: string | null;
  title: string;
  subtitle?: string;
  kind: CalKind;
  icon: string;
  color: string;
  route: string;
  done?: boolean;
  sourceId: string;
}

export const KIND_META: Record<CalKind, { label: string; color: string; icon: string }> = {
  event: { label: 'Events', color: '#0A84FF', icon: 'calendar-outline' },
  task: { label: 'Tasks', color: '#5E5CE6', icon: 'checkbox-outline' },
  bill: { label: 'Bills', color: '#FF9F0A', icon: 'receipt-outline' },
  vehicle: { label: 'Vehicle', color: '#30B0C7', icon: 'car-outline' },
  household: { label: 'Household', color: '#A2845E', icon: 'construct-outline' },
  celebration: { label: 'Birthdays', color: '#FF375F', icon: 'gift-outline' },
};

export async function loadCalendar(start: string, end: string): Promise<CalItem[]> {
  const out: CalItem[] = [];
  for (const e of await db.events.list()) {
    const cel = e.kind === 'birthday' || e.kind === 'anniversary';
    for (const d of occurrencesBetween(e.date, e.recurrence as Recurrence, start, end)) {
      const kind: CalKind = cel ? 'celebration' : 'event';
      out.push({ key: `e:${e.id}:${d}`, date: d, time: e.all_day ? null : e.start_time, endTime: e.end_time, title: e.title, subtitle: e.location ?? undefined, kind,
        icon: e.kind === 'birthday' ? 'gift-outline' : e.kind === 'anniversary' ? 'heart-outline' : e.kind === 'appointment' ? 'medkit-outline' : KIND_META[kind].icon,
        color: KIND_META[kind].color, route: `/edit/event?id=${e.id}`, sourceId: e.id });
    }
  }
  for (const t of await db.tasks.list({ where: 'due_date IS NOT NULL' })) {
    const occ = t.recurrence !== 'none' && !t.completed_at ? occurrencesBetween(t.due_date!, t.recurrence as Recurrence, start, end) : t.due_date! >= start && t.due_date! <= end ? [t.due_date!] : [];
    for (const d of occ) out.push({ key: `t:${t.id}:${d}`, date: d, time: t.due_time, title: t.title, kind: 'task', icon: KIND_META.task.icon, color: KIND_META.task.color, route: `/edit/task?id=${t.id}`, done: !!t.completed_at, sourceId: t.id, subtitle: t.category ?? undefined });
  }
  // completed occurrences of recurring tasks (history)
  for (const c of await query<{ id: string; task_id: string; occurrence_date: string; title: string }>(
    'SELECT c.id, c.task_id, c.occurrence_date, t.title FROM task_completions c JOIN tasks t ON t.id = c.task_id WHERE c.user_id = ? AND c.deleted = 0 AND t.recurrence != \'none\' AND c.occurrence_date BETWEEN ? AND ?', [start, end])) {
    out.push({ key: `tc:${c.id}`, date: c.occurrence_date, time: null, title: c.title, kind: 'task', icon: KIND_META.task.icon, color: KIND_META.task.color, route: `/edit/task?id=${c.task_id}`, done: true, sourceId: c.task_id });
  }
  for (const b of await db.bills.list({ where: 'active = 1' })) {
    for (const d of occurrencesBetween(b.due_date, b.recurrence, start, end, 60)) {
      out.push({ key: `b:${b.id}:${d}`, date: d, time: null, title: `${b.name} due`, kind: 'bill', icon: KIND_META.bill.icon, color: KIND_META.bill.color, route: `/bills/${b.id}`, sourceId: b.id });
    }
  }
  for (const s of await query<{ id: string; vehicle_id: string; name: string; service_type: string; next_date: string }>(
    `SELECT s.id, s.vehicle_id, v.name, s.service_type, s.next_date FROM vehicle_services s JOIN vehicles v ON v.id = s.vehicle_id AND v.deleted = 0
     WHERE s.user_id = ? AND s.deleted = 0 AND s.next_date BETWEEN ? AND ?
       AND s.date = (SELECT MAX(s2.date) FROM vehicle_services s2 WHERE s2.vehicle_id = s.vehicle_id AND s2.service_type = s.service_type AND s2.deleted = 0)`, [start, end])) {
    out.push({ key: `v:${s.id}`, date: s.next_date, time: null, title: `${s.service_type}`, subtitle: s.name, kind: 'vehicle', icon: KIND_META.vehicle.icon, color: KIND_META.vehicle.color, route: `/vehicles/${s.vehicle_id}`, sourceId: s.vehicle_id });
  }
  for (const h of await db.household.list({ where: 'next_due BETWEEN ? AND ?', params: [start, end] })) {
    out.push({ key: `h:${h.id}`, date: h.next_due!, time: null, title: h.name, subtitle: h.location ?? undefined, kind: 'household', icon: KIND_META.household.icon, color: KIND_META.household.color, route: `/household/${h.id}`, sourceId: h.id });
  }
  return out.sort((a, b) => (a.date + (a.time ?? '00:00')).localeCompare(b.date + (b.time ?? '00:00')));
}
