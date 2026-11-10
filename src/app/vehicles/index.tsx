import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Appear, Card, EmptyState, IconButton, IconTile, Pill, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { query } from '@/db/repo';
import { money, shortDate, useFormatDeps } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { space } from '@/theme/tokens';

const load = () => query<{ id: string; name: string; brand: string | null; model: string | null; year: number | null; plate: string | null; mileage: number | null; photo_uri: string | null; total: number; next_date: string | null }>(
  `SELECT v.*, COALESCE((SELECT SUM(cost) FROM vehicle_services s WHERE s.vehicle_id = v.id AND s.deleted = 0),0) AS total,
     (SELECT MIN(next_date) FROM vehicle_services s WHERE s.vehicle_id = v.id AND s.deleted = 0 AND s.next_date IS NOT NULL
        AND s.date = (SELECT MAX(s2.date) FROM vehicle_services s2 WHERE s2.vehicle_id = s.vehicle_id AND s2.service_type = s.service_type AND s2.deleted = 0)) AS next_date
   FROM vehicles v WHERE v.user_id = ? AND v.deleted = 0 ORDER BY v.name`);

export default function Vehicles() {
  useFormatDeps();
  const { data, loading } = useLiveQuery(load, ['vehicles', 'vehicle_services']);
  return (
    <Screen back title="Vehicles" right={<IconButton icon="add" tone="accent" label="Add vehicle" onPress={() => router.push('/edit/vehicle')} />}>
      {loading && !data ? <SkeletonList /> : !data?.length ? (
        <EmptyState icon="car-sport-outline" title="No vehicles yet" message="Track maintenance, mileage, insurance and costs for every vehicle you own." actionLabel="Add vehicle" onAction={() => router.push('/edit/vehicle')} />
      ) : data.map((v, i) => {
        const n = v.next_date ? daysUntil(v.next_date) : null;
        return (
          <Appear key={v.id} index={i}>
            <Card onPress={() => router.push(`/vehicles/${v.id}`)} style={{ marginBottom: space.md, flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
              {v.photo_uri ? <Image source={{ uri: v.photo_uri }} style={{ width: 72, height: 72, borderRadius: 16 }} contentFit="cover" /> : <IconTile icon="car-sport" size={72} color="#5E5CE6" />}
              <View style={{ flex: 1, gap: 4 }}>
                <Txt variant="headline" numberOfLines={1}>{v.name}</Txt>
                <Txt variant="footnote" tone="secondary" numberOfLines={1}>{[v.year, v.brand, v.model].filter(Boolean).join(' ') || '—'}{v.plate ? ` · ${v.plate}` : ''}</Txt>
                <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', marginTop: 2 }}>
                  {v.mileage !== null && <Pill label={`${v.mileage.toLocaleString()} km`} />}
                  {n !== null && <Pill label={n < 0 ? 'Service overdue' : `Service ${shortDate(v.next_date)}`} tone={n < 0 ? 'danger' : n <= 14 ? 'warning' : 'neutral'} />}
                  {v.total > 0 && <Pill label={money(v.total, { compact: true })} tone="info" />}
                </View>
              </View>
            </Card>
          </Appear>
        );
      })}
    </Screen>
  );
}
