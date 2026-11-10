import { applyQuietHours, planReminders, type ReminderSnapshot } from '@/lib/reminders';
import { buildSuggestions, type AssistantInput } from '@/lib/suggestions';

const fmt = (m: number) => `₱${(m / 100).toFixed(2)}`;
const empty: ReminderSnapshot = { bills: [], billPaid: {}, tasks: [], events: [], services: [], vehicles: [], documents: [], household: [], goals: [], groceryLists: [], trackers: [] };
const prefs = { defaultTime: '09:00', billReminderDays: 3, quietEnabled: false, quietStart: '22:00', quietEnd: '07:00', categoryEnabled: {}, formatMoney: fmt };
const NOW = new Date(2026, 10, 10, 8, 0); // Nov 10 2026 08:00 local

describe('reminder planner', () => {
  test('bill reminders lead time + due day, skipped when paid', () => {
    const s = { ...empty, bills: [{ id: 'b1', name: 'Electricity', amount: 3500_00, due_date: '2026-11-15', reminder_days: null, active: 1 }] };
    const r = planReminders(s, prefs, NOW);
    expect(r.map((x) => x.key)).toEqual(['bill:b1:lead', 'bill:b1:due']);
    expect(r[0].title).toBe('Electricity due in 3 days');
    expect(r[0].at).toEqual(new Date(2026, 10, 12, 9, 0));
    expect(planReminders({ ...s, billPaid: { b1: 3500_00 } }, prefs, NOW)).toHaveLength(0);
  });
  test('quiet hours move reminders to the end of the window', () => {
    expect(applyQuietHours(new Date(2026, 10, 10, 23, 15), { quietEnabled: true, quietStart: '22:00', quietEnd: '07:00' })).toEqual(new Date(2026, 10, 11, 7, 0));
    expect(applyQuietHours(new Date(2026, 10, 10, 6, 0), { quietEnabled: true, quietStart: '22:00', quietEnd: '07:00' })).toEqual(new Date(2026, 10, 10, 7, 0));
    const s = { ...empty, tasks: [{ id: 't', title: 'Late task', due_date: '2026-11-10', due_time: '23:00', completed_at: null, recurrence: 'none' }] };
    expect(planReminders(s, { ...prefs, quietEnabled: true }, NOW)[0].at).toEqual(new Date(2026, 10, 11, 7, 0));
  });
  test('categories can be disabled; past times are dropped; sorted ascending', () => {
    const s = { ...empty,
      tasks: [{ id: 't1', title: 'Past', due_date: '2026-11-10', due_time: '07:00', completed_at: null, recurrence: 'none' }, { id: 't2', title: 'Later', due_date: '2026-11-12', due_time: '10:00', completed_at: null, recurrence: 'none' }],
      events: [{ id: 'e1', title: 'Dentist', kind: 'appointment', date: '2026-11-11', start_time: '14:00', all_day: 0, recurrence: 'none', reminder_minutes: 30 }] };
    const r = planReminders(s, prefs, NOW);
    expect(r.map((x) => x.sourceId)).toEqual(['e1', 't2']);
    expect(r[0].at).toEqual(new Date(2026, 10, 11, 13, 30));
    expect(planReminders(s, { ...prefs, categoryEnabled: { tasks: false } }, NOW).map((x) => x.sourceId)).toEqual(['e1']);
  });
  test('vehicle service, expiry and birthday pre-alerts', () => {
    const s = { ...empty,
      services: [{ id: 's1', vehicle_name: 'Civic', service_type: 'Engine oil change', next_date: '2026-11-20' }],
      vehicles: [{ id: 'v1', name: 'Civic', insurance_expiry: '2026-12-10', registration_expiry: null }],
      events: [{ id: 'e2', title: 'Mom', kind: 'birthday', date: '1965-11-20', start_time: null, all_day: 1, recurrence: 'yearly', reminder_minutes: null }] };
    const keys = planReminders(s, prefs, NOW).map((x) => x.key);
    expect(keys).toEqual(expect.arrayContaining(['svc:s1:7', 'svc:s1:0', 'vehicle:v1:Civic insurance:30', 'vehicle:v1:Civic insurance:7', 'event:e2:2026-11-20', 'event:e2:2026-11-20:pre']));
  });
});

describe('assistant suggestions', () => {
  const base: AssistantInput = { today: '2026-11-10', bills: [], vehicles: [], services: [], groceryBudget: 0, grocerySpent: 0, goals: [], overdueTasks: 0, documents: [], household: [], categories: [], monthIncome: 0, monthExpense: 0, emergencyBalance: 0, avgMonthlyExpense: 0, hasEmergencyAccount: true, format: fmt };
  test('electricity due in three days, with reason and task conversion', () => {
    const s = buildSuggestions({ ...base, bills: [{ id: 'b', name: 'Electricity', amount: 3500_00, due_date: '2026-11-13', recurrence: 'monthly', active: 1, paid: 0 }] });
    expect(s[0].title).toBe('Your Electricity bill is due in 3 days');
    expect(s[0].reason).toContain('2026-11-13');
    expect(s[0].taskTitle).toBe('Pay Electricity');
  });
  test('grocery budget 85% and goal monthly contribution', () => {
    const s = buildSuggestions({ ...base, groceryBudget: 10000_00, grocerySpent: 8500_00,
      goals: [{ id: 'g', name: 'Emergency fund', target: 50000_00, target_date: '2027-11-10', saved: 26000_00, completed_at: null, contributions: [] }] });
    expect(s.map((x) => x.title)).toEqual(expect.arrayContaining(['You have used 85% of your grocery budget', 'You could reach “Emergency fund” by contributing ₱2000.00 monthly']));
    expect(s.find((x) => x.key.startsWith('goal:'))!.reason).toMatch(/estimate, not a guarantee/);
  });
  test('vehicle mileage, insurance next month, overdue tasks; critical first', () => {
    const s = buildSuggestions({ ...base, overdueTasks: 3,
      vehicles: [{ id: 'v', name: 'Civic', mileage: 49800, insurance_expiry: '2026-12-05', registration_expiry: null }],
      services: [{ vehicle_id: 'v', service_type: 'Engine oil change', next_date: null, next_mileage: 50000 }],
      bills: [{ id: 'b', name: 'Water', amount: 500_00, due_date: '2026-11-01', recurrence: 'monthly', active: 1, paid: 0 }] });
    expect(s[0].severity).toBe('critical');
    expect(s.map((x) => x.title)).toEqual(expect.arrayContaining(['Civic is approaching its next engine oil change', 'Your Civic insurance expires next month', 'You have 3 overdue tasks', 'Water is overdue']));
  });
  test('no suggestions without data', () => {
    expect(buildSuggestions(base)).toEqual([]);
  });
});
