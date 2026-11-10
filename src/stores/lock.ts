import * as LocalAuthentication from 'expo-local-authentication';
import { Alert, AppState } from 'react-native';
import { create } from 'zustand';
import { getSettings } from './settings';

interface LockState {
  locked: boolean;
  backgroundAt: number | null;
  lockNow: () => void;
  unlock: () => Promise<boolean>;
}

export const useLock = create<LockState>()((set) => ({
  locked: false,
  backgroundAt: null,
  lockNow: () => set({ locked: true }),
  unlock: async () => {
    const ok = await authenticate('Unlock ACRILIS');
    if (ok) set({ locked: false });
    return ok;
  },
}));

export async function biometricsAvailable(): Promise<{ available: boolean; label: string }> {
  try {
    const hw = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const label = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ? 'Face ID / Face Unlock' : 'Fingerprint / Touch ID';
    return { available: hw && enrolled, label };
  } catch {
    return { available: false, label: 'Biometrics' };
  }
}

/** Biometric prompt with device passcode fallback. */
export async function authenticate(reason: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel', disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}

let started = false;
export function startLockWatcher() {
  if (started) return;
  started = true;
  if (getSettings().biometricLock) useLock.setState({ locked: true });
  AppState.addEventListener('change', (s) => {
    const { biometricLock, lockAfterSeconds } = getSettings();
    if (s === 'background') useLock.setState({ backgroundAt: Date.now() });
    if (s === 'active') {
      const at = useLock.getState().backgroundAt;
      if (biometricLock && at && (Date.now() - at) / 1000 >= lockAfterSeconds) useLock.setState({ locked: true });
      useLock.setState({ backgroundAt: null });
    }
  });
}

/**
 * Confirmation for sensitive actions: biometrics/passcode when the device supports it,
 * otherwise an explicit confirmation dialog.
 */
export async function confirmSensitive(reason: string): Promise<boolean> {
  const { available } = await biometricsAvailable();
  if (available) return authenticate(reason);
  return new Promise((resolve) => Alert.alert('Confirm', reason, [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: 'Continue', onPress: () => resolve(true) },
  ]));
}
