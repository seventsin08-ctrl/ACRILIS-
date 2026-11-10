import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, IconButton, ListRow, Txt } from '@/components/ui';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { DEFAULT_DASHBOARD, type DashboardCard, useSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';
import { Switch } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

const LABEL: Record<DashboardCard, Parameters<ReturnType<typeof useT>>[0]> = {
  suggestions: 'recommendations', priorities: 'todaysPriorities', overdue: 'overdueTasks', bills: 'billsDueSoon', spending: 'monthlySpending',
  savings: 'savingsProgress', appointments: 'upcomingAppointments', vehicles: 'vehicleReminders', groceries: 'groceryShopping', household: 'household',
  birthdays: 'birthdaysEvents', transactions: 'recentTransactions', activity: 'recentActivity',
};

export default function DashboardSettings() {
  const t = useT();
  const { colors } = useTheme();
  const dash = useSettings((s) => s.dashboard);
  const set = useSettings((s) => s.set);
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= dash.length) return;
    const next = [...dash];
    [next[i], next[j]] = [next[j], next[i]];
    haptic('selection');
    set({ dashboard: next });
  };
  return (
    <Screen back title="Dashboard" subtitle="Choose which cards appear on Home and in what order.">
      <Card padded={false} style={{ paddingHorizontal: space.lg }}>
        {dash.map((c, i) => (
          <ListRow key={c.id} title={t(LABEL[c.id])} last={i === dash.length - 1} chevron={false}
            right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <IconButton icon="chevron-up" label={`Move ${t(LABEL[c.id])} up`} tone="plain" size={34} onPress={() => move(i, -1)} />
              <IconButton icon="chevron-down" label={`Move ${t(LABEL[c.id])} down`} tone="plain" size={34} onPress={() => move(i, 1)} />
              <Switch value={c.visible} onValueChange={(v) => set({ dashboard: dash.map((x) => (x.id === c.id ? { ...x, visible: v } : x)) })} trackColor={{ true: colors.success, false: colors.fill }} accessibilityLabel={`Show ${t(LABEL[c.id])}`} />
            </View>} />
        ))}
      </Card>
      <Button title="Reset to default" variant="plain" style={{ marginTop: space.lg }} onPress={() => set({ dashboard: DEFAULT_DASHBOARD })} />
      <Txt variant="footnote" tone="secondary">Cards with nothing to show (e.g. no overdue tasks) stay hidden automatically.</Txt>
    </Screen>
  );
}
