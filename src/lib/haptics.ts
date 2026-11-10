import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { getSettings } from '@/stores/settings';

type Kind = 'light' | 'medium' | 'selection' | 'success' | 'warning' | 'error';

export function haptic(kind: Kind = 'light') {
  if (Platform.OS === 'web' || !getSettings().haptics) return;
  try {
    switch (kind) {
      case 'selection': Haptics.selectionAsync(); break;
      case 'medium': Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); break;
      case 'success': Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); break;
      case 'warning': Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); break;
      case 'error': Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); break;
      default: Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {}
}
