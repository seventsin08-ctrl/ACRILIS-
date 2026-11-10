import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Bars, Donut, Legend } from '@/components/charts';
import { Screen } from '@/components/Screen';
import { Appear, Card, ErrorState, IconButton, IconTile, ListRow, PressableScale, Section, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { query } from '@/db/repo';
import { useT } from '@/i18n';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { savingsRate } from '@/lib/money';
import { ACCOUNT_TYPES, accountsWithBalances, currentPeriod, monthlyTrend, periodSummary, recentTransactions, spendingByCategory } from '@/services/finance';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColors, radius, space } from '@/theme/tokens';

async function load() {
  const p = currentPeriod();
  const [accounts, summary, cats, trend, recent, debts, recurring] = await Promise.all([
    accountsWithBalances(), periodSummary(p.start, p.end), spendingByCategory(p.start, p.end), monthlyTrend(6), recentTransactions(6),
    query<{ total: number; n: number }>("SELECT COALESCE(SUM(balance),0) AS total, COUNT(*) AS n FROM debts WHERE user_id = ? AND deleted = 0"),
    query<{ total: number; n: number }>("SELECT COALESCE(SUM(CASE WHEN kind='expense' THEN amount ELSE 0 END),0) AS total, COUNT(*) AS n FROM recurring_transactions WHERE user_id = ? AND deleted = 0 AND active = 1 AND recurrence = 'monthly'"),
  ]);
  return { p, accounts, summary, cats, trend, recent, debt: debts[0], recurring: recurring[0] };
}

export default function Finances() {
  const t = useT();
  useFormatDeps();
  const { colors } = useTheme();
  const hide = useSettings((s) => s.hideBalances);
  const set = useSettings((s) => s.set);
  const { data, error, loading, refresh } = useLiveQuery(load, ['transactions', 'accounts', 'categories', 'debts', 'recurring_transactions']);
  const total = data?.accounts.filter((a) => a.type !== 'credit').reduce((s, a) => s + a.balance, 0) ?? 0;
  const credit = data?.accounts.filter((a) => a.type === 'credit').reduce((s, a) => s + a.balance, 0) ?? 0;

  return (
    <Screen tabs title={t('finances')} right={<IconButton icon="search" label="Search transactions" onPress={() => router.push('/finance/transactions')} />} onRefresh={refresh}>
      {error ? <ErrorState error={error} onRetry={refresh} /> : loading || !data ? <SkeletonList rows={4} /> : (
        <>
          <Appear>
            <Card inverse style={{ gap: space.md, marginBottom: space.lg }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt variant="footnote" tone="inverse" style={{ opacity: 0.7 }}>Total balance</Txt>
                <Pressable onPress={() => set({ hideBalances: !hide })} hitSlop={12} accessibilityRole="button" accessibilityLabel={hide ? 'Show balances' : 'Hide balances'}>
                  <Ionicons name={hide ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.onInverse} />
                </Pressable>
              </View>
              <Txt variant="money" tone="inverse" numberOfLines={1} adjustsFontSizeToFit>{money(total + credit)}</Txt>
              <View style={{ flexDirection: 'row', gap: space.md }}>
                <Inner label="This month in" value={money(data.summary.income)} />
                <Inner label="This month out" value={money(data.summary.expense)} />
              </View>
            </Card>
          </Appear>

          <Appear index={1}>
            <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.xxl }}>
              {[
                { icon: 'arrow-up', label: 'Expense', href: '/edit/transaction?kind=expense' },
                { icon: 'arrow-down', label: 'Income', href: '/edit/transaction?kind=income' },
                { icon: 'swap-horizontal', label: 'Transfer', href: '/edit/transaction?kind=transfer' },
                { icon: 'flag', label: 'Save', href: '/savings' },
              ].map((a) => (
                <PressableScale key={a.label} onPress={() => router.push(a.href as never)} accessibilityRole="button" accessibilityLabel={a.label}
                  style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: space.md, alignItems: 'center', gap: 6 }}>
                  <Ionicons name={a.icon as never} size={20} color={colors.text} />
                  <Txt variant="caption">{a.label}</Txt>
                </PressableScale>
              ))}
            </View>
          </Appear>

          <Section title="Accounts" action="Manage" onAction={() => router.push('/finance/accounts')}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingRight: space.xl }} style={{ marginHorizontal: -space.xl, paddingHorizontal: space.xl }}>
              {data.accounts.map((a) => (
                <Card key={a.id} style={{ width: 168, gap: space.sm }} onPress={() => router.push(`/finance/transactions?account=${a.id}`)}>
                  <IconTile icon={(ACCOUNT_TYPES.find((x) => x.value === a.type)?.icon ?? 'wallet-outline') as never} />
                  <Txt variant="footnote" tone="secondary" numberOfLines={1}>{a.name}</Txt>
                  <Txt variant="headline" numberOfLines={1} adjustsFontSizeToFit tone={a.balance < 0 ? 'danger' : 'primary'}>{money(a.balance)}</Txt>
                </Card>
              ))}
              <Card style={{ width: 120, alignItems: 'center', justifyContent: 'center', gap: 6 }} onPress={() => router.push('/edit/account')}>
                <Ionicons name="add-circle-outline" size={26} color={colors.accent} />
                <Txt variant="footnote" tone="accent">Add account</Txt>
              </Card>
            </ScrollView>
          </Section>

          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xxl }}>
            <Stat label="Net cash flow" value={money(data.summary.net, { sign: true })} tone={data.summary.net < 0 ? 'danger' : 'success'} icon="pulse-outline" />
            <Stat label="Savings rate" value={`${savingsRate(data.summary.income, data.summary.expense)}%`} icon="trending-up-outline" />
          </View>

          <Section title={`Spending · ${shortDate(data.p.start)}–${shortDate(data.p.end)}`} action="Budgets" onAction={() => router.push('/finance/budgets')}>
            <Card style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
              <Donut data={data.cats.slice(0, 6).map((c, i) => ({ label: c.name ?? 'Uncategorized', value: c.total, color: c.color ?? chartColors[i] }))}
                center={<Txt variant="caption" tone="secondary" align="center">{data.cats.length ? `${data.cats.length}\ncategories` : 'No\nspending'}</Txt>} size={124} />
              <View style={{ flex: 1 }}>
                <Legend items={data.cats.slice(0, 6).map((c, i) => ({ label: c.name ?? 'Uncategorized', color: c.color ?? chartColors[i], value: money(c.total, { compact: true }) }))} />
              </View>
            </Card>
          </Section>

          <Section title="Income vs expenses" action="Reports" onAction={() => router.push('/finance/reports')}>
            <Card style={{ gap: space.md }}>
              <Bars data={data.trend.map((m) => ({ label: m.label, values: [m.income, m.expense] }))} series={[{ label: 'Income', color: colors.success }, { label: 'Expenses', color: colors.accent }]} />
              <Legend items={[{ label: 'Income', color: colors.success }, { label: 'Expenses', color: colors.accent }]} />
            </Card>
          </Section>

          <Section title="Manage">
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              <ListRow icon="list-outline" title="Transactions" subtitle="Search, filter and edit" onPress={() => router.push('/finance/transactions')} />
              <ListRow icon="pie-chart-outline" iconColor="#FF9F0A" title="Budgets & categories" onPress={() => router.push('/finance/budgets')} />
              <ListRow icon="repeat-outline" iconColor="#5E5CE6" title="Recurring" detail={`${data.recurring.n} active`} value={data.recurring.total ? money(data.recurring.total) + '/mo' : null} onPress={() => router.push('/finance/recurring')} />
              <ListRow icon="trending-down-outline" iconColor="#FF375F" title="Debts & loans" value={data.debt.n ? money(data.debt.total) : null} onPress={() => router.push('/finance/debts')} />
              <ListRow icon="flag-outline" iconColor={colors.success} title="Savings goals" onPress={() => router.push('/savings')} />
              <ListRow icon="bar-chart-outline" iconColor="#30B0C7" title="Reports" subtitle="Monthly & yearly, export PDF/CSV" onPress={() => router.push('/finance/reports')} last />
            </Card>
          </Section>

          <Section title={t('recentTransactions')} action={t('seeAll')} onAction={() => router.push('/finance/transactions')}>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              {data.recent.length === 0 ? <ListRow icon="add-circle-outline" title="Record your first transaction" onPress={() => router.push('/edit/transaction')} last /> :
                data.recent.map((x, i) => (
                  <ListRow key={x.id} left={<IconTile icon={(x.category_icon ?? (x.kind === 'transfer' ? 'swap-horizontal-outline' : 'pricetag-outline')) as never} color={x.category_color ?? colors.info} />}
                    title={x.payee || x.category_name || x.kind} subtitle={`${shortDate(x.date)}${x.account_name ? ' · ' + x.account_name : ''}`}
                    value={money(x.kind === 'expense' ? -x.amount : x.amount, { sign: x.kind === 'income' })} valueTone={x.kind === 'income' ? 'success' : 'primary'}
                    onPress={() => router.push(`/edit/transaction?id=${x.id}`)} chevron={false} last={i === data.recent.length - 1} />
                ))}
            </Card>
          </Section>
        </>
      )}
    </Screen>
  );
}

function Inner({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: space.md }}>
      <Txt variant="caption" tone="inverse" style={{ opacity: 0.6 }}>{label}</Txt>
      <Txt variant="headline" tone="inverse" numberOfLines={1} adjustsFontSizeToFit>{value}</Txt>
    </View>
  );
}
