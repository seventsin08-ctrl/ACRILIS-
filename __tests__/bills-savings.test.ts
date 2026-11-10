import { billStatus, monthlyEquivalent } from '@/lib/bills';
import { planGoal } from '@/lib/savings';

describe('bill status (never auto-paid)', () => {
  const bill = { amount: 3500_00, due_date: '2026-11-15', recurrence: 'monthly' };
  test.each<[number, string, string]>([
    [0, '2026-11-01', 'upcoming'],
    [0, '2026-11-10', 'due_soon'],
    [0, '2026-11-16', 'overdue'],
    [1000_00, '2026-11-10', 'partial'],
    [1000_00, '2026-11-20', 'overdue'],
    [3500_00, '2026-11-20', 'paid'],
    [4000_00, '2026-11-10', 'paid'],
  ])('paid %i on %s → %s', (paid, today, expected) => {
    expect(billStatus(bill, paid, { today })).toBe(expected);
  });
  test('monthly projections', () => {
    expect(monthlyEquivalent(1200_00, 'yearly')).toBe(100_00);
    expect(monthlyEquivalent(549_00, 'monthly')).toBe(549_00);
    expect(monthlyEquivalent(300_00, 'quarterly')).toBe(100_00);
    expect(monthlyEquivalent(500_00, 'none')).toBe(0);
  });
});

describe('savings plan', () => {
  test('suggested monthly contribution is remaining / months, rounded up', () => {
    const p = planGoal({ target: 50000_00, target_date: '2027-11-10' }, 26000_00, [], '2026-11-10');
    expect(p.remaining).toBe(24000_00);
    expect(p.monthsLeft).toBe(12);
    expect(p.monthlyNeeded).toBe(2000_00);
    expect(p.progress).toBe(52);
  });
  test('projection from contribution history and on-track flag', () => {
    const cs = [{ amount: 1000_00, date: '2026-09-05' }, { amount: 1000_00, date: '2026-10-05' }, { amount: 1000_00, date: '2026-11-05' }];
    const p = planGoal({ target: 10000_00, target_date: '2027-03-01' }, 3000_00, cs, '2026-11-10');
    expect(p.projectedDate).toBe('2027-06-10'); // 7000 remaining at 1000/mo
    expect(p.onTrack).toBe(false);
  });
  test('completed and overdue goals', () => {
    expect(planGoal({ target: 100, target_date: null }, 150, [], '2026-11-10').remaining).toBe(0);
    const o = planGoal({ target: 1000, target_date: '2026-10-01' }, 100, [], '2026-11-10');
    expect(o.overdue).toBe(true);
    expect(o.monthlyNeeded).toBeNull();
  });
});
