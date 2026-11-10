import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, IconButton, ListRow, Pill, Section, SkeletonList, Stat } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { query } from '@/db/repo';
import { HOUSEHOLD_KINDS } from '@/features/options';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { daysUntil, todayISO } from '@/lib/dates';
import { space } from '@/theme/tokens';

async function load() {
  const items = await db.household.list({ orderBy: 'next_due IS NULL, next_due, name' });
  const yr = String(new Date().getFullYear());
  const cost = (await query<{ s: number }>("SELECT COALESCE(SUM(cost),0) AS s FROM household_logs WHERE user_id = ? AND deleted = 0 AND substr(date,1,4) = ?", [yr]))[0]?.s ?? 0;
  return { items, cost };
}

export default function Household() {
  useFormatDeps();
  const [kind, setKind] = useState<string>('all');
  const { data, loading } = useLiveQuery(load, ['household_items', 'household_logs']);
  const items = (data?.items ?? []).filter((i) => kind === 'all' || i.kind === kind || i.category === kind);
  const categories = [...new Set((data?.items ?? []).map((i) => i.category).filter(Boolean))] as string[];
  const due = (data?.items ?? []).filter((i) => i.next_due && i.next_due <= todayISO()).length;
  const groups = HOUSEHOLD_KINDS.map((k) => ({ ...k, items: items.filter((i) => i.kind === k.value) })).filter((g) => g.items.length);

  return (
    <Screen back title="Household" right={<IconButton icon="add" tone="accent" label="Add item" onPress={() => router.push(`/edit/household${kind !== 'all' && HOUSEHOLD_KINDS.some((k) => k.value === kind) ? `?kind=${kind}` : ''}`)} />}>
      {loading && !data ? <SkeletonList /> : !data?.items.length ? (
        <EmptyState icon="home-outline" title="Your home, organized" message="Track appliances, warranties, repairs, cleaning schedules, utilities and inventory." actionLabel="Add first item" onAction={() => router.push('/edit/household')} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.lg }}>
            <Stat label="Due now" value={String(due)} tone={due ? 'warning' : 'success'} icon="alarm-outline" />
            <Stat label="Spent this year" value={money(data.cost)} icon="cash-outline" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
            <Chip label="All" selected={kind === 'all'} onPress={() => setKind('all')} />
            {HOUSEHOLD_KINDS.map((k) => <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />)}
            {categories.map((c) => <Chip key={c} label={`#${c}`} selected={kind === c} onPress={() => setKind(c)} />)}
          </ScrollView>
          {groups.length === 0 ? <EmptyState icon="search-outline" title="Nothing in this category" /> : groups.map((g) => (
            <Section key={g.value} title={g.label}>
              <Card padded={false} style={{ paddingHorizontal: space.lg }}>
                {g.items.map((it, i) => {
                  const n = it.next_due ? daysUntil(it.next_due) : null;
                  const w = it.warranty_expiry ? daysUntil(it.warranty_expiry) : null;
                  return (
                    <ListRow key={it.id} icon={g.icon} iconColor="#A2845E" title={it.name}
                      subtitle={[it.location, it.next_due ? `next ${shortDate(it.next_due)}` : null, w !== null ? (w < 0 ? 'warranty expired' : `warranty to ${shortDate(it.warranty_expiry)}`) : null].filter(Boolean).join(' · ') || null}
                      right={n !== null && n <= 7 ? <Pill label={n < 0 ? 'Overdue' : n === 0 ? 'Today' : `${n}d`} tone={n < 0 ? 'danger' : 'warning'} /> : null}
                      onPress={() => router.push(`/household/${it.id}`)} last={i === g.items.length - 1} />
                  );
                })}
              </Card>
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
}
