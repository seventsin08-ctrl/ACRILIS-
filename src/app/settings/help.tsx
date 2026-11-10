import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card, Txt } from '@/components/ui';
import { space } from '@/theme/tokens';

const FAQ = [
  ['How do I add something quickly?', 'Tap the + button on Home (or Trackers / Calendar) to open Quick add.'],
  ['Does ACRILIS mark bills as paid automatically?', 'No. A bill is only paid when you record a payment. Recurring bills then move to their next due date.'],
  ['How do vehicle reminders work?', 'Each service record can have a next date and/or mileage. Keep the odometer updated from the vehicle screen and ACRILIS reminds you as you approach the next service. It does not read vehicle diagnostics.'],
  ['Why don’t I get notifications?', 'Check Settings › Notifications: reminders must be on and the system permission allowed. Quiet hours move reminders to the end of the quiet window. Custom tones require an installed build (not Expo Go).'],
  ['Where are my documents stored?', 'Files are encrypted with AES-256-GCM and stored in ACRILIS’s private folder on this device. The key lives in the phone’s secure keystore. Only titles and dates sync to the cloud.'],
  ['How do I move to a new phone?', 'With a cloud account, sign in and your records sync. For documents (and for device-only profiles) create a backup in Data & privacy and restore it on the new phone.'],
  ['What does “conflict” mean?', 'The same record was changed on two devices before syncing. ACRILIS never overwrites silently — review it under Data & privacy › Conflicts.'],
  ['Are the savings suggestions advice?', 'No. They are arithmetic on your own numbers (remaining amount ÷ months left). Tap “Why?” on any suggestion to see the calculation.'],
  ['How do I import my transactions?', 'Data & privacy › Import transactions. Use a CSV with at least date (YYYY-MM-DD) and amount columns; type, category, account, payee and notes are optional.'],
];

export default function Help() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Screen back title="Help">
      {FAQ.map(([q, a], i) => (
        <Card key={q} style={{ marginBottom: space.md }}>
          <Pressable onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }}>
            <Txt variant="headline">{q}</Txt>
          </Pressable>
          {open === i && <View style={{ marginTop: space.sm }}><Txt tone="secondary">{a}</Txt></View>}
        </Card>
      ))}
    </Screen>
  );
}
