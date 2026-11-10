import Constants from 'expo-constants';
import React from 'react';
import { Platform, View } from 'react-native';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Card, ListRow, Txt } from '@/components/ui';
import { LATEST_VERSION } from '@/db/migrations';
import { cloudAvailable } from '@/stores/auth';
import { space } from '@/theme/tokens';

export default function About() {
  return (
    <Screen back>
      <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.xxl }}>
        <Logo size={96} />
        <Txt variant="title">ACRILIS</Txt>
        <Txt tone="secondary">Your personal OS</Txt>
      </View>
      <Card padded={false} style={{ paddingHorizontal: space.lg }}>
        <ListRow title="Version" value={Constants.expoConfig?.version ?? '1.0.0'} />
        <ListRow title="Platform" value={`${Platform.OS} ${Platform.Version}`} />
        <ListRow title="Database schema" value={`v${LATEST_VERSION}`} />
        <ListRow title="Cloud sync" value={cloudAvailable ? 'Configured' : 'Not configured'} />
        <ListRow title="Notification sounds" value="20 original tones" last />
      </Card>
      <Txt variant="footnote" tone="secondary" style={{ marginTop: space.lg }}>
        Built with Expo, React Native, SQLite and Supabase. Notification sounds are original synthesized tones created for ACRILIS. Icons: Ionicons (MIT).
      </Txt>
    </Screen>
  );
}
