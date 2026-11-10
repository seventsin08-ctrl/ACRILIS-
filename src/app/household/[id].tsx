import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, IconButton, ListRow, Pill, Section, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { HOUSEHOLD_KINDS } from '@/features/options';
import { date, money, shortDate, useFormatDeps } from '@/lib/format';
import { daysUntil, relativeDay } from '@/lib/dates';
import { space } from '@/theme/tokens';

export default function HouseholdDetail() {
  useFormatDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading } = useLiveQuery(async () => ({
    it: await db.household.get(id),
    logs: await db.householdLogs.list({ where: 'item_id = ?', params: [id], orderBy: 'date DESC' }),
  }), ['household_items', 'household_logs'], [id]);
  if (loading && !data) return <Screen back><SkeletonList /></Screen>;
  if (!data?.it) return <Screen back><EmptyState icon="home-outline" title="Item not found" /></Screen>;
  const { it, logs } = data;
  const kind = HOUSEHOLD_KINDS.find((k) => k.value === it.kind);
  const n = it.next_due ? daysUntil(it.next_due) : null;
  const total = logs.reduce((s, l) => s + (l.cost ?? 0), 0);
  return (
    <Screen back right={<IconButton icon="create-outline" label="Edit" onPress={() => router.push(`/edit/household?id=${it.id}`)} />}>
      {it.photo_uri && <Image source={{ uri: it.photo_uri }} style={{ width: '100%', height: 180, borderRadius: 22, marginBottom: space.lg }} contentFit="cover" />}
      <Txt variant="title">{it.name}</Txt>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm, marginBottom: space.xl, flexWrap: 'wrap' }}>
        <Pill label={kind?.label ?? it.kind} icon={kind?.icon} />
        {it.category && <Pill label={`#${it.category}`} />}
        {n !== null && <Pill label={n < 0 ? 'Overdue' : `Due ${relativeDay(it.next_due!) || shortDate(it.next_due)}`} tone={n < 0 ? 'danger' : n <= 7 ? 'warning' : 'neutral'} />}
      </View>
      {(it.interval_days || it.next_due) && <Button title="Mark done / log maintenance" icon="checkmark-done-outline" onPress={() => router.push(`/edit/household_log?item_id=${it.id}`)} style={{ marginBottom: space.xxl }} />}
      <Section title="Details">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {[
            ['Location', it.location], ['Brand', it.brand], ['Model', it.model], ['Serial', it.serial], ['Quantity', it.quantity?.toString()],
            ['Purchased', it.purchase_date ? date(it.purchase_date) : null], ['Price', it.purchase_price ? money(it.purchase_price) : null],
            ['Warranty until', it.warranty_expiry ? date(it.warranty_expiry) : null], ['Repeats every', it.interval_days ? `${it.interval_days} days` : null],
            ['Last done', it.last_done ? date(it.last_done) : null], ['Next due', it.next_due ? date(it.next_due) : null],
          ].filter(([, v]) => v).map(([k, v], i, arr) => <ListRow key={k} title={k!} value={v} last={i === arr.length - 1 && !it.notes} />)}
          {it.notes && <ListRow title="Notes" subtitle={it.notes} last />}
        </Card>
      </Section>
      <Section title={`Maintenance log${total ? ' · ' + money(total) : ''}`} action="Add" onAction={() => router.push(`/edit/household_log?item_id=${it.id}`)}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {logs.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>No entries yet.</Txt> : logs.map((l, i) => (
            <ListRow key={l.id} title={shortDate(l.date)} subtitle={l.notes} value={l.cost ? money(l.cost) : null} onPress={() => router.push(`/edit/household_log?id=${l.id}&item_id=${it.id}`)} last={i === logs.length - 1} />
          ))}
        </Card>
      </Section>
      <Button title="Related documents" icon="folder-open-outline" variant="tinted" onPress={() => router.push(`/documents?linked_type=household&linked_id=${it.id}`)} />
    </Screen>
  );
}
