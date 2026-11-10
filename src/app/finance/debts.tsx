import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, IconButton, ProgressBar, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { percent } from '@/lib/money';
import { DEBT_KINDS } from '@/features/options';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Debts() {
  useFormatDeps();
  const { colors } = useTheme();
  const { data, loading } = useLiveQuery(async () => {
    const debts = await db.debts.list({ orderBy: 'balance DESC' });
    const pays = await db.debtPayments.list({ orderBy: 'date DESC' });
    return debts.map((d) => ({ ...d, payments: pays.filter((p) => p.debt_id === d.id) }));
  }, ['debts', 'debt_payments']);
  const total = (data ?? []).reduce((s, d) => s + d.balance, 0);
  const monthly = (data ?? []).filter((d) => d.balance > 0).reduce((s, d) => s + (d.min_payment ?? 0), 0);
  return (
    <Screen back title="Debts & loans" right={<IconButton icon="add" tone="accent" label="Add debt" onPress={() => router.push('/edit/debt')} />}>
      {loading && !data ? <SkeletonList /> : !data?.length ? <EmptyState icon="trending-down-outline" title="No debts tracked" message="Track loans and card balances to see payoff progress." actionLabel="Add debt or loan" onAction={() => router.push('/edit/debt')} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
            <Stat label="Total owed" value={money(total)} tone={total ? 'danger' : 'success'} />
            <Stat label="Monthly payments" value={money(monthly)} />
          </View>
          {data.map((d) => {
            const paid = percent(d.principal - d.balance, d.principal);
            const monthsLeft = d.min_payment && d.balance > 0 ? Math.ceil(d.balance / d.min_payment) : null;
            return (
              <Card key={d.id} style={{ gap: space.sm, marginBottom: space.md }} onPress={() => router.push(`/edit/debt?id=${d.id}`)}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt variant="headline" style={{ flex: 1 }} numberOfLines={1}>{d.name}</Txt>
                  <Txt variant="headline" tone={d.balance ? 'danger' : 'success'}>{money(d.balance)}</Txt>
                </View>
                <Txt variant="footnote" tone="secondary">{[DEBT_KINDS.find((k) => k.value === d.kind)?.label, d.lender, d.interest_rate ? `${d.interest_rate}% p.a.` : null, d.due_day ? `due day ${d.due_day}` : null].filter(Boolean).join(' · ')}</Txt>
                <ProgressBar value={paid} color={colors.success} accessibilityLabel="Paid off" />
                <Txt variant="caption" tone="secondary">{Math.round(paid)}% paid of {money(d.principal)}{monthsLeft ? ` · ~${monthsLeft} payments left at ${money(d.min_payment)} (excl. interest)` : ''}</Txt>
                {d.payments[0] && <Txt variant="caption" tone="tertiary">Last payment {money(d.payments[0].amount)} on {shortDate(d.payments[0].date)}</Txt>}
                {d.balance > 0 && <Button title="Record payment" size="sm" variant="tinted" icon="checkmark" onPress={() => router.push(`/edit/debt_payment?debt_id=${d.id}`)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />}
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
