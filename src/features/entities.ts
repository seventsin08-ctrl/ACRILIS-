/**
 * Entity registry: one declarative config per record type drives the shared edit screen
 * (app/edit/[entity].tsx) — fields, validation, defaults, persistence and side effects.
 */
import type { Option } from '@/components/fields';
import { logActivity } from '@/db/activity';
import { db } from '@/db/models';
import type { repo } from '@/db/repo';
import { addDaysISO, advance, todayISO } from '@/lib/dates';
import { minorToInput } from '@/lib/money';
import { deleteLocalFile } from '@/services/files';
import { getSettings } from '@/stores/settings';
import type { FieldDef, FormValues } from './formKit';
import * as O from './options';

type AnyRepo = ReturnType<typeof repo<Record<string, unknown>>>;

export interface EntityConfig {
  noun: string;
  repo: AnyRepo;
  fields: FieldDef[];
  defaults?: (params: Record<string, string>) => FormValues | Promise<FormValues>;
  /** Extra record values on create (e.g. foreign keys from params). */
  extra?: (params: Record<string, string>, v: FormValues) => Record<string, unknown>;
  validate?: (v: FormValues) => Record<string, string> | null;
  /** Extra form values derived from a stored row when editing. */
  toForm?: (row: Record<string, unknown>) => FormValues;
  transform?: (record: Record<string, unknown>, v: FormValues, isNew: boolean) => Record<string, unknown> | Promise<Record<string, unknown>>;
  afterSave?: (id: string, record: Record<string, unknown>, isNew: boolean) => Promise<void>;
  beforeDelete?: (id: string) => Promise<void>;
  label: (r: Record<string, unknown>) => string;
  activityEntity: string;
}

const accountOptions = async (): Promise<Option[]> =>
  (await db.accounts.list({ where: 'archived = 0 OR archived IS NULL', orderBy: 'name' })).map((a) => ({ value: a.id, label: a.name, icon: 'wallet-outline' as const }));
const categoryOptions = (kind: 'income' | 'expense') => async (): Promise<Option[]> =>
  (await db.categories.list({ where: 'kind = ?', params: [kind], orderBy: 'name' })).map((c) => ({ value: c.id, label: c.name, icon: (c.icon ?? 'pricetag-outline') as never, color: c.color ?? undefined }));
const vehicleOptions = async (): Promise<Option[]> => (await db.vehicles.list({ orderBy: 'name' })).map((v) => ({ value: v.id, label: v.name, icon: 'car-outline' as const }));
const listOptions = async (): Promise<Option[]> => (await db.groceryLists.list({ orderBy: 'created_at DESC' })).map((l) => ({ value: l.id, label: l.name + (l.is_template ? ' (template)' : ''), icon: 'cart-outline' as const }));

const notes: FieldDef = { name: 'notes', label: 'Notes', type: 'multiline' };

export const ENTITIES: Record<string, EntityConfig> = {
  vehicle: {
    noun: 'Vehicle', repo: db.vehicles as unknown as AnyRepo, activityEntity: 'vehicle', label: (r) => String(r.name),
    fields: [
      { name: 'photo_uri', label: 'Photo', type: 'image' },
      { name: 'name', label: 'Vehicle name', type: 'text', required: true, placeholder: 'e.g. Daily driver' },
      { name: 'brand', label: 'Brand', type: 'text' },
      { name: 'model', label: 'Model', type: 'text' },
      { name: 'year', label: 'Year', type: 'number', min: 1900, max: 2100 },
      { name: 'plate', label: 'Plate number', type: 'text' },
      { name: 'vin', label: 'VIN / chassis number', type: 'text' },
      { name: 'mileage', label: 'Current mileage (km)', type: 'number', min: 0 },
      { name: 'fuel_type', label: 'Fuel type', type: 'select', options: O.FUEL_TYPES, allowEmpty: true },
      { name: 'purchase_date', label: 'Purchase date', type: 'date' },
      { name: 'insurance_provider', label: 'Insurance provider', type: 'text', section: 'Insurance & registration' },
      { name: 'insurance_policy', label: 'Policy number', type: 'text' },
      { name: 'insurance_expiry', label: 'Insurance expiry', type: 'date' },
      { name: 'registration_expiry', label: 'Registration expiry', type: 'date' },
      notes,
    ],
  },

  vehicle_service: {
    noun: 'Service record', repo: db.vehicleServices as unknown as AnyRepo, activityEntity: 'vehicle_service', label: (r) => String(r.service_type),
    defaults: async (p) => {
      const v = p.vehicle_id ? await db.vehicles.get(p.vehicle_id) : null;
      return { vehicle_id: p.vehicle_id ?? null, date: todayISO(), mileage: v?.mileage ? String(v.mileage) : null, service_type: p.service_type ?? null };
    },
    fields: [
      { name: 'vehicle_id', label: 'Vehicle', type: 'select', options: vehicleOptions, required: true },
      { name: 'service_type', label: 'Service type', type: 'select', options: O.SERVICE_TYPES, required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'mileage', label: 'Odometer (km)', type: 'number', min: 0 },
      { name: 'cost', label: 'Cost', type: 'money' },
      { name: 'provider', label: 'Service provider', type: 'text' },
      { name: 'receipt_uri', label: 'Receipt photo', type: 'image' },
      { name: 'next_date', label: 'Next service date', type: 'date', hint: 'Leave blank to use the typical interval for this service type', section: 'Next service' },
      { name: 'next_mileage', label: 'Next service mileage (km)', type: 'number', min: 0 },
      { name: 'log_expense', label: 'Also record as an expense', type: 'switch' },
      { name: 'account_id', label: 'Paid from', type: 'select', options: accountOptions, showIf: (v) => !!v.log_expense },
      notes,
    ],
    transform: async (r, v) => {
      const interval = O.SERVICE_INTERVALS[String(r.service_type)];
      if (!r.next_date && interval?.months && r.date) r.next_date = advance(String(r.date), 'monthly', interval.months);
      if (!r.next_mileage && interval?.km && r.mileage) r.next_mileage = Number(r.mileage) + interval.km;
      return r;
    },
    afterSave: async (id, r, isNew) => {
      const v = await db.vehicles.get(String(r.vehicle_id));
      if (v && r.mileage && Number(r.mileage) > (v.mileage ?? 0)) await db.vehicles.update(v.id, { mileage: Number(r.mileage) });
      if (isNew && r.log_expense && r.cost) {
        const cat = (await db.categories.list({ where: "name = 'Vehicle' AND kind = 'expense'", limit: 1 }))[0];
        await db.transactions.insert({ kind: 'expense', amount: Number(r.cost), account_id: (r.account_id as string) ?? null, category_id: cat?.id ?? null, date: String(r.date), payee: String(r.provider ?? r.service_type), notes: `${v?.name ?? 'Vehicle'} · ${r.service_type}`, source_type: 'vehicle_service', source_id: id, receipt_uri: (r.receipt_uri as string) ?? null });
      }
    },
  },

  bill: {
    noun: 'Bill', repo: db.bills as unknown as AnyRepo, activityEntity: 'bill', label: (r) => String(r.name),
    defaults: () => ({ recurrence: 'monthly', category: 'electricity', due_date: addDaysISO(todayISO(), 7), active: true, reminder_days: String(getSettings().billReminderDays) }),
    fields: [
      { name: 'name', label: 'Bill name', type: 'text', required: true, placeholder: 'e.g. Meralco' },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'category', label: 'Category', type: 'select', options: O.billCategoryOptions, required: true },
      { name: 'due_date', label: 'Next due date', type: 'date', required: true },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: O.recurrenceOptions, required: true },
      { name: 'payment_method', label: 'Payment method', type: 'select', options: O.PAYMENT_METHODS, allowEmpty: true },
      { name: 'reminder_days', label: 'Remind me (days before)', type: 'number', min: 0, max: 60 },
      { name: 'active', label: 'Active', type: 'switch' },
      { name: 'receipt_uri', label: 'Statement / receipt', type: 'image' },
      notes,
    ],
  },

  grocery_list: {
    noun: 'Grocery list', repo: db.groceryLists as unknown as AnyRepo, activityEntity: 'grocery_list', label: (r) => String(r.name),
    defaults: (p) => ({ is_template: p.template === '1' }),
    fields: [
      { name: 'name', label: 'List name', type: 'text', required: true, placeholder: 'e.g. Weekly groceries' },
      { name: 'store', label: 'Store', type: 'text' },
      { name: 'shop_date', label: 'Shopping date (reminder)', type: 'date' },
      { name: 'is_template', label: 'Save as template', type: 'switch' },
      notes,
    ],
  },

  grocery_item: {
    noun: 'Item', repo: db.groceryItems as unknown as AnyRepo, activityEntity: 'grocery_item', label: (r) => String(r.name),
    defaults: (p) => ({ list_id: p.list_id ?? null, quantity: '1', unit: 'pc', priority: '0' }),
    fields: [
      { name: 'list_id', label: 'List', type: 'select', options: listOptions, required: true },
      { name: 'name', label: 'Item', type: 'text', required: true },
      { name: 'quantity', label: 'Quantity', type: 'decimal', min: 0 },
      { name: 'unit', label: 'Unit', type: 'select', options: O.UNITS, allowEmpty: true },
      { name: 'category', label: 'Category', type: 'select', options: O.GROCERY_CATEGORIES, allowEmpty: true },
      { name: 'est_price', label: 'Estimated price (total)', type: 'money' },
      { name: 'actual_price', label: 'Actual price (total)', type: 'money' },
      { name: 'store', label: 'Store', type: 'text' },
      { name: 'priority', label: 'Priority', type: 'select', options: O.PRIORITIES },
      { name: 'purchased', label: 'Purchased', type: 'switch' },
      { name: 'recurring', label: 'Buy regularly', type: 'switch' },
      { name: 'favorite', label: 'Favorite', type: 'switch' },
    ],
    transform: (r) => ({ ...r, priority: r.priority ? Number(r.priority) : 0, purchased_at: r.purchased ? new Date().toISOString() : null }),
  },

  account: {
    noun: 'Account', repo: db.accounts as unknown as AnyRepo, activityEntity: 'account', label: (r) => String(r.name),
    defaults: () => ({ type: 'bank', archived: false, is_emergency: false, opening_balance: '0' }),
    fields: [
      { name: 'name', label: 'Account name', type: 'text', required: true, placeholder: 'e.g. BDO Savings' },
      { name: 'type', label: 'Type', type: 'select', options: O.accountTypeOptions, required: true },
      { name: 'institution', label: 'Bank / provider', type: 'text' },
      { name: 'opening_balance', label: 'Opening balance', type: 'money', hint: 'Balance before the first transaction you record here' },
      { name: 'is_emergency', label: 'Emergency fund account', type: 'switch' },
      { name: 'archived', label: 'Archived', type: 'switch' },
      notes,
    ],
    extra: () => ({ currency: getSettings().currency }),
    transform: (r) => ({ ...r, opening_balance: r.opening_balance ?? 0 }),
  },

  category: {
    noun: 'Category', repo: db.categories as unknown as AnyRepo, activityEntity: 'category', label: (r) => String(r.name),
    defaults: (p) => ({ kind: p.kind ?? 'expense', color: '#0A84FF', icon: 'pricetag-outline' }),
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'kind', label: 'Type', type: 'select', options: [{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }], required: true },
      { name: 'budget', label: 'Monthly budget', type: 'money', showIf: (v) => v.kind === 'expense' },
      { name: 'color', label: 'Color', type: 'select', options: O.COLOR_OPTIONS },
    ],
  },

  transaction: {
    noun: 'Transaction', repo: db.transactions as unknown as AnyRepo, activityEntity: 'transaction', label: (r) => String(r.payee ?? r.kind),
    defaults: async (p) => {
      const acc = (await db.accounts.list({ where: 'archived = 0 OR archived IS NULL', orderBy: 'created_at', limit: 1 }))[0];
      return { kind: p.kind ?? 'expense', date: todayISO(), account_id: p.account_id ?? acc?.id ?? null, repeat: false, recurrence: 'monthly' };
    },
    fields: [
      { name: 'kind', label: 'Type', type: 'select', options: O.TX_KINDS, required: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'account_id', label: 'Account', type: 'select', options: accountOptions, required: true },
      { name: 'to_account_id', label: 'To account', type: 'select', options: accountOptions, showIf: (v) => v.kind === 'transfer' },
      { name: 'category_id', label: 'Category', type: 'select', options: (v) => categoryOptions(v.kind === 'income' ? 'income' : 'expense')(), optionsKey: (v) => String(v.kind), allowEmpty: true, showIf: (v) => v.kind !== 'transfer' },
      { name: 'payee', label: 'Payee / description', type: 'text' },
      { name: 'receipt_uri', label: 'Receipt', type: 'image' },
      { name: 'repeat', label: 'Repeat automatically', type: 'switch', hint: 'Creates future transactions on schedule' },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: O.recurrenceOptions.filter((o) => o.value !== 'none'), showIf: (v) => !!v.repeat },
      notes,
    ],
    validate: (v) => (v.kind === 'transfer' && (!v.to_account_id || v.to_account_id === v.account_id) ? { to_account_id: 'Choose a different destination account' } : null),
    transform: (r) => {
      const { repeat, recurrence, ...rest } = r;
      return { ...rest, ...(rest.kind === 'transfer' ? { category_id: null } : { to_account_id: null }), _repeat: repeat, _recurrence: recurrence };
    },
    afterSave: async (id, r, isNew) => {
      if (isNew && r._repeat && r._recurrence) {
        const rid = await db.recurring.insert({ kind: r.kind as never, amount: Number(r.amount), account_id: (r.account_id as string) ?? null, to_account_id: (r.to_account_id as string) ?? null, category_id: (r.category_id as string) ?? null, payee: (r.payee as string) ?? null, notes: (r.notes as string) ?? null, recurrence: r._recurrence as never, next_date: advance(String(r.date), r._recurrence as never), end_date: null, active: 1 });
        await db.transactions.update(id, { recurring_id: rid });
      }
    },
  },

  recurring: {
    noun: 'Recurring transaction', repo: db.recurring as unknown as AnyRepo, activityEntity: 'recurring', label: (r) => String(r.payee ?? 'Recurring'),
    defaults: () => ({ kind: 'expense', recurrence: 'monthly', next_date: todayISO(), active: true }),
    fields: [
      { name: 'kind', label: 'Type', type: 'select', options: O.TX_KINDS, required: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'payee', label: 'Description', type: 'text', required: true },
      { name: 'account_id', label: 'Account', type: 'select', options: accountOptions, required: true },
      { name: 'to_account_id', label: 'To account', type: 'select', options: accountOptions, showIf: (v) => v.kind === 'transfer' },
      { name: 'category_id', label: 'Category', type: 'select', options: (v) => categoryOptions(v.kind === 'income' ? 'income' : 'expense')(), optionsKey: (v) => String(v.kind), allowEmpty: true, showIf: (v) => v.kind !== 'transfer' },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: O.recurrenceOptions.filter((o) => o.value !== 'none'), required: true },
      { name: 'next_date', label: 'Next date', type: 'date', required: true },
      { name: 'end_date', label: 'End date', type: 'date' },
      { name: 'active', label: 'Active', type: 'switch' },
      notes,
    ],
    validate: (v) => (v.kind === 'transfer' && (!v.to_account_id || v.to_account_id === v.account_id) ? { to_account_id: 'Choose a different destination account' } : null),
  },

  goal: {
    noun: 'Savings goal', repo: db.goals as unknown as AnyRepo, activityEntity: 'goal', label: (r) => String(r.name),
    defaults: (p) => ({ kind: p.kind ?? 'custom', color: '#34C759', recurring_rule: 'monthly' }),
    fields: [
      { name: 'name', label: 'Goal name', type: 'text', required: true, placeholder: 'e.g. Japan trip' },
      { name: 'kind', label: 'Type', type: 'select', options: O.goalKindOptions, required: true },
      { name: 'target', label: 'Target amount', type: 'money', required: true },
      { name: 'target_date', label: 'Target date', type: 'date' },
      { name: 'recurring_amount', label: 'Planned recurring contribution', type: 'money', section: 'Contribution plan' },
      { name: 'recurring_rule', label: 'Contribution frequency', type: 'select', options: O.recurrenceOptions },
      { name: 'account_id', label: 'Linked account', type: 'select', options: accountOptions, allowEmpty: true },
      { name: 'color', label: 'Color', type: 'select', options: O.COLOR_OPTIONS },
      notes,
    ],
  },

  contribution: {
    noun: 'Contribution', repo: db.goalContributions as unknown as AnyRepo, activityEntity: 'goal', label: () => 'Contribution',
    defaults: (p) => ({ goal_id: p.goal_id ?? null, date: todayISO(), withdraw: p.withdraw === '1' }),
    fields: [
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'withdraw', label: 'This is a withdrawal', type: 'switch' },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'note', label: 'Note', type: 'text' },
    ],
    extra: (p) => ({ goal_id: p.goal_id }),
    toForm: (row) => ({ withdraw: Number(row.amount) < 0, amount: minorToInput(Math.abs(Number(row.amount)), getSettings().currency) }),
    transform: (r) => { const { withdraw, ...rest } = r; return { ...rest, amount: withdraw ? -Math.abs(Number(rest.amount)) : Math.abs(Number(rest.amount)) }; },
    afterSave: async (_id, r) => {
      const g = await db.goals.get(String(r.goal_id));
      if (!g) return;
      const total = (await db.goalContributions.list({ where: 'goal_id = ?', params: [g.id] })).reduce((s, c) => s + c.amount, 0);
      if (total >= g.target && !g.completed_at) await db.goals.update(g.id, { completed_at: new Date().toISOString() });
      if (total < g.target && g.completed_at) await db.goals.update(g.id, { completed_at: null });
      logActivity('contributed', 'goal', g.id, `${Number(r.amount) >= 0 ? 'Added to' : 'Withdrew from'} ${g.name}`);
    },
  },

  debt: {
    noun: 'Debt / loan', repo: db.debts as unknown as AnyRepo, activityEntity: 'debt', label: (r) => String(r.name),
    defaults: () => ({ kind: 'loan', start_date: todayISO() }),
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Car loan' },
      { name: 'kind', label: 'Type', type: 'select', options: O.DEBT_KINDS, required: true },
      { name: 'lender', label: 'Lender', type: 'text' },
      { name: 'principal', label: 'Original amount', type: 'money', required: true },
      { name: 'balance', label: 'Current balance', type: 'money', required: true },
      { name: 'interest_rate', label: 'Interest rate (% per year)', type: 'decimal', min: 0, max: 200 },
      { name: 'min_payment', label: 'Monthly payment', type: 'money' },
      { name: 'due_day', label: 'Due day of month', type: 'number', min: 1, max: 31 },
      { name: 'start_date', label: 'Start date', type: 'date' },
      notes,
    ],
  },

  debt_payment: {
    noun: 'Payment', repo: db.debtPayments as unknown as AnyRepo, activityEntity: 'debt', label: () => 'Debt payment',
    defaults: (p) => ({ debt_id: p.debt_id ?? null, date: todayISO(), log_expense: true }),
    fields: [
      { name: 'amount', label: 'Amount paid', type: 'money', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'note', label: 'Note', type: 'text' },
      { name: 'log_expense', label: 'Also record as an expense', type: 'switch' },
      { name: 'account_id', label: 'Paid from', type: 'select', options: accountOptions, showIf: (v) => !!v.log_expense },
    ],
    extra: (p) => ({ debt_id: p.debt_id }),
    beforeDelete: async (id) => {
      const pay = await db.debtPayments.get(id);
      const d = pay ? await db.debts.get(pay.debt_id) : null;
      if (pay && d) await db.debts.update(d.id, { balance: d.balance + pay.amount });
    },
    afterSave: async (id, r, isNew) => {
      if (!isNew) return;
      const d = await db.debts.get(String(r.debt_id));
      if (!d) return;
      await db.debts.update(d.id, { balance: Math.max(0, d.balance - Number(r.amount)) });
      if (r.log_expense) await db.transactions.insert({ kind: 'expense', amount: Number(r.amount), account_id: (r.account_id as string) ?? null, date: String(r.date), payee: d.lender ?? d.name, notes: `Payment · ${d.name}`, source_type: 'debt_payment', source_id: id });
      logActivity('paid', 'debt', d.id, `Paid ${d.name}`);
    },
  },

  task: {
    noun: 'Task', repo: db.tasks as unknown as AnyRepo, activityEntity: 'task', label: (r) => String(r.title),
    defaults: (p) => ({ due_date: p.date ?? todayISO(), priority: '0', recurrence: 'none', category: 'Personal' }),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'due_date', label: 'Due date', type: 'date' },
      { name: 'due_time', label: 'Time', type: 'time' },
      { name: 'priority', label: 'Priority', type: 'select', options: O.PRIORITIES },
      { name: 'category', label: 'Category', type: 'select', options: O.TASK_CATEGORIES, allowEmpty: true },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: O.recurrenceOptions },
      { name: 'checklist_text', label: 'Checklist (one item per line)', type: 'multiline' },
      { name: 'attachment_uri', label: 'Attachment photo', type: 'image' },
      notes,
    ],
    toForm: (row) => {
      try {
        const items = JSON.parse(String(row.checklist ?? '[]')) as { t: string; d: boolean }[];
        return { checklist_text: items.map((i) => (i.d ? '[x] ' : '') + i.t).join('\n') };
      } catch { return { checklist_text: null }; }
    },
    transform: (r) => {
      const { checklist_text, ...rest } = r;
      const items = String(checklist_text ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
      return { ...rest, priority: Number(rest.priority ?? 0), checklist: items.length ? JSON.stringify(items.map((t) => ({ t: t.replace(/^\[x\]\s*/i, ''), d: /^\[x\]/i.test(t) }))) : null };
    },
  },

  event: {
    noun: 'Event', repo: db.events as unknown as AnyRepo, activityEntity: 'event', label: (r) => String(r.title),
    defaults: (p) => ({ kind: p.kind ?? 'appointment', date: p.date ?? todayISO(), all_day: p.kind === 'birthday' || p.kind === 'anniversary', recurrence: p.kind === 'birthday' || p.kind === 'anniversary' ? 'yearly' : 'none', reminder_minutes: '30' }),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, placeholder: 'e.g. Dentist / Mom' },
      { name: 'kind', label: 'Type', type: 'select', options: O.EVENT_KINDS, required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'all_day', label: 'All day', type: 'switch' },
      { name: 'start_time', label: 'Starts', type: 'time', showIf: (v) => !v.all_day },
      { name: 'end_time', label: 'Ends', type: 'time', showIf: (v) => !v.all_day },
      { name: 'reminder_minutes', label: 'Alert', type: 'select', options: O.REMINDER_MINUTES, showIf: (v) => !v.all_day },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: O.recurrenceOptions },
      { name: 'location', label: 'Location', type: 'text' },
      notes,
    ],
    validate: (v) => (!v.all_day && v.start_time && v.end_time && String(v.end_time) < String(v.start_time) ? { end_time: 'End time must be after start time' } : null),
    transform: (r) => ({ ...r, reminder_minutes: r.reminder_minutes !== null && r.reminder_minutes !== undefined ? Number(r.reminder_minutes) : null }),
  },

  household: {
    noun: 'Household item', repo: db.household as unknown as AnyRepo, activityEntity: 'household', label: (r) => String(r.name),
    defaults: (p) => ({ kind: p.kind ?? 'appliance' }),
    fields: [
      { name: 'photo_uri', label: 'Photo', type: 'image' },
      { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Aircon – bedroom' },
      { name: 'kind', label: 'Type', type: 'select', options: O.HOUSEHOLD_KINDS, required: true },
      { name: 'category', label: 'Custom category', type: 'text', placeholder: 'e.g. Kitchen, Garden' },
      { name: 'location', label: 'Location / room', type: 'text' },
      { name: 'brand', label: 'Brand', type: 'text', showIf: (v) => v.kind === 'appliance' || v.kind === 'inventory' },
      { name: 'model', label: 'Model', type: 'text', showIf: (v) => v.kind === 'appliance' },
      { name: 'serial', label: 'Serial number', type: 'text', showIf: (v) => v.kind === 'appliance' },
      { name: 'quantity', label: 'Quantity', type: 'decimal', showIf: (v) => v.kind === 'inventory' },
      { name: 'purchase_date', label: 'Purchase date', type: 'date' },
      { name: 'purchase_price', label: 'Price / cost', type: 'money' },
      { name: 'warranty_expiry', label: 'Warranty expiry', type: 'date' },
      { name: 'interval_days', label: 'Repeat every (days)', type: 'number', min: 1, section: 'Schedule', hint: 'e.g. 90 for aircon cleaning' },
      { name: 'last_done', label: 'Last done', type: 'date' },
      { name: 'next_due', label: 'Next due', type: 'date', hint: 'Calculated from last done + interval if left blank' },
      notes,
    ],
    transform: (r) => {
      if (!r.next_due && r.interval_days && r.last_done) r.next_due = addDaysISO(String(r.last_done), Number(r.interval_days));
      return r;
    },
  },

  household_log: {
    noun: 'Maintenance log', repo: db.householdLogs as unknown as AnyRepo, activityEntity: 'household', label: () => 'Maintenance logged',
    defaults: (p) => ({ item_id: p.item_id ?? null, date: todayISO() }),
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'cost', label: 'Cost', type: 'money' },
      { name: 'log_expense', label: 'Also record as an expense', type: 'switch' },
      { name: 'account_id', label: 'Paid from', type: 'select', options: accountOptions, showIf: (v) => !!v.log_expense },
      { name: 'notes', label: 'What was done', type: 'multiline' },
    ],
    extra: (p) => ({ item_id: p.item_id }),
    afterSave: async (id, r, isNew) => {
      const item = await db.household.get(String(r.item_id));
      if (!item) return;
      if (!item.last_done || String(r.date) >= item.last_done) {
        await db.household.update(item.id, { last_done: String(r.date), next_due: item.interval_days ? addDaysISO(String(r.date), item.interval_days) : item.next_due });
      }
      if (isNew && r.log_expense && r.cost) {
        const cat = (await db.categories.list({ where: "name = 'Household' AND kind = 'expense'", limit: 1 }))[0];
        await db.transactions.insert({ kind: 'expense', amount: Number(r.cost), account_id: (r.account_id as string) ?? null, category_id: cat?.id ?? null, date: String(r.date), payee: item.name, notes: (r.notes as string) ?? 'Household maintenance', source_type: 'household_log', source_id: id });
      }
    },
  },

  note: {
    noun: 'Note', repo: db.notes as unknown as AnyRepo, activityEntity: 'note', label: (r) => String(r.title),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'body', label: 'Note', type: 'multiline' },
      { name: 'pinned', label: 'Pin to top', type: 'switch' },
    ],
  },
};

/** Columns that hold attachment URIs — removed from disk when the record is deleted. */
export const ATTACHMENT_FIELDS = ['photo_uri', 'receipt_uri', 'attachment_uri'];
export function cleanupAttachments(row: Record<string, unknown>) {
  for (const f of ATTACHMENT_FIELDS) if (typeof row[f] === 'string') deleteLocalFile(row[f] as string);
}
