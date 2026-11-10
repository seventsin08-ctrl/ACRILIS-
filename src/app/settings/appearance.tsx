import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { SwitchRow } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, Section, Segmented, Txt } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { ACCENTS, type AccentKey, space } from '@/theme/tokens';

export default function Appearance() {
  const s = useSettings();
  const { scheme, colors } = useTheme();
  return (
    <Screen back title="Appearance">
      <Section title="Theme">
        <Segmented value={s.themeMode} onChange={(v) => s.set({ themeMode: v })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        <Txt variant="footnote" tone="secondary" style={{ marginTop: space.sm, marginLeft: 4 }}>“System” follows your phone's light/dark setting automatically.</Txt>
      </Section>
      <Section title="Accent color">
        <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, justifyContent: 'space-between' }}>
          {(Object.keys(ACCENTS) as AccentKey[]).map((k) => (
            <Pressable key={k} onPress={() => { haptic('selection'); s.set({ accent: k }); }} accessibilityRole="radio" accessibilityState={{ checked: s.accent === k }} accessibilityLabel={ACCENTS[k].label}
              style={{ alignItems: 'center', gap: 6, width: 64 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: ACCENTS[k][scheme], alignItems: 'center', justifyContent: 'center', borderWidth: s.accent === k ? 3 : 0, borderColor: colors.surface }}>
                {s.accent === k && <Ionicons name="checkmark" size={20} color={k === 'graphite' && scheme === 'dark' ? '#000' : '#fff'} />}
              </View>
              <Txt variant="caption">{ACCENTS[k].label}</Txt>
            </Pressable>
          ))}
        </Card>
      </Section>
      <Section title="Motion & feedback">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label="Animations" subtitle="Spring transitions and card entrances" value={s.animations} onChange={(v) => s.set({ animations: v })} />
          <SwitchRow label="Haptic feedback" value={s.haptics} onChange={(v) => s.set({ haptics: v })} last />
        </Card>
        <Txt variant="footnote" tone="secondary" style={{ marginTop: space.lg, marginBottom: space.sm, marginLeft: 4 }}>Reduce motion</Txt>
        <Segmented value={s.reduceMotion} onChange={(v) => s.set({ reduceMotion: v })} options={[{ value: 'system', label: 'Follow system' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} />
      </Section>
    </Screen>
  );
}
