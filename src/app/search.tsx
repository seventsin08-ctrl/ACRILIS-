import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, ListRow, Section, SkeletonList } from '@/components/ui';
import { clearRecent, globalSearch, pushRecent, recentItems, SEARCH_TYPES, type SearchHit } from '@/services/search';
import { space } from '@/theme/tokens';

export default function Search() {
  const [q, setQ] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const [sort, setSort] = useState<'recent' | 'az'>('recent');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [recent, setRecent] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { recentItems().then(setRecent); }, []);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const h = setTimeout(() => { setBusy(true); globalSearch(q, types).then(setHits).finally(() => setBusy(false)); }, 200);
    return () => clearTimeout(h);
  }, [q, types]);

  const open = (h: SearchHit) => { pushRecent(h); router.push(h.route as never); };
  const visible = q.trim().length < 2 ? null : hits;
  const sorted = visible ? (sort === 'az' ? [...visible].sort((a, b) => a.title.localeCompare(b.title)) : visible) : null;

  return (
    <Screen back title="Search" keyboard>
      <TextField icon="search" placeholder="Search everything" value={q} onChangeText={setQ} autoFocus returnKeyType="search" autoCorrect={false} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
        <Chip label={sort === 'recent' ? 'Sort: recent' : 'Sort: A–Z'} icon="swap-vertical" onPress={() => setSort(sort === 'recent' ? 'az' : 'recent')} />
        <Chip label="All" selected={!types.length} onPress={() => setTypes([])} />
        {SEARCH_TYPES.map((t) => <Chip key={t} label={t} selected={types.includes(t)} onPress={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} />)}
      </ScrollView>
      {sorted === null ? (
        recent.length ? (
          <Section title="Recently opened" action="Clear" onAction={() => { clearRecent(); setRecent([]); }}>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              {recent.map((h, i) => <ListRow key={h.key} icon={h.icon as never} title={h.title} subtitle={`${h.type}${h.subtitle ? ' · ' + h.subtitle : ''}`} onPress={() => open(h)} last={i === recent.length - 1} />)}
            </Card>
          </Section>
        ) : <EmptyState icon="search" title="Search ACRILIS" message="Vehicles, bills, groceries, transactions, tasks, notes, documents, events and goals." />
      ) : busy && !sorted.length ? <SkeletonList /> : sorted.length === 0 ? <EmptyState icon="search" title="No results" message={`Nothing matches “${q}”.`} /> : (
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {sorted.map((h, i) => <ListRow key={h.key} icon={h.icon as never} title={h.title} subtitle={`${h.type}${h.subtitle ? ' · ' + h.subtitle : ''}`} onPress={() => open(h)} last={i === sorted.length - 1} />)}
        </Card>
      )}
    </Screen>
  );
}
