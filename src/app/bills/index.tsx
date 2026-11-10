import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, IconButton, ListRow, Pill, Section, SkeletonList, Stat } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { query } from '@/db/repo';
import { BILL_CATEGORIES, type BillStatus, billStatus, monthlyEquivalent, STATUS_META } from '@/lib/bills';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { relativeDay } from '@/lib/dates';
import { currentPeriod } from '@/services/finance';
import { space } from '@/theme/tokens';

async function load() {
  const bills = await db.bills.list({ orderBy: 'active DESC, due_date' });
  const paid = await query<{ bill_id: string; period: string; s: number }>('SELECT bill_id, period_due_date AS period, SUM(amount) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 GROUP BY bill_id, period_due_date');
  const p = currentPeriod();
  const paidThisMonth = (await query<{ s: number }>('SELECT COALESCE(SUM(amount),0) AS s FROM bill_payments WHERE user_id = ? AND deleted = 0 AND paid_on BETWEEN ? AND ?', [p.start, p.end]))[0]?.s ?? 0;
  return {
    bills: bills.map((b) => { const pp = paid.find((x) => x.bill_id === b.id && x.period === b.due_date)?.s ?? 0; return { ...b, paid: pp, status: billStatus(b, pp) }; }),
    paidThisMonth,
  };
}

export default function Bills() {
  useFormatDeps();
  const [filter, setFilter] = useState<BillStatus | 'all'>('all');
  const { data, loading } = useLiveQuery(load, ['bills', 'bill_payments']);
  const active = (data?.bills ?? []).filter((b) => b.active);
  const list = (data?.bills ?? []).filter((b) => filter === 'all' || b.status === filter);
  const monthly = active.reduce((s, b) => s + monthlyEquivalent(b.amount, b.recurrence), 0);
  const outstanding = active.filter((b) => b.status !== 'paid').reduce((s, b) => s + (b.amount - b.paid), 0);

  return (
    <Screen back title="Bills" right={<IconButton icon="add" tone="accent" label="Add bill" onPress={() => router.push('/edit/bill')} />}>
      {loading && !data ? <SkeletonList /> : !data?.bills.length ? (
        <EmptyState icon="receipt-outline" title="No bills yet" message="Add utilities, rent, subscriptions and loans to get reminders before they're due." actionLabel="Add bill" onAction={() => router.push('/edit/bill')} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
            <Stat label="Recurring / month" value={money(monthly)} icon="repeat-outline" />
            <Stat label="Outstanding" value={money(outstanding)} tone={outstanding ? 'warning' : 'success'} icon="hourglass-outline" />
          </View>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.lg }}>
            <Stat label="Paid this month" value={money(data.paidThisMonth)} icon="checkmark-circle-outline" />
            <Stat label="Yearly projection" value={money(monthly * 12, { compact: true })} icon="calendar-outline" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
            <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
            {(Object.keys(STATUS_META) as BillStatus[]).map((s) => <Chip key={s} label={STATUS_META[s].label} selected={filter === s} onPress={() => setFilter(s)} />)}
          </ScrollView>
          <Section>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              {list.length === 0 ? <EmptyState icon="checkmark-done-outline" title="Nothing here" /> : list.map((b, i) => (
                <ListRow key={b.id} icon={(BILL_CATEGORIES.find((c) => c.value === b.category)?.icon ?? 'receipt-outline') as never} iconColor="#FF9F0A"
                  title={b.name + (b.active ? '' : ' (inactive)')} subtitle={`${shortDate(b.due_date)}${relativeDay(b.due_date) ? ' · ' + relativeDay(b.due_date) : ''} · ${b.recurrence === 'none' ? 'one-time' : b.recurrence}`}
                  value={money(b.amount)} right={<Pill label={STATUS_META[b.status].label} tone={STATUS_META[b.status].tone} />} chevron={false}
                  onPress={() => router.push(`/bills/${b.id}`)} last={i === list.length - 1} />
              ))}
            </Card>
          </Section>
        </>
      )}
    </Screen>
  );
}
