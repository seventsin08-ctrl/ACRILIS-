import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, IconButton, ListRow, Segmented, SkeletonList } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { query } from '@/db/repo';
import { TASK_CATEGORIES } from '@/features/options';
import { dateTime, shortDate, time, useFormatDeps } from '@/lib/format';
import { addDaysISO, todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { completeTaskFromNotification } from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

type Tab = 'today' | 'upcoming' | 'overdue' | 'someday' | 'done';

export default function Tasks() {
  useFormatDeps();
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('today');
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const today = todayISO();
  const { data, loading } = useLiveQuery(async () => {
    if (tab === 'done') {
      return { done: await query<{ id: string; task_id: string; title: string; occurrence_date: string; completed_at: string }>(
        'SELECT c.id, c.task_id, t.title, c.occurrence_date, c.completed_at FROM task_completions c JOIN tasks t ON t.id = c.task_id WHERE c.user_id = ? AND c.deleted = 0 ORDER BY c.completed_at DESC LIMIT 200'), open: [] };
    }
    const where = { today: 'due_date = ?', upcoming: 'due_date > ? AND due_date <= ?', overdue: 'due_date < ?', someday: 'due_date IS NULL' }[tab];
    const params = { today: [today], upcoming: [today, addDaysISO(today, 30)], overdue: [today], someday: [] }[tab];
    return { open: await db.tasks.list({ where: `completed_at IS NULL AND ${where}`, params, orderBy: 'due_date, priority DESC, due_time' }), done: [] };
  }, ['tasks', 'task_completions'], [tab]);

  const open = (data?.open ?? []).filter((t) => (!cat || t.category === cat) && (!q || `${t.title} ${t.notes ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const done = (data?.done ?? []).filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <Screen back title="Tasks" right={<IconButton icon="add" tone="accent" label="Add task" onPress={() => router.push('/edit/task')} />}>
      <TextField icon="search" placeholder="Search tasks" value={q} onChangeText={setQ} />
      <Segmented value={tab} onChange={setTab} options={[{ value: 'today', label: 'Today' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'overdue', label: 'Overdue' }, { value: 'someday', label: 'Someday' }, { value: 'done', label: 'Done' }]} />
      {tab !== 'done' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginVertical: space.md }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
          <Chip label="All" selected={!cat} onPress={() => setCat(null)} />
          {TASK_CATEGORIES.map((c) => <Chip key={c.value} label={c.label} selected={cat === c.value} onPress={() => setCat(c.value)} />)}
        </ScrollView>
      )}
      {loading && !data ? <SkeletonList /> : tab === 'done' ? (
        done.length === 0 ? <EmptyState icon="checkmark-done-outline" title="No completed tasks yet" /> : (
          <Card padded={false} style={{ paddingHorizontal: space.lg, marginTop: space.md }}>
            {done.map((t, i) => <ListRow key={t.id} left={<Ionicons name="checkmark-circle" size={26} color={colors.success} />} title={t.title} subtitle={`Done ${dateTime(t.completed_at)}`} onPress={() => router.push(`/edit/task?id=${t.task_id}`)} last={i === done.length - 1} />)}
          </Card>
        )
      ) : open.length === 0 ? <EmptyState icon="checkbox-outline" title="All clear" actionLabel="Add task" onAction={() => router.push('/edit/task')} /> : (
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {open.map((t, i) => {
            const items: { t: string; d: boolean }[] = t.checklist ? JSON.parse(t.checklist) : [];
            return (
              <ListRow key={t.id}
                left={<Pressable onPress={() => { haptic('success'); completeTaskFromNotification(t.id); }} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Complete ${t.title}`}>
                  <Ionicons name="ellipse-outline" size={26} color={t.priority === 3 ? colors.danger : t.priority === 2 ? colors.warning : colors.textTertiary} />
                </Pressable>}
                title={t.title}
                subtitle={[t.due_date ? (t.due_date === today ? 'Today' : shortDate(t.due_date)) : null, t.due_time ? time(t.due_time) : null, t.recurrence !== 'none' ? `↻ ${t.recurrence}` : null, items.length ? `${items.filter((x) => x.d).length}/${items.length} checklist` : null, t.category].filter(Boolean).join(' · ') || null}
                onPress={() => router.push(`/edit/task?id=${t.id}`)} last={i === open.length - 1} />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
