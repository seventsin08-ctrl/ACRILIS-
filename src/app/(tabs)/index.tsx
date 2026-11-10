import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { SuggestionCard } from '@/components/SuggestionCard';
import { Appear, Card, EmptyState, ErrorState, IconButton, IconTile, ListRow, Pill, ProgressBar, Section, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import type { db } from '@/db/models';
import { useT } from '@/i18n';
import { STATUS_META } from '@/lib/bills';
import { date, money, shortDate, time, useFormatDeps } from '@/lib/format';
import { daysUntil, nowISO, relativeDay, todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { percent } from '@/lib/money';
import { loadSuggestions } from '@/services/assistant';
import { loadDashboard, type Dashboard } from '@/services/dashboard';
import { completeTaskFromNotification } from '@/services/notifications';
import { useAuth } from '@/stores/auth';
import { type DashboardCard, useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const ALL: ('bills' | 'tasks' | 'events' | 'transactions' | 'vehicle_services' | 'grocery_items' | 'grocery_lists' | 'goals' | 'goal_contributions' | 'household_items' | 'activity' | 'bill_payments' | 'notification_log' | 'suggestion_state' | 'categories' | 'documents' | 'vehicles')[] =
  ['bills', 'tasks', 'events', 'transactions', 'vehicle_services', 'grocery_items', 'grocery_lists', 'goals', 'goal_contributions', 'household_items', 'activity', 'bill_payments', 'notification_log', 'suggestion_state', 'categories', 'documents', 'vehicles'];

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  return now;
}

export default function Home() {
  const t = useT();
  useFormatDeps();
  const { colors } = useTheme();
  const user = useAuth((s) => s.user);
  const layout = useSettings((s) => s.dashboard);
  const now = useClock();
  const { data, error, loading, refresh } = useLiveQuery(loadDashboard, ALL);
  const sugg = useLiveQuery(() => loadSuggestions(), ALL);
  const [refreshing, setRefreshing] = useState(false);

  const hour = now.getHours();
  const greet = hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening');
  const hh = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const header = (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.lg, gap: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Pressable onPress={() => router.push('/settings/profile')} accessibilityLabel="Profile" accessibilityRole="button">
          {user?.avatarUri ? <Image source={{ uri: user.avatarUri }} style={{ width: 44, height: 44, borderRadius: 22 }} /> : (
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.inverse, alignItems: 'center', justifyContent: 'center' }}>
              <Txt variant="headline" tone="inverse">{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</Txt>
            </View>
          )}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt variant="footnote" tone="secondary">{greet},</Txt>
          <Txt variant="headline" numberOfLines={1}>{user?.name ?? 'Owner'}</Txt>
        </View>
        <IconButton icon="search" label="Search" onPress={() => router.push('/search')} />
        <IconButton icon="notifications-outline" label="Notifications" badge={data?.unread} onPress={() => router.push('/notifications')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Txt variant="largeTitle">{time(hh)}</Txt>
          <Txt variant="callout" tone="secondary">{now.toLocaleDateString(undefined, { weekday: 'long' })} · {date(todayISO())}</Txt>
        </View>
        <Pressable onPress={() => { haptic('medium'); router.push('/quick-add'); }} accessibilityRole="button" accessibilityLabel={t('quickAdd')}
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={28} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );

  const onRefresh = async () => { setRefreshing(true); await Promise.all([refresh(), sugg.refresh()]); setRefreshing(false); };

  return (
    <Screen tabs header={header} onRefresh={onRefresh} refreshing={refreshing}>
      {error ? <ErrorState error={error} onRetry={refresh} /> : loading || !data ? <View style={{ gap: space.lg }}><SkeletonList rows={3} /><SkeletonList rows={3} /></View> : (
        layout.filter((c) => c.visible).map((c, i) => (
          <Appear key={c.id} index={i}><DashCard id={c.id} d={data} suggestions={sugg.data ?? []} /></Appear>
        ))
      )}
      {data && <Pressable onPress={() => router.push('/settings/dashboard')} style={{ alignSelf: 'center', padding: space.md }} accessibilityRole="button">
        <Txt variant="footnote" tone="secondary">Customize dashboard</Txt>
      </Pressable>}
    </Screen>
  );
}

function DashCard({ id, d, suggestions }: { id: DashboardCard; d: Dashboard; suggestions: Awaited<ReturnType<typeof loadSuggestions>> }) {
  const t = useT();
  const { colors } = useTheme();
  switch (id) {
    case 'suggestions':
      if (!suggestions.length) return null;
      return (
        <Section title={t('recommendations')} action={suggestions.length > 2 ? `${t('seeAll')} (${suggestions.length})` : undefined} onAction={() => router.push('/assistant')}>
          <View style={{ gap: space.md }}>{suggestions.slice(0, 2).map((s) => <SuggestionCard key={s.key} s={s} />)}</View>
        </Section>
      );
    case 'priorities':
      return (
        <Section title={t('todaysPriorities')} action={t('add')} onAction={() => router.push('/edit/task')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.priorities.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>Nothing due today. Enjoy the calm.</Txt> :
              d.priorities.slice(0, 5).map((x, i) => <TaskRow key={x.id} task={x} last={i === Math.min(4, d.priorities.length - 1)} />)}
          </Card>
        </Section>
      );
    case 'overdue':
      if (!d.overdue.length) return null;
      return (
        <Section title={`${t('overdueTasks')} · ${d.overdue.length}`} action={t('seeAll')} onAction={() => router.push('/tasks')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.overdue.slice(0, 4).map((x, i) => <TaskRow key={x.id} task={x} last={i === Math.min(3, d.overdue.length - 1)} overdue />)}
          </Card>
        </Section>
      );
    case 'bills':
      return (
        <Section title={t('billsDueSoon')} action={t('seeAll')} onAction={() => router.push('/bills')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.billsDue.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>No bills due in the next two weeks.</Txt> :
              d.billsDue.map((b, i) => (
                <ListRow key={b.id} icon="receipt-outline" title={b.name} subtitle={`${shortDate(b.due_date)} · ${relativeDay(b.due_date) || `${daysUntil(b.due_date)} days`}`}
                  value={money(b.amount - b.paid)} right={<Pill label={STATUS_META[b.status].label} tone={STATUS_META[b.status].tone} />} chevron={false}
                  onPress={() => router.push(`/bills/${b.id}`)} last={i === d.billsDue.length - 1} />
              ))}
          </Card>
        </Section>
      );
    case 'spending': {
      const pct = d.budget ? percent(d.summary.expense, d.budget) : 0;
      return (
        <Section title={t('monthlySpending')} action="Reports" onAction={() => router.push('/finance/reports')}>
          <Card inverse style={{ gap: space.md }} onPress={() => router.push('/finances')}>
            <Txt variant="footnote" tone="inverse" style={{ opacity: 0.7 }}>Spent {shortDate(d.period.start)} – {shortDate(d.period.end)}</Txt>
            <Txt variant="money" tone="inverse" adjustsFontSizeToFit numberOfLines={1}>{money(d.summary.expense)}</Txt>
            {d.budget > 0 && <>
              <ProgressBar value={pct} color={pct > 100 ? colors.danger : '#30D158'} track="rgba(255,255,255,0.15)" accessibilityLabel="Budget used" />
              <Txt variant="footnote" tone="inverse" style={{ opacity: 0.7 }}>{Math.round(pct)}% of {money(d.budget)} budget · {money(Math.max(0, d.budget - d.summary.expense))} left</Txt>
            </>}
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <MiniStat label={t('income')} value={money(d.summary.income)} />
              <MiniStat label="Net" value={money(d.summary.net, { sign: true })} />
            </View>
          </Card>
        </Section>
      );
    }
    case 'savings':
      return (
        <Section title={t('savingsProgress')} action={t('seeAll')} onAction={() => router.push('/savings')}>
          {d.goals.length === 0 ? <Card><EmptyState icon="flag-outline" title="No savings goals yet" actionLabel="Create goal" onAction={() => router.push('/edit/goal')} /></Card> : (
            <Card style={{ gap: space.lg }}>
              {d.goals.map((g) => (
                <Pressable key={g.id} onPress={() => router.push(`/savings/${g.id}`)} style={{ gap: 6 }} accessibilityRole="button" accessibilityLabel={`${g.name}, ${Math.round(percent(g.saved, g.target))}%`}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Txt variant="callout" style={{ fontWeight: '500', flex: 1 }} numberOfLines={1}>{g.name}</Txt>
                    <Txt variant="footnote" tone="secondary">{money(g.saved)} / {money(g.target, { compact: true })}</Txt>
                  </View>
                  <ProgressBar value={percent(g.saved, g.target)} color={g.color ?? colors.success} />
                </Pressable>
              ))}
            </Card>
          )}
        </Section>
      );
    case 'appointments':
      return (
        <Section title={t('upcomingAppointments')} action={t('calendar')} onAction={() => router.push('/calendar')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.upcoming.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>Nothing scheduled this week.</Txt> :
              d.upcoming.map((e, i) => <ListRow key={e.id + e.on} icon="calendar-outline" iconColor={colors.info} title={e.title} subtitle={[relativeDay(e.on) || shortDate(e.on), e.all_day ? 'All day' : time(e.start_time), e.location].filter(Boolean).join(' · ')} onPress={() => router.push(`/edit/event?id=${e.id}`)} last={i === d.upcoming.length - 1} />)}
          </Card>
        </Section>
      );
    case 'vehicles':
      if (!d.vehicleReminders.length) return null;
      return (
        <Section title={t('vehicleReminders')} action={t('vehicles')} onAction={() => router.push('/vehicles')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.vehicleReminders.map((r, i) => {
              const km = r.next_mileage && r.mileage !== null ? r.next_mileage - r.mileage : null;
              return <ListRow key={r.id} icon="car-outline" iconColor="#5E5CE6" title={`${r.service_type}`} subtitle={[r.vehicle_name, r.next_date ? `due ${shortDate(r.next_date)}` : null, km !== null ? (km < 0 ? `${-km} km overdue` : `${km} km left`) : null].filter(Boolean).join(' · ')} onPress={() => router.push(`/vehicles/${r.vehicle_id}`)} last={i === d.vehicleReminders.length - 1} />;
            })}
          </Card>
        </Section>
      );
    case 'groceries':
      return (
        <Section title={t('groceryShopping')} action={t('seeAll')} onAction={() => router.push('/groceries')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.groceryLists.length === 0 ? <ListRow icon="cart-outline" iconColor={colors.success} title="Start a grocery list" onPress={() => router.push('/edit/grocery_list')} last /> :
              d.groceryLists.map((l, i) => <ListRow key={l.id} icon="cart-outline" iconColor={colors.success} title={l.name} subtitle={`${l.done}/${l.total} items${l.shop_date ? ' · ' + shortDate(l.shop_date) : ''}`} value={l.est ? money(l.est) : null} onPress={() => router.push(`/groceries/${l.id}`)} last={i === d.groceryLists.length - 1} />)}
          </Card>
        </Section>
      );
    case 'household':
      if (!d.household.length) return null;
      return (
        <Section title={t('household')} action={t('seeAll')} onAction={() => router.push('/household')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.household.map((h, i) => <ListRow key={h.id} icon="construct-outline" iconColor="#A2845E" title={h.name} subtitle={`Due ${relativeDay(h.next_due!) || shortDate(h.next_due)}`} onPress={() => router.push(`/household/${h.id}`)} last={i === d.household.length - 1} />)}
          </Card>
        </Section>
      );
    case 'birthdays':
      if (!d.celebrations.length) return null;
      return (
        <Section title={t('birthdaysEvents')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.celebrations.map((e, i) => <ListRow key={e.id} icon={e.kind === 'birthday' ? 'gift-outline' : 'heart-outline'} iconColor="#FF375F" title={e.title} subtitle={relativeDay(e.on) || date(e.on)} onPress={() => router.push(`/edit/event?id=${e.id}`)} last={i === d.celebrations.length - 1} />)}
          </Card>
        </Section>
      );
    case 'transactions':
      return (
        <Section title={t('recentTransactions')} action={t('seeAll')} onAction={() => router.push('/finance/transactions')}>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {d.transactions.length === 0 ? <ListRow icon="add-circle-outline" title="Record your first transaction" onPress={() => router.push('/edit/transaction')} last /> :
              d.transactions.map((x, i) => (
                <ListRow key={x.id} left={<IconTile icon={(x.category_icon ?? (x.kind === 'transfer' ? 'swap-horizontal-outline' : 'pricetag-outline')) as never} color={x.category_color ?? colors.info} />}
                  title={x.payee || x.category_name || x.kind} subtitle={`${shortDate(x.date)}${x.account_name ? ' · ' + x.account_name : ''}`}
                  value={money(x.kind === 'expense' ? -x.amount : x.amount, { sign: x.kind === 'income' })} valueTone={x.kind === 'income' ? 'success' : x.kind === 'expense' ? 'primary' : 'secondary'}
                  onPress={() => router.push(`/edit/transaction?id=${x.id}`)} chevron={false} last={i === d.transactions.length - 1} />
              ))}
          </Card>
        </Section>
      );
    case 'activity':
      if (!d.activity.length) return null;
      return (
        <Section title={t('recentActivity')}>
          <Card style={{ gap: space.md }}>
            {d.activity.map((a) => (
              <View key={a.id} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: a.action === 'deleted' ? colors.danger : a.action === 'paid' || a.action === 'completed' ? colors.success : colors.accent }} />
                <Txt variant="footnote" style={{ flex: 1 }} numberOfLines={1}>{a.label}</Txt>
                <Txt variant="caption" tone="tertiary">{ago(a.at)}</Txt>
              </View>
            ))}
          </Card>
        </Section>
      );
    default:
      return null;
  }
}

function ago(iso: string) {
  const s = (Date.parse(nowISO()) - Date.parse(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: space.md }}>
      <Txt variant="caption" tone="inverse" style={{ opacity: 0.6 }}>{label}</Txt>
      <Txt variant="headline" tone="inverse" numberOfLines={1} adjustsFontSizeToFit>{value}</Txt>
    </View>
  );
}

function TaskRow({ task, last, overdue }: { task: Awaited<ReturnType<typeof db.tasks.list>>[number]; last?: boolean; overdue?: boolean }) {
  const { colors } = useTheme();
  const pri = ['', 'Low', 'Medium', 'High'][task.priority ?? 0];
  return (
    <ListRow
      left={
        <Pressable onPress={() => { haptic('success'); completeTaskFromNotification(task.id); }} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Complete ${task.title}`}>
          <Ionicons name="ellipse-outline" size={26} color={task.priority === 3 ? colors.danger : colors.textTertiary} />
        </Pressable>
      }
      title={task.title}
      subtitle={[overdue ? `Due ${shortDate(task.due_date)}` : task.due_time ? time(task.due_time) : null, pri, task.category].filter(Boolean).join(' · ') || null}
      valueTone="danger"
      onPress={() => router.push(`/edit/task?id=${task.id}`)}
      last={last}
    />
  );
}

