/** ACRILIS core UI kit. */
import { goBack } from '@/lib/nav';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import {
  ActivityIndicator, Pressable, type PressableProps, StyleSheet, Text, type TextProps, type TextStyle,
  View, type ViewProps, type ViewStyle, type StyleProp,
} from 'react-native';
import Animated, {
  FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming,
} from 'react-native-reanimated';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH, radius, space, type as typeScale, type TypeVariant } from '@/theme/tokens';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/* ---------------- Text ---------------- */
type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'success' | 'warning' | 'danger' | 'inverse' | 'onAccent' | 'hero';
export function Txt({ variant = 'body', tone = 'primary', style, align, ...rest }: TextProps & { variant?: TypeVariant; tone?: Tone; align?: TextStyle['textAlign'] }) {
  const { colors } = useTheme();
  const color = {
    primary: colors.text, secondary: colors.textSecondary, tertiary: colors.textTertiary, accent: colors.accent,
    success: colors.success, warning: colors.warning, danger: colors.danger, inverse: colors.onInverse, onAccent: colors.onAccent, hero: colors.onHero,
  }[tone];
  return <Text maxFontSizeMultiplier={1.6} {...rest} style={[typeScale[variant], { color, textAlign: align }, style]} />;
}

/* ---------------- Press with spring scale ---------------- */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that springs down slightly when touched. Layout styles apply to the pressable itself. */
export function PressableScale({ children, style, onPress, disabled, scaleTo = 0.97, hapticKind = 'light', ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; hapticKind?: Parameters<typeof haptic>[0] | null; children?: React.ReactNode }) {
  const { reduceMotion } = useTheme();
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={() => { if (!reduceMotion) s.set(withSpring(scaleTo, { damping: 20, stiffness: 400 })); }}
      onPressOut={() => { s.set(withSpring(1, { damping: 15, stiffness: 300 })); }}
      onPress={(e) => { if (hapticKind) haptic(hapticKind); onPress?.(e); }}
      style={[style, a, disabled && { opacity: 0.45 }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/* ---------------- Card ---------------- */
export function Card({ style, children, padded = true, onPress, inverse, ...rest }: ViewProps & { padded?: boolean; onPress?: () => void; inverse?: boolean }) {
  const { colors, scheme } = useTheme();
  const base: ViewStyle = {
    backgroundColor: inverse ? colors.hero : colors.surface,
    borderRadius: radius.xl,
    padding: padded ? space.lg : 0,
    borderWidth: scheme === 'dark' ? StyleSheet.hairlineWidth : 0,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: scheme === 'dark' ? 0 : 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: scheme === 'dark' ? 0 : 1,
  };
  if (onPress) {
    return (
      <PressableScale onPress={onPress} style={[base, style]} accessibilityRole="button" {...(rest as object)}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[base, style]} {...rest}>{children}</View>;
}

/** Gentle fade-in on mount (no bouncing or sliding) unless reduced motion is on. */
export function Appear({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const { reduceMotion } = useTheme();
  if (reduceMotion) return <View style={style}>{children}</View>;
  return (
    <Animated.View style={style} entering={FadeIn.duration(220).delay(Math.min(index, 5) * 25)}>
      {children}
    </Animated.View>
  );
}

/* ---------------- Section ---------------- */
export function Section({ title, action, onAction, children, style }: { title?: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginBottom: space.xxl }, style]}>
      {(title || action) && (
        <View style={styles.sectionHeader}>
          {title ? <Txt variant="headline" accessibilityRole="header">{title}</Txt> : <View />}
          {action && onAction && (
            <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
              <Txt variant="subhead" tone="accent">{action}</Txt>
            </Pressable>
          )}
        </View>
      )}
      {children}
    </View>
  );
}

/* ---------------- Buttons ---------------- */
type BtnVariant = 'filled' | 'tinted' | 'plain' | 'destructive' | 'inverse' | 'outline';
export function Button({ title, onPress, variant = 'filled', icon, loading, disabled, style, size = 'lg', accessibilityLabel }: { title: string; onPress?: () => void; variant?: BtnVariant; icon?: IconName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; size?: 'sm' | 'md' | 'lg'; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  const bg = { filled: colors.accent, tinted: colors.fill, plain: 'transparent', destructive: colors.dangerBg, inverse: colors.inverse, outline: 'transparent' }[variant];
  const fg = { filled: colors.onAccent, tinted: colors.accent, plain: colors.accent, destructive: colors.danger, inverse: colors.onInverse, outline: colors.text }[variant];
  const h = size === 'lg' ? 52 : size === 'md' ? 44 : 34;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[{
        height: h, minHeight: size === 'sm' ? 34 : MIN_TOUCH, borderRadius: size === 'sm' ? radius.pill : radius.lg, backgroundColor: bg,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: size === 'sm' ? space.md : space.xl, gap: space.sm,
        borderWidth: variant === 'outline' ? 1 : 0, borderColor: colors.separator,
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={size === 'sm' ? 15 : 18} color={fg} />}
          <Text style={[size === 'sm' ? typeScale.subhead : typeScale.headline, { color: fg }]} numberOfLines={1}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

export function IconButton({ icon, onPress, label, tone = 'surface', size = 40, badge, color }: { icon: IconName; onPress?: () => void; label: string; tone?: 'surface' | 'fill' | 'plain' | 'accent' | 'inverse'; size?: number; badge?: number; color?: string }) {
  const { colors } = useTheme();
  const bg = { surface: colors.surface, fill: colors.fill, plain: 'transparent', accent: colors.accent, inverse: colors.inverse }[tone];
  const fg = color ?? (tone === 'accent' ? colors.onAccent : tone === 'inverse' ? colors.onInverse : colors.text);
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={Math.max(0, (MIN_TOUCH - size) / 2)}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.48} color={fg} />
      {!!badge && badge > 0 && (
        <View style={[styles.badge, { backgroundColor: colors.danger }]}>
          <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      )}
    </PressableScale>
  );
}

/* ---------------- Rows ---------------- */
export function IconTile({ icon, color, size = 36, filled }: { icon: IconName; color?: string; size?: number; filled?: boolean }) {
  const { colors } = useTheme();
  const c = color ?? colors.accent;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? c : c + '1F' }}>
      <Ionicons name={icon} size={size * 0.52} color={filled ? '#fff' : c} />
    </View>
  );
}

export function ListRow({ icon, iconColor, title, subtitle, value, valueTone, detail, onPress, chevron = !!onPress, right, left, last, accessibilityHint, onLongPress, badge }: {
  icon?: IconName; iconColor?: string; title: string; subtitle?: string | null; value?: string | null; valueTone?: Tone; detail?: string | null; onPress?: () => void; badge?: React.ReactNode;
  chevron?: boolean; right?: React.ReactNode; left?: React.ReactNode; last?: boolean; accessibilityHint?: string; onLongPress?: () => void;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
      {left ?? (icon ? <IconTile icon={icon} color={iconColor} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="callout" numberOfLines={1} style={{ fontWeight: '500' }}>{title}</Txt>
        {!!subtitle && <Txt variant="footnote" tone="secondary" numberOfLines={2}>{subtitle}</Txt>}
        {badge ? <View style={{ marginTop: 4 }}>{badge}</View> : null}
      </View>
      {(value || detail) && (
        <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
          {!!value && <Txt variant="callout" tone={valueTone} style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }} numberOfLines={1}>{value}</Txt>}
          {!!detail && <Txt variant="caption" tone="secondary" numberOfLines={1}>{detail}</Txt>}
        </View>
      )}
      {right}
      {chevron && <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
    </View>
  );
  if (!onPress && !onLongPress) return content;
  return (
    <Pressable onPress={() => { haptic('selection'); onPress?.(); }} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={[title, subtitle, value, detail].filter(Boolean).join(', ')} accessibilityHint={accessibilityHint}
      style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
  );
}

/* ---------------- Pill / Badge ---------------- */
export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';
export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: StatusTone; icon?: IconName }) {
  const { colors } = useTheme();
  const map = {
    neutral: [colors.fill, colors.textSecondary], success: [colors.successBg, colors.success], warning: [colors.warningBg, colors.warning],
    danger: [colors.dangerBg, colors.danger], info: [colors.infoBg, colors.info], accent: [colors.accent + '22', colors.accent],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      {icon && <Ionicons name={icon} size={11} color={fg} />}
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <PressableScale onPress={onPress} hapticKind="selection" accessibilityRole="button" accessibilityState={{ selected: !!selected }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: selected ? colors.inverse : colors.surface, borderWidth: selected ? 0 : StyleSheet.hairlineWidth, borderColor: colors.separator }}>
      {icon && <Ionicons name={icon} size={14} color={selected ? colors.onInverse : colors.text} />}
      <Text style={{ color: selected ? colors.onInverse : colors.text, fontSize: 14, fontWeight: '500' }}>{label}</Text>
    </PressableScale>
  );
}

/* ---------------- Progress ---------------- */
export function ProgressBar({ value, color, height = 8, track, accessibilityLabel }: { value: number; color?: string; height?: number; track?: string; accessibilityLabel?: string }) {
  const { colors, reduceMotion } = useTheme();
  const pct = Math.max(0, Math.min(100, value));
  const w = useSharedValue(reduceMotion ? pct : 0);
  useEffect(() => { w.set(reduceMotion ? pct : withTiming(pct, { duration: 700 })); }, [pct, reduceMotion, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  const c = color ?? (value > 100 ? colors.danger : colors.accent);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={{ height, borderRadius: height, backgroundColor: track ?? colors.fill, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: c }, a]} />
    </View>
  );
}

/* ---------------- Empty / Loading / Error ---------------- */
export function EmptyState({ icon = 'sparkles-outline', title, message, actionLabel, onAction }: { icon?: IconName; title: string; message?: string; actionLabel?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxxl, paddingHorizontal: space.xl, gap: space.sm }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm }}>
        <Ionicons name={icon} size={30} color={colors.textSecondary} />
      </View>
      <Txt variant="headline" align="center">{title}</Txt>
      {message && <Txt variant="footnote" tone="secondary" align="center" style={{ maxWidth: 300 }}>{message}</Txt>}
      {actionLabel && onAction && <Button title={actionLabel} onPress={onAction} size="md" icon="add" style={{ marginTop: space.md }} />}
    </View>
  );
}

export function Skeleton({ height = 16, width = '100%', radius: r = 8, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  const { colors, reduceMotion } = useTheme();
  const o = useSharedValue(0.5);
  useEffect(() => { if (!reduceMotion) o.set(withRepeat(withTiming(1, { duration: 800 }), -1, true)); }, [o, reduceMotion]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: colors.fill }, a, style]} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <Card style={{ gap: space.lg }} accessibilityLabel="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <Skeleton width={36} height={36} radius={11} />
          <View style={{ flex: 1, gap: 6 }}><Skeleton width="60%" height={14} /><Skeleton width="35%" height={11} /></View>
        </View>
      ))}
    </Card>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return <EmptyState icon="alert-circle-outline" title="Something went wrong" message={error.message} actionLabel={onRetry ? 'Try again' : undefined} onAction={onRetry} />;
}

/* ---------------- Segmented ---------------- */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: radius.md, padding: 3 }}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => { haptic('selection'); onChange(o.value); }} accessibilityRole="tab" accessibilityState={{ selected: sel }}
            style={{ flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 1, backgroundColor: sel ? colors.surface : 'transparent', shadowColor: '#000', shadowOpacity: sel ? 0.08 : 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: sel ? 1 : 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: sel ? '600' : '500', color: colors.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Stat ---------------- */
export function Stat({ label, value, tone, icon, style }: { label: string; value: string; tone?: Tone; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <Card style={[{ flex: 1, gap: 6 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon && <Ionicons name={icon} size={14} color={colors.textSecondary} />}
        <Txt variant="footnote" tone="secondary" numberOfLines={1}>{label}</Txt>
      </View>
      <Txt variant="title2" tone={tone} numberOfLines={1} adjustsFontSizeToFit style={{ fontVariant: ['tabular-nums'] }}>{value}</Txt>
    </Card>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.separator }, style]} />;
}

export function BackButton({ onPress }: { onPress?: () => void }) {
  return <IconButton icon="chevron-back" label="Back" onPress={onPress ?? (() => (router.canGoBack() ? goBack() : router.replace('/')))} />;
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.md, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
});
