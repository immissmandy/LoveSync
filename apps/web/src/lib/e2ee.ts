/** Optional client-side End-to-End Encryption (E2EE) for chat messages.
 *  Uses Web Crypto API: PBKDF2-SHA256 (250k rounds) -> non-extractable AES-GCM-256 key.
 *  The passphrase and derived key NEVER leave the browser. */

export const E2EE_PREFIX = 'ls-e2ee:v1:';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function generateE2eeSalt(): string {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return toBase64(salt);
}

export async function deriveE2eeKey(passphrase: string, saltBase64: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromBase64(saltBase64),
      iterations: 250_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function isEncryptedText(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(E2EE_PREFIX);
}

export async function encryptChatText(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `${E2EE_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptChatText(key: CryptoKey | null, value: string): Promise<string | null> {
  if (!isEncryptedText(value)) return value;
  if (!key) return null;
  const rest = value.slice(E2EE_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep < 1) return null;
  try {
    const iv = fromBase64(rest.slice(0, sep));
    const ct = fromBase64(rest.slice(sep + 1));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/** In-memory vault for the currently unlocked room key (cleared on page reload or lock). */
let activeRoomKey: CryptoKey | null = null;
let activeRoomId: string | null = null;

export function setActiveE2eeKey(roomId: string, key: CryptoKey | null) {
  activeRoomId = key ? roomId : null;
  activeRoomKey = key;
}

export function getActiveE2eeKey(roomId: string): CryptoKey | null {
  return activeRoomId === roomId ? activeRoomKey : null;
}
