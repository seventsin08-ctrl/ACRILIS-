import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Appear, Card, IconButton, IconTile, ListRow, PressableScale, Section, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { queryFirst } from '@/db/repo';
import { useT } from '@/i18n';
import { todayISO } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

async function load() {
  const today = todayISO();
  const n = async (sql: string, p: (string | number)[] = []) => (await queryFirst<{ n: number }>(sql, p))?.n ?? 0;
  return {
    vehicles: await db.vehicles.count(),
    bills: await db.bills.count('active = 1'),
    billsOverdue: await n("SELECT COUNT(*) AS n FROM bills b WHERE b.user_id = ? AND b.deleted = 0 AND b.active = 1 AND b.due_date < ? AND COALESCE((SELECT SUM(amount) FROM bill_payments p WHERE p.bill_id = b.id AND p.deleted = 0 AND p.period_due_date = b.due_date),0) < b.amount", [today]),
    lists: await db.groceryLists.count('is_template = 0 AND completed_at IS NULL'),
    household: await db.household.count(),
    householdDue: await db.household.count('next_due <= ?', [today]),
    goals: await db.goals.count('completed_at IS NULL'),
    documents: await db.documents.count(),
    tasks: await db.tasks.count('completed_at IS NULL'),
    notes: await db.notes.count(),
    trackers: await db.trackers.list({ orderBy: 'name' }),
  };
}

export default function Trackers() {
  const t = useT();
  const { colors } = useTheme();
  const { data } = useLiveQuery(load, ['vehicles', 'bills', 'bill_payments', 'grocery_lists', 'household_items', 'goals', 'documents', 'tasks', 'notes', 'custom_trackers']);
  const tiles = [
    { key: 'vehicles', label: t('vehicles'), icon: 'car-sport-outline', color: '#5E5CE6', href: '/vehicles', meta: `${data?.vehicles ?? 0} vehicles` },
    { key: 'bills', label: t('bills'), icon: 'receipt-outline', color: '#FF9F0A', href: '/bills', meta: data?.billsOverdue ? `${data.billsOverdue} overdue` : `${data?.bills ?? 0} active`, alert: !!data?.billsOverdue },
    { key: 'groceries', label: t('groceries'), icon: 'cart-outline', color: '#34C759', href: '/groceries', meta: `${data?.lists ?? 0} open lists` },
    { key: 'household', label: t('household'), icon: 'home-outline', color: '#A2845E', href: '/household', meta: data?.householdDue ? `${data.householdDue} due` : `${data?.household ?? 0} items`, alert: !!data?.householdDue },
    { key: 'savings', label: t('savings'), icon: 'flag-outline', color: '#30B0C7', href: '/savings', meta: `${data?.goals ?? 0} goals` },
    { key: 'documents', label: t('documents'), icon: 'folder-open-outline', color: '#0A84FF', href: '/documents', meta: `${data?.documents ?? 0} files` },
    { key: 'tasks', label: t('tasks'), icon: 'checkbox-outline', color: '#AF52DE', href: '/tasks', meta: `${data?.tasks ?? 0} open` },
    { key: 'notes', label: 'Notes', icon: 'document-text-outline', color: '#8E8E93', href: '/notes', meta: `${data?.notes ?? 0} notes` },
  ];
  return (
    <Screen tabs title={t('trackers')} right={<IconButton icon="add" tone="accent" label="Quick add" onPress={() => router.push('/quick-add')} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginBottom: space.xxl }}>
        {tiles.map((x, i) => (
          <Appear key={x.key} index={i} style={{ width: '47.5%', flexGrow: 1 }}>
            <PressableScale onPress={() => router.push(x.href as never)} accessibilityRole="button" accessibilityLabel={`${x.label}, ${x.meta}`}
              style={{ backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.lg, gap: space.md, minHeight: 116 }}>
              <IconTile icon={x.icon as never} color={x.color} size={40} />
              <View>
                <Txt variant="headline">{x.label}</Txt>
                <Txt variant="footnote" tone={x.alert ? 'danger' : 'secondary'}>{x.meta}</Txt>
              </View>
            </PressableScale>
          </Appear>
        ))}
      </View>
      <Section title={t('customTrackers')} action="New" onAction={() => router.push('/custom/edit')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {(data?.trackers ?? []).map((tr) => (
            <ListRow key={tr.id} icon={(tr.icon ?? 'star-outline') as never} iconColor={tr.color ?? colors.accent} title={tr.name}
              subtitle={`${JSON.parse(tr.fields || '[]').length} fields${tr.reminder_rule && tr.reminder_rule !== 'none' ? ' · reminders on' : ''}`} onPress={() => router.push(`/custom/${tr.id}`)} />
          ))}
          <ListRow left={<Ionicons name="add-circle" size={30} color={colors.accent} />} title="Create a custom tracker" subtitle="Water intake, workouts, pets, medication…" onPress={() => router.push('/custom/edit')} last />
        </Card>
      </Section>
    </Screen>
  );
}
