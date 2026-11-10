/**
 * Pure reminder planner: turns recorded data into dated reminders. Notification scheduling
 * (services/notifications.ts) feeds it a snapshot and schedules the earliest N results.
 */
import { addDaysISO, daysUntil, fromISODate, inQuietHours, nextOccurrence, occurrencesBetween, pad, todayISO, type Recurrence } from './dates';

export type ReminderCategory = 'bills' | 'vehicles' | 'groceries' | 'savings' | 'calendar' | 'tasks' | 'warranty' | 'household' | 'custom';

export interface PlannedReminder {
  key: string;
  title: string;
  body: string;
  at: Date;
  category: ReminderCategory;
  sourceType: string;
  sourceId: string;
  completable: boolean;
}

export interface ReminderSnapshot {
  bills: { id: string; name: string; amount: number; due_date: string; reminder_days: number | null; active: number }[];
  billPaid: Record<string, number>; // bill id -> paid for current period
  tasks: { id: string; title: string; due_date: string | null; due_time: string | null; completed_at: string | null; recurrence: string }[];
  events: { id: string; title: string; kind: string; date: string; start_time: string | null; all_day: number; recurrence: string; reminder_minutes: number | null }[];
  services: { id: string; vehicle_name: string; service_type: string; next_date: string | null }[];
  vehicles: { id: string; name: string; insurance_expiry: string | null; registration_expiry: string | null }[];
  documents: { id: string; title: string; expiry_date: string | null }[];
  household: { id: string; name: string; next_due: string | null; warranty_expiry: string | null }[];
  goals: { id: string; name: string; recurring_amount: number | null; recurring_rule: string | null; created_at: string; completed_at: string | null }[];
  groceryLists: { id: string; name: string; shop_date: string | null; completed_at: string | null; is_template: number }[];
  trackers: { id: string; name: string; reminder_rule: string | null; reminder_time: string | null; reminder_anchor: string | null }[];
}

export interface ReminderPrefs {
  defaultTime: string; // HH:mm
  billReminderDays: number;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  categoryEnabled: Record<string, boolean>;
  formatMoney: (minor: number) => string;
}

function at(dateISO: string, hhmm: string): Date {
  const d = fromISODate(dateISO);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Moves a time out of quiet hours to the end of the quiet window. */
export function applyQuietHours(d: Date, prefs: Pick<ReminderPrefs, 'quietEnabled' | 'quietStart' | 'quietEnd'>): Date {
  if (!prefs.quietEnabled) return d;
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (!inQuietHours(hhmm, prefs.quietStart, prefs.quietEnd)) return d;
  const [eh, em] = prefs.quietEnd.split(':').map(Number);
  const out = new Date(d);
  out.setHours(eh, em, 0, 0);
  if (out <= d) out.setDate(out.getDate() + 1);
  return out;
}

export function planReminders(s: ReminderSnapshot, p: ReminderPrefs, now = new Date(), horizonDays = 60): PlannedReminder[] {
  const today = todayISO(now);
  const horizon = addDaysISO(today, horizonDays);
  const out: PlannedReminder[] = [];
  const push = (r: Omit<PlannedReminder, 'at'> & { at: Date }) => {
    if (p.categoryEnabled[r.category] === false) return;
    const when = applyQuietHours(r.at, p);
    if (when > now) out.push({ ...r, at: when });
  };

  for (const b of s.bills) {
    if (!b.active) continue;
    const paid = s.billPaid[b.id] ?? 0;
    if (paid >= b.amount && b.amount > 0) continue;
    const lead = b.reminder_days ?? p.billReminderDays;
    const remindOn = addDaysISO(b.due_date, -lead);
    const amount = p.formatMoney(b.amount - paid);
    if (remindOn >= today && remindOn <= horizon) {
      const n = daysUntil(b.due_date, remindOn);
      push({ key: `bill:${b.id}:lead`, title: `${b.name} due ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}`, body: `${amount} · due ${b.due_date}`, at: at(remindOn, p.defaultTime), category: 'bills', sourceType: 'bill', sourceId: b.id, completable: false });
    }
    if (lead > 0 && b.due_date >= today && b.due_date <= horizon) {
      push({ key: `bill:${b.id}:due`, title: `${b.name} is due today`, body: `${amount} remaining. Record the payment once it's made.`, at: at(b.due_date, p.defaultTime), category: 'bills', sourceType: 'bill', sourceId: b.id, completable: false });
    }
  }

  for (const t of s.tasks) {
    if (!t.due_date || (t.completed_at && t.recurrence === 'none')) continue;
    const due = t.recurrence !== 'none' ? nextOccurrence(t.due_date, t.recurrence as Recurrence, today) : t.due_date;
    if (due > horizon || due < today) continue;
    push({ key: `task:${t.id}:${due}`, title: t.title, body: t.due_time ? `Due at ${t.due_time}` : 'Due today', at: at(due, t.due_time ?? p.defaultTime), category: 'tasks', sourceType: 'task', sourceId: t.id, completable: true });
  }

  for (const e of s.events) {
    for (const d of occurrencesBetween(e.date, e.recurrence as Recurrence, today, horizon, 5)) {
      const allDay = !!e.all_day || !e.start_time;
      const base = at(d, allDay ? p.defaultTime : e.start_time!);
      const mins = allDay ? 0 : e.reminder_minutes ?? 15;
      const when = new Date(base.getTime() - mins * 60000);
      const label = e.kind === 'birthday' ? `🎂 ${e.title}'s birthday` : e.kind === 'anniversary' ? `💍 ${e.title}` : e.title;
      push({ key: `event:${e.id}:${d}`, title: label, body: allDay ? 'Today' : mins ? `Starts in ${mins} min (${e.start_time})` : `Starts now (${e.start_time})`, at: when, category: 'calendar', sourceType: 'event', sourceId: e.id, completable: false });
      if (e.kind === 'birthday' || e.kind === 'anniversary') {
        const before = addDaysISO(d, -3);
        if (before >= today) push({ key: `event:${e.id}:${d}:pre`, title: `${label} in 3 days`, body: 'A good time to plan something.', at: at(before, p.defaultTime), category: 'calendar', sourceType: 'event', sourceId: e.id, completable: false });
      }
    }
  }

  for (const sv of s.services) {
    if (!sv.next_date || sv.next_date > horizon) continue;
    for (const [lead, suffix] of [[7, 'in 1 week'], [0, 'today']] as const) {
      const d = addDaysISO(sv.next_date, -lead);
      if (d >= today) push({ key: `svc:${sv.id}:${lead}`, title: `${sv.vehicle_name}: ${sv.service_type} ${suffix}`, body: 'Scheduled maintenance based on your service record.', at: at(d, p.defaultTime), category: 'vehicles', sourceType: 'vehicle_service', sourceId: sv.id, completable: false });
    }
  }

  const expiry = (id: string, label: string, date: string | null, category: ReminderCategory, sourceType: string) => {
    if (!date) return;
    for (const lead of [30, 7, 0]) {
      const d = addDaysISO(date, -lead);
      if (d >= today && d <= horizon) push({ key: `${sourceType}:${id}:${label}:${lead}`, title: lead ? `${label} expires in ${lead} days` : `${label} expires today`, body: `Expiry date: ${date}`, at: at(d, p.defaultTime), category, sourceType, sourceId: id, completable: false });
    }
  };
  for (const v of s.vehicles) {
    expiry(v.id, `${v.name} insurance`, v.insurance_expiry, 'vehicles', 'vehicle');
    expiry(v.id, `${v.name} registration`, v.registration_expiry, 'vehicles', 'vehicle');
  }
  for (const d of s.documents) expiry(d.id, d.title, d.expiry_date, 'warranty', 'document');
  for (const h of s.household) {
    expiry(h.id, `${h.name} warranty`, h.warranty_expiry, 'warranty', 'household');
    if (h.next_due && h.next_due >= today && h.next_due <= horizon) push({ key: `house:${h.id}:${h.next_due}`, title: `${h.name} is due`, body: 'Household maintenance reminder.', at: at(h.next_due, p.defaultTime), category: 'household', sourceType: 'household', sourceId: h.id, completable: false });
  }

  for (const g of s.goals) {
    if (g.completed_at || !g.recurring_amount || !g.recurring_rule || g.recurring_rule === 'none') continue;
    const d = nextOccurrence(g.created_at.slice(0, 10), g.recurring_rule as Recurrence, today);
    if (d <= horizon) push({ key: `goal:${g.id}:${d}`, title: `Savings: ${g.name}`, body: `Planned contribution of ${p.formatMoney(g.recurring_amount)}.`, at: at(d, p.defaultTime), category: 'savings', sourceType: 'goal', sourceId: g.id, completable: false });
  }

  for (const l of s.groceryLists) {
    if (l.is_template || l.completed_at || !l.shop_date || l.shop_date < today || l.shop_date > horizon) continue;
    push({ key: `grocery:${l.id}`, title: `Shopping: ${l.name}`, body: 'Your grocery list is ready.', at: at(l.shop_date, p.defaultTime), category: 'groceries', sourceType: 'grocery_list', sourceId: l.id, completable: false });
  }

  for (const tr of s.trackers) {
    if (!tr.reminder_rule || tr.reminder_rule === 'none') continue;
    const d = nextOccurrence(tr.reminder_anchor ?? today, tr.reminder_rule as Recurrence, today);
    if (d <= horizon) push({ key: `tracker:${tr.id}:${d}`, title: `Log ${tr.name}`, body: 'Time to add an entry.', at: at(d, tr.reminder_time ?? p.defaultTime), category: 'custom', sourceType: 'tracker', sourceId: tr.id, completable: false });
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
