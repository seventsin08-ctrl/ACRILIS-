import React from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { BackButton, Txt } from './ui';

export const TAB_BAR_HEIGHT = 64;

/**
 * Standard screen: safe-area aware header (large title, optional back button and actions)
 * plus a scrollable body. `tabs` reserves room for the floating tab bar.
 */
export function Screen({
  title, subtitle, back, right, children, scroll = true, tabs, onRefresh, refreshing = false, header, footer, keyboard, contentStyle, scrollProps,
}: {
  title?: string; subtitle?: string; back?: boolean; right?: React.ReactNode; children: React.ReactNode; scroll?: boolean; tabs?: boolean;
  onRefresh?: () => void; refreshing?: boolean; header?: React.ReactNode; footer?: React.ReactNode; keyboard?: boolean;
  contentStyle?: object; scrollProps?: ScrollViewProps;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = (tabs ? TAB_BAR_HEIGHT + space.lg : 0) + Math.max(insets.bottom, space.lg) + space.lg;

  const head = header ?? ((title || back || right) ? (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.md }}>
      {(back || right) && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginBottom: title ? space.sm : 0 }}>
          {back ? <BackButton /> : <View />}
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>{right}</View>
        </View>
      )}
      {!!title && <Txt variant="largeTitle" accessibilityRole="header" numberOfLines={2}>{title}</Txt>}
      {!!subtitle && <Txt variant="callout" tone="secondary" style={{ marginTop: 2 }}>{subtitle}</Txt>}
    </View>
  ) : null);

  const body = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={[{ paddingHorizontal: space.xl, paddingBottom: footer ? space.lg : bottomPad }, contentStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} /> : undefined}
      showsVerticalScrollIndicator={false}
      {...scrollProps}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingHorizontal: space.xl }, contentStyle]}>{children}</View>
  );

  const inner = (
    <>
      {head}
      {body}
      {footer && <View style={{ paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.lg), backgroundColor: colors.background }}>{footer}</View>}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{inner}</KeyboardAvoidingView>
      ) : inner}
    </View>
  );
}
