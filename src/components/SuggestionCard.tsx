import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import type { Suggestion } from '@/lib/suggestions';
import { haptic } from '@/lib/haptics';
import { dismissSuggestion, restoreSuggestion, snoozeSuggestion, suggestionToTask } from '@/services/assistant';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Card, Txt } from './ui';

export function SuggestionCard({ s, hidden }: { s: Suggestion; hidden?: boolean }) {
  const { colors } = useTheme();
  const [why, setWhy] = useState(false);
  const tint = { critical: colors.danger, warning: colors.warning, info: colors.info, positive: colors.success }[s.severity];
  return (
    <Card style={{ gap: space.sm, opacity: hidden ? 0.6 : 1 }}>
      <Pressable onPress={() => s.route && router.push(s.route as never)} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.body}`} style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: tint + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={s.icon as never} size={18} color={tint} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="callout" style={{ fontWeight: '600' }}>{s.title}</Txt>
          <Txt variant="footnote" tone="secondary">{s.body}</Txt>
        </View>
      </Pressable>
      {why && (
        <View style={{ backgroundColor: colors.fill, borderRadius: 10, padding: space.md }}>
          <Txt variant="caption" tone="secondary">WHY YOU'RE SEEING THIS</Txt>
          <Txt variant="footnote">{s.reason}</Txt>
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button size="sm" variant="tinted" title={why ? 'Hide why' : 'Why?'} onPress={() => setWhy(!why)} />
        {hidden ? (
          <Button size="sm" variant="tinted" title="Restore" onPress={() => restoreSuggestion(s.key)} />
        ) : (
          <>
            {s.taskTitle && <Button size="sm" variant="tinted" icon="checkbox-outline" title="Make task" onPress={async () => { await suggestionToTask(s); haptic('success'); Alert.alert('Task created', s.taskTitle); }} />}
            <Button size="sm" variant="tinted" title="Snooze 3d" onPress={() => { haptic('light'); snoozeSuggestion(s.key, 3); }} />
            <Button size="sm" variant="plain" title="Dismiss" onPress={() => { haptic('light'); dismissSuggestion(s.key); }} />
          </>
        )}
      </View>
    </Card>
  );
}
