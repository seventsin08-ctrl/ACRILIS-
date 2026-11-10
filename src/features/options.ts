import type { Option } from '@/components/fields';
import { BILL_CATEGORIES } from '@/lib/bills';
import { RECURRENCE_OPTIONS } from '@/lib/dates';
import { GOAL_KINDS } from '@/lib/savings';
import { ACCOUNT_TYPES } from '@/services/finance';

export const SERVICE_TYPES: Option[] = [
  { value: 'Engine oil change', label: 'Engine oil change', icon: 'water-outline' },
  { value: 'Brake maintenance', label: 'Brake maintenance', icon: 'disc-outline' },
  { value: 'Tire replacement', label: 'Tire replacement', icon: 'ellipse-outline' },
  { value: 'Tire rotation', label: 'Tire rotation', icon: 'sync-outline' },
  { value: 'Battery replacement', label: 'Battery replacement', icon: 'battery-charging-outline' },
  { value: 'Coolant replacement', label: 'Coolant replacement', icon: 'thermometer-outline' },
  { value: 'Air filter replacement', label: 'Air filter replacement', icon: 'leaf-outline' },
  { value: 'Transmission service', label: 'Transmission service', icon: 'cog-outline' },
  { value: 'Inspection', label: 'Vehicle inspection', icon: 'search-outline' },
  { value: 'Car wash', label: 'Car wash', icon: 'sparkles-outline' },
  { value: 'Fuel', label: 'Fuel', icon: 'speedometer-outline' },
  { value: 'Other', label: 'Other / custom', icon: 'construct-outline' },
];

/** Typical intervals used to pre-fill "next service" (owner can change them). */
export const SERVICE_INTERVALS: Record<string, { months?: number; km?: number }> = {
  'Engine oil change': { months: 6, km: 5000 },
  'Brake maintenance': { months: 12, km: 20000 },
  'Tire replacement': { months: 48, km: 50000 },
  'Tire rotation': { months: 6, km: 10000 },
  'Battery replacement': { months: 30 },
  'Coolant replacement': { months: 24, km: 40000 },
  'Air filter replacement': { months: 12, km: 15000 },
  'Transmission service': { months: 24, km: 40000 },
  Inspection: { months: 12 },
};

export const FUEL_TYPES: Option[] = ['Gasoline', 'Diesel', 'Hybrid', 'Electric', 'LPG', 'Other'].map((v) => ({ value: v, label: v }));
export const PRIORITIES: Option[] = [
  { value: '0', label: 'None', icon: 'remove-outline' },
  { value: '1', label: 'Low', icon: 'arrow-down-outline', color: '#30B0C7' },
  { value: '2', label: 'Medium', icon: 'reorder-two-outline', color: '#FF9F0A' },
  { value: '3', label: 'High', icon: 'arrow-up-outline', color: '#FF375F' },
];
export const TASK_CATEGORIES: Option[] = ['Personal', 'Work', 'Home', 'Finance', 'Health', 'Errands', 'Vehicle', 'Family'].map((v) => ({ value: v, label: v }));
export const EVENT_KINDS: Option[] = [
  { value: 'appointment', label: 'Appointment', icon: 'medkit-outline' },
  { value: 'event', label: 'Event', icon: 'calendar-outline' },
  { value: 'birthday', label: 'Birthday', icon: 'gift-outline' },
  { value: 'anniversary', label: 'Anniversary', icon: 'heart-outline' },
  { value: 'reminder', label: 'Reminder', icon: 'alarm-outline' },
];
export const REMINDER_MINUTES: Option[] = [
  { value: '0', label: 'At time of event' }, { value: '5', label: '5 minutes before' }, { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' }, { value: '60', label: '1 hour before' }, { value: '120', label: '2 hours before' }, { value: '1440', label: '1 day before' },
];
export const HOUSEHOLD_KINDS: Option[] = [
  { value: 'appliance', label: 'Appliance', icon: 'tv-outline' },
  { value: 'repair', label: 'Home repair', icon: 'hammer-outline' },
  { value: 'cleaning', label: 'Cleaning schedule', icon: 'sparkles-outline' },
  { value: 'utility', label: 'Utility record', icon: 'flash-outline' },
  { value: 'inventory', label: 'Inventory item', icon: 'cube-outline' },
  { value: 'maintenance', label: 'Recurring maintenance', icon: 'construct-outline' },
  { value: 'property', label: 'Property expense', icon: 'home-outline' },
];
export const DOC_CATEGORIES: Option[] = [
  { value: 'vehicle', label: 'Vehicle', icon: 'car-outline' },
  { value: 'insurance', label: 'Insurance', icon: 'shield-checkmark-outline' },
  { value: 'receipt', label: 'Receipt', icon: 'receipt-outline' },
  { value: 'warranty', label: 'Warranty', icon: 'ribbon-outline' },
  { value: 'contract', label: 'Contract', icon: 'document-text-outline' },
  { value: 'invoice', label: 'Invoice', icon: 'cash-outline' },
  { value: 'property', label: 'Property', icon: 'home-outline' },
  { value: 'personal', label: 'Personal', icon: 'person-outline' },
  { value: 'other', label: 'Other', icon: 'folder-outline' },
];
export const GROCERY_CATEGORIES: Option[] = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Pantry', 'Frozen', 'Beverages', 'Snacks', 'Household', 'Personal care', 'Baby', 'Pets', 'Other'].map((v) => ({ value: v, label: v }));
export const UNITS: Option[] = ['pc', 'pack', 'kg', 'g', 'L', 'mL', 'dozen', 'box', 'bottle', 'can', 'bag'].map((v) => ({ value: v, label: v }));
export const DEBT_KINDS: Option[] = [
  { value: 'loan', label: 'Loan', icon: 'cash-outline' },
  { value: 'credit_card', label: 'Credit card', icon: 'card-outline' },
  { value: 'debt', label: 'Personal debt', icon: 'people-outline' },
];
export const TX_KINDS: Option[] = [
  { value: 'expense', label: 'Expense', icon: 'arrow-up-circle-outline', color: '#FF375F' },
  { value: 'income', label: 'Income', icon: 'arrow-down-circle-outline', color: '#34C759' },
  { value: 'transfer', label: 'Transfer', icon: 'swap-horizontal-outline', color: '#0A84FF' },
];
export const PAYMENT_METHODS: Option[] = ['Cash', 'Debit card', 'Credit card', 'Bank transfer', 'E-wallet', 'Auto-debit', 'Check', 'Other'].map((v) => ({ value: v, label: v }));

export const recurrenceOptions: Option[] = RECURRENCE_OPTIONS.map((r) => ({ value: r.value, label: r.label }));
export const billCategoryOptions: Option[] = BILL_CATEGORIES.map((c) => ({ value: c.value, label: c.label, icon: c.icon }));
export const goalKindOptions: Option[] = GOAL_KINDS.map((g) => ({ value: g.value, label: g.label, icon: g.icon }));
export const accountTypeOptions: Option[] = ACCOUNT_TYPES.map((a) => ({ value: a.value, label: a.label, icon: a.icon }));
export const COLOR_OPTIONS: Option[] = [
  ['#0A84FF', 'Blue'], ['#34C759', 'Green'], ['#FF9F0A', 'Orange'], ['#FF375F', 'Pink'], ['#AF52DE', 'Purple'], ['#5E5CE6', 'Indigo'], ['#30B0C7', 'Teal'], ['#8E8E93', 'Grey'],
].map(([v, l]) => ({ value: v, label: l, icon: 'ellipse' as const, color: v }));
export const ICON_OPTIONS: Option[] = [
  'star-outline', 'heart-outline', 'fitness-outline', 'water-outline', 'book-outline', 'leaf-outline', 'paw-outline', 'medkit-outline', 'barbell-outline',
  'bicycle-outline', 'cafe-outline', 'musical-notes-outline', 'flower-outline', 'moon-outline', 'happy-outline', 'trophy-outline', 'flask-outline', 'cube-outline',
].map((i) => ({ value: i, label: i.replace('-outline', '').replace(/-/g, ' '), icon: i as never }));
