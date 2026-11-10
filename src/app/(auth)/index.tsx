import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { TextField } from '@/components/fields';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Appear, Button, Txt } from '@/components/ui';
import { cloudAvailable, useAuth } from '@/stores/auth';
import { space } from '@/theme/tokens';

export default function Welcome() {
  const [localOpen, setLocalOpen] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.lg }}>
        <Appear><Logo size={112} /></Appear>
        <Appear index={1}><Txt variant="largeTitle" align="center">ACRILIS</Txt></Appear>
        <Appear index={2}>
          <Txt tone="secondary" align="center" style={{ maxWidth: 300 }}>
            Your personal OS — money, bills, vehicles, groceries, schedule and documents in one calm place.
          </Txt>
        </Appear>
      </View>
      <Appear index={3} style={{ gap: space.md, paddingBottom: space.xxxl }}>
        {cloudAvailable ? (
          <>
            <Button title="Create account" onPress={() => router.push('/(auth)/sign-up')} variant="inverse" />
            <Button title="Sign in" onPress={() => router.push('/(auth)/sign-in')} variant="tinted" />
          </>
        ) : (
          <Txt variant="footnote" tone="secondary" align="center">
            Cloud accounts aren't configured in this build (see README → Supabase). You can use ACRILIS on this device only.
          </Txt>
        )}
        <Button title="Use on this device only" variant="plain" onPress={() => setLocalOpen(true)} />
      </Appear>
      <Sheet visible={localOpen} onClose={() => setLocalOpen(false)} title="Device-only profile">
        <Txt tone="secondary" style={{ marginBottom: space.lg }}>
          Your data stays on this phone and is not backed up to the cloud. You can export backups anytime and turn on Face ID / fingerprint lock in Settings.
        </Txt>
        <TextField label="Your name" value={name} onChangeText={setName} placeholder="e.g. Alex" autoFocus returnKeyType="done" />
        <Button title="Continue" loading={busy} onPress={async () => {
          setBusy(true);
          try { await useAuth.getState().continueLocal(name); } catch (e) { Alert.alert('Error', (e as Error).message); } finally { setBusy(false); }
        }} />
      </Sheet>
    </Screen>
  );
}
