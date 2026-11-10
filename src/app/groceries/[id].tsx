import { goBack } from '@/lib/nav';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { MoneyField, type Option, SelectField, SwitchRow, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, Chip, EmptyState, IconButton, ListRow, ProgressBar, SkeletonList, Stat, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { money, useFormatDeps } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { minorToInput, parseToMinor, percent } from '@/lib/money';
import { completeShopping, frequentItems, normalizeItem, saveAsTemplate } from '@/services/groceries';
import { getSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

export default function GroceryList() {
  useFormatDeps();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [priceFor, setPriceFor] = useState<{ id: string; name: string; value: string } | null>(null);
  const [finish, setFinish] = useState<{ log: boolean; account: string | null; accounts: Option[]; amount: string } | null>(null);
  const { data, loading } = useLiveQuery(async () => {
    const list = await db.groceryLists.get(id);
    const items = await db.groceryItems.list({ where: 'list_id = ?', params: [id], orderBy: 'purchased, priority DESC, category, name' });
    return { list, items, frequent: await frequentItems(12) };
  }, ['grocery_lists', 'grocery_items'], [id]);

  if (loading && !data) return <Screen back><SkeletonList /></Screen>;
  if (!data?.list) return <Screen back><EmptyState icon="cart-outline" title="List not found" /></Screen>;
  const { list, items } = data;
  const est = items.reduce((s, i) => s + (i.est_price ?? 0), 0);
  const actual = items.filter((i) => i.purchased).reduce((s, i) => s + (i.actual_price ?? i.est_price ?? 0), 0);
  const done = items.filter((i) => i.purchased).length;
  const existing = new Set(items.map((i) => normalizeItem(i.name)));
  const suggestions = data.frequent.filter((f) => !existing.has(normalizeItem(f.name))).slice(0, 8);

  const add = async (n: string, extra: { est_price?: number | null; unit?: string | null; category?: string | null } = {}) => {
    const clean = n.trim();
    if (!clean) return;
    const dup = items.find((i) => normalizeItem(i.name) === normalizeItem(clean));
    const insert = async () => {
      await db.groceryItems.insert({ list_id: id, name: clean, quantity: 1, unit: extra.unit ?? 'pc', est_price: extra.est_price ?? null, actual_price: null, store: null, category: extra.category ?? null, priority: 0, purchased: 0, purchased_at: null, recurring: 0, favorite: 0 });
      haptic('light');
      setName('');
    };
    if (dup) {
      Alert.alert('Already on the list', `“${dup.name}” is already here${dup.quantity ? ` (qty ${dup.quantity})` : ''}.`, [
        { text: 'Increase quantity', onPress: async () => { await db.groceryItems.update(dup.id, { quantity: (dup.quantity ?? 1) + 1 }); setName(''); } },
        { text: 'Add anyway', onPress: insert },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else await insert();
  };

  const toggle = async (it: (typeof items)[number]) => {
    haptic(it.purchased ? 'light' : 'success');
    await db.groceryItems.update(it.id, { purchased: it.purchased ? 0 : 1, purchased_at: it.purchased ? null : new Date().toISOString(), actual_price: it.purchased ? it.actual_price : it.actual_price ?? it.est_price });
  };

  return (
    <Screen back keyboard right={<>
      <IconButton icon="ellipsis-horizontal" label="More" onPress={() => Alert.alert(list.name, undefined, [
        { text: 'Edit list', onPress: () => router.push(`/edit/grocery_list?id=${list.id}`) },
        { text: 'Save as template', onPress: async () => { await saveAsTemplate(list.id); Alert.alert('Template saved'); } },
        { text: 'Uncheck all', onPress: async () => { for (const it of items.filter((i) => i.purchased)) await db.groceryItems.update(it.id, { purchased: 0, purchased_at: null }); } },
        { text: 'Cancel', style: 'cancel' },
      ])} />
    </>}>
      <Txt variant="title">{list.name}</Txt>
      <Txt tone="secondary" style={{ marginBottom: space.lg }}>{[list.store, list.is_template ? 'Template' : null, list.completed_at ? 'Completed' : null].filter(Boolean).join(' · ') || 'Shopping list'}</Txt>
      <View style={{ flexDirection: 'row', gap: space.md, marginBottom: space.md }}>
        <Stat label="Estimated" value={money(est)} />
        <Stat label="In cart (actual)" value={money(actual)} tone={est && actual > est ? 'warning' : undefined} />
      </View>
      <ProgressBar value={percent(done, items.length || 1)} color={colors.success} accessibilityLabel="Items purchased" />
      <Txt variant="footnote" tone="secondary" style={{ marginTop: 6, marginBottom: space.lg }}>{done} of {items.length} items</Txt>

      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><TextField placeholder="Add an item" value={name} onChangeText={setName} returnKeyType="done" onSubmitEditing={() => add(name)} icon="add" /></View>
        <Button title="Add" size="md" onPress={() => add(name)} disabled={!name.trim()} />
      </View>
      {suggestions.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginBottom: space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
          {suggestions.map((f) => <Chip key={f.name} label={f.name} icon="add" onPress={() => add(f.name, { est_price: f.last_price, unit: f.unit, category: f.category })} />)}
        </ScrollView>
      )}

      {items.length === 0 ? <EmptyState icon="basket-outline" title="Empty list" message="Add items above or tap a suggestion from your history." /> : (
        <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.xl }}>
          {items.map((it, i) => (
            <ListRow key={it.id}
              left={
                <Pressable onPress={() => toggle(it)} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: !!it.purchased }} accessibilityLabel={it.name}>
                  <Ionicons name={it.purchased ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={it.purchased ? colors.success : colors.textTertiary} />
                </Pressable>
              }
              title={it.name + (it.favorite ? ' ★' : '')}
              subtitle={[it.quantity ? `${it.quantity} ${it.unit ?? ''}`.trim() : null, it.category, it.priority === 3 ? 'High priority' : null, it.recurring ? 'Regular' : null].filter(Boolean).join(' · ') || null}
              value={it.purchased && it.actual_price !== null ? money(it.actual_price) : it.est_price !== null ? money(it.est_price) : null}
              detail={it.purchased && it.actual_price !== null ? 'actual' : it.est_price !== null ? 'est.' : 'add price'}
              onPress={() => setPriceFor({ id: it.id, name: it.name, value: it.actual_price !== null ? minorToInput(it.actual_price, getSettings().currency) : it.est_price !== null ? minorToInput(it.est_price, getSettings().currency) : '' })}
              onLongPress={() => router.push(`/edit/grocery_item?id=${it.id}`)} accessibilityHint="Tap to set price, long press to edit" chevron={false}
              last={i === items.length - 1} />
          ))}
        </Card>
      )}
      {!list.is_template && !list.completed_at && items.length > 0 && (
        <Button title="Finish shopping" icon="bag-check-outline" variant="inverse" onPress={async () => {
          const accs = await db.accounts.list({ where: 'archived = 0 OR archived IS NULL', orderBy: 'name' });
          setFinish({ log: true, account: accs[0]?.id ?? null, accounts: accs.map((a) => ({ value: a.id, label: a.name })), amount: minorToInput(actual, getSettings().currency) });
        }} />
      )}

      <Sheet visible={!!priceFor} onClose={() => setPriceFor(null)} title={priceFor?.name}>
        <MoneyField label="Price (total for this line)" value={priceFor?.value ?? ''} onChange={(v) => priceFor && setPriceFor({ ...priceFor, value: v })} />
        <Button title="Save price" onPress={async () => {
          if (!priceFor) return;
          const it = items.find((x) => x.id === priceFor.id);
          const minor = parseToMinor(priceFor.value, getSettings().currency);
          await db.groceryItems.update(priceFor.id, it?.purchased ? { actual_price: minor } : { est_price: minor });
          setPriceFor(null);
        }} />
        <Button title="Edit item details" variant="plain" onPress={() => { const i = priceFor?.id; setPriceFor(null); router.push(`/edit/grocery_item?id=${i}`); }} style={{ marginTop: space.sm }} />
      </Sheet>
      <Sheet visible={!!finish} onClose={() => setFinish(null)} title="Finish shopping">
        {finish && <>
          <MoneyField label="Total paid" value={finish.amount} onChange={(v) => setFinish({ ...finish, amount: v })} />
          <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}><SwitchRow label="Record as a Groceries expense" value={finish.log} onChange={(v) => setFinish({ ...finish, log: v })} last /></Card>
          {finish.log && <SelectField label="Paid from" value={finish.account} onChange={(v) => setFinish({ ...finish, account: v })} options={finish.accounts} />}
          <Button title="Complete" onPress={async () => {
            await completeShopping(list.id, { logExpense: finish.log, accountId: finish.account, amount: parseToMinor(finish.amount, getSettings().currency) ?? 0 });
            haptic('success');
            setFinish(null);
            goBack();
          }} />
        </>}
      </Sheet>
    </Screen>
  );
}
