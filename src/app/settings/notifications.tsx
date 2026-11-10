import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { DateField, NumberField, SwitchRow } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, ListRow, Section, Txt } from '@/components/ui';
import { permissionStatus, requestPermission, rescheduleAll, sendTest } from '@/services/notifications';
import { previewSound, SOUNDS, stopPreview } from '@/services/sounds';
import { NOTIFICATION_CATEGORIES, useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function NotificationSettings() {
  const s = useSettings();
  const { colors } = useTheme();
  const [perm, setPerm] = useState<{ granted: boolean; canAskAgain: boolean } | null>(null);
  const [days, setDays] = useState(String(s.billReminderDays));
  useEffect(() => { permissionStatus().then(setPerm).catch(() => {}); return () => stopPreview(); }, []);

  return (
    <Screen back title="Notifications">
      <Section>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label="Reminders" subtitle="Bills, maintenance, tasks, events, warranties" value={s.notificationsEnabled} onChange={(v) => s.set({ notificationsEnabled: v })} />
          <ListRow title="System permission" detail={perm ? (perm.granted ? 'Allowed' : 'Not allowed') : '…'} valueTone={perm?.granted ? 'success' : 'warning'}
            onPress={async () => {
              if (perm?.granted || !perm?.canAskAgain) return Linking.openSettings();
              const ok = await requestPermission(); setPerm({ granted: ok, canAskAgain: perm.canAskAgain && !ok }); if (ok) rescheduleAll();
            }} last />
        </Card>
        <Button title="Send a test notification" variant="tinted" icon="paper-plane-outline" style={{ marginTop: space.md }} onPress={async () => {
          if (!perm?.granted) return Alert.alert('Allow notifications first');
          await sendTest(); Alert.alert('Sent', 'A test notification will arrive in about 3 seconds. Lock the screen or leave the app to see it as a banner.');
        }} />
      </Section>

      <Section title="Sound">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {[{ id: 'system', label: 'System default' }, { id: 'silent', label: 'Silent' }, ...SOUNDS].map((snd, i, arr) => (
            <ListRow key={snd.id} title={snd.label} chevron={false} last={i === arr.length - 1}
              left={<Ionicons name={s.sound === snd.id ? 'radio-button-on' : 'radio-button-off'} size={22} color={s.sound === snd.id ? colors.accent : colors.textTertiary} />}
              right={'asset' in snd ? <Ionicons name="play-circle-outline" size={24} color={colors.accent} accessibilityLabel={`Preview ${snd.label}`} /> : null}
              onPress={() => { s.set({ sound: snd.id }); if ('asset' in snd) previewSound(snd.id); }} />
          ))}
        </Card>
        <Txt variant="footnote" tone="secondary" style={{ marginTop: space.sm, marginLeft: 4 }}>
          All 20 tones are original sounds bundled with ACRILIS. {Platform.OS === 'android' ? 'On Android each sound uses its own notification channel; you can also fine-tune channels in system settings.' : 'iOS plays the selected tone for reminders; Focus modes and the silent switch still apply.'} Custom tones work in installed builds, not in Expo Go.
        </Txt>
      </Section>

      <Section title="Delivery">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label="Vibration" value={s.vibration} onChange={(v) => s.set({ vibration: v })} subtitle={Platform.OS === 'ios' ? 'iOS controls vibration in Settings › Sounds & Haptics' : undefined} />
          <SwitchRow label="Quiet hours" subtitle="Reminders that fall inside are moved to the end of quiet hours" value={s.quietHoursEnabled} onChange={(v) => s.set({ quietHoursEnabled: v })} last />
        </Card>
        {s.quietHoursEnabled && <Card style={{ marginTop: space.md, paddingBottom: 0 }}>
          <DateField mode="time" label="Quiet from" value={s.quietStart} onChange={(v) => v && s.set({ quietStart: v })} clearable={false} />
          <DateField mode="time" label="Until" value={s.quietEnd} onChange={(v) => v && s.set({ quietEnd: v })} clearable={false} />
        </Card>}
      </Section>

      <Section title="Reminder preferences">
        <Card style={{ paddingBottom: 0 }}>
          <DateField mode="time" label="Default reminder time" value={s.defaultReminderTime} onChange={(v) => v && s.set({ defaultReminderTime: v })} clearable={false} hint="Used for bills, all-day events and maintenance" />
          <NumberField label="Remind about bills (days before due)" value={days} onChange={(v) => { setDays(v); const n = parseInt(v, 10); if (Number.isFinite(n) && n >= 0 && n <= 60) s.set({ billReminderDays: n }); }} hint="Each bill can override this" />
        </Card>
      </Section>

      <Section title="Categories">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {NOTIFICATION_CATEGORIES.map((c, i) => (
            <SwitchRow key={c.id} label={c.label} value={s.categoryEnabled[c.id] !== false} onChange={(v) => s.set({ categoryEnabled: { ...s.categoryEnabled, [c.id]: v } })} last={i === NOTIFICATION_CATEGORIES.length - 1} />
          ))}
        </Card>
      </Section>
    </Screen>
  );
}
