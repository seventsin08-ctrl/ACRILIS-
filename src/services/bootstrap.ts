import { Platform } from 'react-native';
import { ensureDefaults, processRecurring } from './finance';
import { rescheduleAll, startNotificationListeners } from './notifications';
import { startAutoSync } from './sync';

let lastUser: string | null = null;

/** Runs once per signed-in user per app session. Failures are non-fatal (logged). */
export async function onUserReady(userId: string) {
  if (lastUser === userId) return;
  lastUser = userId;
  try { await ensureDefaults(); } catch (e) { console.warn('defaults', e); }
  try { await processRecurring(); } catch (e) { console.warn('recurring', e); }
  // Local notifications are native-only (the web build is a preview).
  if (Platform.OS !== 'web') {
    try { startNotificationListeners(); await rescheduleAll(); } catch (e) { console.warn('notifications', e); }
  }
  try { startAutoSync(); } catch (e) { console.warn('sync', e); }
}

export function resetBootstrap() {
  lastUser = null;
}
