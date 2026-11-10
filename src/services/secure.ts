/** Keychain / Keystore-backed storage (expo-secure-store). */
import * as SecureStore from 'expo-secure-store';

export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY;
export const getItemAsync = (k: string) => SecureStore.getItemAsync(k);
export const setItemAsync = (k: string, v: string, o?: SecureStore.SecureStoreOptions) => SecureStore.setItemAsync(k, v, o);
export const deleteItemAsync = (k: string) => SecureStore.deleteItemAsync(k);
