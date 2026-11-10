import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, IconButton, ListRow, Pill, Section, Segmented, SkeletonList, Txt } from '@/components/ui';
import { getDriver } from '@/db/driver';
import { useLiveQuery } from '@/db/hooks';
import { emitChange, getRepoUser } from '@/db/repo';
import { dateTime, useFormatDeps } from '@/lib/format';
import { nowISO } from '@/lib/dates';
import { permissionStatus, requestPermission, rescheduleAll, routeFor } from '@/services/notifications';
import { space } from '@/theme/tokens';

type Row = { id: string; title: string; body: string; category: string; scheduled_for: string; status: string; source_type: string | null; source_id: string | null };
const ICON: Record<string, string> = { bills: 'receipt-outline', vehicles: 'car-outline', groceries: 'cart-outline', savings: 'flag-outline', calendar: 'calendar-outline', tasks: 'checkbox-outline', warranty: 'ribbon-outline', household: 'construct-outline', custom: 'grid-outline' };

export default function NotificationCenter() {
  useFormatDeps();
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const [perm, setPerm] = useState<{ granted: boolean; canAskAgain: boolean } | null>(null);
  useEffect(() => { permissionStatus().then(setPerm).catch(() => setPerm({ granted: false, canAskAgain: false })); }, []);
  const { data, loading } = useLiveQuery(async () => {
    const d = await getDriver();
    const now = nowISO();
    const uid = getRepoUser()!;
    // past scheduled reminders have fired → history
    await d.run("UPDATE notification_log SET status = 'delivered' WHERE user_id = ? AND status IN ('scheduled','snoozed-pending') AND scheduled_for <= ?", [uid, now]);
    return {
      upcoming: await d.all<Row>("SELECT * FROM notification_log WHERE user_id = ? AND status IN ('scheduled','snoozed-pending') ORDER BY scheduled_for LIMIT 100", [uid]),
      history: await d.all<Row>("SELECT * FROM notification_log WHERE user_id = ? AND status NOT IN ('scheduled','snoozed-pending') ORDER BY scheduled_for DESC LIMIT 200", [uid]),
    };
  }, ['notification_log']);

  const markRead = async () => {
    const d = await getDriver();
    await d.run("UPDATE notification_log SET status = 'read' WHERE user_id = ? AND status = 'delivered'", [getRepoUser()!]);
    emitChange(['notification_log']);
  };
  useEffect(() => { if (tab === 'history') markRead(); }, [tab]);

  const list = tab === 'upcoming' ? data?.upcoming ?? [] : data?.history ?? [];
  return (
    <Screen back title="Notifications" right={<IconButton icon="settings-outline" label="Notification settings" onPress={() => router.push('/settings/notifications')} />}>
      {perm && !perm.granted && (
        <Card style={{ gap: space.sm, marginBottom: space.lg }}>
          <Txt variant="headline">Notifications are off</Txt>
          <Txt tone="secondary">Allow notifications so ACRILIS can remind you about bills, maintenance and events.</Txt>
          <Button title={perm.canAskAgain ? 'Allow notifications' : 'Open system settings'} onPress={async () => {
            if (perm.canAskAgain) { const ok = await requestPermission(); setPerm({ granted: ok, canAskAgain: !ok && perm.canAskAgain }); if (ok) rescheduleAll(); }
            else Linking.openSettings();
          }} />
        </Card>
      )}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'upcoming', label: `Upcoming${data ? ` (${data.upcoming.length})` : ''}` }, { value: 'history', label: 'History' }]} />
      <Section style={{ marginTop: space.lg }}>
        {loading && !data ? <SkeletonList /> : list.length === 0 ? <EmptyState icon="notifications-outline" title={tab === 'upcoming' ? 'No reminders scheduled' : 'No notifications yet'} message={tab === 'upcoming' ? 'Add bills, tasks with dates, events or service records to get reminders.' : undefined} /> : (
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {list.map((n, i) => (
              <ListRow key={n.id} icon={(ICON[n.category] ?? 'notifications-outline') as never} title={n.title} subtitle={`${n.body} · ${dateTime(n.scheduled_for)}`}
                right={n.status === 'snoozed' || n.status === 'snoozed-pending' ? <Pill label="Snoozed" tone="info" /> : n.status === 'completed' ? <Pill label="Done" tone="success" /> : n.status === 'delivered' ? <Pill label="New" tone="accent" /> : null}
                chevron={false} onPress={() => { const r = n.source_type && n.source_id ? routeFor(n.source_type, n.source_id) : null; if (r) router.push(r as never); }} last={i === list.length - 1} />
            ))}
          </Card>
        )}
      </Section>
      {tab === 'history' && (data?.history.length ?? 0) > 0 && <Button title="Clear history" variant="plain" onPress={() => Alert.alert('Clear notification history?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: async () => {
        const d = await getDriver();
        await d.run("DELETE FROM notification_log WHERE user_id = ? AND status NOT IN ('scheduled','snoozed-pending')", [getRepoUser()!]);
        emitChange(['notification_log']);
      } }])} />}
    </Screen>
  );
}
