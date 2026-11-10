import { router } from 'expo-router';

/** Go back if there is history (normal push), otherwise land on Home (e.g. opened from a notification or link). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
