import { goBack } from '@/lib/nav';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, IconButton, ListRow, SkeletonList, Txt } from '@/components/ui';
import { logActivity } from '@/db/activity';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { DOC_CATEGORIES } from '@/features/options';
import { date, useFormatDeps } from '@/lib/format';
import { confirmSensitive } from '@/stores/lock';
import { clearPreviewCache, decryptToTemp, secureDelete } from '@/services/files';
import { space } from '@/theme/tokens';

export default function DocumentDetail() {
  useFormatDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: d, loading } = useLiveQuery(() => db.documents.get(id), ['documents'], [id]);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => clearPreviewCache(), []);

  if (loading && d === undefined) return <Screen back><SkeletonList /></Screen>;
  if (!d) return <Screen back><EmptyState icon="document-outline" title="Document not found" /></Screen>;

  const decrypt = async () => {
    if (!d.file_path) return null;
    return decryptToTemp(d.file_path, d.file_name ?? 'file');
  };

  const show = async () => {
    setBusy(true);
    try {
      const f = await decrypt();
      if (!f) return;
      if ((d.mime ?? '').startsWith('image/')) setPreview(f.uri);
      else {
        try {
          if (await f.canPreview()) await f.preview();
          else await Sharing.shareAsync(f.uri, { mimeType: d.mime ?? undefined, UTI: d.mime === 'application/pdf' ? 'com.adobe.pdf' : undefined });
        } catch { await Sharing.shareAsync(f.uri, { mimeType: d.mime ?? undefined }); }
      }
    } catch (e) { Alert.alert("Couldn't open", (e as Error).message); } finally { setBusy(false); }
  };

  const share = async () => {
    const ok = await confirmSensitive('Export this document? The decrypted copy will leave the vault.');
    if (!ok) return;
    try { const f = await decrypt(); if (f) await Sharing.shareAsync(f.uri, { mimeType: d.mime ?? undefined, dialogTitle: d.title }); }
    catch (e) { Alert.alert("Couldn't share", (e as Error).message); }
  };

  const remove = () => Alert.alert('Securely delete?', 'The encrypted file is overwritten and removed from this device. This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      await secureDelete(d.file_path);
      await db.documents.update(d.id, { file_path: null });
      await db.documents.remove(d.id);
      logActivity('deleted', 'document', d.id, `Deleted ${d.title}`);
      goBack();
    } },
  ]);

  return (
    <Screen back right={<IconButton icon="create-outline" label="Edit" onPress={() => router.push(`/documents/edit?id=${d.id}`)} />}>
      <Txt variant="title">{d.title}</Txt>
      <Txt tone="secondary" style={{ marginBottom: space.lg }}>{DOC_CATEGORIES.find((c) => c.value === d.category)?.label}{d.encrypted ? ' · AES-256 encrypted' : ''}</Txt>
      {preview ? (
        <Image source={{ uri: preview }} style={{ width: '100%', aspectRatio: 0.75, borderRadius: 16, marginBottom: space.lg }} contentFit="contain" accessibilityLabel={`${d.title} preview`} />
      ) : (
        <Button title={d.file_path ? 'View document' : 'File missing on this device'} icon="eye-outline" onPress={show} disabled={!d.file_path || busy} style={{ marginBottom: space.md }} />
      )}
      {busy && <ActivityIndicator style={{ marginBottom: space.md }} />}
      <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.xl }}>
        <ListRow title="File" value={d.file_name ?? '—'} />
        <ListRow title="Size" value={d.size ? `${(d.size / 1024).toFixed(0)} KB` : '—'} />
        <ListRow title="Added" value={date(d.created_at)} />
        <ListRow title="Expires" value={d.expiry_date ? date(d.expiry_date) : '—'} last={!d.notes} />
        {d.notes && <ListRow title="Notes" subtitle={d.notes} last />}
      </Card>
      <View style={{ gap: space.md }}>
        <Button title="Share / export" icon="share-outline" variant="tinted" onPress={share} disabled={!d.file_path} />
        <Button title="Secure delete" icon="trash-outline" variant="destructive" onPress={remove} />
      </View>
    </Screen>
  );
}
