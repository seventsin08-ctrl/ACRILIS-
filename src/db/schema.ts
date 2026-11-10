/**
 * Single source of truth for user-data tables. Used by migrations, the generic
 * repository (column whitelist), backup/restore, CSV export and cloud sync.
 *
 * Every user table also has the system columns below. Money columns are INTEGER minor units.
 */
export const SYSTEM_COLUMNS = ['id', 'user_id', 'created_at', 'updated_at', 'deleted', 'sync_status', 'remote_updated_at'] as const;

type ColType = 'TEXT' | 'INTEGER' | 'REAL';
export type TableSpec = { columns: Record<string, ColType>; label: string; indexes?: string[] };

export const TABLES = {
  vehicles: {
    label: 'Vehicles',
    columns: {
      name: 'TEXT', brand: 'TEXT', model: 'TEXT', year: 'INTEGER', plate: 'TEXT', vin: 'TEXT', photo_uri: 'TEXT',
      mileage: 'INTEGER', fuel_type: 'TEXT', purchase_date: 'TEXT', insurance_provider: 'TEXT', insurance_policy: 'TEXT',
      insurance_expiry: 'TEXT', registration_expiry: 'TEXT', notes: 'TEXT',
    },
  },
  vehicle_services: {
    label: 'Vehicle services',
    columns: {
      vehicle_id: 'TEXT', service_type: 'TEXT', date: 'TEXT', mileage: 'INTEGER', cost: 'INTEGER', provider: 'TEXT',
      notes: 'TEXT', receipt_uri: 'TEXT', next_date: 'TEXT', next_mileage: 'INTEGER',
    },
    indexes: ['vehicle_id', 'date'],
  },
  bills: {
    label: 'Bills',
    columns: {
      name: 'TEXT', amount: 'INTEGER', category: 'TEXT', due_date: 'TEXT', recurrence: 'TEXT', payment_method: 'TEXT',
      notes: 'TEXT', receipt_uri: 'TEXT', reminder_days: 'INTEGER', active: 'INTEGER',
    },
    indexes: ['due_date'],
  },
  bill_payments: {
    label: 'Bill payments',
    columns: { bill_id: 'TEXT', amount: 'INTEGER', paid_on: 'TEXT', period_due_date: 'TEXT', method: 'TEXT', notes: 'TEXT', receipt_uri: 'TEXT', transaction_id: 'TEXT' },
    indexes: ['bill_id'],
  },
  grocery_lists: {
    label: 'Grocery lists',
    columns: { name: 'TEXT', store: 'TEXT', is_template: 'INTEGER', shop_date: 'TEXT', notes: 'TEXT', completed_at: 'TEXT' },
  },
  grocery_items: {
    label: 'Grocery items',
    columns: {
      list_id: 'TEXT', name: 'TEXT', quantity: 'REAL', unit: 'TEXT', est_price: 'INTEGER', actual_price: 'INTEGER', store: 'TEXT',
      category: 'TEXT', priority: 'INTEGER', purchased: 'INTEGER', purchased_at: 'TEXT', recurring: 'INTEGER', favorite: 'INTEGER',
    },
    indexes: ['list_id', 'name'],
  },
  accounts: {
    label: 'Accounts',
    columns: { name: 'TEXT', type: 'TEXT', institution: 'TEXT', currency: 'TEXT', opening_balance: 'INTEGER', archived: 'INTEGER', is_emergency: 'INTEGER', notes: 'TEXT' },
  },
  categories: {
    label: 'Categories',
    columns: { name: 'TEXT', kind: 'TEXT', icon: 'TEXT', color: 'TEXT', budget: 'INTEGER' },
  },
  transactions: {
    label: 'Transactions',
    columns: {
      kind: 'TEXT', amount: 'INTEGER', account_id: 'TEXT', to_account_id: 'TEXT', category_id: 'TEXT', date: 'TEXT', payee: 'TEXT',
      notes: 'TEXT', receipt_uri: 'TEXT', recurring_id: 'TEXT', source_type: 'TEXT', source_id: 'TEXT',
    },
    indexes: ['date', 'account_id', 'category_id'],
  },
  recurring_transactions: {
    label: 'Recurring transactions',
    columns: {
      kind: 'TEXT', amount: 'INTEGER', account_id: 'TEXT', to_account_id: 'TEXT', category_id: 'TEXT', payee: 'TEXT', notes: 'TEXT',
      recurrence: 'TEXT', next_date: 'TEXT', end_date: 'TEXT', active: 'INTEGER',
    },
  },
  goals: {
    label: 'Savings goals',
    columns: {
      name: 'TEXT', kind: 'TEXT', target: 'INTEGER', target_date: 'TEXT', color: 'TEXT', recurring_amount: 'INTEGER',
      recurring_rule: 'TEXT', account_id: 'TEXT', notes: 'TEXT', completed_at: 'TEXT',
    },
  },
  goal_contributions: {
    label: 'Goal contributions',
    columns: { goal_id: 'TEXT', amount: 'INTEGER', date: 'TEXT', note: 'TEXT' },
    indexes: ['goal_id'],
  },
  debts: {
    label: 'Debts & loans',
    columns: {
      name: 'TEXT', kind: 'TEXT', lender: 'TEXT', principal: 'INTEGER', balance: 'INTEGER', interest_rate: 'REAL',
      min_payment: 'INTEGER', due_day: 'INTEGER', start_date: 'TEXT', notes: 'TEXT',
    },
  },
  debt_payments: {
    label: 'Debt payments',
    columns: { debt_id: 'TEXT', amount: 'INTEGER', date: 'TEXT', note: 'TEXT' },
    indexes: ['debt_id'],
  },
  tasks: {
    label: 'Tasks',
    columns: {
      title: 'TEXT', notes: 'TEXT', due_date: 'TEXT', due_time: 'TEXT', priority: 'INTEGER', category: 'TEXT', recurrence: 'TEXT',
      completed_at: 'TEXT', checklist: 'TEXT', attachment_uri: 'TEXT', source_type: 'TEXT', source_id: 'TEXT',
    },
    indexes: ['due_date'],
  },
  task_completions: {
    label: 'Task completions',
    columns: { task_id: 'TEXT', occurrence_date: 'TEXT', completed_at: 'TEXT' },
    indexes: ['task_id'],
  },
  events: {
    label: 'Calendar events',
    columns: {
      title: 'TEXT', kind: 'TEXT', date: 'TEXT', start_time: 'TEXT', end_time: 'TEXT', all_day: 'INTEGER', location: 'TEXT',
      notes: 'TEXT', recurrence: 'TEXT', reminder_minutes: 'INTEGER',
    },
    indexes: ['date'],
  },
  household_items: {
    label: 'Household',
    columns: {
      name: 'TEXT', kind: 'TEXT', category: 'TEXT', location: 'TEXT', brand: 'TEXT', model: 'TEXT', serial: 'TEXT',
      purchase_date: 'TEXT', purchase_price: 'INTEGER', warranty_expiry: 'TEXT', interval_days: 'INTEGER', last_done: 'TEXT',
      next_due: 'TEXT', quantity: 'REAL', notes: 'TEXT', photo_uri: 'TEXT',
    },
  },
  household_logs: {
    label: 'Household logs',
    columns: { item_id: 'TEXT', date: 'TEXT', cost: 'INTEGER', notes: 'TEXT' },
    indexes: ['item_id'],
  },
  documents: {
    label: 'Documents',
    columns: {
      title: 'TEXT', category: 'TEXT', file_name: 'TEXT', mime: 'TEXT', size: 'INTEGER', file_path: 'TEXT', encrypted: 'INTEGER',
      expiry_date: 'TEXT', notes: 'TEXT', linked_type: 'TEXT', linked_id: 'TEXT',
    },
  },
  custom_trackers: {
    label: 'Custom trackers',
    columns: { name: 'TEXT', icon: 'TEXT', color: 'TEXT', fields: 'TEXT', reminder_rule: 'TEXT', reminder_time: 'TEXT', reminder_anchor: 'TEXT' },
  },
  custom_entries: {
    label: 'Custom tracker entries',
    columns: { tracker_id: 'TEXT', date: 'TEXT', data: 'TEXT', notes: 'TEXT' },
    indexes: ['tracker_id'],
  },
  notes: {
    label: 'Notes',
    columns: { title: 'TEXT', body: 'TEXT', pinned: 'INTEGER' },
  },
} satisfies Record<string, TableSpec>;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Local-only tables (not synced, not user content). */
export const LOCAL_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS notification_log (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT, body TEXT, category TEXT, scheduled_for TEXT,
  status TEXT, source_type TEXT, source_id TEXT, notif_id TEXT, created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notification_log_user ON notification_log(user_id, scheduled_for);
CREATE TABLE IF NOT EXISTS suggestion_state (
  user_id TEXT NOT NULL, key TEXT NOT NULL, status TEXT, until TEXT, PRIMARY KEY (user_id, key)
);
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, action TEXT, entity TEXT, entity_id TEXT, label TEXT, at TEXT
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity(user_id, at);
CREATE TABLE IF NOT EXISTS sync_conflicts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, table_name TEXT, record_id TEXT, local_data TEXT, remote_data TEXT,
  remote_updated_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS kv (
  user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT, PRIMARY KEY (user_id, key)
);
`;

export function createTableSQL(name: TableName): string {
  const spec: TableSpec = TABLES[name];
  const cols = Object.entries(spec.columns).map(([c, t]) => `  ${c} ${t}`).join(',\n');
  const idx = [
    `CREATE INDEX IF NOT EXISTS idx_${name}_user ON ${name}(user_id, deleted);`,
    ...(spec.indexes ?? []).map((c) => `CREATE INDEX IF NOT EXISTS idx_${name}_${c} ON ${name}(${c});`),
  ].join('\n');
  return `CREATE TABLE IF NOT EXISTS ${name} (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  remote_updated_at TEXT,
${cols}
);
${idx}`;
}
