import { BlurView } from 'expo-blur';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '@/stores/auth';
import { useLock } from '@/stores/lock';
import { useTheme } from '@/theme/ThemeProvider';
import { Logo } from './Logo';
import { Button, Txt } from './ui';

/** Covers the app (and blurs content in the app switcher) until biometrics/passcode succeed. */
export function LockScreen() {
  const { colors, scheme } = useTheme();
  const unlock = useLock((s) => s.unlock);
  const name = useAuth((s) => s.user?.name);
  useEffect(() => { unlock(); }, [unlock]);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 1000 }]} accessibilityViewIsModal>
      <BlurView intensity={60} tint={scheme} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, opacity: 0.85 }]} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 }}>
        <Logo size={84} />
        <Txt variant="title">ACRILIS is locked</Txt>
        <Txt tone="secondary" align="center">{name ? `Welcome back, ${name}.` : 'Welcome back.'} Unlock to continue.</Txt>
        <Button title="Unlock" icon="lock-open-outline" onPress={unlock} style={{ alignSelf: 'stretch', marginTop: 12 }} />
        <Button title="Sign out" variant="plain" onPress={() => { useLock.setState({ locked: false }); useAuth.getState().signOut(); }} />
      </View>
    </View>
  );
}
