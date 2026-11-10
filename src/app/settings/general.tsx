import React from 'react';
import { Linking } from 'react-native';
import { SelectField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, ListRow, Section, Segmented, Txt } from '@/components/ui';
import { LANGUAGES } from '@/i18n';
import { formatDateWith, todayISO } from '@/lib/dates';
import { type DateFormat, useSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

export default function General() {
  const s = useSettings();
  const fmts: DateFormat[] = ['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd'];
  return (
    <Screen back title="General">
      <SelectField label="Language" value={s.language} onChange={(v) => v && s.set({ language: v as 'en' | 'fil' })} options={LANGUAGES.map((l) => ({ value: l.value, label: l.label }))}
        hint="Filipino translates navigation, greetings, section titles and common actions; other text stays in English." />
      <SelectField label="Date format" value={s.dateFormat} onChange={(v) => v && s.set({ dateFormat: v as DateFormat })} options={fmts.map((f) => ({ value: f, label: `${formatDateWith(todayISO(), f)}  (${f})` }))} />
      <Section title="Time format">
        <Segmented value={s.timeFormat} onChange={(v) => s.set({ timeFormat: v })} options={[{ value: '12h', label: '12-hour (2:30 PM)' }, { value: '24h', label: '24-hour (14:30)' }]} />
      </Section>
      <Section title="Accessibility">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow title="Text size" subtitle="ACRILIS follows your system text size (up to 160%)." />
          <ListRow title="Screen reader" subtitle="Controls are labelled for VoiceOver and TalkBack." />
          <ListRow title="Reduce motion" subtitle="Settings › Appearance, or your system setting." />
          <ListRow title="Open system accessibility settings" onPress={() => Linking.openSettings()} last />
        </Card>
      </Section>
      <Txt variant="footnote" tone="secondary">Currency is set in Settings › Finance.</Txt>
    </Screen>
  );
}
