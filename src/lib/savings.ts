/** Pure savings-goal math. These are calculations from the owner's own numbers — not financial advice. */
import { daysUntil, monthsBetween, todayISO } from './dates';
import { divideCeil, percent } from './money';

export interface GoalPlan {
  remaining: number;
  progress: number; // %
  monthsLeft: number | null;
  monthlyNeeded: number | null; // minor units, rounded up
  weeklyNeeded: number | null;
  onTrack: boolean | null;
  projectedDate: string | null; // based on average monthly contribution
  overdue: boolean;
}

export function planGoal(
  g: { target: number; target_date: string | null },
  saved: number,
  contributions: { amount: number; date: string }[] = [],
  today = todayISO(),
): GoalPlan {
  const remaining = Math.max(0, g.target - saved);
  const progress = Math.min(100, percent(saved, g.target));
  let monthsLeft: number | null = null;
  let monthlyNeeded: number | null = null;
  let weeklyNeeded: number | null = null;
  let overdue = false;
  if (g.target_date) {
    const days = daysUntil(g.target_date, today);
    overdue = days < 0 && remaining > 0;
    monthsLeft = monthsBetween(today, g.target_date);
    if (remaining > 0 && days >= 0) {
      monthlyNeeded = divideCeil(remaining, Math.max(1, monthsLeft));
      weeklyNeeded = divideCeil(remaining, Math.max(1, Math.ceil(days / 7)));
    }
  }
  // average monthly contribution over the last 6 months (only positive deposits)
  const sixMonthsAgo = new Date(today);
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const cutoff = sixMonthsAgo.toISOString().slice(0, 10);
  const recent = contributions.filter((c) => c.date >= cutoff && c.amount > 0);
  let projectedDate: string | null = null;
  if (remaining === 0) projectedDate = today;
  else if (recent.length) {
    const first = recent.reduce((m, c) => (c.date < m ? c.date : m), recent[0].date);
    const months = Math.max(1, monthsBetween(first, today) + 1);
    const avg = recent.reduce((s, c) => s + c.amount, 0) / months;
    if (avg > 0) {
      const d = new Date(today);
      d.setMonth(d.getMonth() + Math.ceil(remaining / avg));
      projectedDate = d.toISOString().slice(0, 10);
    }
  }
  const onTrack = g.target_date && projectedDate ? projectedDate <= g.target_date : null;
  return { remaining, progress, monthsLeft, monthlyNeeded, weeklyNeeded, onTrack, projectedDate, overdue };
}

export const GOAL_KINDS = [
  { value: 'emergency', label: 'Emergency fund', icon: 'medkit-outline' },
  { value: 'vehicle', label: 'New vehicle', icon: 'car-sport-outline' },
  { value: 'home', label: 'Home improvement', icon: 'hammer-outline' },
  { value: 'vacation', label: 'Vacation', icon: 'airplane-outline' },
  { value: 'education', label: 'Education', icon: 'school-outline' },
  { value: 'retirement', label: 'Retirement', icon: 'leaf-outline' },
  { value: 'electronics', label: 'Electronics', icon: 'laptop-outline' },
  { value: 'custom', label: 'Custom', icon: 'star-outline' },
] as const;
