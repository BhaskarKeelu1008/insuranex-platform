import { createHash, randomBytes } from 'node:crypto';

export function generateInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashInvitationToken(token) };
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function invitationExpiresAt(hours = 72): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}
