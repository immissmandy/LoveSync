import { randomBytes } from 'node:crypto';

/**
 * Invitation codes: unambiguous alphabet (no 0/O, 1/I/L), grouped for readability.
 * 10 chars => ~50 bits of entropy; single-use and expiring server-side.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITATION_CODE_LENGTH = 10;

export function generateInvitationCode(): string {
  const bytes = randomBytes(INVITATION_CODE_LENGTH);
  let out = '';
  for (let i = 0; i < INVITATION_CODE_LENGTH; i++) {
    out += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

/** Normalize user input: uppercase, strip everything except alphabet chars, re-group. */
export function normalizeInvitationCode(input: string): string {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = cleaned.slice(0, INVITATION_CODE_LENGTH);
  return body.length > 5 ? `${body.slice(0, 5)}-${body.slice(5)}` : body;
}

export function isValidInvitationCodeShape(code: string): boolean {
  const normalized = normalizeInvitationCode(code);
  if (normalized.length !== INVITATION_CODE_LENGTH + 1) return false;
  const body = normalized.replace('-', '');
  return [...body].every((c) => ALPHABET.includes(c));
}
