/**
 * Web preview only. Browsers have no OS keychain; this falls back to sessionStorage so the UI can be
 * previewed. The web build is a development preview, not a supported production target.
 */
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 0;
const s = () => (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
export const getItemAsync = async (k: string) => s()?.getItem(k) ?? null;
export const setItemAsync = async (k: string, v: string, _o?: unknown) => { s()?.setItem(k, v); };
export const deleteItemAsync = async (k: string) => { s()?.removeItem(k); };
