import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Button, Card, EmptyState, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { TABLES } from '@/db/schema';
import { dateTime, useFormatDeps } from '@/lib/format';
import { listConflicts, resolveConflict } from '@/services/sync';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

const SKIP = new Set(['created_at', 'updated_at']);

export default function Conflicts() {
  useFormatDeps();
  const { colors } = useTheme();
  const { data, loading } = useLiveQuery(listConflicts, ['sync_conflicts']);
  return (
    <Screen back title="Sync conflicts" subtitle="The same record changed here and on another device. Choose which version to keep — nothing is overwritten until you do.">
      {loading && !data ? <SkeletonList /> : !data?.length ? <EmptyState icon="checkmark-done-outline" title="No conflicts" /> : data.map((c) => {
        const local = JSON.parse(c.local_data) as Record<string, unknown>;
        const remote = JSON.parse(c.remote_data) as Record<string, unknown>;
        const keys = [...new Set([...Object.keys(local), ...Object.keys(remote)])].filter((k) => !SKIP.has(k) && JSON.stringify(local[k] ?? null) !== JSON.stringify(remote[k] ?? null));
        return (
          <Card key={c.id} style={{ gap: space.sm, marginBottom: space.lg }}>
            <Txt variant="headline">{TABLES[c.table_name]?.label ?? c.table_name}: {String(local.name ?? local.title ?? local.payee ?? remote.name ?? remote.title ?? c.record_id.slice(0, 8))}</Txt>
            <Txt variant="caption" tone="secondary">Cloud version from {dateTime(c.remote_updated_at)}</Txt>
            {keys.map((k) => (
              <View key={k} style={{ backgroundColor: colors.fill, borderRadius: 10, padding: space.sm }}>
                <Txt variant="caption" tone="secondary">{k.replace(/_/g, ' ')}</Txt>
                <Txt variant="footnote">This device: {String(local[k] ?? '—')}</Txt>
                <Txt variant="footnote">Cloud: {String(remote[k] ?? '—')}</Txt>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
              <Button title="Keep this device" size="md" style={{ flex: 1 }} onPress={() => resolveConflict(c.id, 'local')} />
              <Button title="Keep cloud" size="md" variant="tinted" style={{ flex: 1 }} onPress={() => resolveConflict(c.id, 'remote')} />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
