import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { DateField, type Option, SelectField, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, Chip, EmptyState, IconButton, IconTile, ListRow, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { date, money, useFormatDeps } from '@/lib/format';
import { searchTransactions } from '@/services/finance';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Transactions() {
  useFormatDeps();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ account?: string; category?: string }>();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<string | undefined>();
  const [accountId, setAccountId] = useState<string | null>(params.account ?? null);
  const [categoryId, setCategoryId] = useState<string | null>(params.category ?? null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [filters, setFilters] = useState(false);
  const [accounts, setAccounts] = useState<Option[]>([]);
  const [categories, setCategories] = useState<Option[]>([]);
  useEffect(() => {
    db.accounts.list({ orderBy: 'name' }).then((a) => setAccounts(a.map((x) => ({ value: x.id, label: x.name }))));
    db.categories.list({ orderBy: 'kind, name' }).then((c) => setCategories(c.map((x) => ({ value: x.id, label: `${x.name} (${x.kind})`, icon: (x.icon ?? undefined) as never, color: x.color ?? undefined }))));
  }, []);
  const { data, loading } = useLiveQuery(() => searchTransactions({ text, kind, accountId: accountId ?? undefined, categoryId: categoryId ?? undefined, start: start ?? undefined, end: end ?? undefined }),
    ['transactions'], [text, kind, accountId, categoryId, start, end]);

  const groups = new Map<string, NonNullable<typeof data>>();
  for (const t of data ?? []) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);
  const totalIn = (data ?? []).filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
  const totalOut = (data ?? []).filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const active = [accountId, categoryId, start, end].filter(Boolean).length;

  return (
    <Screen back title="Transactions" right={<IconButton icon="add" tone="accent" label="Add transaction" onPress={() => router.push(`/edit/transaction${accountId ? `?account_id=${accountId}` : ''}`)} />}>
      <TextField icon="search" placeholder="Search payee, notes, category" value={text} onChangeText={setText} returnKeyType="search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.md }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
        <Chip label={`Filters${active ? ` (${active})` : ''}`} icon="options-outline" selected={active > 0} onPress={() => setFilters(true)} />
        <Chip label="All" selected={!kind} onPress={() => setKind(undefined)} />
        <Chip label="Expenses" selected={kind === 'expense'} onPress={() => setKind('expense')} />
        <Chip label="Income" selected={kind === 'income'} onPress={() => setKind('income')} />
        <Chip label="Transfers" selected={kind === 'transfer'} onPress={() => setKind('transfer')} />
      </ScrollView>
      {data && data.length > 0 && <Txt variant="footnote" tone="secondary" style={{ marginBottom: space.md }}>{data.length} results · in {money(totalIn)} · out {money(totalOut)}</Txt>}
      {loading && !data ? <SkeletonList /> : !data?.length ? <EmptyState icon="receipt-outline" title="No transactions found" actionLabel="Add transaction" onAction={() => router.push('/edit/transaction')} /> :
        [...groups.entries()].map(([d, list]) => (
          <View key={d} style={{ marginBottom: space.lg }}>
            <Txt variant="subhead" tone="secondary" style={{ marginBottom: space.sm, marginLeft: 4 }}>{date(d)}</Txt>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              {list.map((x, i) => (
                <ListRow key={x.id} left={<IconTile icon={(x.category_icon ?? (x.kind === 'transfer' ? 'swap-horizontal-outline' : 'pricetag-outline')) as never} color={x.category_color ?? colors.info} />}
                  title={x.payee || x.category_name || x.kind} subtitle={[x.category_name, x.account_name, x.recurring_id ? 'recurring' : null].filter(Boolean).join(' · ') || null}
                  value={money(x.kind === 'expense' ? -x.amount : x.amount, { sign: x.kind === 'income' })} valueTone={x.kind === 'income' ? 'success' : x.kind === 'transfer' ? 'secondary' : 'primary'}
                  onPress={() => router.push(`/edit/transaction?id=${x.id}`)} chevron={false} last={i === list.length - 1} />
              ))}
            </Card>
          </View>
        ))}
      <Sheet visible={filters} onClose={() => setFilters(false)} title="Filters">
        <SelectField label="Account" value={accountId} onChange={setAccountId} options={accounts} allowEmpty />
        <SelectField label="Category" value={categoryId} onChange={setCategoryId} options={categories} allowEmpty />
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Button title="Clear" variant="tinted" style={{ flex: 1 }} onPress={() => { setAccountId(null); setCategoryId(null); setStart(null); setEnd(null); }} />
          <Button title="Apply" style={{ flex: 1 }} onPress={() => setFilters(false)} />
        </View>
      </Sheet>
    </Screen>
  );
}
