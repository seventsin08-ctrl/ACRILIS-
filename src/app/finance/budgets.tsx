import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MoneyField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, IconButton, IconTile, ProgressBar, Section, Segmented, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { minorToInput, parseToMinor, percent } from '@/lib/money';
import { currentPeriod, spendingByCategory } from '@/services/finance';
import { getSettings, useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Budgets() {
  useFormatDeps();
  const { colors } = useTheme();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [overall, setOverall] = useState<string | null>(null);
  const monthly = useSettings((s) => s.monthlyBudgetMinor);
  const { data, loading } = useLiveQuery(async () => {
    const p = currentPeriod();
    const cats = await db.categories.list({ orderBy: 'name' });
    const spent = await spendingByCategory(p.start, p.end);
    return { p, cats: cats.map((c) => ({ ...c, spent: spent.find((s) => s.category_id === c.id)?.total ?? 0 })), total: spent.reduce((s, c) => s + c.total, 0) };
  }, ['categories', 'transactions']);
  const cats = (data?.cats ?? []).filter((c) => c.kind === kind);
  const budgetSum = (data?.cats ?? []).filter((c) => c.kind === 'expense').reduce((s, c) => s + (c.budget ?? 0), 0);
  const effective = monthly || budgetSum;

  return (
    <Screen back title="Budgets" subtitle={data ? `${shortDate(data.p.start)} – ${shortDate(data.p.end)}` : undefined} right={<IconButton icon="add" tone="accent" label="Add category" onPress={() => router.push(`/edit/category?kind=${kind}`)} />}>
      {loading && !data ? <SkeletonList /> : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
            <Stat label="Spent" value={money(data!.total)} />
            <Stat label="Remaining" value={effective ? money(effective - data!.total) : '—'} tone={effective && data!.total > effective ? 'danger' : 'success'} />
          </View>
          <Card style={{ marginBottom: space.xl, gap: space.sm }} onPress={() => setOverall(monthly ? minorToInput(monthly, getSettings().currency) : '')}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt variant="footnote" tone="secondary">Monthly budget {monthly ? '' : '(sum of categories)'}</Txt>
              <Txt variant="footnote" tone="accent">Edit</Txt>
            </View>
            <Txt variant="title2">{effective ? money(effective) : 'Not set'}</Txt>
            {effective > 0 && <ProgressBar value={percent(data!.total, effective)} accessibilityLabel="Monthly budget used" />}
          </Card>
          <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expense categories' }, { value: 'income', label: 'Income categories' }]} />
          <Section style={{ marginTop: space.lg }}>
            <Card style={{ gap: space.lg }}>
              {cats.map((c) => {
                const pct = c.budget ? percent(c.spent, c.budget) : 0;
                return (
                  <Pressable key={c.id} onPress={() => router.push(`/edit/category?id=${c.id}`)} style={{ gap: 6 }} accessibilityRole="button" accessibilityLabel={`${c.name}, ${money(c.spent)}${c.budget ? ` of ${money(c.budget)}` : ''}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                      <IconTile icon={(c.icon ?? 'pricetag-outline') as never} color={c.color ?? undefined} size={30} />
                      <Txt variant="callout" style={{ flex: 1, fontWeight: '500' }} numberOfLines={1}>{c.name}</Txt>
                      <Txt variant="footnote" tone={pct >= 100 ? 'danger' : 'secondary'}>{money(c.spent)}{c.budget ? ` / ${money(c.budget)}` : ''}</Txt>
                    </View>
                    {c.kind === 'expense' && c.budget ? <ProgressBar value={pct} color={pct >= 100 ? colors.danger : pct >= 85 ? colors.warning : c.color ?? undefined} height={6} /> : null}
                  </Pressable>
                );
              })}
            </Card>
          </Section>
        </>
      )}
      <Sheet visible={overall !== null} onClose={() => setOverall(null)} title="Monthly budget">
        <MoneyField label="Overall monthly budget" value={overall ?? ''} onChange={setOverall} hint="Leave empty to use the sum of your category budgets." />
        <Button title="Save" onPress={() => { useSettings.getState().set({ monthlyBudgetMinor: parseToMinor(overall ?? '', getSettings().currency) ?? 0 }); setOverall(null); }} />
      </Sheet>
    </Screen>
  );
}
