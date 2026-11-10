import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Ring } from '@/components/charts';
import { Screen } from '@/components/Screen';
import { Appear, Card, EmptyState, IconButton, Pill, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { GOAL_KINDS, planGoal } from '@/lib/savings';
import { space } from '@/theme/tokens';

async function load() {
  const goals = await db.goals.list({ orderBy: 'completed_at IS NOT NULL, target_date IS NULL, target_date' });
  const contribs = await db.goalContributions.list();
  return goals.map((g) => {
    const cs = contribs.filter((c) => c.goal_id === g.id);
    const saved = cs.reduce((s, c) => s + c.amount, 0);
    return { ...g, saved, plan: planGoal(g, saved, cs) };
  });
}

export default function Savings() {
  useFormatDeps();
  const { data, loading } = useLiveQuery(load, ['goals', 'goal_contributions']);
  const totalSaved = (data ?? []).reduce((s, g) => s + g.saved, 0);
  const totalTarget = (data ?? []).filter((g) => !g.completed_at).reduce((s, g) => s + g.target, 0);
  return (
    <Screen back title="Savings" right={<IconButton icon="add" tone="accent" label="New goal" onPress={() => router.push('/edit/goal')} />}>
      {loading && !data ? <SkeletonList /> : !data?.length ? (
        <EmptyState icon="flag-outline" title="No savings goals yet" message="Emergency fund, a new car, a trip — set a target and ACRILIS shows what to set aside each month." actionLabel="Create goal" onAction={() => router.push('/edit/goal')} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.xl }}>
            <Stat label="Total saved" value={money(totalSaved)} icon="wallet-outline" tone="success" />
            <Stat label="Active targets" value={money(totalTarget, { compact: true })} icon="flag-outline" />
          </View>
          {data.map((g, i) => (
            <Appear key={g.id} index={i}>
              <Card onPress={() => router.push(`/savings/${g.id}`)} style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center', marginBottom: space.md }}>
                <Ring value={g.plan.progress} size={64} color={g.color ?? undefined} label={`${g.name} progress`} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt variant="headline" numberOfLines={1}>{g.name}</Txt>
                  <Txt variant="footnote" tone="secondary">{money(g.saved)} of {money(g.target)}</Txt>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <Pill label={GOAL_KINDS.find((k) => k.value === g.kind)?.label ?? 'Goal'} />
                    {g.completed_at ? <Pill label="Completed" tone="success" icon="checkmark" /> :
                      g.plan.overdue ? <Pill label="Past target date" tone="danger" /> :
                      g.plan.monthlyNeeded ? <Pill label={`${money(g.plan.monthlyNeeded)}/mo by ${shortDate(g.target_date)}`} tone={g.plan.onTrack === false ? 'warning' : 'info'} /> : null}
                  </View>
                </View>
              </Card>
            </Appear>
          ))}
        </>
      )}
    </Screen>
  );
}
