import { goBack } from '@/lib/nav';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Txt } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

export default function QuickAdd() {
  const { colors, scheme, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { date } = useLocalSearchParams<{ date?: string }>();
  const d = date ? `date=${date}` : '';
  const items = [
    { label: 'Expense', icon: 'arrow-up-circle', color: '#FF375F', href: '/edit/transaction?kind=expense' },
    { label: 'Income', icon: 'arrow-down-circle', color: '#34C759', href: '/edit/transaction?kind=income' },
    { label: 'Task', icon: 'checkbox', color: '#5E5CE6', href: `/edit/task?${d}` },
    { label: 'Appointment', icon: 'calendar', color: '#0A84FF', href: `/edit/event?kind=appointment&${d}` },
    { label: 'Bill', icon: 'receipt', color: '#FF9F0A', href: '/edit/bill' },
    { label: 'Grocery list', icon: 'cart', color: '#34C759', href: '/edit/grocery_list' },
    { label: 'Vehicle service', icon: 'car', color: '#30B0C7', href: '/edit/vehicle_service' },
    { label: 'Birthday', icon: 'gift', color: '#FF375F', href: `/edit/event?kind=birthday&${d}` },
    { label: 'Savings goal', icon: 'flag', color: '#34C759', href: '/edit/goal' },
    { label: 'Document', icon: 'document-lock', color: '#0A84FF', href: '/documents/edit' },
    { label: 'Household', icon: 'home', color: '#A2845E', href: '/edit/household' },
    { label: 'Note', icon: 'document-text', color: '#8E8E93', href: '/edit/note' },
  ];
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => goBack()} accessibilityLabel="Close quick add" accessibilityRole="button">
        <BlurView intensity={40} tint={scheme} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} />
      </Pressable>
      <Animated.View entering={reduceMotion ? undefined : FadeInDown.springify().damping(18)} style={{ backgroundColor: colors.background, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, padding: space.xl, paddingBottom: Math.max(insets.bottom, space.lg) + space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.lg }}>
          <Txt variant="title2">Quick add</Txt>
          <IconButton icon="close" label="Close" tone="fill" size={32} onPress={() => goBack()} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg }}>
          {items.map((it) => (
            <Pressable key={it.label} onPress={() => { haptic('light'); router.replace(it.href as never); }} accessibilityRole="button" accessibilityLabel={`Add ${it.label}`}
              style={({ pressed }) => ({ width: '25%', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: it.color + '1F', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={it.icon as never} size={26} color={it.color} />
              </View>
              <Txt variant="caption" align="center" numberOfLines={2}>{it.label}</Txt>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}
