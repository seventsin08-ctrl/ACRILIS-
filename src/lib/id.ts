import * as Crypto from 'expo-crypto';

/** RFC 4122 v4 UUID from a CSPRNG (expo-crypto natively; WebCrypto as fallback). */
export function uuid(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  try {
    const v = Crypto.randomUUID?.();
    if (typeof v === 'string' && v.length === 36) return v;
  } catch {}
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  throw new Error('No secure random source available');
}
