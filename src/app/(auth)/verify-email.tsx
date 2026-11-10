import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

export default function VerifyEmail() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [busy, setBusy] = useState(false);
  return (
    <Screen back>
      <EmptyState icon="mail-outline" title="Verify your email" message={`We sent a confirmation link to ${email ?? 'your inbox'}. Open it on this phone to activate your account, then sign in.`} />
      <Button title="Resend email" variant="tinted" loading={busy} onPress={async () => {
        setBusy(true);
        try { await useAuth.getState().resendVerification(); Alert.alert('Sent', 'A new verification email is on its way.'); }
        catch (e) { Alert.alert('Could not resend', (e as Error).message); } finally { setBusy(false); }
      }} />
      <Button title="Go to sign in" variant="plain" style={{ marginTop: space.md }} onPress={() => router.replace('/(auth)/sign-in')} />
    </Screen>
  );
}
