import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, IconButton, ListRow, Pill, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { DOC_CATEGORIES } from '@/features/options';
import { shortDate, useFormatDeps } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { space } from '@/theme/tokens';

export default function Documents() {
  useFormatDeps();
  const { linked_type, linked_id } = useLocalSearchParams<{ linked_type?: string; linked_id?: string }>();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const { data, loading } = useLiveQuery(() => db.documents.list({
    where: linked_id ? 'linked_type = ? AND linked_id = ?' : undefined, params: linked_id ? [linked_type ?? '', linked_id] : [], orderBy: 'created_at DESC',
  }), ['documents'], [linked_id]);
  const list = (data ?? []).filter((d) => (cat === 'all' || d.category === cat) && (!q || `${d.title} ${d.notes ?? ''} ${d.file_name ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const addHref = `/documents/edit${linked_id ? `?linked_type=${linked_type}&linked_id=${linked_id}` : ''}`;
  return (
    <Screen back title="Documents" subtitle={linked_id ? 'Linked documents' : 'Encrypted on this device'} right={<IconButton icon="add" tone="accent" label="Add document" onPress={() => router.push(addHref as never)} />}>
      <TextField icon="search" placeholder="Search documents" value={q} onChangeText={setQ} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
        <Chip label="All" selected={cat === 'all'} onPress={() => setCat('all')} />
        {DOC_CATEGORIES.map((c) => <Chip key={c.value} label={c.label} selected={cat === c.value} onPress={() => setCat(c.value)} />)}
      </ScrollView>
      {loading && !data ? <SkeletonList /> : list.length === 0 ? (
        <EmptyState icon="folder-open-outline" title={data?.length ? 'No matches' : 'Your private vault'} message={data?.length ? undefined : 'Store receipts, warranties, insurance, contracts and IDs. Files are encrypted with AES-256 on this device.'} actionLabel="Add document" onAction={() => router.push(addHref as never)} />
      ) : (
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {list.map((d, i) => {
            const n = d.expiry_date ? daysUntil(d.expiry_date) : null;
            const c = DOC_CATEGORIES.find((x) => x.value === d.category);
            return (
              <ListRow key={d.id} icon={c?.icon ?? 'document-outline'} iconColor="#0A84FF" title={d.title}
                subtitle={[c?.label, d.file_name, d.expiry_date ? `expires ${shortDate(d.expiry_date)}` : null].filter(Boolean).join(' · ')}
                right={n !== null && n <= 30 ? <Pill label={n < 0 ? 'Expired' : `${n}d`} tone={n < 0 ? 'danger' : 'warning'} /> : d.encrypted ? <Pill label="Encrypted" icon="lock-closed" /> : null}
                onPress={() => router.push(`/documents/${d.id}`)} last={i === list.length - 1} />
            );
          })}
        </Card>
      )}
      <Txt variant="caption" tone="tertiary" style={{ marginTop: space.lg, marginLeft: 4 }}>Document files stay on this device (included in encrypted backups you export). Only titles and dates sync to the cloud.</Txt>
    </Screen>
  );
}
