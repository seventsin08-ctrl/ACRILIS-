import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Bars } from '@/components/charts';
import { DateField, MoneyField, NumberField, SwitchRow, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, EmptyState, IconButton, IconTile, ListRow, Section, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db, type CustomField } from '@/db/models';
import { date, money, shortDate, useFormatDeps } from '@/lib/format';
import { addDaysISO, todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { minorToInput, parseToMinor } from '@/lib/money';
import { getSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

type Vals = Record<string, string | boolean | null>;

function display(f: CustomField, v: unknown) {
  if (v === null || v === undefined || v === '') return '—';
  if (f.type === 'money') return money(Number(v));
  if (f.type === 'bool') return v ? 'Yes' : 'No';
  if (f.type === 'date') return date(String(v));
  return String(v);
}

export default function TrackerDetail() {
  useFormatDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [edit, setEdit] = useState<{ id?: string; date: string; notes: string; vals: Vals } | null>(null);
  const { data, loading } = useLiveQuery(async () => ({
    t: await db.trackers.get(id),
    entries: await db.entries.list({ where: 'tracker_id = ?', params: [id], orderBy: 'date DESC, created_at DESC' }),
  }), ['custom_trackers', 'custom_entries'], [id]);

  if (loading && !data) return <Screen back><SkeletonList /></Screen>;
  if (!data?.t) return <Screen back><EmptyState icon="grid-outline" title="Tracker not found" /></Screen>;
  const { t, entries } = data;
  const fields: CustomField[] = JSON.parse(t.fields || '[]');
  const numeric = fields.find((f) => f.type === 'number' || f.type === 'money');
  const parsed = entries.map((e) => ({ ...e, v: JSON.parse(e.data || '{}') as Record<string, unknown> }));
  const days = Array.from({ length: 7 }).map((_, i) => addDaysISO(todayISO(), i - 6));
  const cur = getSettings().currency;

  const open = (e?: (typeof parsed)[number]) => {
    const vals: Vals = {};
    for (const f of fields) {
      const raw = e?.v[f.key];
      vals[f.key] = f.type === 'bool' ? !!raw : raw === undefined || raw === null ? null : f.type === 'money' ? minorToInput(Number(raw), cur) : String(raw);
    }
    setEdit({ id: e?.id, date: e?.date ?? todayISO(), notes: e?.notes ?? '', vals });
  };

  const save = async () => {
    if (!edit) return;
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      const v = edit.vals[f.key];
      if (f.type === 'number') { if (v !== null && v !== '' && !Number.isFinite(Number(v))) return Alert.alert(`${f.label}: enter a number`); out[f.key] = v === null || v === '' ? null : Number(v); }
      else if (f.type === 'money') out[f.key] = v ? parseToMinor(String(v), cur) : null;
      else out[f.key] = v;
    }
    const rec = { tracker_id: t.id, date: edit.date, data: JSON.stringify(out), notes: edit.notes || null };
    if (edit.id) await db.entries.update(edit.id, rec); else await db.entries.insert(rec);
    haptic('success');
    setEdit(null);
  };

  return (
    <Screen back right={<IconButton icon="settings-outline" label="Edit tracker" onPress={() => router.push(`/custom/edit?id=${t.id}`)} />}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', marginBottom: space.xl }}>
        <IconTile icon={(t.icon ?? 'star-outline') as never} color={t.color ?? undefined} size={52} />
        <View style={{ flex: 1 }}><Txt variant="title">{t.name}</Txt><Txt tone="secondary">{entries.length} entries</Txt></View>
      </View>
      <Button title="Add entry" icon="add" onPress={() => open()} style={{ marginBottom: space.xl }} />
      {numeric && (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
            <Stat label={`${numeric.label} · last 7 days`} value={(() => { const s = parsed.filter((e) => e.date >= days[0]).reduce((a, e) => a + (Number(e.v[numeric.key]) || 0), 0); return numeric.type === 'money' ? money(s) : String(Math.round(s * 100) / 100); })()} />
            <Stat label="All-time total" value={(() => { const s = parsed.reduce((a, e) => a + (Number(e.v[numeric.key]) || 0), 0); return numeric.type === 'money' ? money(s, { compact: true }) : String(Math.round(s * 100) / 100); })()} />
          </View>
          <Card style={{ marginBottom: space.xl }}>
            <Bars data={days.map((d) => ({ label: d.slice(8), values: [parsed.filter((e) => e.date === d).reduce((a, e) => a + (Number(e.v[numeric.key]) || 0), 0)] }))} series={[{ label: numeric.label, color: t.color ?? '#0A84FF' }]} height={110} />
          </Card>
        </>
      )}
      <Section title="Entries">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {parsed.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>No entries yet.</Txt> : parsed.map((e, i) => (
            <ListRow key={e.id} title={shortDate(e.date)} subtitle={fields.map((f) => `${f.label}: ${display(f, e.v[f.key])}`).join(' · ') + (e.notes ? ` · ${e.notes}` : '')}
              onPress={() => open(e)} onLongPress={() => Alert.alert('Delete entry?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => db.entries.remove(e.id) }])}
              accessibilityHint="Long press to delete" last={i === parsed.length - 1} />
          ))}
        </Card>
      </Section>
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit entry' : 'New entry'}>
        {edit && <>
          <DateField label="Date" value={edit.date} onChange={(v) => setEdit({ ...edit, date: v ?? todayISO() })} clearable={false} />
          {fields.map((f) => {
            const v = edit.vals[f.key];
            const setV = (nv: string | boolean | null) => setEdit({ ...edit, vals: { ...edit.vals, [f.key]: nv } });
            if (f.type === 'number') return <NumberField key={f.key} label={f.label} value={(v as string) ?? ''} onChange={setV} decimals />;
            if (f.type === 'money') return <MoneyField key={f.key} label={f.label} value={(v as string) ?? ''} onChange={setV} />;
            if (f.type === 'date') return <DateField key={f.key} label={f.label} value={(v as string) ?? null} onChange={setV} />;
            if (f.type === 'bool') return <Card key={f.key} padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}><SwitchRow label={f.label} value={!!v} onChange={setV} last /></Card>;
            return <TextField key={f.key} label={f.label} value={(v as string) ?? ''} onChangeText={setV} />;
          })}
          <TextField label="Notes" value={edit.notes} onChangeText={(n) => setEdit({ ...edit, notes: n })} />
          <Button title="Save entry" onPress={save} />
        </>}
      </Sheet>
    </Screen>
  );
}
