import { Ionicons } from '@expo/vector-icons';
import type { Tabs } from 'expo-router';
import React from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { TAB_BAR_HEIGHT } from './Screen';

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, [React.ComponentProps<typeof Ionicons>['name'], React.ComponentProps<typeof Ionicons>['name']]> = {
  index: ['home-outline', 'home'],
  finances: ['wallet-outline', 'wallet'],
  calendar: ['calendar-outline', 'calendar'],
  trackers: ['grid-outline', 'grid'],
  settings: ['settings-outline', 'settings'],
};
const LABEL: Record<string, 'home' | 'finances' | 'calendar' | 'trackers' | 'settings'> = { index: 'home', finances: 'finances', calendar: 'calendar', trackers: 'trackers', settings: 'settings' };

/** Floating pill tab bar: active tab expands into a labelled capsule. Sits above the home indicator. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { width } = useWindowDimensions();
  const compact = width < 370;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12), alignItems: 'center' }}>
      <View accessibilityRole="tablist" style={{
        flexDirection: 'row', alignItems: 'center', height: TAB_BAR_HEIGHT, paddingHorizontal: compact ? 6 : 8, borderRadius: TAB_BAR_HEIGHT / 2,
        backgroundColor: colors.tabBar, gap: compact ? 0 : 2, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12,
        maxWidth: '94%',
      }}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const [off, on] = ICONS[route.name] ?? ['ellipse-outline', 'ellipse'];
          const label = t(LABEL[route.name] ?? 'home');
          return (
            <Animated.View key={route.key} layout={reduceMotion ? undefined : LinearTransition.springify().damping(18)}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => {
                  if (!focused) { haptic('selection'); navigateToTab(route.key); }
                }}
                style={{
                  flexDirection: 'row', alignItems: 'center', gap: compact ? 4 : 6, height: 48, minWidth: compact ? 42 : 48, justifyContent: 'center',
                  paddingHorizontal: focused ? (compact ? 12 : 16) : compact ? 8 : 12, borderRadius: 24, backgroundColor: focused ? colors.tabBarActive : 'transparent',
                }}
              >
                <Ionicons name={focused ? on : off} size={21} color={focused ? colors.tabBar : colors.tabBarIcon} />
                {focused && <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: colors.tabBar, fontWeight: '600', fontSize: compact ? 13 : 14 }}>{label}</Text>}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}
