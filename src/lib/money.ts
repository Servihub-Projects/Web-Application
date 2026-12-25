import { z } from 'zod';

const PLATFORM_FEE_BASIS_POINTS = 1000;
const MAX_KOBO = 100_000_000_000;

/** Converts naira text such as "1500.50" to whole kobo without floating-point arithmetic. */
export function parseNaira(value: string): number | null {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function koboToDecimal(kobo: number): string {
  return `${Math.floor(kobo / 100)}.${String(kobo % 100).padStart(2, '0')}`;
}

export function platformFeeKobo(kobo: number): number {
  return Math.floor((kobo * PLATFORM_FEE_BASIS_POINTS + 5000) / 10_000);
}

export function nairaSchema(minKobo = 100, minMessage = 'Amount must be at least ₦1.') {
  return z.string().transform((value, ctx) => {
    const kobo = parseNaira(value);
    if (kobo === null) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid naira amount, such as 15000 or 15000.50.' });
      return z.NEVER;
    }
    if (kobo < minKobo || kobo > MAX_KOBO) {
      ctx.addIssue({ code: 'custom', message: kobo < minKobo ? minMessage : 'Amount is too large.' });
      return z.NEVER;
    }
    return kobo;
  });
}
