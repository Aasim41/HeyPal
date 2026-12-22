/**
 * Local device AES-256-GCM encryption helper using Web Crypto API.
 * Keeps chats & memories unreadable in IndexedDB when encryption is enabled.
 */

const KEY_STORAGE = 'kora_vault_key_v1';
const PREFIX = 'enc:v1:';

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.crypto && window.crypto.subtle && typeof window.crypto.getRandomValues === 'function')
  );
}

async function getOrCreateKey(): Promise<CryptoKey | null> {
  if (!isWebCryptoAvailable()) return null;
  try {
    const existing = localStorage.getItem(KEY_STORAGE);
    let raw: Uint8Array;
    if (existing) {
      raw = fromBase64(existing);
    } else {
      raw = new Uint8Array(32);
      window.crypto.getRandomValues(raw);
      localStorage.setItem(KEY_STORAGE, toBase64(raw));
    }
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    return await window.crypto.subtle.importKey('raw', copy.buffer as ArrayBuffer, { name: 'AES-GCM' }, false, [
      'encrypt',
      'decrypt',
    ]);
  } catch {
    return null;
  }
}

export async function encryptText(plain: string, enabled = true): Promise<{ text: string; encrypted: boolean }> {
  if (!enabled || !plain || plain.startsWith(PREFIX)) return { text: plain, encrypted: false };
  const key = await getOrCreateKey();
  if (!key) return { text: plain, encrypted: false };
  try {
    const iv = new Uint8Array(12);
    window.crypto.getRandomValues(iv);
    const enc = new TextEncoder().encode(plain);
    const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc);
    return {
      text: `${PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuf))}`,
      encrypted: true,
    };
  } catch {
    return { text: plain, encrypted: false };
  }
}

export async function decryptText(stored: string): Promise<string> {
  if (!stored || !stored.startsWith(PREFIX)) return stored;
  const key = await getOrCreateKey();
  if (!key) return 'Encrypted message (unlock on the original device)';
  try {
    const payload = stored.slice(PREFIX.length);
    const [ivB64, ctB64] = payload.split(':');
    if (!ivB64 || !ctB64) return stored;
    const iv = new Uint8Array(fromBase64(ivB64));
    const ct = new Uint8Array(fromBase64(ctB64));
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      ct.buffer as ArrayBuffer
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return 'Encrypted message (could not decrypt)';
  }
}
