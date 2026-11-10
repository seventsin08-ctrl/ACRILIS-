import { router } from 'expo-router';
import React from 'react';
import { SelectField } from '@/components/fields';
import { Screen } from '@/components/Screen';
import { Card, ListRow, Section, Txt } from '@/components/ui';
import { CURRENCIES } from '@/lib/money';
import { currentPeriod } from '@/services/finance';
import { shortDate } from '@/lib/format';
import { useSettings } from '@/stores/settings';
import { space } from '@/theme/tokens';

export default function FinanceSettings() {
  const s = useSettings();
  const p = currentPeriod();
  return (
    <Screen back title="Finance">
      <SelectField label="Currency" value={s.currency} onChange={(v) => v && s.set({ currency: v })}
        options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol}  ${c.name} (${c.code})` }))}
        hint="Amounts are stored exactly as entered; changing currency changes display and new entries — it does not convert existing amounts." />
      <SelectField label="Financial month starts on day" value={String(s.financialMonthStartDay)} onChange={(v) => v && s.set({ financialMonthStartDay: Number(v) })}
        options={Array.from({ length: 28 }).map((_, i) => ({ value: String(i + 1), label: `Day ${i + 1}${i === 0 ? ' (calendar month)' : ''}` }))}
        hint={`Current period: ${shortDate(p.start)} – ${shortDate(p.end)}. Useful if you're paid on the 15th, for example.`} />
      <Section title="Budgets & categories">
        <Card padded={false} style={{ paddingHorizontal: space.lg }}>
          <ListRow icon="pie-chart-outline" title="Budgets" subtitle="Monthly and per-category budgets" onPress={() => router.push('/finance/budgets')} />
          <ListRow icon="pricetags-outline" title="Default categories" subtitle="Add, rename, recolor" onPress={() => router.push('/finance/budgets')} />
          <ListRow icon="wallet-outline" title="Accounts & wallets" onPress={() => router.push('/finance/accounts')} last />
        </Card>
      </Section>
      <Txt variant="footnote" tone="secondary">ACRILIS doesn't connect to banks. Balances come only from what you record.</Txt>
    </Screen>
  );
}
