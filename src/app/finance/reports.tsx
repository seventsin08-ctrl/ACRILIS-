import { addMonths, addYears, format } from 'date-fns';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Bars, Donut, Legend } from '@/components/charts';
import { Screen } from '@/components/Screen';
import { Button, Card, IconButton, ListRow, Section, Segmented, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { query } from '@/db/repo';
import { money, useFormatDeps } from '@/lib/format';
import { fromISODate, toISODate, todayISO } from '@/lib/dates';
import { savingsRate } from '@/lib/money';
import { exportPDFReport, exportTransactionsCSV } from '@/services/dataTransfer';
import { currentPeriod, periodSummary, spendingByCategory } from '@/services/finance';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColors, space } from '@/theme/tokens';

export default function Reports() {
  useFormatDeps();
  const { colors } = useTheme();
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [ref, setRef] = useState(todayISO());
  const [busy, setBusy] = useState<string | null>(null);

  const range = mode === 'month' ? currentPeriod(ref) : { start: `${ref.slice(0, 4)}-01-01`, end: `${ref.slice(0, 4)}-12-31` };
  const title = mode === 'month' ? format(fromISODate(range.start), 'MMMM yyyy') : ref.slice(0, 4);

  const { data, loading } = useLiveQuery(async () => {
    const s = await periodSummary(range.start, range.end);
    const cats = await spendingByCategory(range.start, range.end);
    const incomeCats = await query<{ name: string | null; total: number }>(
      "SELECT c.name, SUM(t.amount) AS total FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.user_id = ? AND t.deleted = 0 AND t.kind = 'income' AND t.date BETWEEN ? AND ? GROUP BY t.category_id ORDER BY total DESC", [range.start, range.end]);
    const months = mode === 'year' ? await query<{ m: string; income: number; expense: number }>(
      "SELECT substr(date,1,7) AS m, SUM(CASE WHEN kind='income' THEN amount ELSE 0 END) AS income, SUM(CASE WHEN kind='expense' THEN amount ELSE 0 END) AS expense FROM transactions WHERE user_id = ? AND deleted = 0 AND date BETWEEN ? AND ? GROUP BY m ORDER BY m", [range.start, range.end]) : [];
    const recurring = (await query<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id = ? AND deleted = 0 AND kind='expense' AND (recurring_id IS NOT NULL OR source_type = 'bill') AND date BETWEEN ? AND ?", [range.start, range.end]))[0]?.s ?? 0;
    const debts = (await query<{ s: number }>('SELECT COALESCE(SUM(balance),0) AS s FROM debts WHERE user_id = ? AND deleted = 0'))[0]?.s ?? 0;
    const saved = (await query<{ s: number }>('SELECT COALESCE(SUM(amount),0) AS s FROM goal_contributions WHERE user_id = ? AND deleted = 0 AND date BETWEEN ? AND ?', [range.start, range.end]))[0]?.s ?? 0;
    return { s, cats, incomeCats, months, recurring, debts, saved };
  }, ['transactions', 'categories', 'debts', 'goal_contributions'], [range.start, range.end, mode]);

  const shift = (dir: number) => setRef(toISODate(mode === 'month' ? addMonths(fromISODate(ref), dir) : addYears(fromISODate(ref), dir)));
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { Alert.alert('Export failed', (e as Error).message); } finally { setBusy(null); }
  };

  return (
    <Screen back title="Reports">
      <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Monthly' }, { value: 'year', label: 'Yearly' }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: space.md }}>
        <IconButton icon="chevron-back" label="Previous period" tone="plain" onPress={() => shift(-1)} />
        <Txt variant="headline">{title}</Txt>
        <IconButton icon="chevron-forward" label="Next period" tone="plain" onPress={() => shift(1)} />
      </View>
      {loading && !data ? <SkeletonList /> : data && (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
            <Stat label="Income" value={money(data.s.income)} tone="success" />
            <Stat label="Expenses" value={money(data.s.expense)} />
          </View>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
            <Stat label="Net cash flow" value={money(data.s.net, { sign: true })} tone={data.s.net < 0 ? 'danger' : 'success'} />
            <Stat label="Savings rate" value={`${savingsRate(data.s.income, data.s.expense)}%`} />
          </View>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xxl }}>
            <Stat label="Recurring & bills" value={money(data.recurring)} />
            <Stat label="Saved to goals" value={money(data.saved)} />
          </View>
          {mode === 'year' && data.months.length > 0 && (
            <Section title="Month by month">
              <Card style={{ gap: space.md }}>
                <Bars data={data.months.map((m) => ({ label: m.m.slice(5), values: [m.income, m.expense] }))} series={[{ label: 'Income', color: colors.success }, { label: 'Expenses', color: colors.accent }]} />
                <Legend items={[{ label: 'Income', color: colors.success }, { label: 'Expenses', color: colors.accent }]} />
              </Card>
            </Section>
          )}
          <Section title="Spending by category">
            <Card style={{ gap: space.lg }}>
              {data.cats.length === 0 ? <Txt tone="secondary">No expenses in this period.</Txt> : <>
                <View style={{ alignItems: 'center' }}>
                  <Donut data={data.cats.map((c, i) => ({ label: c.name ?? 'Uncategorized', value: c.total, color: c.color ?? chartColors[i % chartColors.length] }))} size={160}
                    center={<Txt variant="headline">{money(data.s.expense, { compact: true })}</Txt>} />
                </View>
                <Legend items={data.cats.map((c, i) => ({ label: c.name ?? 'Uncategorized', color: c.color ?? chartColors[i % chartColors.length], value: `${money(c.total)} · ${data.s.expense ? Math.round((c.total / data.s.expense) * 100) : 0}%` }))} />
              </>}
            </Card>
          </Section>
          {data.incomeCats.length > 0 && (
            <Section title="Income sources">
              <Card padded={false} style={{ paddingHorizontal: space.lg }}>
                {data.incomeCats.map((c, i) => <ListRow key={i} title={c.name ?? 'Uncategorized'} value={money(c.total)} last={i === data.incomeCats.length - 1} />)}
              </Card>
            </Section>
          )}
          <Card style={{ marginBottom: space.xl }}><ListRow title="Total debt balance (today)" value={money(data.debts)} valueTone={data.debts ? 'danger' : 'success'} last /></Card>
          <View style={{ gap: space.md }}>
            <Button title="Export PDF report" icon="document-outline" loading={busy === 'pdf'} onPress={() => run('pdf', () => exportPDFReport(range.start, range.end, `Financial report ${title}`))} />
            <Button title="Export transactions CSV" icon="grid-outline" variant="tinted" loading={busy === 'csv'} onPress={() => run('csv', () => exportTransactionsCSV(range.start, range.end))} />
          </View>
        </>
      )}
    </Screen>
  );
}
