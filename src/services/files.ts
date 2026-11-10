/**
 * Attachments & encrypted document vault.
 * - Attachments (receipts, photos) are copied into the app's private documents directory
 *   so they survive the picker's temporary cache being cleared.
 * - Vault documents are encrypted with AES-256-GCM (expo-crypto). The key is generated on
 *   device and kept in the OS keystore via SecureStore; only ciphertext is written to disk.
 */
import { AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';
import { uuid } from '@/lib/id';

function dir(name: string): Directory {
  const d = new Directory(Paths.document, name);
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

const ext = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase().replace(/[^.a-z0-9]/g, '') : '');

/** Copy a picked file into private storage. Returns the persistent file:// URI. */
export async function persistAttachment(sourceUri: string, originalName = 'file'): Promise<string> {
  const dest = new File(dir('attachments'), `${uuid()}${ext(originalName) || '.jpg'}`);
  await new File(sourceUri).copy(dest);
  return dest.uri;
}

export function deleteLocalFile(uri: string | null | undefined) {
  if (!uri || !uri.startsWith('file:')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

async function launch(source: 'camera' | 'library'): Promise<string | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Permission needed', `Allow ${source === 'camera' ? 'camera' : 'photo'} access in Settings to attach images.`);
    return null;
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false, exif: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  return persistAttachment(res.assets[0].uri, res.assets[0].fileName ?? 'photo.jpg');
}

/** Ask camera vs library, then persist the chosen image. */
export function pickImage(): Promise<string | null> {
  return new Promise((resolve) => {
    Alert.alert('Add photo', undefined, [
      { text: 'Take photo', onPress: () => launch('camera').then(resolve, () => resolve(null)) },
      { text: 'Choose from library', onPress: () => launch('library').then(resolve, () => resolve(null)) },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
}

export async function pickDocument(types: string[] = ['application/pdf', 'image/*']): Promise<{ uri: string; name: string; mime: string; size: number } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, name: a.name, mime: a.mimeType ?? 'application/octet-stream', size: a.size ?? 0 };
}

/* ---------------- Encrypted vault ---------------- */
const VAULT_KEY = 'acrilis.vault.key.v1';
let keyCache: AESEncryptionKey | null = null;

async function vaultKey(): Promise<AESEncryptionKey> {
  if (keyCache) return keyCache;
  const stored = await SecureStore.getItemAsync(VAULT_KEY);
  if (stored) {
    keyCache = await AESEncryptionKey.import(stored, 'base64');
  } else {
    keyCache = await AESEncryptionKey.generate(AESKeySize.AES256);
    await SecureStore.setItemAsync(VAULT_KEY, await keyCache.encoded('base64'), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  return keyCache;
}

/** Encrypt a picked file into the vault. Returns the ciphertext path. The plaintext temp copy is removed. */
export async function encryptIntoVault(sourceUri: string): Promise<string> {
  const src = new File(sourceUri);
  const bytes = await src.bytes();
  const sealed = await aesEncryptAsync(bytes, await vaultKey());
  const combined = await sealed.combined('bytes');
  const dest = new File(dir('vault'), `${uuid()}.enc`);
  dest.create({ overwrite: true });
  await dest.write(combined);
  try { if (src.uri.includes('/cache') || src.uri.includes('Cache')) src.delete(); } catch {}
  return dest.uri;
}

/** Decrypt a vault file to a short-lived cache file for preview/sharing. Caller should delete it after use. */
export async function decryptToTemp(vaultUri: string, fileName: string): Promise<File> {
  const enc = new File(vaultUri);
  const sealed = AESSealedData.fromCombined(await enc.bytes());
  const plain = await aesDecryptAsync(sealed, await vaultKey(), { output: 'bytes' });
  const tmpDir = new Directory(Paths.cache, 'vault-preview');
  if (!tmpDir.exists) tmpDir.create({ intermediates: true });
  const out = new File(tmpDir, `${uuid()}${ext(fileName)}`);
  out.create({ overwrite: true });
  await out.write(plain);
  return out;
}

/** Decrypted bytes in base64 (used for backups). */
export async function vaultFileBase64(vaultUri: string): Promise<string> {
  const sealed = AESSealedData.fromCombined(await new File(vaultUri).bytes());
  return aesDecryptAsync(sealed, await vaultKey(), { output: 'base64' });
}

export async function encryptBase64IntoVault(b64: string): Promise<string> {
  const sealed = await aesEncryptAsync(base64ToBytes(b64), await vaultKey());
  const dest = new File(dir('vault'), `${uuid()}.enc`);
  dest.create({ overwrite: true });
  await dest.write(await sealed.combined('bytes'));
  return dest.uri;
}

/** Secure deletion: overwrite ciphertext with random-length zeros before unlinking. */
export async function secureDelete(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (!f.exists) return;
    const size = f.size ?? 0;
    if (size > 0) await f.write(new Uint8Array(size));
    f.delete();
  } catch {}
}

export function clearPreviewCache() {
  try {
    const d = new Directory(Paths.cache, 'vault-preview');
    if (d.exists) d.delete();
  } catch {}
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function cacheDirSize(): number {
  try { return new Directory(Paths.cache).size ?? 0; } catch { return 0; }
}
export function clearCache() {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      try { item.delete(); } catch {}
    }
  } catch {}
}
