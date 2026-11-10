/**
 * Supabase client. Only the public anon key is used (Row Level Security protects data).
 * Sessions are stored in the OS keystore via SecureStore, chunked to stay under the
 * per-item size limit.
 */
import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from '@/services/secure';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const AUTH_REDIRECT = process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL || 'acrilis://auth-callback';

export const isCloudConfigured = /^https:\/\//.test(url) && anon.length > 20;

const CHUNK = 1800;
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safeKey(key);
    const n = await SecureStore.getItemAsync(`${k}__n`);
    if (!n) return SecureStore.getItemAsync(k);
    const parts: string[] = [];
    for (let i = 0; i < Number(n); i++) {
      const p = await SecureStore.getItemAsync(`${k}__${i}`);
      if (p === null) return null;
      parts.push(p);
    }
    return parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    const k = safeKey(key);
    await this.removeItem(key);
    const chunks = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < chunks; i++) await SecureStore.setItemAsync(`${k}__${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${k}__n`, String(chunks));
  },
  async removeItem(key: string): Promise<void> {
    const k = safeKey(key);
    const n = await SecureStore.getItemAsync(`${k}__n`);
    if (n) for (let i = 0; i < Number(n); i++) await SecureStore.deleteItemAsync(`${k}__${i}`);
    await SecureStore.deleteItemAsync(`${k}__n`);
    await SecureStore.deleteItemAsync(k);
  },
};

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(url, anon, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : secureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null;

if (supabase && Platform.OS !== 'web') {
  // Refresh tokens only while the app is in the foreground.
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
