import { createHash } from 'crypto';
import { headers } from 'next/headers';
import { prisma } from '@/src/lib/prisma';

export const RATE_LIMIT_MESSAGE = 'Too many attempts. Please wait a few minutes and try again.';

export async function getClientIp(): Promise<string> {
  const store = await headers();
  return store.get('x-real-ip') ?? store.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
}

/** Counts this attempt and reports whether it exceeds the limit. Counters live in Postgres because serverless instances share no memory. */
export async function isRateLimited(
  scope: string,
  identifier: string,
  limit: number,
  windowMinutes: number
): Promise<boolean> {
  // Hashed so the table never holds email or IP addresses.
  const key = `${scope}:${createHash('sha256').update(identifier.toLowerCase()).digest('hex')}`;

  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" (key, count, "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + make_interval(mins => ${windowMinutes}::int))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN 1 ELSE "RateLimit".count + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING count`;

  if (row.count === 1) {
    await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }).catch(() => {});
  }

  return row.count > limit;
}
