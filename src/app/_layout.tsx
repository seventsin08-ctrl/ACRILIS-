import * as Linking from 'expo-linking';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockScreen } from '@/components/LockScreen';
import { Logo } from '@/components/Logo';
import { setDriverFactory, getDriver } from '@/db/driver';
import { createExpoDriver } from '@/db/expoDriver';
import { migrate } from '@/db/migrations';
import { onUserReady } from '@/services/bootstrap';
import { useAuth } from '@/stores/auth';
import { startLockWatcher, useLock } from '@/stores/lock';
import { useSettings } from '@/stores/settings';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { Button, Txt } from '@/components/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});
setDriverFactory(() => createExpoDriver());

function Root() {
  const { colors, scheme } = useTheme();
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const sessionExpired = useAuth((s) => s.sessionExpired);
  const locked = useLock((s) => s.locked);
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<Error | null>(null);
  const hydrated = useSettingsHydrated();

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await migrate(await getDriver());
        if (!alive) return;
        setDbReady(true);
        await useAuth.getState().init();
      } catch (e) {
        if (alive) setDbError(e as Error);
      }
    })();
    return () => { alive = false; };
  }, [attempt]);
  useEffect(() => { if (hydrated) startLockWatcher(); }, [hydrated]);
  useEffect(() => { SystemUI.setBackgroundColorAsync(colors.background).catch(() => {}); }, [colors.background]);
  useEffect(() => {
    if (status !== 'loading' && hydrated) SplashScreen.hideAsync().catch(() => {});
  }, [status, hydrated]);
  const userId = user?.id;
  useEffect(() => { if (status === 'signedIn' && userId) onUserReady(userId); }, [status, userId]);

  // Email verification / password reset deep links
  useEffect(() => {
    const handle = (url: string | null) => {
      if (url && url.includes('auth-callback')) useAuth.getState().handleAuthUrl(url).catch((e) => Alert.alert('Link problem', (e as Error).message));
    };
    Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (sessionExpired) {
      Alert.alert('Session expired', 'For your security, please sign in again. Your on-device data is safe.', [{ text: 'OK', onPress: () => useAuth.getState().ackSessionExpired() }]);
    }
  }, [sessionExpired]);

  if (dbError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: colors.background }}>
        <Txt variant="title2">Couldn't open your data</Txt>
        <Txt tone="secondary" align="center">{dbError.message}</Txt>
        <Button title="Try again" onPress={() => { setDbError(null); setAttempt((n) => n + 1); }} />
      </View>
    );
  }
  if (!dbReady || status === 'loading' || !hydrated) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><Logo size={88} /></View>;
  }

  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'default' }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="quick-add" options={{ presentation: 'transparentModal', animation: 'fade' }} />
          <Stack.Screen name="edit/[entity]" options={{ presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      {signedIn && locked && <LockScreen />}
    </>
  );
}

function useSettingsHydrated() {
  const [h, setH] = useState(useSettings.persist.hasHydrated());
  useEffect(() => {
    const off = useSettings.persist.onFinishHydration(() => setH(true));
    // hydration may have finished between the first render and this subscription
    if (useSettings.persist.hasHydrated()) Promise.resolve().then(() => setH(true));
    return off;
  }, []);
  return h;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <Root />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
