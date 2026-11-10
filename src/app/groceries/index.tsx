import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Bars } from '@/components/charts';
import { MoneyField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, EmptyState, IconButton, ListRow, ProgressBar, Section, Segmented, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { query } from '@/db/repo';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { minorToInput, parseToMinor, percent } from '@/lib/money';
import { currentPeriod, spendingByCategory } from '@/services/finance';
import { createFromTemplate, frequentItems, grocerySpendHistory } from '@/services/groceries';
import { getSettings, useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

async function load() {
  const lists = await query<{ id: string; name: string; store: string | null; shop_date: string | null; is_template: number; completed_at: string | null; total: number; done: number; est: number; actual: number }>(
    `SELECT l.*, COUNT(i.id) AS total, COALESCE(SUM(i.purchased),0) AS done, COALESCE(SUM(i.est_price),0) AS est, COALESCE(SUM(CASE WHEN i.purchased = 1 THEN i.actual_price END),0) AS actual
     FROM grocery_lists l LEFT JOIN grocery_items i ON i.list_id = l.id AND i.deleted = 0 WHERE l.user_id = ? AND l.deleted = 0 GROUP BY l.id ORDER BY l.completed_at IS NOT NULL, l.created_at DESC`);
  const p = currentPeriod();
  const spent = (await spendingByCategory(p.start, p.end)).find((c) => (c.name ?? '').toLowerCase() === 'groceries')?.total ?? 0;
  return { lists, spent, history: await grocerySpendHistory(6), frequent: await frequentItems(8) };
}

export default function Groceries() {
  useFormatDeps();
  const { colors } = useTheme();
  const budget = useSettings((s) => s.groceryBudgetMinor);
  const [tab, setTab] = useState<'open' | 'templates' | 'done'>('open');
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const { data, loading } = useLiveQuery(load, ['grocery_lists', 'grocery_items', 'transactions']);
  const lists = (data?.lists ?? []).filter((l) => (tab === 'templates' ? l.is_template : tab === 'done' ? !l.is_template && l.completed_at : !l.is_template && !l.completed_at));

  return (
    <Screen back title="Groceries" right={<IconButton icon="add" tone="accent" label="New list" onPress={() => router.push(`/edit/grocery_list${tab === 'templates' ? '?template=1' : ''}`)} />}>
      {loading && !data ? <SkeletonList /> : (
        <>
          <Card style={{ gap: space.sm, marginBottom: space.xl }} onPress={() => { setBudgetInput(budget ? minorToInput(budget, getSettings().currency) : ''); setBudgetOpen(true); }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt variant="footnote" tone="secondary">Grocery spending this month</Txt>
              <Txt variant="footnote" tone="accent">{budget ? 'Edit budget' : 'Set budget'}</Txt>
            </View>
            <Txt variant="title">{money(data!.spent)}</Txt>
            {budget > 0 && <>
              <ProgressBar value={percent(data!.spent, budget)} color={percent(data!.spent, budget) >= 100 ? colors.danger : percent(data!.spent, budget) >= 85 ? colors.warning : colors.success} accessibilityLabel="Grocery budget used" />
              <Txt variant="footnote" tone="secondary">{Math.round(percent(data!.spent, budget))}% of {money(budget)}</Txt>
            </>}
            {data!.history.length > 1 && <Bars data={data!.history.map((h) => ({ label: h.month.slice(5), values: [h.total] }))} series={[{ label: 'Groceries', color: colors.success }]} height={100} />}
          </Card>

          <Segmented value={tab} onChange={setTab} options={[{ value: 'open', label: 'Lists' }, { value: 'templates', label: 'Templates' }, { value: 'done', label: 'History' }]} />
          <View style={{ height: space.lg }} />
          {lists.length === 0 ? (
            <EmptyState icon="cart-outline" title={tab === 'templates' ? 'No templates' : tab === 'done' ? 'No completed trips yet' : 'No open lists'}
              message={tab === 'templates' ? 'Save your usual shop as a template and reuse it in one tap.' : undefined}
              actionLabel={tab === 'done' ? undefined : tab === 'templates' ? 'New template' : 'New list'} onAction={() => router.push(`/edit/grocery_list${tab === 'templates' ? '?template=1' : ''}`)} />
          ) : (
            <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.xxl }}>
              {lists.map((l, i) => (
                <ListRow key={l.id} icon={l.is_template ? 'copy-outline' : l.completed_at ? 'checkmark-done-outline' : 'cart-outline'} iconColor={colors.success} title={l.name}
                  subtitle={[`${l.done}/${l.total} items`, l.store, l.shop_date ? shortDate(l.shop_date) : null, l.completed_at ? `done ${shortDate(l.completed_at)}` : null].filter(Boolean).join(' · ')}
                  value={l.actual ? money(l.actual) : l.est ? money(l.est) : null} detail={l.actual ? 'actual' : l.est ? 'estimated' : null}
                  onPress={() => {
                    if (l.is_template) {
                      Alert.alert(l.name, undefined, [
                        { text: 'Start a list from this', onPress: async () => router.push(`/groceries/${await createFromTemplate(l.id)}`) },
                        { text: 'Edit template', onPress: () => router.push(`/groceries/${l.id}`) },
                        { text: 'Cancel', style: 'cancel' },
                      ]);
                    } else router.push(`/groceries/${l.id}`);
                  }} last={i === lists.length - 1} />
              ))}
            </Card>
          )}

          {data!.frequent.length > 0 && (
            <Section title="Frequently bought">
              <Card padded={false} style={{ paddingHorizontal: space.lg }}>
                {data!.frequent.map((f, i) => <ListRow key={f.name} title={f.name} subtitle={`Bought ${f.n}×${f.category ? ' · ' + f.category : ''}`} value={f.last_price ? money(f.last_price) : null} detail={f.last_price ? 'last price' : null} last={i === data!.frequent.length - 1} />)}
              </Card>
            </Section>
          )}
        </>
      )}
      <Sheet visible={budgetOpen} onClose={() => setBudgetOpen(false)} title="Monthly grocery budget">
        <MoneyField label="Budget" value={budgetInput} onChange={setBudgetInput} hint="Used for progress and the 85% warning. Leave empty to turn off." />
        <Button title="Save" onPress={() => { useSettings.getState().set({ groceryBudgetMinor: parseToMinor(budgetInput, getSettings().currency) ?? 0 }); setBudgetOpen(false); }} />
      </Sheet>
    </Screen>
  );
}
