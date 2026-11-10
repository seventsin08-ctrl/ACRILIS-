import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { TabBar } from '@/components/TabBar';
import { useAuth } from '@/stores/auth';

export default function TabsLayout() {
  const recovery = useAuth((s) => s.passwordRecovery);
  useEffect(() => { if (recovery) router.push('/settings/password?recovery=1'); }, [recovery]);
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="finances" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="trackers" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
