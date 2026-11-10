import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { SwitchRow } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, ListRow, Section, Segmented, Txt } from '@/components/ui';
import { authenticate, biometricsAvailable, useLock } from '@/stores/lock';
import { useAuth } from '@/stores/auth';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

export default function Security() {
  const s = useSettings();
  const user = useAuth((x) => x.user);
  const [bio, setBio] = useState<{ available: boolean; label: string } | null>(null);
  useEffect(() => { biometricsAvailable().then(setBio); }, []);

  return (
    <Screen back title="Security">
      <Section>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label={`Unlock with ${bio?.label ?? 'biometrics'}`} subtitle={bio && !bio.available ? 'Set up Face ID or a fingerprint in your phone settings first. Device passcode is used as fallback.' : 'Device passcode works as a fallback'}
            value={s.biometricLock} disabled={!bio?.available && !s.biometricLock} last
            onChange={async (v) => {
              const ok = await authenticate(v ? 'Turn on app lock' : 'Turn off app lock');
              if (!ok) return Alert.alert('Not changed', 'Authentication was cancelled or failed.');
              s.set({ biometricLock: v });
            }} />
        </Card>
      </Section>
      {s.biometricLock && (
        <Section title="Require unlock">
          <Segmented value={String(s.lockAfterSeconds) as '0' | '60' | '300' | '900'} onChange={(v) => s.set({ lockAfterSeconds: Number(v) })}
            options={[{ value: '0', label: 'Immediately' }, { value: '60', label: '1 min' }, { value: '300', label: '5 min' }, { value: '900', label: '15 min' }]} />
          <Txt variant="footnote" tone="secondary" style={{ marginTop: space.sm, marginLeft: 4 }}>How long ACRILIS can stay in the background before asking again. Choosing a longer time is how you mark this phone as a trusted device.</Txt>
          <Card padded={false} style={{ paddingHorizontal: space.lg, marginTop: space.lg }}><ListRow title="Lock now" icon="lock-closed-outline" onPress={() => useLock.getState().lockNow()} last /></Card>
        </Section>
      )}
      <Section title="Session">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow title="Account type" value={user?.mode === 'cloud' ? 'Cloud account' : 'Device only'} />
          <ListRow title="Session storage" value="Device keychain / keystore" last />
        </Card>
        <Txt variant="footnote" tone="secondary" style={{ marginTop: space.sm, marginLeft: 4 }}>
          Cloud sessions refresh automatically while you use the app. If a session expires or is revoked you'll be asked to sign in again — your on-device data is kept. Changing your password or deleting your account requires your current password.
        </Txt>
      </Section>
    </Screen>
  );
}
