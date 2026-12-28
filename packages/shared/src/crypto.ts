import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  INVITATION_ALPHABET,
  INVITATION_CODE_LENGTH,
  RECOVERY_CODE_LENGTH,
  normalizeInvitationCode,
  normalizeRecoveryCode,
} from './codes-shared.js';

/** Unbiased cryptographic sampling over an arbitrary alphabet using rejection sampling. */
function randomAlphabetString(length: number, alphabet: string): string {
  const maxValid = Math.floor(256 / alphabet.length) * alphabet.length;
  let result = '';
  while (result.length < length) {
    const buf = randomBytes(length * 2);
    for (let i = 0; i < buf.length && result.length < length; i++) {
      const byte = buf[i]!;
      if (byte < maxValid) {
        result += alphabet[byte % alphabet.length];
      }
    }
  }
  return result;
}

export function generateInvitationCode(): string {
  const body = randomAlphabetString(INVITATION_CODE_LENGTH, INVITATION_ALPHABET);
  return `${body.slice(0, 5)}-${body.slice(5)}`;
}

export function hashInvitationCode(code: string): string {
  const normalized = normalizeInvitationCode(code).replace('-', '');
  return createHash('sha256').update(`invite:${normalized}`).digest('hex');
}

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(`session:${token}`).digest('hex');
}

export function generateCsrfToken(): string {
  return randomBytes(24).toString('base64url');
}

export function generateRecoveryCodes(count = 6): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const body = randomAlphabetString(RECOVERY_CODE_LENGTH, INVITATION_ALPHABET);
    codes.push(
      `${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}`,
    );
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(`recovery:${normalizeRecoveryCode(code)}`).digest('hex');
}

export function recoveryCodeMatches(input: string, storedHashHex: string): boolean {
  const candidate = Buffer.from(hashRecoveryCode(input), 'hex');
  const stored = Buffer.from(storedHashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return timingSafeEqual(candidate, stored);
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
