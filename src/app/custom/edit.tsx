import { goBack } from '@/lib/nav';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { DateField, SelectField, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, IconButton, Section, Txt } from '@/components/ui';
import { logActivity } from '@/db/activity';
import { db, type CustomField } from '@/db/models';
import { COLOR_OPTIONS, ICON_OPTIONS, recurrenceOptions } from '@/features/options';
import { todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { space } from '@/theme/tokens';

const TYPES = [
  { value: 'number', label: 'Number' }, { value: 'money', label: 'Money' }, { value: 'text', label: 'Text' },
  { value: 'date', label: 'Date' }, { value: 'bool', label: 'Yes / No' },
];

const slug = (s: string, i: number) => (s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'field') + '_' + i;

export default function EditTracker() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string | null>('star-outline');
  const [color, setColor] = useState<string | null>('#0A84FF');
  const [fields, setFields] = useState<CustomField[]>([{ key: 'value_0', label: 'Value', type: 'number' }]);
  const [rule, setRule] = useState<string | null>('none');
  const [time, setTime] = useState<string | null>('20:00');
  const [anchor, setAnchor] = useState<string | null>(todayISO());
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    db.trackers.get(id).then((t) => {
      if (!t) return;
      setName(t.name); setIcon(t.icon); setColor(t.color); setFields(JSON.parse(t.fields || '[]')); setRule(t.reminder_rule ?? 'none'); setTime(t.reminder_time); setAnchor(t.reminder_anchor ?? todayISO());
    });
  }, [id]);

  const save = async () => {
    const clean = fields.filter((f) => f.label.trim());
    if (!name.trim()) return setErr('Give your tracker a name');
    if (!clean.length) return setErr('Add at least one field');
    const labels = clean.map((f) => f.label.trim().toLowerCase());
    if (new Set(labels).size !== labels.length) return setErr('Field names must be unique');
    const rec = { name: name.trim(), icon, color, fields: JSON.stringify(clean.map((f) => ({ ...f, label: f.label.trim() }))), reminder_rule: (rule ?? 'none') as never, reminder_time: time, reminder_anchor: anchor };
    if (id) await db.trackers.update(id, rec);
    else { const nid = await db.trackers.insert(rec); logActivity('created', 'tracker', nid, `Created tracker ${name}`); }
    haptic('success');
    goBack();
  };

  return (
    <Screen back title={id ? 'Edit tracker' : 'New tracker'} keyboard footer={<Button title="Save tracker" onPress={save} />}>
      {err && <Card style={{ marginBottom: space.lg }}><Txt tone="danger">{err}</Txt></Card>}
      <TextField label="Name" value={name} onChangeText={(v) => { setName(v); setErr(null); }} placeholder="e.g. Water intake, Workouts, Medication" />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}><SelectField label="Icon" value={icon} onChange={setIcon} options={ICON_OPTIONS} /></View>
        <View style={{ flex: 1 }}><SelectField label="Color" value={color} onChange={setColor} options={COLOR_OPTIONS} /></View>
      </View>
      <Section title="Fields" action="Add field" onAction={() => setFields([...fields, { key: slug('field', Date.now() % 100000), label: '', type: 'text' }])}>
        {fields.map((f, i) => (
          <Card key={f.key} style={{ marginBottom: space.md }}>
            <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <TextField label={`Field ${i + 1}`} value={f.label} placeholder="e.g. Glasses" onChangeText={(v) => setFields(fields.map((x, j) => (j === i ? { ...x, label: v } : x)))} />
                <SelectField label="Type" value={f.type} onChange={(v) => setFields(fields.map((x, j) => (j === i ? { ...x, type: (v ?? 'text') as CustomField['type'] } : x)))} options={TYPES} />
              </View>
              <IconButton icon="trash-outline" label={`Remove field ${f.label || i + 1}`} tone="plain" color="#FF3B30" onPress={() => {
                if (id) Alert.alert('Remove field?', 'Existing entries keep their stored value but it will no longer be shown.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => setFields(fields.filter((_, j) => j !== i)) }]);
                else setFields(fields.filter((_, j) => j !== i));
              }} />
            </View>
          </Card>
        ))}
      </Section>
      <Section title="Reminder">
        <SelectField label="Remind me" value={rule} onChange={setRule} options={recurrenceOptions.map((o) => (o.value === 'none' ? { ...o, label: 'Off' } : o))} />
        {rule && rule !== 'none' && <>
          <DateField label="Starting" value={anchor} onChange={setAnchor} clearable={false} />
          <DateField mode="time" label="At" value={time} onChange={setTime} clearable={false} />
        </>}
      </Section>
      {id && <Button title="Delete tracker" variant="destructive" icon="trash-outline" onPress={() => Alert.alert('Delete tracker and all entries?', 'This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => { await db.entries.removeWhere('tracker_id = ?', [id]); await db.trackers.remove(id); router.dismissTo('/trackers'); } },
      ])} />}
    </Screen>
  );
}
