import { router } from 'expo-router';
import React, { useState } from 'react';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, EmptyState, IconButton, ListRow, SkeletonList } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { shortDate, useFormatDeps } from '@/lib/format';
import { space } from '@/theme/tokens';

export default function Notes() {
  useFormatDeps();
  const [q, setQ] = useState('');
  const { data, loading } = useLiveQuery(() => db.notes.list({ orderBy: 'pinned DESC, updated_at DESC' }), ['notes']);
  const list = (data ?? []).filter((n) => !q || `${n.title} ${n.body ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen back title="Notes" right={<IconButton icon="add" tone="accent" label="New note" onPress={() => router.push('/edit/note')} />}>
      <TextField icon="search" placeholder="Search notes" value={q} onChangeText={setQ} />
      {loading && !data ? <SkeletonList /> : !list.length ? <EmptyState icon="document-text-outline" title={data?.length ? 'No matches' : 'No notes yet'} actionLabel="New note" onAction={() => router.push('/edit/note')} /> : (
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {list.map((n, i) => <ListRow key={n.id} icon={n.pinned ? 'pin' : 'document-text-outline'} iconColor="#8E8E93" title={n.title} subtitle={(n.body ?? '').slice(0, 120) || null} detail={shortDate(n.updated_at)} onPress={() => router.push(`/edit/note?id=${n.id}`)} last={i === list.length - 1} />)}
        </Card>
      )}
    </Screen>
  );
}
