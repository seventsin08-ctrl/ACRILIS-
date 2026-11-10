import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Alert, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card, ListRow, Section, Txt } from '@/components/ui';
import { useT } from '@/i18n';
import { dateTime, useFormatDeps } from '@/lib/format';
import { ACCENTS } from '@/theme/tokens';
import { resetBootstrap } from '@/services/bootstrap';
import { useAuth } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function Settings() {
  const t = useT();
  useFormatDeps();
  const { colors } = useTheme();
  const user = useAuth((s) => s.user);
  const s = useSettings();
  return (
    <Screen tabs title={t('settings')}>
      <Card onPress={() => router.push('/settings/profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.xxl }}>
        {user?.avatarUri ? <Image source={{ uri: user.avatarUri }} style={{ width: 60, height: 60, borderRadius: 30 }} /> : (
          <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.inverse, alignItems: 'center', justifyContent: 'center' }}>
            <Txt variant="title" tone="inverse">{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</Txt>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Txt variant="headline">{user?.name}</Txt>
          <Txt variant="footnote" tone="secondary">{user?.mode === 'cloud' ? user.email : 'Device-only profile'}</Txt>
        </View>
      </Card>

      <Section title={t('account')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="person-circle-outline" title="Profile" subtitle="Name, photo, email" onPress={() => router.push('/settings/profile')} />
          {user?.mode === 'cloud' && <ListRow icon="key-outline" title="Password" onPress={() => router.push('/settings/password')} />}
          <ListRow icon="finger-print-outline" iconColor={colors.success} title="Security & biometrics" detail={s.biometricLock ? 'On' : 'Off'} onPress={() => router.push('/settings/security')} />
          <ListRow icon="log-out-outline" iconColor={colors.danger} title={t('signOut')} chevron={false} last onPress={() => Alert.alert('Sign out?', user?.mode === 'local' ? 'Your device-only data stays on this phone and will be here when you continue again.' : 'Your data stays on this device. Unsynced changes will sync next time you sign in.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { resetBootstrap(); useAuth.getState().signOut(); } },
          ])} />
        </Card>
      </Section>

      <Section title={t('appearance')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="contrast-outline" title="Theme" detail={{ system: 'System', light: 'Light', dark: 'Dark' }[s.themeMode]} onPress={() => router.push('/settings/appearance')} />
          <ListRow icon="color-palette-outline" iconColor={colors.accent} title="Accent color" detail={ACCENTS[s.accent].label} onPress={() => router.push('/settings/appearance')} />
          <ListRow icon="grid-outline" title="Dashboard" subtitle="Reorder and hide cards" onPress={() => router.push('/settings/dashboard')} last />
        </Card>
      </Section>

      <Section title={t('notifications')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="notifications-outline" iconColor="#FF375F" title="Reminders & sounds" detail={s.notificationsEnabled ? s.sound.replace(/_/g, ' ') : 'Off'} onPress={() => router.push('/settings/notifications')} />
          <ListRow icon="moon-outline" iconColor="#5E5CE6" title="Quiet hours" detail={s.quietHoursEnabled ? `${s.quietStart}–${s.quietEnd}` : 'Off'} onPress={() => router.push('/settings/notifications')} last />
        </Card>
      </Section>

      <Section title={t('finance')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="cash-outline" iconColor={colors.success} title="Currency & financial month" detail={`${s.currency} · day ${s.financialMonthStartDay}`} onPress={() => router.push('/settings/finance')} />
          <ListRow icon="pie-chart-outline" iconColor="#FF9F0A" title="Budgets & categories" onPress={() => router.push('/finance/budgets')} last />
        </Card>
      </Section>

      <Section title={t('dataPrivacy')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="cloud-outline" iconColor={colors.info} title="Sync & backup" detail={user?.mode === 'cloud' ? (s.lastSyncAt ? `Synced ${dateTime(s.lastSyncAt)}` : 'Not synced yet') : 'Device only'} onPress={() => router.push('/settings/data')} />
          <ListRow icon="download-outline" title="Export, import & reports" onPress={() => router.push('/settings/data')} />
          <ListRow icon="eye-off-outline" title="Privacy" detail={s.hideBalances ? 'Balances hidden' : undefined} onPress={() => router.push('/settings/data')} last />
        </Card>
      </Section>

      <Section title={t('general')}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="language-outline" title="Language & formats" detail={s.language === 'fil' ? 'Filipino' : 'English'} onPress={() => router.push('/settings/general')} />
          <ListRow icon="accessibility-outline" title="Accessibility" onPress={() => router.push('/settings/general')} />
          <ListRow icon="help-circle-outline" title="Help" onPress={() => router.push('/settings/help')} />
          <ListRow icon="information-circle-outline" title="About ACRILIS" onPress={() => router.push('/settings/about')} last />
        </Card>
      </Section>
    </Screen>
  );
}
