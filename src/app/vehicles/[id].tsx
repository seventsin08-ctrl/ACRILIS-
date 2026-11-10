import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Bars } from '@/components/charts';
import { NumberField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, EmptyState, IconButton, IconTile, ListRow, Pill, Section, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { SERVICE_TYPES } from '@/features/options';
import { date, money, shortDate, useFormatDeps } from '@/lib/format';
import { daysUntil } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function VehicleDetail() {
  useFormatDeps();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [odoOpen, setOdoOpen] = useState(false);
  const [odo, setOdo] = useState('');
  const { data, loading } = useLiveQuery(async () => {
    const v = await db.vehicles.get(id);
    const services = await db.vehicleServices.list({ where: 'vehicle_id = ?', params: [id], orderBy: 'date DESC, created_at DESC' });
    return { v, services };
  }, ['vehicles', 'vehicle_services'], [id]);

  if (loading && !data) return <Screen back><SkeletonList /></Screen>;
  const v = data?.v;
  if (!v) return <Screen back><EmptyState icon="car-outline" title="Vehicle not found" /></Screen>;
  const services = data!.services;

  // latest record per service type → upcoming schedule
  const latest = new Map<string, (typeof services)[number]>();
  for (const s of services) if (!latest.has(s.service_type)) latest.set(s.service_type, s);
  const upcoming = [...latest.values()].filter((s) => s.next_date || s.next_mileage).sort((a, b) => (a.next_date ?? '9').localeCompare(b.next_date ?? '9'));

  const total = services.reduce((s, x) => s + (x.cost ?? 0), 0);
  const year = new Date().getFullYear();
  const ytd = services.filter((s) => s.date.startsWith(String(year))).reduce((s, x) => s + (x.cost ?? 0), 0);
  const months = Array.from({ length: 6 }).map((_, i) => { const d = new Date(); d.setMonth(d.getMonth() - 5 + i); return d.toISOString().slice(0, 7); });
  const trend = months.map((m) => ({ label: m.slice(5), values: [services.filter((s) => s.date.startsWith(m)).reduce((s, x) => s + (x.cost ?? 0), 0)] }));

  return (
    <Screen back right={<IconButton icon="create-outline" label="Edit vehicle" onPress={() => router.push(`/edit/vehicle?id=${v.id}`)} />}>
      <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.xl }}>
        {v.photo_uri ? <Image source={{ uri: v.photo_uri }} style={{ width: '100%', height: 190, borderRadius: 22 }} contentFit="cover" accessibilityLabel={`${v.name} photo`} /> : <IconTile icon="car-sport" size={88} color="#5E5CE6" />}
        <Txt variant="title" align="center">{v.name}</Txt>
        <Txt tone="secondary" align="center">{[v.year, v.brand, v.model, v.fuel_type].filter(Boolean).join(' · ')}</Txt>
      </View>

      <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
        <Stat label="Odometer" value={v.mileage !== null ? `${v.mileage.toLocaleString()} km` : '—'} icon="speedometer-outline" />
        <Stat label="Total spent" value={money(total)} icon="cash-outline" />
      </View>
      <Button title="Update odometer" icon="speedometer-outline" variant="tinted" onPress={() => { setOdo(v.mileage ? String(v.mileage) : ''); setOdoOpen(true); }} style={{ marginBottom: space.xxl }} />

      <Section title="Upcoming maintenance" action="Log service" onAction={() => router.push(`/edit/vehicle_service?vehicle_id=${v.id}`)}>
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {upcoming.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>Log a service with a next date or mileage to get reminders.</Txt> :
            upcoming.map((s, i) => {
              const n = s.next_date ? daysUntil(s.next_date) : null;
              const km = s.next_mileage && v.mileage !== null ? s.next_mileage - v.mileage : null;
              const overdue = (n !== null && n < 0) || (km !== null && km < 0);
              const soon = (n !== null && n <= 14) || (km !== null && km <= 500);
              return (
                <ListRow key={s.id} icon={(SERVICE_TYPES.find((t) => t.value === s.service_type)?.icon ?? 'construct-outline') as never} iconColor="#5E5CE6" title={s.service_type}
                  subtitle={[s.next_date ? date(s.next_date) : null, s.next_mileage ? `at ${s.next_mileage.toLocaleString()} km` : null, km !== null ? (km < 0 ? `${-km} km over` : `${km.toLocaleString()} km left`) : null].filter(Boolean).join(' · ')}
                  right={<Pill label={overdue ? 'Overdue' : soon ? 'Soon' : 'Scheduled'} tone={overdue ? 'danger' : soon ? 'warning' : 'neutral'} />}
                  chevron={false} onPress={() => router.push(`/edit/vehicle_service?vehicle_id=${v.id}&service_type=${encodeURIComponent(s.service_type)}`)} accessibilityHint="Log this service as done" last={i === upcoming.length - 1} />
              );
            })}
        </Card>
      </Section>

      <Section title="Cost trend (6 months)">
        <Card style={{ gap: space.sm }}>
          <Bars data={trend} series={[{ label: 'Cost', color: '#5E5CE6' }]} height={120} />
          <Txt variant="footnote" tone="secondary">This year: {money(ytd)}</Txt>
        </Card>
      </Section>

      <Section title="Service history">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {services.length === 0 ? <ListRow icon="add-circle-outline" title="Log the first service" onPress={() => router.push(`/edit/vehicle_service?vehicle_id=${v.id}`)} last /> :
            services.map((s, i) => (
              <ListRow key={s.id} title={s.service_type} subtitle={[shortDate(s.date), s.mileage ? `${s.mileage.toLocaleString()} km` : null, s.provider].filter(Boolean).join(' · ')}
                value={s.cost ? money(s.cost) : null} detail={s.receipt_uri ? 'Receipt' : null} onPress={() => router.push(`/edit/vehicle_service?id=${s.id}`)} last={i === services.length - 1} />
            ))}
        </Card>
      </Section>

      <Section title="Details">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow title="Plate number" value={v.plate ?? '—'} />
          <ListRow title="VIN / chassis" value={v.vin ?? '—'} />
          <ListRow title="Purchased" value={v.purchase_date ? date(v.purchase_date) : '—'} />
          <ListRow title="Insurance" value={v.insurance_provider ?? '—'} detail={v.insurance_policy} />
          <ListRow title="Insurance expiry" value={v.insurance_expiry ? date(v.insurance_expiry) : '—'} valueTone={v.insurance_expiry && daysUntil(v.insurance_expiry) < 30 ? 'warning' : undefined} />
          <ListRow title="Registration expiry" value={v.registration_expiry ? date(v.registration_expiry) : '—'} valueTone={v.registration_expiry && daysUntil(v.registration_expiry) < 30 ? 'warning' : undefined} last={!v.notes} />
          {v.notes && <ListRow title="Notes" subtitle={v.notes} last />}
        </Card>
        <Txt variant="caption" tone="tertiary" style={{ marginTop: space.sm, marginLeft: 4 }}>
          Reminders are based on your service records and intervals — ACRILIS does not read vehicle diagnostics.
        </Txt>
      </Section>
      <Button title="Vehicle documents" icon="folder-open-outline" variant="tinted" onPress={() => router.push(`/documents?linked_type=vehicle&linked_id=${v.id}`)} />

      <Sheet visible={odoOpen} onClose={() => setOdoOpen(false)} title="Update odometer">
        <NumberField label="Current mileage (km)" value={odo} onChange={setOdo} />
        <Button title="Save" onPress={async () => {
          const km = parseInt(odo, 10);
          if (!Number.isFinite(km) || km < 0) return Alert.alert('Enter a valid mileage');
          if (v.mileage && km < v.mileage) {
            return Alert.alert('Lower than before', `The last reading was ${v.mileage} km. Save anyway?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Save', onPress: async () => { await db.vehicles.update(v.id, { mileage: km }); setOdoOpen(false); } }]);
          }
          await db.vehicles.update(v.id, { mileage: km });
          setOdoOpen(false);
        }} />
        <View style={{ height: space.md }} />
        <Txt variant="footnote" tone="secondary" style={{ color: colors.textSecondary }}>Mileage-based reminders use this reading.</Txt>
      </Sheet>
    </Screen>
  );
}
