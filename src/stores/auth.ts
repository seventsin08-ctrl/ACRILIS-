/**
 * Authentication state.
 * - Cloud accounts: Supabase Auth (email + password, email verification, password reset, PKCE).
 * - Device-only profile: for owners who don't want a cloud account (or when Supabase isn't
 *   configured). Data stays on the device; protect it with the biometric lock.
 * All local data is keyed by the user id, so accounts on the same device never see each other's records.
 */
import * as SecureStore from '@/services/secure';
import { create } from 'zustand';
import { setRepoUser } from '@/db/repo';
import { uuid } from '@/lib/id';
import { AUTH_REDIRECT, isCloudConfigured, supabase } from '@/services/supabase';

export interface AppUser {
  id: string;
  email: string | null;
  name: string;
  mode: 'cloud' | 'local';
  emailVerified: boolean;
  avatarUri: string | null;
}

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: Status;
  user: AppUser | null;
  sessionExpired: boolean;
  passwordRecovery: boolean;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  continueLocal: (name: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  verifyPassword: (password: string) => Promise<boolean>;
  resendVerification: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (patch: { name?: string; avatarUri?: string | null; email?: string }) => Promise<{ emailChangePending?: boolean }>;
  handleAuthUrl: (url: string) => Promise<void>;
  clearRecovery: () => void;
  ackSessionExpired: () => void;
}

const LOCAL_KEY = 'acrilis.localProfile.v1';
const AVATAR_KEY = (id: string) => `acrilis.avatar.${id.replace(/[^A-Za-z0-9]/g, '')}`;

type SbUser = { id: string; email?: string | null; email_confirmed_at?: string | null; user_metadata?: Record<string, unknown> };

async function toAppUser(u: SbUser): Promise<AppUser> {
  return {
    id: u.id,
    email: u.email ?? null,
    name: (u.user_metadata?.name as string) || (u.email?.split('@')[0] ?? 'Owner'),
    mode: 'cloud',
    emailVerified: !!u.email_confirmed_at,
    avatarUri: await SecureStore.getItemAsync(AVATAR_KEY(u.id)),
  };
}

function friendly(e: unknown): Error {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(msg)) return new Error('Incorrect email or password.');
  if (/Email not confirmed/i.test(msg)) return new Error('Please verify your email first. Check your inbox for the confirmation link.');
  if (/Network request failed|Failed to fetch/i.test(msg)) return new Error("You're offline. Connect to the internet to continue.");
  if (/already registered/i.test(msg)) return new Error('An account with this email already exists. Try signing in.');
  if (/rate limit/i.test(msg)) return new Error('Too many attempts. Please wait a moment and try again.');
  return new Error(msg);
}

function setUser(set: (p: Partial<AuthState>) => void, user: AppUser | null) {
  setRepoUser(user?.id ?? null);
  set({ user, status: user ? 'signedIn' : 'signedOut' });
}

let listening = false;

export const useAuth = create<AuthState>()((set, get) => ({
  status: 'loading',
  user: null,
  sessionExpired: false,
  passwordRecovery: false,

  init: async () => {
    if (supabase && !listening) {
      listening = true;
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') set({ passwordRecovery: true });
        if (event === 'SIGNED_OUT' && get().user?.mode === 'cloud') {
          // Either the user signed out, or the refresh token expired/was revoked.
          const wasSignedIn = get().status === 'signedIn';
          setUser(set, null);
          if (wasSignedIn && !manualSignOut) set({ sessionExpired: true });
          manualSignOut = false;
        }
        if ((event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') && session?.user) {
          setUser(set, await toAppUser(session.user));
        }
      });
    }
    try {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          setUser(set, await toAppUser(data.session.user));
          return;
        }
      }
      const local = await SecureStore.getItemAsync(LOCAL_KEY);
      if (local) {
        const p = JSON.parse(local) as { id: string; name: string; active?: boolean };
        if (p.active !== false) {
          setUser(set, { id: p.id, name: p.name, email: null, mode: 'local', emailVerified: true, avatarUri: await SecureStore.getItemAsync(AVATAR_KEY(p.id)) });
          return;
        }
      }
      setUser(set, null);
    } catch {
      setUser(set, null);
    }
  },

  signIn: async (email, password) => {
    if (!supabase) throw new Error('Cloud accounts are not configured for this build.');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw friendly(error);
    setUser(set, await toAppUser(data.user));
  },

  signUp: async (name, email, password) => {
    if (!supabase) throw new Error('Cloud accounts are not configured for this build.');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(), password, options: { data: { name: name.trim() }, emailRedirectTo: AUTH_REDIRECT },
    });
    if (error) throw friendly(error);
    if (data.session?.user) {
      setUser(set, await toAppUser(data.session.user));
      return { needsVerification: false };
    }
    return { needsVerification: true };
  },

  signOut: async () => {
    const u = get().user;
    if (u?.mode === 'cloud' && supabase) {
      manualSignOut = true;
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    } else if (u?.mode === 'local') {
      const raw = await SecureStore.getItemAsync(LOCAL_KEY);
      if (raw) await SecureStore.setItemAsync(LOCAL_KEY, JSON.stringify({ ...JSON.parse(raw), active: false }));
    }
    setUser(set, null);
  },

  continueLocal: async (name) => {
    const raw = await SecureStore.getItemAsync(LOCAL_KEY);
    const existing = raw ? (JSON.parse(raw) as { id: string; name: string }) : null;
    const profile = { id: existing?.id ?? `local-${uuid()}`, name: name.trim() || existing?.name || 'Owner', active: true };
    await SecureStore.setItemAsync(LOCAL_KEY, JSON.stringify(profile));
    setUser(set, { id: profile.id, name: profile.name, email: null, mode: 'local', emailVerified: true, avatarUri: await SecureStore.getItemAsync(AVATAR_KEY(profile.id)) });
  },

  sendPasswordReset: async (email) => {
    if (!supabase) throw new Error('Cloud accounts are not configured for this build.');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: AUTH_REDIRECT });
    if (error) throw friendly(error);
  },

  updatePassword: async (newPassword) => {
    if (!supabase) throw new Error('Cloud accounts are not configured.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw friendly(error);
    set({ passwordRecovery: false });
  },

  /** Re-authentication for sensitive actions: verifies the current password with the server. */
  verifyPassword: async (password) => {
    const u = get().user;
    if (!supabase || !u?.email) return false;
    const { error } = await supabase.auth.signInWithPassword({ email: u.email, password });
    return !error;
  },

  resendVerification: async () => {
    const email = get().user?.email ?? pendingVerificationEmail;
    if (!supabase || !email) throw new Error('No email to verify.');
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: AUTH_REDIRECT } });
    if (error) throw friendly(error);
  },

  refreshUser: async () => {
    if (!supabase || get().user?.mode !== 'cloud') return;
    const { data } = await supabase.auth.getUser();
    if (data.user) setUser(set, await toAppUser(data.user));
  },

  updateProfile: async ({ name, avatarUri, email }) => {
    const u = get().user;
    if (!u) return {};
    if (avatarUri !== undefined) {
      if (avatarUri) await SecureStore.setItemAsync(AVATAR_KEY(u.id), avatarUri);
      else await SecureStore.deleteItemAsync(AVATAR_KEY(u.id));
    }
    let emailChangePending = false;
    if (u.mode === 'cloud' && supabase) {
      const patch: { data?: { name: string }; email?: string } = {};
      if (name) patch.data = { name };
      if (email && email !== u.email) { patch.email = email.trim().toLowerCase(); emailChangePending = true; }
      if (patch.data || patch.email) {
        const { error } = await supabase.auth.updateUser(patch, { emailRedirectTo: AUTH_REDIRECT });
        if (error) throw friendly(error);
      }
    } else if (u.mode === 'local' && name) {
      await SecureStore.setItemAsync(LOCAL_KEY, JSON.stringify({ id: u.id, name, active: true }));
    }
    set({ user: { ...u, name: name ?? u.name, avatarUri: avatarUri === undefined ? u.avatarUri : avatarUri } });
    return { emailChangePending };
  },

  /** Handles acrilis://auth-callback?code=... links from verification and reset emails. */
  handleAuthUrl: async (url) => {
    if (!supabase) return;
    const parsed = new URL(url.replace('acrilis://', 'https://acrilis.local/'));
    const code = parsed.searchParams.get('code');
    const errDesc = parsed.searchParams.get('error_description');
    if (errDesc) throw new Error(errDesc);
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw friendly(error);
      if (data.user) setUser(set, await toAppUser(data.user));
    }
  },

  clearRecovery: () => set({ passwordRecovery: false }),
  ackSessionExpired: () => set({ sessionExpired: false }),
}));

let manualSignOut = false;
let pendingVerificationEmail: string | null = null;
export const setPendingVerificationEmail = (e: string) => { pendingVerificationEmail = e; };
export const cloudAvailable = isCloudConfigured;

export async function removeLocalProfile() {
  await SecureStore.deleteItemAsync(LOCAL_KEY);
}
