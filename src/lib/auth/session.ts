import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SEC } from './session-constants';
import {
  encodeSession,
  parseSessionToken,
  type SessionClaims,
  type SessionIdentity,
} from './session-token-node';

const nowInSeconds = () => Math.floor(Date.now() / 1000);

async function writeSession(claims: SessionClaims): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, encodeSession(claims), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: claims.expiresAt - nowInSeconds(),
    path: '/',
  });
}

/** Checks the signature and expiry only. Use getCurrentUser() to authorise anything. */
export async function getSession(): Promise<SessionClaims | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  return raw ? parseSessionToken(raw) : null;
}

export async function startSession({
  id, role, providerDetailsCompleted, sessionVersion,
}: SessionIdentity): Promise<void> {
  await writeSession({
    id,
    role,
    providerDetailsCompleted,
    sessionVersion,
    expiresAt: nowInSeconds() + SESSION_MAX_AGE_SEC,
  });
}

/** Keeps the original expiry, so activity never extends a session. */
export async function updateSession(changes: Partial<SessionIdentity>): Promise<void> {
  const claims = await getSession();
  if (claims) await writeSession({ ...claims, ...changes });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}
