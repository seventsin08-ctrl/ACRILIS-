/**
 * Local notification scheduling.
 * Strategy: after data changes, cancel ACRILIS's scheduled notifications and re-plan the
 * next reminders from the database (lib/reminders.ts). iOS allows 64 pending local
 * notifications, so we schedule the earliest 60.
 */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { db } from '@/db/models';
import { getDriver } from '@/db/driver';
import { emitChange, getRepoUser, onDataChange, query } from '@/db/repo';
import { advance, nowISO, todayISO, type Recurrence } from '@/lib/dates';
import { money } from '@/lib/format';
import { uuid } from '@/lib/id';
import { planReminders, type PlannedReminder } from '@/lib/reminders';
import { getSettings, useSettings } from '@/stores/settings';
import { isCustomSound, soundFile } from './sounds';
import { logActivity } from '@/db/activity';

const MAX_SCHEDULED = 60;
const SNOOZE_MIN = 10;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export function channelId() {
  const { sound, vibration } = getSettings();
  return `acrilis-${sound}-${vibration ? 'v' : 'n'}`;
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  const { sound, vibration } = getSettings();
  const id = channelId();
  const existing = await Notifications.getNotificationChannelAsync(id);
  if (existing) return;
  await Notifications.setNotificationChannelAsync(id, {
    name: `Reminders (${sound.replace(/_/g, ' ')}${vibration ? '' : ', no vibration'})`,
    importance: Notifications.AndroidImportance.HIGH,
    sound: sound === 'silent' ? null : isCustomSound(sound) ? soundFile(sound) : 'default',
    vibrationPattern: vibration ? [0, 220, 120, 220] : null,
    enableVibrate: vibration,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
}

export async function setupNotificationCategories() {
  await Notifications.setNotificationCategoryAsync('completable', [
    { identifier: 'COMPLETE', buttonTitle: 'Mark done', options: { opensAppToForeground: false } },
    { identifier: 'SNOOZE', buttonTitle: `Snooze ${SNOOZE_MIN} min`, options: { opensAppToForeground: false } },
  ]);
  await Notifications.setNotificationCategoryAsync('reminder', [
    { identifier: 'SNOOZE', buttonTitle: `Snooze ${SNOOZE_MIN} min`, options: { opensAppToForeground: false } },
    { identifier: 'OPEN', buttonTitle: 'Open', options: { opensAppToForeground: true } },
  ]);
}

export async function permissionStatus() {
  if (Platform.OS === 'web') return { granted: false, canAskAgain: false };
  const s = await Notifications.getPermissionsAsync();
  return { granted: s.granted || s.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL, canAskAgain: s.canAskAgain };
}

export async function requestPermission(): Promise<boolean> {
  await ensureChannel();
  const r = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return r.granted;
}

function contentFor(r: Pick<PlannedReminder, 'title' | 'body' | 'category' | 'sourceType' | 'sourceId' | 'completable' | 'key'>): Notifications.NotificationContentInput {
  const { sound } = getSettings();
  return {
    title: r.title,
    body: r.body,
    data: { key: r.key, sourceType: r.sourceType, sourceId: r.sourceId, category: r.category },
    categoryIdentifier: r.completable ? 'completable' : 'reminder',
    sound: sound === 'silent' ? false : isCustomSound(sound) ? soundFile(sound) : 'default',
  };
}

async function snapshot() {
  const today = todayISO();
  const bills = await db.bills.list({ where: 'active = 1' });
  const paidRows = await query<{ bill_id: string; s: number; period: string }>(
    `SELECT bill_id, period_due_date AS period, SUM(amount) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 GROUP BY bill_id, period_due_date`);
  const billPaid: Record<string, number> = {};
  for (const b of bills) billPaid[b.id] = paidRows.find((p) => p.bill_id === b.id && p.period === b.due_date)?.s ?? 0;
  const services = await query<{ id: string; vehicle_name: string; service_type: string; next_date: string | null }>(
    `SELECT s.id, v.name AS vehicle_name, s.service_type, s.next_date FROM vehicle_services s JOIN vehicles v ON v.id = s.vehicle_id AND v.deleted = 0
     WHERE s.user_id = ? AND s.deleted = 0 AND s.next_date >= ? AND s.id IN (
       SELECT id FROM vehicle_services s2 WHERE s2.vehicle_id = s.vehicle_id AND s2.service_type = s.service_type AND s2.deleted = 0 ORDER BY s2.date DESC LIMIT 1)`, [today]);
  return {
    bills, billPaid, services,
    tasks: await db.tasks.list({ where: 'due_date IS NOT NULL' }),
    events: await db.events.list(),
    vehicles: await db.vehicles.list(),
    documents: await db.documents.list({ where: 'expiry_date IS NOT NULL' }),
    household: await db.household.list(),
    goals: await db.goals.list(),
    groceryLists: await db.groceryLists.list(),
    trackers: await db.trackers.list(),
  };
}

let running: Promise<void> | null = null;
let again = false;

/** Re-plans and schedules all reminders. Coalesces concurrent calls. */
export async function rescheduleAll(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        await doReschedule();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function doReschedule() {
  const uid = getRepoUser();
  const s = getSettings();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!uid || !s.notificationsEnabled) return;
  const perm = await permissionStatus();
  if (!perm.granted) return;
  await ensureChannel();
  const plan = planReminders(await snapshot(), {
    defaultTime: s.defaultReminderTime, billReminderDays: s.billReminderDays, quietEnabled: s.quietHoursEnabled,
    quietStart: s.quietStart, quietEnd: s.quietEnd, categoryEnabled: s.categoryEnabled, formatMoney: (m) => money(m, { ignorePrivacy: true }),
  }).slice(0, MAX_SCHEDULED);

  const d = await getDriver();
  await d.run(`DELETE FROM notification_log WHERE user_id = ? AND status = 'scheduled'`, [uid]);
  for (const r of plan) {
    const nid = await Notifications.scheduleNotificationAsync({
      content: contentFor(r),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: channelId() },
    });
    await d.run(`INSERT INTO notification_log (id,user_id,title,body,category,scheduled_for,status,source_type,source_id,notif_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [uuid(), uid, r.title, r.body, r.category, r.at.toISOString(), 'scheduled', r.sourceType, r.sourceId, nid, nowISO(), nowISO()]);
  }
  emitChange(['notification_log']);
}

/** Sends a test notification a few seconds from now using the current sound. */
export async function sendTest() {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: { ...contentFor({ title: 'ACRILIS test', body: 'Notifications are working.', category: 'tasks', sourceType: 'test', sourceId: 'test', completable: false, key: 'test' }) },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: channelId() },
  });
}

async function markLog(notifId: string, status: string) {
  const uid = getRepoUser();
  if (!uid) return;
  const d = await getDriver();
  await d.run('UPDATE notification_log SET status = ?, updated_at = ? WHERE user_id = ? AND notif_id = ?', [status, nowISO(), uid, notifId]);
  emitChange(['notification_log']);
}

export async function completeTaskFromNotification(taskId: string) {
  const t = await db.tasks.get(taskId);
  if (!t) return;
  if (t.recurrence !== 'none' && t.due_date) {
    const occ = t.due_date;
    await db.taskCompletions.insert({ task_id: t.id, occurrence_date: occ, completed_at: nowISO() });
    await db.tasks.update(t.id, { due_date: advance(occ, t.recurrence as Recurrence) });
  } else {
    await db.tasks.update(t.id, { completed_at: nowISO() });
    await db.taskCompletions.insert({ task_id: t.id, occurrence_date: t.due_date ?? todayISO(), completed_at: nowISO() });
  }
  logActivity('completed', 'task', t.id, `Completed “${t.title}”`);
}

export function routeFor(sourceType: string, sourceId: string): string | null {
  switch (sourceType) {
    case 'bill': return `/bills/${sourceId}`;
    case 'task': return `/edit/task?id=${sourceId}`;
    case 'event': return `/edit/event?id=${sourceId}`;
    case 'vehicle': return `/vehicles/${sourceId}`;
    case 'vehicle_service': return `/vehicles`;
    case 'document': return `/documents/${sourceId}`;
    case 'household': return `/household/${sourceId}`;
    case 'goal': return `/savings/${sourceId}`;
    case 'grocery_list': return `/groceries/${sourceId}`;
    case 'tracker': return `/custom/${sourceId}`;
    default: return null;
  }
}

let listenersStarted = false;
export function startNotificationListeners() {
  if (listenersStarted) return;
  listenersStarted = true;
  setupNotificationCategories().catch(() => {});

  Notifications.addNotificationReceivedListener((n) => { markLog(n.request.identifier, 'delivered').catch(() => {}); });

  Notifications.addNotificationResponseReceivedListener(async (resp) => {
    const req = resp.notification.request;
    const data = (req.content.data ?? {}) as { sourceType?: string; sourceId?: string };
    const action = resp.actionIdentifier;
    try {
      if (action === 'SNOOZE') {
        const id = await Notifications.scheduleNotificationAsync({
          content: { title: req.content.title ?? 'Reminder', body: req.content.body ?? '', data: req.content.data ?? undefined, categoryIdentifier: req.content.categoryIdentifier ?? undefined, sound: typeof req.content.sound === 'string' ? req.content.sound : 'default' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: SNOOZE_MIN * 60, channelId: channelId() },
        });
        await markLog(req.identifier, 'snoozed');
        const uid = getRepoUser();
        if (uid) {
          const d = await getDriver();
          await d.run(`INSERT INTO notification_log (id,user_id,title,body,category,scheduled_for,status,source_type,source_id,notif_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            [uuid(), uid, req.content.title ?? '', req.content.body ?? '', String((data as { category?: string }).category ?? ''), new Date(Date.now() + SNOOZE_MIN * 60000).toISOString(), 'snoozed-pending', data.sourceType ?? null, data.sourceId ?? null, id, nowISO(), nowISO()]);
        }
      } else if (action === 'COMPLETE') {
        if (data.sourceType === 'task' && data.sourceId) await completeTaskFromNotification(data.sourceId);
        await markLog(req.identifier, 'completed');
      } else {
        await markLog(req.identifier, 'opened');
        const route = data.sourceType && data.sourceId ? routeFor(data.sourceType, data.sourceId) : null;
        if (route) router.push(route as never);
      }
    } catch {}
    Notifications.dismissNotificationAsync(req.identifier).catch(() => {});
  });

  // Re-plan reminders (debounced) whenever relevant data or notification settings change.
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => rescheduleAll().catch(() => {}), 1200);
  };
  const relevant = new Set(['bills', 'bill_payments', 'tasks', 'events', 'vehicle_services', 'vehicles', 'documents', 'household_items', 'goals', 'grocery_lists', 'custom_trackers']);
  onDataChange((t) => { if (t.some((x) => relevant.has(x))) schedule(); });
  useSettings.subscribe((s, prev) => {
    if (s.sound !== prev.sound || s.vibration !== prev.vibration || s.quietHoursEnabled !== prev.quietHoursEnabled || s.quietStart !== prev.quietStart ||
      s.quietEnd !== prev.quietEnd || s.notificationsEnabled !== prev.notificationsEnabled || s.defaultReminderTime !== prev.defaultReminderTime ||
      s.billReminderDays !== prev.billReminderDays || s.categoryEnabled !== prev.categoryEnabled) schedule();
  });
}
