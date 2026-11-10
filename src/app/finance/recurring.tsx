import { router } from 'expo-router';
import React from 'react';
import { Screen } from '@/components/Screen';
import { Card, EmptyState, IconButton, ListRow, Pill, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { monthlyEquivalent } from '@/lib/bills';
import { space } from '@/theme/tokens';

export default function Recurring() {
  useFormatDeps();
  const { data, loading } = useLiveQuery(() => db.recurring.list({ orderBy: 'active DESC, next_date' }), ['recurring_transactions']);
  const monthlyOut = (data ?? []).filter((r) => r.active && r.kind === 'expense').reduce((s, r) => s + monthlyEquivalent(r.amount, r.recurrence), 0);
  const monthlyIn = (data ?? []).filter((r) => r.active && r.kind === 'income').reduce((s, r) => s + monthlyEquivalent(r.amount, r.recurrence), 0);
  return (
    <Screen back title="Recurring" subtitle="Generated automatically on their dates when you open the app." right={<IconButton icon="add" tone="accent" label="Add recurring" onPress={() => router.push('/edit/recurring')} />}>
      {loading && !data ? <SkeletonList /> : !data?.length ? <EmptyState icon="repeat-outline" title="No recurring transactions" message="Salary, subscriptions, allowances — record them once." actionLabel="Add recurring" onAction={() => router.push('/edit/recurring')} /> : (
        <>
          <Txt tone="secondary" style={{ marginBottom: space.md }}>≈ {money(monthlyIn)} in · {money(monthlyOut)} out per month</Txt>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {data.map((r, i) => (
              <ListRow key={r.id} icon={r.kind === 'income' ? 'arrow-down-circle-outline' : r.kind === 'transfer' ? 'swap-horizontal-outline' : 'arrow-up-circle-outline'} iconColor={r.kind === 'income' ? '#34C759' : '#FF375F'}
                title={r.payee ?? r.kind} subtitle={`${r.recurrence} · next ${shortDate(r.next_date)}${r.end_date ? ` · until ${shortDate(r.end_date)}` : ''}`}
                value={money(r.amount)} right={r.active ? null : <Pill label="Paused" />} onPress={() => router.push(`/edit/recurring?id=${r.id}`)} last={i === data.length - 1} />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
