import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { SelectField, SwitchRow } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ListRow, Section, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { TABLES, TABLE_NAMES, type TableName } from '@/db/schema';
import { dateTime, useFormatDeps } from '@/lib/format';
import { createBackup, exportCSV, importTransactionsCSV, pickBackup, restoreBackup, summarizeBackup, wipeLocalUserData } from '@/services/dataTransfer';
import { cacheDirSize, clearCache } from '@/services/files';
import { ensureDefaults } from '@/services/finance';
import { countConflicts, pendingCount, syncNow } from '@/services/sync';
import { cloudAvailable, useAuth } from '@/stores/auth';
import { confirmSensitive } from '@/stores/lock';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

export default function DataSettings() {
  useFormatDeps();
  const s = useSettings();
  const user = useAuth((x) => x.user);
  const [busy, setBusy] = useState<string | null>(null);
  const [csvTable, setCsvTable] = useState<TableName | null>('transactions');
  const [backupDocs, setBackupDocs] = useState(false);
  const [restore, setRestore] = useState<Awaited<ReturnType<typeof pickBackup>>>(null);
  const [restoreSettings, setRestoreSettings] = useState(false);
  const [cache, setCache] = useState(cacheDirSize());
  const { data: status } = useLiveQuery(async () => ({ pending: await pendingCount(), conflicts: await countConflicts() }), [...TABLE_NAMES, 'sync_conflicts']);
  const cloud = user?.mode === 'cloud';

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };

  return (
    <Screen back title="Data & privacy">
      <Section title="Sync">
        {cloud ? (
          <>
            <Card padded={false} style={{ paddingHorizontal: space.lg }}>
              <SwitchRow label="Sync with cloud" subtitle="Encrypted in transit; protected by row-level security" value={s.syncEnabled} onChange={(v) => s.set({ syncEnabled: v })} />
              <ListRow title="Last synced" value={s.lastSyncAt ? dateTime(s.lastSyncAt) : 'Never'} />
              <ListRow title="Waiting to upload" value={String(status?.pending ?? '…')} />
              <ListRow title="Conflicts to review" value={String(status?.conflicts ?? 0)} valueTone={status?.conflicts ? 'warning' : undefined} onPress={status?.conflicts ? () => router.push('/settings/conflicts') : undefined} last />
            </Card>
            <Button title="Sync now" icon="sync-outline" variant="tinted" style={{ marginTop: space.md }} loading={busy === 'sync'} disabled={!s.syncEnabled}
              onPress={() => run('sync', async () => { const r = await syncNow(); Alert.alert('Sync complete', `Uploaded ${r.pushed}, downloaded ${r.pulled}.${r.conflicts ? ` ${r.conflicts} conflict(s) need your review.` : ''}`); })} />
          </>
        ) : (
          <Card><Txt tone="secondary">{cloudAvailable ? 'This is a device-only profile. Sign out and create an account to sync between devices.' : 'Cloud sync is not configured in this build. Use backups below to keep a copy of your data.'}</Txt></Card>
        )}
      </Section>

      <Section title="Backup & restore">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label="Include document files" subtitle="Decrypted copies are placed in the backup file — store it somewhere safe" value={backupDocs} onChange={setBackupDocs} last />
        </Card>
        <Button title="Create backup" icon="archive-outline" style={{ marginTop: space.md }} loading={busy === 'backup'} onPress={() => run('backup', () => createBackup(backupDocs))} />
        <Button title="Restore from backup" icon="refresh-outline" variant="tinted" style={{ marginTop: space.md }} loading={busy === 'pick'}
          onPress={() => run('pick', async () => { const b = await pickBackup(); if (b) setRestore(b); })} />
      </Section>

      <Section title="Export & import">
        <SelectField label="Export as CSV" value={csvTable} onChange={setCsvTable} options={TABLE_NAMES.map((t) => ({ value: t, label: TABLES[t].label }))} />
        <Button title="Export CSV" icon="grid-outline" variant="tinted" loading={busy === 'csv'} onPress={() => csvTable && run('csv', () => exportCSV(csvTable))} />
        <Card padded={false} style={{ paddingHorizontal: space.lg, marginTop: space.md }}>
          <ListRow icon="document-outline" title="PDF financial reports" onPress={() => router.push('/finance/reports')} />
          <ListRow icon="cloud-upload-outline" title="Import transactions (CSV)" subtitle="Columns: date, type, amount, category, account, payee, notes" last
            onPress={() => run('import', async () => {
              const r = await importTransactionsCSV();
              if (r) Alert.alert('Import finished', `Imported ${r.imported} transaction(s).${r.errors.length ? `\n\n${r.errors.length} row(s) skipped:\n${r.errors.slice(0, 6).join('\n')}` : ''}`);
            })} />
        </Card>
        {busy === 'import' && <ActivityIndicator style={{ marginTop: space.md }} />}
      </Section>

      <Section title="Privacy">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <SwitchRow label="Hide balances" subtitle="Mask amounts on screen (tap the eye on Finances)" value={s.hideBalances} onChange={(v) => s.set({ hideBalances: v })} />
          <ListRow title="Analytics & tracking" value="None" />
          <ListRow title="AI / third-party data sharing" value="None" last />
        </Card>
        <Txt variant="footnote" tone="secondary" style={{ marginTop: space.sm, marginLeft: 4 }}>Suggestions run on your device. Nothing is shared with third parties. Cloud sync (if enabled) stores your records only in your own Supabase project.</Txt>
      </Section>

      <Section title="Storage">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow title="Temporary cache" value={`${(cache / 1024 / 1024).toFixed(1)} MB`} />
          <ListRow title="Clear local cache" icon="trash-bin-outline" chevron={false} onPress={() => { clearCache(); setCache(cacheDirSize()); Alert.alert('Cache cleared', 'Temporary files were removed. Your data and documents are untouched.'); }} />
          <ListRow title="Erase all data on this device" icon="warning-outline" iconColor="#FF3B30" chevron={false} last
            onPress={() => Alert.alert('Erase all local data?', cloud ? 'Records already synced remain in your cloud account and will download again on next sync.' : 'This permanently deletes everything for this profile. Export a backup first.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Erase', style: 'destructive', onPress: async () => { if (await confirmSensitive('Erase all ACRILIS data on this device?')) { await wipeLocalUserData(); await ensureDefaults(); Alert.alert('Data erased'); } } },
            ])} />
        </Card>
      </Section>

      <Sheet visible={!!restore} onClose={() => setRestore(null)} title="Restore backup">
        {restore && <>
          <Txt tone="secondary" style={{ marginBottom: space.md }}>Backup from {dateTime(restore.exportedAt)}. Records are merged: missing ones are added, newer versions replace older ones, nothing else is deleted.</Txt>
          <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}>
            {summarizeBackup(restore).map((x, i, arr) => <ListRow key={x.table} title={TABLES[x.table as TableName]?.label ?? x.table} value={String(x.count)} last={i === arr.length - 1} />)}
            {restore.documents && <ListRow title="Document files" value={String(Object.keys(restore.documents).length)} last />}
          </Card>
          <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}><SwitchRow label="Also restore settings" value={restoreSettings} onChange={setRestoreSettings} last /></Card>
          <Button title="Restore" loading={busy === 'restore'} onPress={() => run('restore', async () => {
            const r = await restoreBackup(restore, { restoreSettings });
            setRestore(null);
            Alert.alert('Restore complete', `Added ${r.inserted}, updated ${r.updated}, unchanged ${r.skipped}.`);
          })} />
        </>}
      </Sheet>
    </Screen>
  );
}
