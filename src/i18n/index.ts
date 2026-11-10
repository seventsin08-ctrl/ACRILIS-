/**
 * Lightweight i18n. English is complete; Filipino covers navigation, common actions and
 * section headers. Missing keys fall back to English.
 */
import { getSettings, useSettings } from '@/stores/settings';

const en = {
  home: 'Home', finances: 'Finances', calendar: 'Calendar', trackers: 'Trackers', settings: 'Settings',
  save: 'Save', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', add: 'Add', done: 'Done', search: 'Search',
  seeAll: 'See all', goodMorning: 'Good morning', goodAfternoon: 'Good afternoon', goodEvening: 'Good evening',
  todaysPriorities: "Today's priorities", upcomingAppointments: 'Upcoming appointments', billsDueSoon: 'Bills due soon',
  vehicleReminders: 'Vehicle reminders', groceryShopping: 'Grocery shopping', monthlySpending: 'Monthly spending',
  savingsProgress: 'Savings progress', recentTransactions: 'Recent transactions', overdueTasks: 'Overdue tasks',
  household: 'Household', birthdaysEvents: 'Birthdays & events', recommendations: 'For you', recentActivity: 'Recent activity',
  vehicles: 'Vehicles', bills: 'Bills', groceries: 'Groceries', savings: 'Savings', documents: 'Documents', customTrackers: 'Custom trackers',
  account: 'Account', appearance: 'Appearance', notifications: 'Notifications', finance: 'Finance', dataPrivacy: 'Data & Privacy', general: 'General',
  signIn: 'Sign in', signUp: 'Create account', signOut: 'Sign out', quickAdd: 'Quick add', income: 'Income', expenses: 'Expenses',
  tasks: 'Tasks', events: 'Events', nothingHere: 'Nothing here yet',
};
type Key = keyof typeof en;

const fil: Partial<Record<Key, string>> = {
  home: 'Home', finances: 'Pananalapi', calendar: 'Kalendaryo', trackers: 'Trackers', settings: 'Settings',
  save: 'I-save', cancel: 'Kanselahin', delete: 'Burahin', edit: 'I-edit', add: 'Magdagdag', done: 'Tapos', search: 'Maghanap',
  seeAll: 'Tingnan lahat', goodMorning: 'Magandang umaga', goodAfternoon: 'Magandang hapon', goodEvening: 'Magandang gabi',
  todaysPriorities: 'Mga prayoridad ngayon', upcomingAppointments: 'Mga paparating na appointment', billsDueSoon: 'Mga bayarin na malapit nang due',
  vehicleReminders: 'Paalala sa sasakyan', groceryShopping: 'Pamimili', monthlySpending: 'Gastos ngayong buwan',
  savingsProgress: 'Ipon', recentTransactions: 'Mga huling transaksyon', overdueTasks: 'Mga lampas na gawain',
  household: 'Bahay', birthdaysEvents: 'Kaarawan at okasyon', recommendations: 'Para sa iyo', recentActivity: 'Mga huling aktibidad',
  vehicles: 'Mga sasakyan', bills: 'Mga bayarin', groceries: 'Grocery', savings: 'Ipon', documents: 'Mga dokumento', customTrackers: 'Sariling trackers',
  account: 'Account', appearance: 'Itsura', notifications: 'Mga abiso', finance: 'Pananalapi', dataPrivacy: 'Data at Privacy', general: 'Pangkalahatan',
  signIn: 'Mag-sign in', signUp: 'Gumawa ng account', signOut: 'Mag-sign out', quickAdd: 'Mabilis na dagdag', income: 'Kita', expenses: 'Gastos',
  tasks: 'Mga gawain', events: 'Mga kaganapan', nothingHere: 'Wala pang laman',
};

const dict = { en, fil };

export function t(key: Key): string {
  const lang = getSettings().language;
  return (dict[lang] as Partial<Record<Key, string>>)[key] ?? en[key];
}

/** Hook version: re-renders when language changes. */
export function useT() {
  useSettings((s) => s.language);
  return t;
}
export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'fil', label: 'Filipino' },
] as const;
