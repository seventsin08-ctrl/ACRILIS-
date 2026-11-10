import { Ionicons } from '@expo/vector-icons';
import { addDays, addMonths, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, IconButton, ListRow, Segmented, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { useT } from '@/i18n';
import { date, time, useFormatDeps } from '@/lib/format';
import { fromISODate, relativeDay, toISODate, todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { type CalItem, type CalKind, KIND_META, loadCalendar } from '@/services/calendar';
import { completeTaskFromNotification } from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

type View_ = 'day' | 'week' | 'month' | 'agenda';

export default function CalendarScreen() {
  const t = useT();
  useFormatDeps();
  const { colors } = useTheme();
  const [mode, setMode] = useState<View_>('month');
  const [selected, setSelected] = useState(todayISO());
  const [filter, setFilter] = useState<CalKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);

  const sel = fromISODate(selected);
  const range = useMemo(() => {
    const sel = fromISODate(selected);
    if (mode === 'month') return { start: toISODate(startOfWeek(startOfMonth(sel))), end: toISODate(endOfWeek(endOfMonth(sel))) };
    if (mode === 'week') return { start: toISODate(startOfWeek(sel)), end: toISODate(endOfWeek(sel)) };
    if (mode === 'day') return { start: selected, end: selected };
    return { start: todayISO(), end: toISODate(addDays(new Date(), 90)) };
  }, [mode, selected]);

  const { data, loading } = useLiveQuery(() => loadCalendar(range.start, range.end), ['events', 'tasks', 'task_completions', 'bills', 'vehicle_services', 'household_items'], [range.start, range.end]);
  const items = (data ?? []).filter((i) => (filter === 'all' || i.kind === filter) && (!search || (i.title + ' ' + (i.subtitle ?? '')).toLowerCase().includes(search.toLowerCase())));
  const byDate = useMemo(() => {
    const m = new Map<string, CalItem[]>();
    for (const i of items) m.set(i.date, [...(m.get(i.date) ?? []), i]);
    return m;
  }, [items]);

  const shift = (dir: number) => {
    haptic('selection');
    const d = mode === 'month' ? addMonths(sel, dir) : mode === 'week' ? addDays(sel, 7 * dir) : addDays(sel, dir);
    setSelected(toISODate(d));
  };

  const dayList = (d: string) => {
    const list = byDate.get(d) ?? [];
    return list.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>Nothing on {relativeDay(d).toLowerCase() || date(d)}.</Txt> :
      list.map((it, i) => <ItemRow key={it.key} it={it} last={i === list.length - 1} />);
  };

  return (
    <Screen tabs title={t('calendar')} right={<>
      <IconButton icon="search" label="Search calendar" onPress={() => setSearching(!searching)} />
      <IconButton icon="add" label="Add" tone="accent" onPress={() => router.push({ pathname: '/quick-add', params: { date: selected } })} />
    </>}>
      {searching && <TextField icon="search" placeholder="Search events, tasks, bills" value={search} onChangeText={setSearch} autoFocus />}
      <Segmented value={mode} onChange={setMode} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'agenda', label: 'Agenda' }]} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: space.md, marginHorizontal: -space.xl }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
        <Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
        {(Object.keys(KIND_META) as CalKind[]).map((k) => <Chip key={k} label={KIND_META[k].label} selected={filter === k} onPress={() => setFilter(k)} />)}
      </ScrollView>

      {mode !== 'agenda' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md }}>
          <IconButton icon="chevron-back" label="Previous" tone="plain" onPress={() => shift(-1)} />
          <Pressable onPress={() => setSelected(todayISO())} accessibilityRole="button" accessibilityLabel="Go to today">
            <Txt variant="headline">{mode === 'month' ? format(sel, 'MMMM yyyy') : mode === 'week' ? `${format(fromISODate(range.start), 'MMM d')} – ${format(fromISODate(range.end), 'MMM d')}` : format(sel, 'EEEE, MMM d')}</Txt>
          </Pressable>
          <IconButton icon="chevron-forward" label="Next" tone="plain" onPress={() => shift(1)} />
        </View>
      )}

      {loading && !data ? <SkeletonList rows={4} /> : mode === 'month' ? (
        <>
          <MonthGrid start={range.start} month={sel.getMonth()} selected={selected} onSelect={setSelected} byDate={byDate} />
          <Txt variant="headline" style={{ marginTop: space.xl, marginBottom: space.md }}>{relativeDay(selected) || date(selected)}</Txt>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>{dayList(selected)}</Card>
        </>
      ) : mode === 'week' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 4, marginBottom: space.lg }}>
            {Array.from({ length: 7 }).map((_, i) => {
              const d = toISODate(addDays(fromISODate(range.start), i));
              const on = d === selected;
              const n = byDate.get(d)?.length ?? 0;
              return (
                <Pressable key={d} onPress={() => { haptic('selection'); setSelected(d); }} accessibilityRole="button" accessibilityLabel={`${date(d)}, ${n} items`} accessibilityState={{ selected: on }}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: on ? colors.inverse : colors.surface, gap: 2 }}>
                  <Txt variant="caption" tone={on ? 'inverse' : 'secondary'}>{format(fromISODate(d), 'EEEEE')}</Txt>
                  <Txt variant="headline" tone={on ? 'inverse' : d === todayISO() ? 'accent' : 'primary'}>{fromISODate(d).getDate()}</Txt>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: n ? (on ? colors.onInverse : colors.accent) : 'transparent' }} />
                </Pressable>
              );
            })}
          </View>
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>{dayList(selected)}</Card>
        </>
      ) : mode === 'day' ? (
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>{dayList(selected)}</Card>
      ) : items.length === 0 ? (
        <EmptyState icon="calendar-clear-outline" title="Your next 90 days are clear" actionLabel="Add event" onAction={() => router.push('/edit/event')} />
      ) : (
        [...byDate.keys()].sort().map((d) => (
          <View key={d} style={{ marginBottom: space.lg }}>
            <Txt variant="subhead" tone="secondary" style={{ marginBottom: space.sm, marginLeft: 4 }}>{(relativeDay(d) ? relativeDay(d) + ' · ' : '') + date(d)}</Txt>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>{byDate.get(d)!.map((it, i, arr) => <ItemRow key={it.key} it={it} last={i === arr.length - 1} />)}</Card>
          </View>
        ))
      )}
    </Screen>
  );
}

function ItemRow({ it, last }: { it: CalItem; last?: boolean }) {
  const { colors } = useTheme();
  const isOpenTask = it.kind === 'task' && !it.done;
  return (
    <ListRow
      left={isOpenTask ? (
        <Pressable onPress={() => { haptic('success'); completeTaskFromNotification(it.sourceId); }} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Complete ${it.title}`}>
          <Ionicons name="ellipse-outline" size={26} color={it.color} />
        </Pressable>
      ) : it.kind === 'task' ? <Ionicons name="checkmark-circle" size={26} color={colors.success} /> : (
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: it.color, marginVertical: 6 }} />
      )}
      title={it.title}
      subtitle={[it.time ? time(it.time) + (it.endTime ? '–' + time(it.endTime) : '') : it.kind === 'task' ? null : 'All day', it.subtitle].filter(Boolean).join(' · ') || null}
      onPress={() => router.push(it.route as never)}
      last={last}
    />
  );
}

function MonthGrid({ start, month, selected, onSelect, byDate }: { start: string; month: number; selected: string; onSelect: (d: string) => void; byDate: Map<string, CalItem[]> }) {
  const { colors } = useTheme();
  const days = Array.from({ length: 42 }).map((_, i) => toISODate(addDays(fromISODate(start), i)));
  const weeks = days.length / 7;
  const today = todayISO();
  return (
    <Card style={{ paddingHorizontal: space.sm }}>
      <View style={{ flexDirection: 'row' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Txt key={i} variant="caption" tone="tertiary" align="center" style={{ flex: 1 }}>{d}</Txt>)}
      </View>
      {Array.from({ length: weeks }).map((_, w) => {
        const row = days.slice(w * 7, w * 7 + 7);
        if (w === 5 && fromISODate(row[0]).getMonth() !== month) return null;
        return (
          <View key={w} style={{ flexDirection: 'row', marginTop: 4 }}>
            {row.map((d) => {
              const inMonth = fromISODate(d).getMonth() === month;
              const on = d === selected;
              const kinds = [...new Set((byDate.get(d) ?? []).map((x) => x.color))].slice(0, 3);
              return (
                <Pressable key={d} onPress={() => { haptic('selection'); onSelect(d); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, minHeight: 44 }}
                  accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${date(d)}${byDate.get(d)?.length ? `, ${byDate.get(d)!.length} items` : ''}`}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.inverse : 'transparent' }}>
                    <Txt variant="callout" tone={on ? 'inverse' : d === today ? 'accent' : inMonth ? 'primary' : 'tertiary'} style={{ fontWeight: d === today || on ? '700' : '400' }}>{fromISODate(d).getDate()}</Txt>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 2 }}>
                    {kinds.map((c) => <View key={c} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c }} />)}
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </Card>
  );
}
