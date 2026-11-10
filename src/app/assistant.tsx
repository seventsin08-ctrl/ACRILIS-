import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { SuggestionCard } from '@/components/SuggestionCard';
import { EmptyState, Segmented, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { loadSuggestions } from '@/services/assistant';
import { space } from '@/theme/tokens';

export default function Assistant() {
  const [tab, setTab] = useState<'active' | 'hidden'>('active');
  const { data, loading } = useLiveQuery(() => loadSuggestions({ includeHidden: true }),
    ['bills', 'bill_payments', 'tasks', 'vehicles', 'vehicle_services', 'goals', 'goal_contributions', 'transactions', 'documents', 'household_items', 'categories', 'accounts', 'suggestion_state']);
  const list = (data ?? []).filter((s) => (tab === 'active' ? !s.hidden : s.hidden));
  return (
    <Screen back title="For you" subtitle="Rule-based suggestions from your own data. Tap “Why?” to see the exact numbers.">
      <Segmented value={tab} onChange={setTab} options={[{ value: 'active', label: 'Active' }, { value: 'hidden', label: 'Dismissed & snoozed' }]} />
      <View style={{ height: space.lg }} />
      {loading && !data ? <SkeletonList /> : list.length === 0 ? (
        <EmptyState icon="sparkles-outline" title={tab === 'active' ? "You're all caught up" : 'Nothing hidden'} message={tab === 'active' ? 'Suggestions appear when bills, maintenance, budgets, goals or deadlines need attention.' : undefined} />
      ) : <View style={{ gap: space.md }}>{list.map((s) => <SuggestionCard key={s.key} s={s} hidden={s.hidden} />)}</View>}
      <Txt variant="caption" tone="tertiary" style={{ marginTop: space.xl }}>
        All suggestions are computed on this device. No data is sent to any AI service. Financial figures are arithmetic on your records, not financial advice.
      </Txt>
    </Screen>
  );
}
