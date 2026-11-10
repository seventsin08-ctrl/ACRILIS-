/**
 * Date helpers. Calendar dates are stored as local 'YYYY-MM-DD' strings (no timezone drift),
 * times as 'HH:mm'. Timestamps (created_at etc.) are ISO-8601 UTC.
 */
import { addDays as dfAddDays, addMonths, addWeeks, addYears, differenceInCalendarDays, format, isValid, parse } from 'date-fns';

export type Recurrence = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly';

export const RECURRENCE_OPTIONS: { value: Recurrence; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semiannual', label: 'Every 6 months' },
  { value: 'yearly', label: 'Yearly' },
];

export const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export const todayISO = (now = new Date()) => toISODate(now);

export function isISODate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isValid(parse(s, 'yyyy-MM-dd', new Date()));
}

export function addDaysISO(s: string, days: number): string {
  return toISODate(dfAddDays(fromISODate(s), days));
}

/** Calendar days from `from` (default today) until `s`. Negative = past. */
export function daysUntil(s: string, from = todayISO()): number {
  return differenceInCalendarDays(fromISODate(s), fromISODate(from));
}

/**
 * Next occurrence after one period. Month-based rules clamp to the end of month
 * (Jan 31 → Feb 28) via date-fns, and keep the original day where possible.
 */
export function advance(s: string, rule: Recurrence, times = 1): string {
  const d = fromISODate(s);
  switch (rule) {
    case 'daily': return toISODate(dfAddDays(d, times));
    case 'weekly': return toISODate(addWeeks(d, times));
    case 'biweekly': return toISODate(addWeeks(d, 2 * times));
    case 'monthly': return toISODate(addMonths(d, times));
    case 'quarterly': return toISODate(addMonths(d, 3 * times));
    case 'semiannual': return toISODate(addMonths(d, 6 * times));
    case 'yearly': return toISODate(addYears(d, times));
    default: return s;
  }
}

/** First occurrence on/after `onOrAfter` for a series anchored at `anchor`. */
export function nextOccurrence(anchor: string, rule: Recurrence, onOrAfter = todayISO()): string {
  if (rule === 'none') return anchor;
  if (anchor >= onOrAfter) return anchor;
  let n = 1;
  let cur = advance(anchor, rule, n);
  // iterate from the anchor (not from previous result) to avoid end-of-month drift
  while (cur < onOrAfter && n < 5000) {
    n += 1;
    cur = advance(anchor, rule, n);
  }
  return cur;
}

/** All occurrences of a series within [start, end] inclusive. */
export function occurrencesBetween(anchor: string, rule: Recurrence, start: string, end: string, max = 400): string[] {
  if (rule === 'none') return anchor >= start && anchor <= end ? [anchor] : [];
  const out: string[] = [];
  let n = 0;
  let cur = anchor;
  while (cur <= end && out.length < max && n < 10000) {
    if (cur >= start) out.push(cur);
    n += 1;
    cur = advance(anchor, rule, n);
  }
  return out;
}

/** Whole months between two dates (min 0); used for savings projections. */
export function monthsBetween(fromS: string, toS: string): number {
  const a = fromISODate(fromS);
  const b = fromISODate(toS);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months -= 1;
  return Math.max(0, months);
}

/** Financial month window containing `ref` given a start day (1-28). */
export function financialMonth(ref: string, startDay: number): { start: string; end: string } {
  const d = fromISODate(ref);
  const sd = Math.min(Math.max(1, startDay), 28);
  let start = new Date(d.getFullYear(), d.getMonth(), sd);
  if (d.getDate() < sd) start = new Date(d.getFullYear(), d.getMonth() - 1, sd);
  const end = dfAddDays(addMonths(start, 1), -1);
  return { start: toISODate(start), end: toISODate(end) };
}

export function formatDateWith(s: string | null | undefined, pattern: string): string {
  if (!s) return '';
  const d = s.length > 10 ? new Date(s) : fromISODate(s);
  return isValid(d) ? format(d, pattern) : '';
}

export function formatTimeWith(hhmm: string | null | undefined, h24: boolean): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  if (h24) return `${pad(h)}:${pad(m)}`;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${pad(m)} ${suffix}`;
}

export function relativeDay(s: string, from = todayISO()): string {
  const n = daysUntil(s, from);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return `In ${n} days`;
  if (n < -1 && n > -7) return `${-n} days ago`;
  return '';
}

/** Is HH:mm inside a quiet window that may wrap midnight? */
export function inQuietHours(hhmm: string, start: string, end: string): boolean {
  if (start === end) return false;
  return start < end ? hhmm >= start && hhmm < end : hhmm >= start || hhmm < end;
}

export const nowISO = () => new Date().toISOString();
