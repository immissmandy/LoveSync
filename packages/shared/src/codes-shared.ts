/** Browser-safe invitation & recovery code formatting/validation helpers. */

export const INVITATION_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITATION_CODE_LENGTH = 10;
export const RECOVERY_CODE_LENGTH = 16;

export function normalizeInvitationCode(input: string): string {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = cleaned.slice(0, INVITATION_CODE_LENGTH);
  return body.length > 5 ? `${body.slice(0, 5)}-${body.slice(5)}` : body;
}

export function isValidInvitationCodeShape(code: string): boolean {
  const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== INVITATION_CODE_LENGTH) return false;
  return [...cleaned].every((c) => INVITATION_ALPHABET.includes(c));
}

export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatRecoveryCode(input: string): string {
  const cleaned = normalizeRecoveryCode(input).slice(0, RECOVERY_CODE_LENGTH);
  const parts: string[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    parts.push(cleaned.slice(i, i + 4));
  }
  return parts.join('-');
}

export function isValidRecoveryCodeShape(code: string): boolean {
  const cleaned = normalizeRecoveryCode(code);
  if (cleaned.length !== RECOVERY_CODE_LENGTH) return false;
  return [...cleaned].every((c) => INVITATION_ALPHABET.includes(c));
}
