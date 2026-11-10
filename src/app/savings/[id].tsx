import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Ring } from '@/components/charts';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, IconButton, ListRow, Section, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { date, money, shortDate, useFormatDeps } from '@/lib/format';
import { planGoal } from '@/lib/savings';
import { space } from '@/theme/tokens';

export default function GoalDetail() {
  useFormatDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading } = useLiveQuery(async () => {
    const g = await db.goals.get(id);
    const cs = await db.goalContributions.list({ where: 'goal_id = ?', params: [id], orderBy: 'date DESC, created_at DESC' });
    return { g, cs };
  }, ['goals', 'goal_contributions'], [id]);
  if (loading && !data) return <Screen back><SkeletonList /></Screen>;
  if (!data?.g) return <Screen back><EmptyState icon="flag-outline" title="Goal not found" /></Screen>;
  const { g, cs } = data;
  const saved = cs.reduce((s, c) => s + c.amount, 0);
  const plan = planGoal(g, saved, cs);

  return (
    <Screen back right={<IconButton icon="create-outline" label="Edit goal" onPress={() => router.push(`/edit/goal?id=${g.id}`)} />}>
      <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.xl }}>
        <Ring value={plan.progress} size={150} stroke={14} color={g.color ?? undefined} label="Goal progress">
          <Txt variant="title">{Math.round(plan.progress)}%</Txt>
        </Ring>
        <Txt variant="title" align="center">{g.name}</Txt>
        <Txt tone="secondary">{money(saved)} of {money(g.target)}{g.target_date ? ` · by ${date(g.target_date)}` : ''}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
        <Button title="Add money" icon="add" style={{ flex: 1 }} onPress={() => router.push(`/edit/contribution?goal_id=${g.id}`)} />
        <Button title="Withdraw" variant="tinted" style={{ flex: 1 }} onPress={() => router.push(`/edit/contribution?goal_id=${g.id}&withdraw=1`)} />
      </View>

      <Section title="Plan" style={{ marginTop: space.lg }}>
        <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
          <Stat label="Remaining" value={money(plan.remaining)} />
          <Stat label="Suggested monthly" value={plan.monthlyNeeded ? money(plan.monthlyNeeded) : '—'} tone="accent" />
        </View>
        <Card style={{ gap: space.sm }}>
          {plan.remaining === 0 ? <Txt tone="success">Goal reached — congratulations!</Txt> : (
            <>
              {plan.monthlyNeeded ? <Txt>Calculation: {money(plan.remaining)} ÷ {Math.max(1, plan.monthsLeft ?? 1)} month(s) = <Txt style={{ fontWeight: '700' }}>{money(plan.monthlyNeeded)}/month</Txt> (or {money(plan.weeklyNeeded ?? 0)}/week).</Txt>
                : <Txt tone="secondary">Add a target date to get a suggested monthly contribution.</Txt>}
              {plan.projectedDate && <Txt tone="secondary">Estimate: at your average pace over recent months you'd finish around {date(plan.projectedDate)}{plan.onTrack === false ? ' — after your target date.' : plan.onTrack ? ' — on track.' : '.'}</Txt>}
              {g.recurring_amount ? <Txt tone="secondary">Planned contribution: {money(g.recurring_amount)} {g.recurring_rule && g.recurring_rule !== 'none' ? g.recurring_rule : ''} (you'll get a reminder).</Txt> : null}
              <Txt variant="caption" tone="tertiary">Suggestions are simple arithmetic on your own numbers, not financial advice. No returns or interest are assumed.</Txt>
            </>
          )}
        </Card>
      </Section>

      <Section title="Contribution history">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {cs.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>No contributions yet.</Txt> : cs.map((c, i) => (
            <ListRow key={c.id} icon={c.amount >= 0 ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'} iconColor={c.amount >= 0 ? '#34C759' : '#FF375F'}
              title={money(c.amount, { sign: true })} subtitle={`${shortDate(c.date)}${c.note ? ' · ' + c.note : ''}`} onPress={() => router.push(`/edit/contribution?id=${c.id}&goal_id=${g.id}`)} last={i === cs.length - 1} />
          ))}
        </Card>
      </Section>
    </Screen>
  );
}
