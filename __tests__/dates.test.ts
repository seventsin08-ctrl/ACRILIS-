import { advance, daysUntil, financialMonth, formatTimeWith, inQuietHours, monthsBetween, nextOccurrence, occurrencesBetween, relativeDay } from '@/lib/dates';

describe('dates & recurrence', () => {
  test('monthly recurrence clamps end of month without drifting', () => {
    expect(advance('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advance('2026-01-31', 'monthly', 2)).toBe('2026-03-31');
    expect(occurrencesBetween('2026-01-31', 'monthly', '2026-01-01', '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });
  test('leap years and yearly birthdays', () => {
    expect(advance('2024-02-29', 'yearly')).toBe('2025-02-28');
    expect(nextOccurrence('1990-07-14', 'yearly', '2026-11-10')).toBe('2027-07-14');
    expect(nextOccurrence('1990-12-01', 'yearly', '2026-11-10')).toBe('2026-12-01');
  });
  test('other rules', () => {
    expect(advance('2026-11-10', 'biweekly')).toBe('2026-11-24');
    expect(advance('2026-11-10', 'quarterly')).toBe('2027-02-10');
    expect(advance('2026-11-10', 'semiannual')).toBe('2027-05-10');
    expect(nextOccurrence('2026-11-20', 'none', '2026-11-10')).toBe('2026-11-20');
    expect(occurrencesBetween('2026-11-01', 'none', '2026-11-05', '2026-11-30')).toEqual([]);
  });
  test('day math', () => {
    expect(daysUntil('2026-11-13', '2026-11-10')).toBe(3);
    expect(daysUntil('2026-11-09', '2026-11-10')).toBe(-1);
    expect(relativeDay('2026-11-11', '2026-11-10')).toBe('Tomorrow');
    expect(monthsBetween('2026-11-10', '2027-05-10')).toBe(6);
    expect(monthsBetween('2026-11-10', '2027-05-09')).toBe(5);
  });
  test('financial month with custom start day', () => {
    expect(financialMonth('2026-11-10', 1)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(financialMonth('2026-11-10', 15)).toEqual({ start: '2026-10-15', end: '2026-11-14' });
    expect(financialMonth('2026-11-20', 15)).toEqual({ start: '2026-11-15', end: '2026-12-14' });
  });
  test('quiet hours across midnight and time formatting', () => {
    expect(inQuietHours('23:30', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('06:59', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('07:00', '22:00', '07:00')).toBe(false);
    expect(inQuietHours('13:00', '12:00', '14:00')).toBe(true);
    expect(formatTimeWith('14:05', false)).toBe('2:05 PM');
    expect(formatTimeWith('00:30', false)).toBe('12:30 AM');
    expect(formatTimeWith('09:34', true)).toBe('09:34');
  });
});
