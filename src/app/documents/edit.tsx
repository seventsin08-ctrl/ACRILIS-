import { goBack } from '@/lib/nav';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { DateField, SelectField, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Button, Card, ListRow, Txt } from '@/components/ui';
import { logActivity } from '@/db/activity';
import { db } from '@/db/models';
import { DOC_CATEGORIES } from '@/features/options';
import { haptic } from '@/lib/haptics';
import { encryptIntoVault, pickDocument, pickImage, secureDelete } from '@/services/files';
import { space } from '@/theme/tokens';

export default function EditDocument() {
  const p = useLocalSearchParams<{ id?: string; linked_type?: string; linked_id?: string }>();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string | null>('receipt');
  const [expiry, setExpiry] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<{ uri: string; name: string; mime: string; size: number } | null>(null);
  const [existingName, setExistingName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!p.id) return;
    db.documents.get(p.id).then((d) => {
      if (!d) return;
      setTitle(d.title); setCategory(d.category); setExpiry(d.expiry_date); setNotes(d.notes ?? ''); setExistingName(d.file_name);
    });
  }, [p.id]);

  const choose = () => Alert.alert('Attach', undefined, [
    { text: 'PDF or file', onPress: async () => { const f = await pickDocument(['application/pdf', 'image/*', 'text/plain']); if (f) { setFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, '')); } } },
    { text: 'Photo / scan', onPress: async () => { const uri = await pickImage(); if (uri) { setFile({ uri, name: `scan-${Date.now()}.jpg`, mime: 'image/jpeg', size: 0 }); } } },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const save = async () => {
    if (!title.trim()) return setErr('Title is required');
    if (!p.id && !file) return setErr('Attach a file or photo');
    if (file && file.size > 25 * 1024 * 1024) return setErr('Files up to 25 MB are supported');
    setBusy(true);
    try {
      let enc: string | null = null;
      if (file) enc = await encryptIntoVault(file.uri);
      if (p.id) {
        const old = await db.documents.get(p.id);
        const patch: Record<string, unknown> = { title: title.trim(), category, expiry_date: expiry, notes: notes || null };
        if (enc && file) { Object.assign(patch, { file_path: enc, file_name: file.name, mime: file.mime, size: file.size, encrypted: 1 }); }
        await db.documents.update(p.id, patch);
        if (enc && old?.file_path) await secureDelete(old.file_path);
        logActivity('updated', 'document', p.id, `Updated ${title}`);
      } else {
        const id = await db.documents.insert({ title: title.trim(), category: category ?? 'other', expiry_date: expiry, notes: notes || null, file_path: enc, file_name: file!.name, mime: file!.mime, size: file!.size, encrypted: 1, linked_type: p.linked_type ?? null, linked_id: p.linked_id ?? null });
        logActivity('created', 'document', id, `Added ${title}`);
      }
      haptic('success');
      goBack();
    } catch (e) {
      Alert.alert("Couldn't save document", (e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <Screen back title={p.id ? 'Edit document' : 'Add document'} keyboard footer={<Button title="Save" onPress={save} loading={busy} />}>
      {err && <Card style={{ marginBottom: space.lg }}><Txt tone="danger">{err}</Txt></Card>}
      <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}>
        <ListRow icon={file ? 'document-attach' : 'cloud-upload-outline'} title={file ? file.name : existingName ? `Current: ${existingName}` : 'Choose file or take photo'}
          subtitle={file ? 'Will be encrypted on save' : existingName ? 'Tap to replace' : 'PDF, image or text'} onPress={choose} last />
      </Card>
      <TextField label="Title" value={title} onChangeText={(v) => { setTitle(v); setErr(null); }} />
      <SelectField label="Category" value={category} onChange={setCategory} options={DOC_CATEGORIES} />
      <DateField label="Expiry date (optional)" value={expiry} onChange={setExpiry} hint="You'll be reminded 30 and 7 days before" />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
