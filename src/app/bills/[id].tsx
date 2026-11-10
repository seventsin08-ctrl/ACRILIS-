import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { DateField, ImageField, MoneyField, type Option, SelectField, SwitchRow, TextField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Card, EmptyState, IconButton, ListRow, Pill, ProgressBar, Section, SkeletonList, Txt } from '@/components/ui';
import { useLiveQuery } from '@/db/hooks';
import { db } from '@/db/models';
import { PAYMENT_METHODS } from '@/features/options';
import { BILL_CATEGORIES, billStatus, STATUS_META } from '@/lib/bills';
import { date, money, shortDate, useFormatDeps } from '@/lib/format';
import { relativeDay, todayISO } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { minorToInput, parseToMinor, percent } from '@/lib/money';
import { paidForPeriod, recordBillPayment } from '@/services/finance';
import { getSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

export default function BillDetail() {
  useFormatDeps();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ amount: '', paid_on: todayISO(), method: null as string | null, notes: '', receipt: null as string | null, log: true, account: null as string | null });
  const [accounts, setAccounts] = useState<Option[]>([]);
  const [busy, setBusy] = useState(false);
  const { data, loading } = useLiveQuery(async () => {
    const b = await db.bills.get(id);
    if (!b) return null;
    const payments = await db.billPayments.list({ where: 'bill_id = ?', params: [id], orderBy: 'paid_on DESC, created_at DESC' });
    const paid = await paidForPeriod(id, b.due_date);
    return { b, payments, paid };
  }, ['bills', 'bill_payments'], [id]);

  if (loading && data === undefined) return <Screen back><SkeletonList /></Screen>;
  if (!data) return <Screen back><EmptyState icon="receipt-outline" title="Bill not found" /></Screen>;
  const { b, payments, paid } = data;
  const st = billStatus(b, paid);
  const remaining = Math.max(0, b.amount - paid);

  const openPay = async () => {
    const accs = await db.accounts.list({ where: 'archived = 0 OR archived IS NULL', orderBy: 'name' });
    setAccounts(accs.map((a) => ({ value: a.id, label: a.name, icon: 'wallet-outline' as const })));
    setForm({ amount: minorToInput(remaining, getSettings().currency), paid_on: todayISO(), method: b.payment_method, notes: '', receipt: null, log: true, account: accs[0]?.id ?? null });
    setOpen(true);
  };

  const submit = async () => {
    const amt = parseToMinor(form.amount, getSettings().currency);
    if (!amt || amt <= 0) return Alert.alert('Enter the amount you paid');
    if (amt > remaining && remaining > 0) {
      const ok = await new Promise<boolean>((r) => Alert.alert('More than remaining', `You're recording ${money(amt)} but only ${money(remaining)} is due. Continue?`, [{ text: 'Cancel', onPress: () => r(false), style: 'cancel' }, { text: 'Record', onPress: () => r(true) }]));
      if (!ok) return;
    }
    setBusy(true);
    try {
      const cat = (await db.categories.list({ where: "name = 'Bills & utilities' AND kind = 'expense'", limit: 1 }))[0];
      const { rolled } = await recordBillPayment(b, { amount: amt, paid_on: form.paid_on, method: form.method, notes: form.notes || null, receipt_uri: form.receipt, accountId: form.account, categoryId: cat?.id ?? null, logExpense: form.log });
      haptic('success');
      setOpen(false);
      if (rolled) Alert.alert('Payment recorded', 'This period is fully paid. The bill has moved to its next due date.');
    } catch (e) { Alert.alert("Couldn't record payment", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Screen back right={<IconButton icon="create-outline" label="Edit bill" onPress={() => router.push(`/edit/bill?id=${b.id}`)} />}>
      <Txt variant="title">{b.name}</Txt>
      <Txt tone="secondary" style={{ marginBottom: space.lg }}>{BILL_CATEGORIES.find((c) => c.value === b.category)?.label} · {b.recurrence === 'none' ? 'one-time' : b.recurrence}{b.payment_method ? ` · ${b.payment_method}` : ''}</Txt>

      <Card style={{ gap: space.md, marginBottom: space.xxl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt tone="secondary">Due {date(b.due_date)}{relativeDay(b.due_date) ? ` · ${relativeDay(b.due_date)}` : ''}</Txt>
          <Pill label={STATUS_META[st].label} tone={STATUS_META[st].tone} />
        </View>
        <Txt variant="money">{money(remaining)}</Txt>
        <ProgressBar value={percent(paid, b.amount)} accessibilityLabel="Paid this period" />
        <Txt variant="footnote" tone="secondary">{money(paid)} paid of {money(b.amount)} for this period</Txt>
        {st !== 'paid' ? <Button title="Record payment" icon="checkmark-circle-outline" onPress={openPay} /> : <Txt tone="success">Fully paid for this period.</Txt>}
        <Txt variant="caption" tone="tertiary">ACRILIS never marks a bill paid on its own — only payments you record count.</Txt>
      </Card>

      <Section title="Payment history">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          {payments.length === 0 ? <Txt tone="secondary" style={{ paddingVertical: space.lg }}>No payments recorded yet.</Txt> : payments.map((p, i) => (
            <ListRow key={p.id} icon="checkmark-circle" iconColor="#34C759" title={money(p.amount)} subtitle={`Paid ${shortDate(p.paid_on)} · for ${shortDate(p.period_due_date)}${p.method ? ' · ' + p.method : ''}`}
              detail={p.notes} chevron={false} last={i === payments.length - 1}
              onLongPress={() => Alert.alert('Delete payment?', 'The linked expense (if any) will also be removed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => {
                await db.billPayments.remove(p.id);
                if (p.transaction_id) await db.transactions.remove(p.transaction_id);
              } }])} accessibilityHint="Long press to delete" />
          ))}
        </Card>
      </Section>
      {b.notes && <Section title="Notes"><Card><Txt>{b.notes}</Txt></Card></Section>}

      <Sheet visible={open} onClose={() => setOpen(false)} title="Record payment">
        <MoneyField label="Amount paid" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
        <DateField label="Paid on" value={form.paid_on} onChange={(v) => setForm({ ...form, paid_on: v ?? todayISO() })} clearable={false} />
        <SelectField label="Method" value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={PAYMENT_METHODS} allowEmpty />
        <TextField label="Reference / notes" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} />
        <ImageField label="Receipt" value={form.receipt} onChange={(v) => setForm({ ...form, receipt: v })} />
        <Card padded={false} style={{ paddingHorizontal: space.lg, marginBottom: space.lg }}><SwitchRow label="Also record as an expense" value={form.log} onChange={(v) => setForm({ ...form, log: v })} last /></Card>
        {form.log && <SelectField label="Paid from account" value={form.account} onChange={(v) => setForm({ ...form, account: v })} options={accounts} />}
        <Button title="Save payment" onPress={submit} loading={busy} />
      </Sheet>
    </Screen>
  );
}
