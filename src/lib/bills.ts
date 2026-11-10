/** Pure bill status logic (unit tested). A bill is only "Paid" when the owner records payments. */
import { daysUntil, todayISO } from './dates';

export type BillStatus = 'upcoming' | 'due_soon' | 'overdue' | 'paid' | 'partial';

export const BILL_CATEGORIES = [
  { value: 'electricity', label: 'Electricity', icon: 'flash-outline' },
  { value: 'water', label: 'Water', icon: 'water-outline' },
  { value: 'internet', label: 'Internet', icon: 'wifi-outline' },
  { value: 'mobile', label: 'Mobile phone', icon: 'phone-portrait-outline' },
  { value: 'rent', label: 'Rent', icon: 'home-outline' },
  { value: 'mortgage', label: 'Mortgage', icon: 'business-outline' },
  { value: 'insurance', label: 'Insurance', icon: 'shield-checkmark-outline' },
  { value: 'credit_card', label: 'Credit card', icon: 'card-outline' },
  { value: 'loan', label: 'Loan', icon: 'cash-outline' },
  { value: 'tuition', label: 'Tuition', icon: 'school-outline' },
  { value: 'streaming', label: 'Streaming', icon: 'play-circle-outline' },
  { value: 'membership', label: 'Membership', icon: 'people-outline' },
  { value: 'other', label: 'Other', icon: 'receipt-outline' },
] as const;

export function billStatus(
  bill: { amount: number; due_date: string; recurrence: string },
  paidForPeriod: number,
  opts: { today?: string; soonDays?: number } = {},
): BillStatus {
  const today = opts.today ?? todayISO();
  const soon = opts.soonDays ?? 7;
  if (paidForPeriod >= bill.amount && bill.amount > 0) return 'paid';
  const d = daysUntil(bill.due_date, today);
  if (paidForPeriod > 0) return d < 0 ? 'overdue' : 'partial';
  if (d < 0) return 'overdue';
  if (d <= soon) return 'due_soon';
  return 'upcoming';
}

export const STATUS_META: Record<BillStatus, { label: string; tone: 'neutral' | 'warning' | 'danger' | 'success' | 'info' }> = {
  upcoming: { label: 'Upcoming', tone: 'neutral' },
  due_soon: { label: 'Due soon', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partially paid', tone: 'info' },
};

/** Monthly-equivalent amount for projections (minor units, rounded). */
export function monthlyEquivalent(amount: number, recurrence: string): number {
  const factor: Record<string, number> = { daily: 30.4375, weekly: 4.348, biweekly: 2.174, monthly: 1, quarterly: 1 / 3, semiannual: 1 / 6, yearly: 1 / 12 };
  return Math.round(amount * (factor[recurrence] ?? 0));
}
