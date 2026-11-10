import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { IconButton, Txt } from './ui';

/** Bottom sheet built on the native Modal (works with gestures, back button and screen readers). */
export function Sheet({ visible, onClose, title, children, scroll = true }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; scroll?: boolean }) {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ position: 'absolute', inset: 0, backgroundColor: colors.overlay }} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View accessibilityViewIsModal style={{ backgroundColor: colors.background, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, maxHeight: '88%', paddingBottom: Math.max(insets.bottom, space.lg) }}>
          <View style={{ alignItems: 'center', paddingTop: space.sm }}>
            <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.fill }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingVertical: space.md }}>
            <Txt variant="title2" style={{ flex: 1 }} numberOfLines={1}>{title ?? ''}</Txt>
            <IconButton icon="close" label="Close" tone="fill" size={32} onPress={onClose} />
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.lg }}>{children}</ScrollView>
          ) : <View style={{ paddingHorizontal: space.xl }}>{children}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
