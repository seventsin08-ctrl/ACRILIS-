/** Form controls. All are controlled components usable with react-hook-form's Controller. */
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, TextInput, type TextInputProps, View } from 'react-native';
import { date as fmtDate, time as fmtTime } from '@/lib/format';
import { fromISODate, pad, toISODate } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { CURRENCIES } from '@/lib/money';
import { pickImage } from '@/services/files';
import { getSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Sheet } from './Sheet';
import { Button, type IconName, ListRow, Txt } from './ui';

export function FieldShell({ label, error, hint, children }: { label?: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      {label && <Txt variant="footnote" tone="secondary" style={{ marginBottom: 6, marginLeft: 4, fontWeight: '500' }}>{label}</Txt>}
      {children}
      {error ? <Txt variant="caption" tone="danger" style={{ marginTop: 4, marginLeft: 4 }} accessibilityLiveRegion="polite">{error}</Txt>
        : hint ? <Txt variant="caption" tone="tertiary" style={{ marginTop: 4, marginLeft: 4 }}>{hint}</Txt> : null}
    </View>
  );
}

function useBoxStyle(error?: string, focused?: boolean) {
  const { colors } = useTheme();
  return {
    minHeight: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.lg,
    borderWidth: error ? 1 : focused ? 1 : StyleSheet.hairlineWidth, borderColor: error ? colors.danger : focused ? colors.accent : colors.separator,
    flexDirection: 'row' as const, alignItems: 'center' as const,
  };
}

export function TextField({ label, error, hint, prefix, icon, style, multiline, ...rest }: TextInputProps & { label?: string; error?: string; hint?: string; prefix?: string; icon?: IconName }) {
    const { colors } = useTheme();
    const [focused, setFocused] = useState(false);
    const box = useBoxStyle(error, focused);
    return (
      <FieldShell label={label} error={error} hint={hint}>
        <View style={[box, multiline && { alignItems: 'flex-start', paddingVertical: space.md, minHeight: 96 }]}>
          {icon && <Ionicons name={icon} size={18} color={colors.textTertiary} style={{ marginRight: 8 }} />}
          {prefix && <Txt tone="secondary" style={{ marginRight: 4 }}>{prefix}</Txt>}
          <TextInput
            placeholderTextColor={colors.textTertiary}
            accessibilityLabel={label}
            multiline={multiline}
            onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
            onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
            maxFontSizeMultiplier={1.6}
            {...rest}
            style={[{ flex: 1, fontSize: 16, color: colors.text, paddingVertical: Platform.OS === 'ios' ? 14 : 10 }, multiline && { textAlignVertical: 'top', paddingVertical: 0 }, style]}
          />
        </View>
      </FieldShell>
    );
}

/** Money input: accepts digits and one decimal point; value is the raw decimal string. */
export function MoneyField({ value, onChange, label, error, hint, currency }: { value: string; onChange: (v: string) => void; label?: string; error?: string; hint?: string; currency?: string }) {
  const cur = currency ?? getSettings().currency;
  const sym = CURRENCIES.find((c) => c.code === cur)?.symbol ?? cur;
  return (
    <TextField label={label} error={error} hint={hint} prefix={sym} keyboardType="decimal-pad" inputMode="decimal" placeholder="0.00"
      value={value} onChangeText={(t) => onChange(t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))} />
  );
}

export function NumberField({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; label?: string; error?: string; hint?: string; placeholder?: string; decimals?: boolean }) {
  return <TextField {...rest} keyboardType={rest.decimals ? 'decimal-pad' : 'number-pad'} value={value} onChangeText={(t) => onChange(t.replace(rest.decimals ? /[^0-9.]/g : /[^0-9]/g, ''))} />;
}

/** Date (YYYY-MM-DD) or time (HH:mm) picker using the native pickers. */
export function DateField({ value, onChange, label, error, hint, mode = 'date', clearable = true, placeholder }: { value: string | null; onChange: (v: string | null) => void; label?: string; error?: string; hint?: string; mode?: 'date' | 'time'; clearable?: boolean; placeholder?: string }) {
  const { colors, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const box = useBoxStyle(error, open);
  const current = (() => {
    if (!value) return new Date();
    if (mode === 'date') return fromISODate(value);
    const [h, m] = value.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0); return d;
  })();
  const commit = (d: Date) => onChange(mode === 'date' ? toISODate(d) : `${pad(d.getHours())}:${pad(d.getMinutes())}`);
  const onNative = (e: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (e.type === 'set' && d) commit(d);
  };
  const display = value ? (mode === 'date' ? fmtDate(value) : fmtTime(value)) : placeholder ?? (mode === 'date' ? 'Select date' : 'Select time');
  return (
    <FieldShell label={label} error={error} hint={hint}>
      <Pressable onPress={() => { haptic('selection'); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`${label ?? 'Date'}: ${value ? display : 'not set'}`} style={box}>
        <Ionicons name={mode === 'date' ? 'calendar-outline' : 'time-outline'} size={18} color={colors.textTertiary} style={{ marginRight: 8 }} />
        <Txt style={{ flex: 1 }} tone={value ? 'primary' : 'tertiary'}>{display}</Txt>
        {clearable && value && (
          <Pressable onPress={() => onChange(null)} hitSlop={10} accessibilityLabel={`Clear ${label ?? 'value'}`}>
            <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
          </Pressable>
        )}
      </Pressable>
      {open && Platform.OS === 'android' && <DateTimePicker value={current} mode={mode} onChange={onNative} is24Hour={getSettings().timeFormat === '24h'} />}
      {Platform.OS === 'ios' && (
        <Sheet visible={open} onClose={() => setOpen(false)} title={label} scroll={false}>
          <DateTimePicker value={current} mode={mode} display={mode === 'date' ? 'inline' : 'spinner'} themeVariant={scheme} accentColor={colors.accent}
            onChange={(_, d) => d && commit(d)} style={{ alignSelf: 'stretch' }} />
          <Button title="Done" onPress={() => { if (!value) commit(current); setOpen(false); }} style={{ marginTop: space.md }} />
        </Sheet>
      )}
    </FieldShell>
  );
}

export type Option<T extends string = string> = { value: T; label: string; icon?: IconName; color?: string; subtitle?: string };

export function SelectField<T extends string>({ value, onChange, options, label, error, hint, placeholder = 'Select', allowEmpty }: { value: T | null; onChange: (v: T | null) => void; options: Option<T>[]; label?: string; error?: string; hint?: string; placeholder?: string; allowEmpty?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const box = useBoxStyle(error, open);
  const sel = options.find((o) => o.value === value);
  return (
    <FieldShell label={label} error={error} hint={hint}>
      <Pressable onPress={() => setOpen(true)} style={box} accessibilityRole="button" accessibilityLabel={`${label ?? 'Select'}: ${sel?.label ?? 'none'}`}>
        {sel?.icon && <Ionicons name={sel.icon} size={18} color={sel.color ?? colors.textSecondary} style={{ marginRight: 8 }} />}
        <Txt style={{ flex: 1 }} tone={sel ? 'primary' : 'tertiary'} numberOfLines={1}>{sel?.label ?? placeholder}</Txt>
        <Ionicons name="chevron-expand" size={16} color={colors.textTertiary} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label ?? placeholder}>
        {allowEmpty && <ListRow title="None" onPress={() => { onChange(null); setOpen(false); }} chevron={false} right={value === null ? <Ionicons name="checkmark" size={20} color={colors.accent} /> : null} />}
        {options.map((o, i) => (
          <ListRow key={o.value} title={o.label} subtitle={o.subtitle} icon={o.icon} iconColor={o.color} last={i === options.length - 1} chevron={false}
            onPress={() => { onChange(o.value); setOpen(false); }}
            right={o.value === value ? <Ionicons name="checkmark" size={20} color={colors.accent} /> : null} />
        ))}
      </Sheet>
    </FieldShell>
  );
}

export function SwitchRow({ label, value, onChange, subtitle, icon, iconColor, last, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; subtitle?: string; icon?: IconName; iconColor?: string; last?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <ListRow title={label} subtitle={subtitle} icon={icon} iconColor={iconColor} last={last} chevron={false}
      right={<Switch value={value} disabled={disabled} onValueChange={(v) => { haptic('selection'); onChange(v); }} trackColor={{ true: colors.success, false: colors.fill }} accessibilityLabel={label} />} />
  );
}

export function ImageField({ value, onChange, label }: { value: string | null; onChange: (v: string | null) => void; label?: string }) {
  const { colors } = useTheme();
  return (
    <FieldShell label={label}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <View style={{ width: 72, height: 72, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
          {value ? <Image source={{ uri: value }} style={{ width: 72, height: 72 }} contentFit="cover" accessibilityLabel={label} /> : <Ionicons name="image-outline" size={26} color={colors.textTertiary} />}
        </View>
        <View style={{ gap: space.sm, flex: 1 }}>
          <Button title={value ? 'Replace photo' : 'Add photo'} icon="camera-outline" variant="tinted" size="sm" onPress={async () => { const uri = await pickImage(); if (uri) onChange(uri); }} style={{ alignSelf: 'flex-start' }} />
          {value && <Button title="Remove" variant="plain" size="sm" onPress={() => onChange(null)} style={{ alignSelf: 'flex-start' }} />}
        </View>
      </View>
    </FieldShell>
  );
}
