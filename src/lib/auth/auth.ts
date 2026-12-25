import bcrypt from 'bcryptjs';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { Prisma } from '@/generated/prisma';
import { prisma } from '@/src/lib/prisma';
import { getClientIp, isRateLimited, RATE_LIMIT_MESSAGE } from '@/src/lib/rate-limit';
import { fileUrl } from '@/src/lib/storage';
import { clearSession, getSession, startSession } from './session';
import type { SessionUser, UserRole, CurrencyCode } from '@/src/lib/types';

type LoginResult =
  | { success: true; user: SessionUser }
  | { success: false; error: string; rateLimited?: boolean };

type RegisterPayload = {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  preferredCurrency: CurrencyCode;
  location?: string;
};

const sessionUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  avatar: true,
  bio: true,
  yearsOfExperience: true,
  hourlyRate: true,
  skills: true,
  preferredCurrency: true,
  location: true,
  providerDetailsCompleted: true,
  sessionVersion: true,
} satisfies Prisma.UserSelect;

type AuthUserRecord = Prisma.UserGetPayload<{ select: typeof sessionUserSelect }>;

function toSessionUser(user: AuthUserRecord): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    avatar: fileUrl(user.avatar),
    bio: user.bio ?? undefined,
    yearsOfExperience: user.yearsOfExperience ?? undefined,
    hourlyRate: user.hourlyRate?.toNumber(),
    skills: user.skills,
    preferredCurrency: user.preferredCurrency,
    location: user.location ?? undefined,
    providerDetailsCompleted: user.role !== 'PROVIDER' || user.providerDetailsCompleted,
  };
}

/** Admins are appointed directly in the database. Everyone else sees "not found". */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (user?.role !== 'ADMIN') notFound();
  return user;
}

async function signIn(user: AuthUserRecord): Promise<LoginResult> {
  await startSession(user);
  return { success: true, user: toSessionUser(user) };
}

// Compared against when the email is unknown, so response time does not reveal which accounts exist.
const UNKNOWN_USER_HASH = '$2b$12$TO0eVn0gun6jNspNDWRT.eLUzmdlAsMs3ILe3oCvTU9E57Tqcf6wu';

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const ip = await getClientIp();
    // The email limit is per IP so that an attacker cannot lock the real owner out.
    const limited =
      (await isRateLimited('login-ip', ip, 100, 15)) ||
      (await isRateLimited('login-email', `${ip}|${email}`, 10, 15));
    if (limited) return { success: false, error: RATE_LIMIT_MESSAGE, rateLimited: true };

    const user = await prisma.user.findUnique({
      where: { email },
      select: { ...sessionUserSelect, passwordHash: true },
    });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? UNKNOWN_USER_HASH);
    if (!user || !valid) return { success: false, error: 'Invalid email or password.' };

    return await signIn(user);
  } catch (error) {
    console.error('Login error:', error);
    return { success: false, error: 'Unable to sign in right now.' };
  }
}

export async function register(payload: RegisterPayload): Promise<LoginResult> {
  try {
    if (await isRateLimited('register-ip', await getClientIp(), 20, 60)) {
      return { success: false, error: RATE_LIMIT_MESSAGE, rateLimited: true };
    }

    const exists = await prisma.user.findUnique({
      where: { email: payload.email },
      select: { id: true },
    });

    if (exists) {
      return { success: false, error: 'An account with this email already exists.' };
    }

    const user = await prisma.user.create({
      data: {
        email: payload.email,
        passwordHash: await bcrypt.hash(payload.password, 12),
        name: payload.name,
        role: payload.role,
        preferredCurrency: payload.preferredCurrency,
        location: payload.location,
        skills: [],
        providerDetailsCompleted: payload.role !== 'PROVIDER',
      },
      select: sessionUserSelect,
    });

    return await signIn(user);
  } catch {
    return { success: false, error: 'Unable to create account right now.' };
  }
}

/**
 * Reads the account on every request so that role changes and revoked sessions apply immediately.
 * Throws when the database is unavailable: an outage must not look like a sign-out.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: sessionUserSelect,
  });
  if (!user || user.sessionVersion !== session.sessionVersion) return null;

  return toSessionUser(user);
});

export async function logout(): Promise<void> {
  await clearSession();
}

export async function logoutEverywhere(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
  await clearSession();
}
