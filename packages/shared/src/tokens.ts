import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Cryptographically secure token generation + SHA-256 hashing for at-rest storage. */

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Personal recovery codes: 8 groups of 4 chars from an unambiguous alphabet => readable + safe. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generateRecoveryCodes(count = 6): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(16);
    let body = '';
    for (let j = 0; j < 16; j++) body += RECOVERY_ALPHABET[bytes[j]! % RECOVERY_ALPHABET.length];
    codes.push(`${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function recoveryCodeMatches(input: string, storedHash: string): boolean {
  const candidate = createHash('sha256').update(normalizeRecoveryCode(input)).digest();
  const stored = Buffer.from(storedHash, 'hex');
  if (stored.length !== candidate.length) return false;
  return timingSafeEqual(candidate, stored);
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(normalizeRecoveryCode(code)).digest('hex');
}
