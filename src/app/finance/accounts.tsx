import { router } from 'expo-router';
import React from 'react';
import { Screen } from '@/components/Screen';
import { Card, EmptyState, IconButton, IconTile, ListRow, Pill, Section, SkeletonList, Stat } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { money, useFormatDeps } from '@/lib/format';
import { ACCOUNT_TYPES, accountsWithBalances } from '@/services/finance';
import { space } from '@/theme/tokens';
import { View } from 'react-native';

export default function Accounts() {
  useFormatDeps();
  const { data, loading } = useLiveQuery(() => accountsWithBalances(true), ['accounts', 'transactions']);
  const active = (data ?? []).filter((a) => !a.archived);
  const archived = (data ?? []).filter((a) => a.archived);
  const assets = active.filter((a) => a.type !== 'credit').reduce((s, a) => s + a.balance, 0);
  const liabilities = active.filter((a) => a.type === 'credit').reduce((s, a) => s + a.balance, 0);
  const row = (a: (typeof active)[number], i: number, arr: unknown[]) => (
    <ListRow key={a.id} left={<IconTile icon={(ACCOUNT_TYPES.find((t) => t.value === a.type)?.icon ?? 'wallet-outline') as never} />} title={a.name}
      subtitle={[ACCOUNT_TYPES.find((t) => t.value === a.type)?.label, a.institution].filter(Boolean).join(' · ')}
      value={money(a.balance)} valueTone={a.balance < 0 ? 'danger' : undefined} right={a.is_emergency ? <Pill label="Emergency" tone="success" /> : null}
      onPress={() => router.push(`/finance/transactions?account=${a.id}`)} onLongPress={() => router.push(`/edit/account?id=${a.id}`)} accessibilityHint="Long press to edit" last={i === arr.length - 1} />
  );
  return (
    <Screen back title="Accounts" subtitle="Cash, banks, e-wallets and cards. Balances are calculated from your records — no bank connection." right={<IconButton icon="add" tone="accent" label="Add account" onPress={() => router.push('/edit/account')} />}>
      {loading && !data ? <SkeletonList /> : !active.length ? <EmptyState icon="wallet-outline" title="No accounts" actionLabel="Add account" onAction={() => router.push('/edit/account')} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
            <Stat label="Assets" value={money(assets)} tone="success" />
            <Stat label="Credit balances" value={money(liabilities)} tone={liabilities < 0 ? 'danger' : undefined} />
          </View>
          <Section><Card padded={false} style={{ paddingHorizontal: space.lg }}>{active.map(row)}</Card></Section>
          {archived.length > 0 && <Section title="Archived"><Card padded={false} style={{ paddingHorizontal: space.lg }}>{archived.map(row)}</Card></Section>}
        </>
      )}
    </Screen>
  );
}
