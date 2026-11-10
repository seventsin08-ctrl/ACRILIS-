/** Lightweight SVG charts that follow the theme. Each chart has an accessible text summary. */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColors } from '@/theme/tokens';
import { Txt } from './ui';

export function Ring({ value, size = 64, stroke = 7, color, label, children }: { value: number; size?: number; stroke?: number; color?: string; label?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.fill} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color ?? colors.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children ?? <Txt variant="caption" style={{ fontWeight: '700' }}>{Math.round(pct)}%</Txt>}
    </View>
  );
}

export function Donut({ data, size = 140, thickness = 18, center }: { data: { label: string; value: number; color?: string }[]; size?: number; thickness?: number; center?: React.ReactNode }) {
  const { colors } = useTheme();
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const summary = data.map((d) => `${d.label} ${total ? Math.round((d.value / total) * 100) : 0}%`).join(', ');
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Chart: ${summary}`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.fill} strokeWidth={thickness} fill="none" />
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {total > 0 && data.map((d, i) => {
            const len = (Math.max(0, d.value) / total) * c;
            const gap = data.length > 1 ? Math.min(3, len / 3) : 0;
            const el = (
              <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={d.color ?? chartColors[i % chartColors.length]} strokeWidth={thickness} fill="none"
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-offset} />
            );
            offset += len;
            return el;
          })}
        </G>
      </Svg>
      {center}
    </View>
  );
}

/** Grouped bars (e.g. income vs expense per month). Values are numbers (minor units ok). */
export function Bars({ data, height = 140, series }: { data: { label: string; values: number[] }[]; height?: number; series: { label: string; color: string }[] }) {
  const { colors } = useTheme();
  const [w, setW] = React.useState(0);
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  const groupW = data.length ? w / data.length : 0;
  const barW = Math.min(14, (groupW - 10) / Math.max(1, series.length));
  const chartH = height - 18;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityLabel={`Bar chart: ${data.map((d) => `${d.label} ${series.map((s, i) => `${s.label} ${d.values[i]}`).join(' ')}`).join('; ')}`}>
      {w > 0 && (
        <Svg width={w} height={height}>
          {data.map((d, gi) => {
            const gx = gi * groupW + (groupW - barW * series.length - 2 * (series.length - 1)) / 2;
            return (
              <G key={gi}>
                {d.values.map((v, si) => {
                  const h = Math.max(v > 0 ? 3 : 0, (v / max) * (chartH - 4));
                  return <Rect key={si} x={gx + si * (barW + 2)} y={chartH - h} width={barW} height={h} rx={Math.min(4, barW / 2)} fill={series[si].color} />;
                })}
                <SvgText x={gi * groupW + groupW / 2} y={height - 2} fontSize={11} fill={colors.textSecondary} textAnchor="middle">{d.label}</SvgText>
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: it.color }} />
          <Txt variant="footnote" style={{ flex: 1 }} numberOfLines={1}>{it.label}</Txt>
          {it.value && <Txt variant="footnote" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>{it.value}</Txt>}
        </View>
      ))}
    </View>
  );
}
