import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AccentKey } from '@/theme/tokens';

export type ThemeMode = 'system' | 'light' | 'dark';
export type DateFormat = 'MMM d, yyyy' | 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd';
export type Language = 'en' | 'fil';
export type DashboardCard =
  | 'priorities'
  | 'appointments'
  | 'bills'
  | 'vehicles'
  | 'groceries'
  | 'spending'
  | 'savings'
  | 'transactions'
  | 'overdue'
  | 'household'
  | 'birthdays'
  | 'suggestions'
  | 'activity';

export const DEFAULT_DASHBOARD: { id: DashboardCard; visible: boolean }[] = [
  { id: 'suggestions', visible: true },
  { id: 'priorities', visible: true },
  { id: 'overdue', visible: true },
  { id: 'bills', visible: true },
  { id: 'spending', visible: true },
  { id: 'savings', visible: true },
  { id: 'appointments', visible: true },
  { id: 'vehicles', visible: true },
  { id: 'groceries', visible: true },
  { id: 'household', visible: true },
  { id: 'birthdays', visible: true },
  { id: 'transactions', visible: true },
  { id: 'activity', visible: true },
];

export interface SettingsState {
  themeMode: ThemeMode;
  accent: AccentKey;
  reduceMotion: 'system' | 'on' | 'off';
  animations: boolean;
  haptics: boolean;
  // notifications
  notificationsEnabled: boolean;
  sound: string;
  vibration: boolean;
  quietHoursEnabled: boolean;
  quietStart: string; // HH:mm
  quietEnd: string; // HH:mm
  defaultReminderTime: string; // HH:mm
  billReminderDays: number;
  categoryEnabled: Record<string, boolean>;
  // finance
  currency: string;
  financialMonthStartDay: number; // 1-28
  groceryBudgetMinor: number;
  monthlyBudgetMinor: number;
  // general
  language: Language;
  dateFormat: DateFormat;
  timeFormat: '12h' | '24h';
  // security
  biometricLock: boolean;
  lockAfterSeconds: number; // 0 = immediately
  // data
  syncEnabled: boolean;
  lastSyncAt: string | null;
  // privacy
  hideBalances: boolean;
  analyticsSharing: false;
  dashboard: { id: DashboardCard; visible: boolean }[];
  onboarded: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

export const NOTIFICATION_CATEGORIES = [
  { id: 'bills', label: 'Bills' },
  { id: 'vehicles', label: 'Vehicle maintenance' },
  { id: 'groceries', label: 'Groceries' },
  { id: 'savings', label: 'Savings' },
  { id: 'calendar', label: 'Calendar events' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'warranty', label: 'Warranties & documents' },
  { id: 'household', label: 'Household' },
  { id: 'custom', label: 'Custom trackers' },
] as const;

const defaults = {
  themeMode: 'system' as ThemeMode,
  accent: 'blue' as AccentKey,
  reduceMotion: 'system' as const,
  animations: true,
  haptics: true,
  notificationsEnabled: true,
  sound: 'soft_bell',
  vibration: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  defaultReminderTime: '09:00',
  billReminderDays: 3,
  categoryEnabled: Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c.id, true])),
  currency: 'PHP',
  financialMonthStartDay: 1,
  groceryBudgetMinor: 0,
  monthlyBudgetMinor: 0,
  language: 'en' as Language,
  dateFormat: 'MMM d, yyyy' as DateFormat,
  timeFormat: '12h' as const,
  biometricLock: false,
  lockAfterSeconds: 60,
  syncEnabled: true,
  lastSyncAt: null,
  hideBalances: false,
  analyticsSharing: false as const,
  dashboard: DEFAULT_DASHBOARD,
  onboarded: false,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      reset: () => set({ ...defaults }),
    }),
    {
      name: 'acrilis-settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SettingsState>;
        // keep new dashboard cards added in later versions
        const dash = p.dashboard ?? current.dashboard;
        const missing = DEFAULT_DASHBOARD.filter((d) => !dash.find((x) => x.id === d.id));
        return { ...current, ...p, dashboard: [...dash, ...missing] };
      },
    },
  ),
);

/** Non-hook accessor for services and formatters. */
export const getSettings = () => useSettings.getState();
