/**
 * Rule-based personal assistant. Every suggestion is derived from the owner's recorded data and
 * carries a plain-language `reason` explaining exactly which numbers triggered it.
 * Projections are arithmetic on the owner's own figures — not financial advice.
 */
import { billStatus } from './bills';
import { daysUntil, todayISO } from './dates';
import { percent } from './money';
import { planGoal } from './savings';

export type Severity = 'info' | 'warning' | 'critical' | 'positive';

export interface Suggestion {
  key: string; // stable id for dismiss/snooze
  title: string;
  body: string;
  reason: string;
  severity: Severity;
  icon: string;
  route?: string;
  taskTitle?: string; // when convertible to a task
  taskDue?: string;
}

export interface AssistantInput {
  today?: string;
  bills: { id: string; name: string; amount: number; due_date: string; recurrence: string; active: number; paid: number }[];
  vehicles: { id: string; name: string; mileage: number | null; insurance_expiry: string | null; registration_expiry: string | null }[];
  services: { vehicle_id: string; service_type: string; next_date: string | null; next_mileage: number | null }[];
  groceryBudget: number;
  grocerySpent: number;
  goals: { id: string; name: string; target: number; target_date: string | null; saved: number; completed_at: string | null; contributions: { amount: number; date: string }[] }[];
  overdueTasks: number;
  documents: { id: string; title: string; expiry_date: string | null }[];
  household: { id: string; name: string; next_due: string | null; warranty_expiry: string | null }[];
  categories: { id: string; name: string; budget: number | null; spent: number }[];
  monthIncome: number;
  monthExpense: number;
  emergencyBalance: number;
  avgMonthlyExpense: number;
  hasEmergencyAccount: boolean;
  format: (minor: number) => string;
}

export function buildSuggestions(i: AssistantInput): Suggestion[] {
  const today = i.today ?? todayISO();
  const out: Suggestion[] = [];
  const fmt = i.format;
  const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 ? `${-n} day${n === -1 ? '' : 's'} ago` : `in ${n} days`);

  for (const b of i.bills) {
    if (!b.active) continue;
    const st = billStatus(b, b.paid, { today });
    const n = daysUntil(b.due_date, today);
    if (st === 'overdue') {
      out.push({ key: `bill-overdue:${b.id}:${b.due_date}`, severity: 'critical', icon: 'alert-circle-outline', route: `/bills/${b.id}`,
        title: `${b.name} is overdue`, body: `${fmt(b.amount - b.paid)} was due ${inDays(n)}.`,
        reason: `Due date ${b.due_date} has passed and recorded payments (${fmt(b.paid)}) are below the bill amount (${fmt(b.amount)}).`,
        taskTitle: `Pay ${b.name}`, taskDue: today });
    } else if ((st === 'due_soon' || st === 'partial') && n <= 5) {
      out.push({ key: `bill-due:${b.id}:${b.due_date}`, severity: 'warning', icon: 'time-outline', route: `/bills/${b.id}`,
        title: `Your ${b.name} bill is due ${inDays(n)}`, body: `${fmt(b.amount - b.paid)} remaining.`,
        reason: `Due ${b.due_date} (${n} day${n === 1 ? '' : 's'} away); paid so far ${fmt(b.paid)} of ${fmt(b.amount)}.`,
        taskTitle: `Pay ${b.name}`, taskDue: b.due_date });
    }
  }

  for (const v of i.vehicles) {
    for (const s of i.services.filter((x) => x.vehicle_id === v.id)) {
      const dueByDate = s.next_date ? daysUntil(s.next_date, today) : null;
      const kmLeft = s.next_mileage && v.mileage !== null ? s.next_mileage - v.mileage : null;
      const dateSoon = dueByDate !== null && dueByDate <= 14;
      const kmSoon = kmLeft !== null && kmLeft <= 500;
      if (dateSoon || kmSoon) {
        const overdue = (dueByDate !== null && dueByDate < 0) || (kmLeft !== null && kmLeft < 0);
        const parts = [dueByDate !== null ? `scheduled ${s.next_date}` : null, kmLeft !== null ? `${kmLeft < 0 ? `${-kmLeft} km past` : `${kmLeft} km left`} (next at ${s.next_mileage} km, odometer ${v.mileage} km)` : null].filter(Boolean);
        out.push({ key: `svc:${v.id}:${s.service_type}:${s.next_date ?? s.next_mileage}`, severity: overdue ? 'critical' : 'warning', icon: 'car-outline', route: `/vehicles/${v.id}`,
          title: overdue ? `${v.name}: ${s.service_type} is overdue` : `${v.name} is approaching its next ${s.service_type.toLowerCase()}`,
          body: parts.join(' · '), reason: `From your last ${s.service_type.toLowerCase()} record: ${parts.join('; ')}.`,
          taskTitle: `${s.service_type} – ${v.name}`, taskDue: s.next_date && s.next_date > today ? s.next_date : today });
      }
    }
    for (const [label, date] of [['insurance', v.insurance_expiry], ['registration', v.registration_expiry]] as const) {
      if (!date) continue;
      const n = daysUntil(date, today);
      if (n <= 31) out.push({ key: `veh-${label}:${v.id}:${date}`, severity: n < 0 ? 'critical' : 'warning', icon: 'shield-checkmark-outline', route: `/vehicles/${v.id}`,
        title: n < 0 ? `${v.name} ${label} has expired` : `Your ${v.name} ${label} expires ${n <= 31 && n > 7 ? 'next month' : inDays(n)}`,
        body: `Expiry date: ${date}.`, reason: `${label[0].toUpperCase() + label.slice(1)} expiry ${date} is ${n < 0 ? 'in the past' : `${n} days away`}.`,
        taskTitle: `Renew ${v.name} ${label}`, taskDue: n > 7 ? date : today });
    }
  }

  if (i.groceryBudget > 0) {
    const pct = percent(i.grocerySpent, i.groceryBudget);
    if (pct >= 85) out.push({ key: `grocery-budget:${today.slice(0, 7)}:${pct >= 100 ? 'over' : 'near'}`, severity: pct >= 100 ? 'critical' : 'warning', icon: 'cart-outline', route: '/groceries',
      title: `You have used ${Math.round(pct)}% of your grocery budget`, body: `${fmt(i.grocerySpent)} of ${fmt(i.groceryBudget)} this month.`,
      reason: `Grocery-category expenses this financial month total ${fmt(i.grocerySpent)} against a budget of ${fmt(i.groceryBudget)}.` });
  }

  for (const c of i.categories) {
    if (!c.budget || c.budget <= 0) continue;
    const pct = percent(c.spent, c.budget);
    if (pct >= 85 && c.name.toLowerCase() !== 'groceries') out.push({ key: `cat-budget:${c.id}:${today.slice(0, 7)}:${pct >= 100 ? 'over' : 'near'}`, severity: pct >= 100 ? 'critical' : 'warning', icon: 'pie-chart-outline', route: '/finance/budgets',
      title: `${c.name}: ${Math.round(pct)}% of budget used`, body: `${fmt(c.spent)} of ${fmt(c.budget)}.`, reason: `Expenses in “${c.name}” this month are ${fmt(c.spent)} vs. a ${fmt(c.budget)} budget.` });
  }

  for (const g of i.goals) {
    if (g.completed_at) continue;
    const plan = planGoal(g, g.saved, g.contributions, today);
    if (plan.monthlyNeeded && plan.monthsLeft !== null) {
      out.push({ key: `goal:${g.id}:${today.slice(0, 7)}`, severity: plan.onTrack === false ? 'warning' : 'info', icon: 'flag-outline', route: `/savings/${g.id}`,
        title: `You could reach “${g.name}” by contributing ${fmt(plan.monthlyNeeded)} monthly`,
        body: plan.onTrack === false ? `At your recent pace you'd finish around ${plan.projectedDate}.` : `${fmt(plan.remaining)} to go by ${g.target_date}.`,
        reason: `Calculation: ${fmt(plan.remaining)} remaining ÷ ${Math.max(1, plan.monthsLeft)} month(s) until ${g.target_date}, rounded up. This is an estimate, not a guarantee.` });
    } else if (plan.overdue) {
      out.push({ key: `goal-overdue:${g.id}`, severity: 'warning', icon: 'flag-outline', route: `/savings/${g.id}`, title: `“${g.name}” passed its target date`,
        body: `${fmt(plan.remaining)} still to save. Consider a new date.`, reason: `Target date ${g.target_date} has passed with ${plan.progress}% saved.` });
    }
  }

  if (i.overdueTasks > 0) out.push({ key: `overdue-tasks:${today}:${i.overdueTasks}`, severity: i.overdueTasks >= 3 ? 'warning' : 'info', icon: 'checkbox-outline', route: '/calendar',
    title: `You have ${i.overdueTasks === 1 ? 'one overdue task' : `${i.overdueTasks} overdue tasks`}`, body: 'Reschedule or complete them to clear your list.',
    reason: `${i.overdueTasks} incomplete task(s) have a due date before today.` });

  for (const d of i.documents) {
    if (!d.expiry_date) continue;
    const n = daysUntil(d.expiry_date, today);
    if (n <= 31) out.push({ key: `doc:${d.id}:${d.expiry_date}`, severity: n < 0 ? 'critical' : 'warning', icon: 'document-text-outline', route: `/documents/${d.id}`,
      title: n < 0 ? `${d.title} has expired` : `${d.title} expires ${n > 7 ? 'next month' : inDays(n)}`, body: `Expiry: ${d.expiry_date}.`,
      reason: `Document expiry date ${d.expiry_date} is ${n < 0 ? 'past' : `${n} days away`}.`, taskTitle: `Renew ${d.title}`, taskDue: n > 7 ? d.expiry_date : today });
  }

  for (const h of i.household) {
    if (h.next_due && daysUntil(h.next_due, today) <= 3) {
      const n = daysUntil(h.next_due, today);
      out.push({ key: `house:${h.id}:${h.next_due}`, severity: n < 0 ? 'warning' : 'info', icon: 'construct-outline', route: `/household/${h.id}`,
        title: `${h.name} is due ${inDays(n)}`, body: 'Household maintenance', reason: `Next due date ${h.next_due} from your maintenance schedule.`, taskTitle: h.name, taskDue: n < 0 ? today : h.next_due });
    }
    if (h.warranty_expiry) {
      const n = daysUntil(h.warranty_expiry, today);
      if (n >= 0 && n <= 30) out.push({ key: `warranty:${h.id}:${h.warranty_expiry}`, severity: 'info', icon: 'ribbon-outline', route: `/household/${h.id}`,
        title: `${h.name} warranty ends ${inDays(n)}`, body: 'Check it over while it is still covered.', reason: `Warranty expiry recorded as ${h.warranty_expiry}.` });
    }
  }

  if (i.monthIncome > 0 && i.monthExpense > i.monthIncome) out.push({ key: `overspend:${today.slice(0, 7)}`, severity: 'warning', icon: 'trending-down-outline', route: '/finance/reports',
    title: 'Spending is above income this month', body: `${fmt(i.monthExpense - i.monthIncome)} more out than in.`, reason: `This month: income ${fmt(i.monthIncome)}, expenses ${fmt(i.monthExpense)}.` });

  if (i.avgMonthlyExpense > 0) {
    const months = i.emergencyBalance / i.avgMonthlyExpense;
    if (!i.hasEmergencyAccount) out.push({ key: 'emergency-none', severity: 'info', icon: 'medkit-outline', route: '/edit/goal?kind=emergency',
      title: 'Set up an emergency fund', body: `A common target is 3–6 months of expenses (about ${fmt(Math.round(i.avgMonthlyExpense * 3))}–${fmt(Math.round(i.avgMonthlyExpense * 6))} for you).`,
      reason: `Your average monthly expenses over recent months are ${fmt(Math.round(i.avgMonthlyExpense))}. No account is marked as an emergency fund. The 3–6 month range is a widely used rule of thumb, not personal advice.` });
    else if (months < 3) out.push({ key: `emergency-low:${today.slice(0, 7)}`, severity: 'info', icon: 'medkit-outline', route: '/finances',
      title: `Emergency fund covers ${months.toFixed(1)} months`, body: 'Consider building it toward 3–6 months of expenses.',
      reason: `Emergency account balance ${fmt(i.emergencyBalance)} ÷ average monthly expenses ${fmt(Math.round(i.avgMonthlyExpense))}.` });
  }

  const order: Record<Severity, number> = { critical: 0, warning: 1, info: 2, positive: 3 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
