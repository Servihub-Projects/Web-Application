import { createHmac, timingSafeEqual } from 'crypto';
import type { UserRole } from '@/src/lib/types';
import { getSessionSecret } from './session-secret';

export type SessionIdentity = {
  id: string;
  role: UserRole;
  providerDetailsCompleted: boolean;
  sessionVersion: number;
};

export type SessionClaims = SessionIdentity & {
  /** Unix time in seconds. */
  expiresAt: number;
};

function signPayload(payload: string): string {
  return createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

export function encodeSession(claims: SessionClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function parseSessionToken(token: string): SessionClaims | null {
  const dot = token.lastIndexOf('.');
  if (dot === -1) return null;

  const payload = token.slice(0, dot);
  const actual = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(signPayload(payload));
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as SessionClaims;
    // Tokens issued before expiry and versioning existed have neither field and are rejected here.
    if (typeof claims.sessionVersion !== 'number' || typeof claims.expiresAt !== 'number') return null;
    return claims.expiresAt > Date.now() / 1000 ? claims : null;
  } catch {
    return null;
  }
}
