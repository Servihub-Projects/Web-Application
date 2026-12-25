import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { processWaitingConfirmations } from '@/src/lib/completion-reminders';

const sha256 = (value: string) => createHash('sha256').update(value).digest();

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  // Hashing gives both sides the same length, which timingSafeEqual requires.
  return timingSafeEqual(sha256(req.headers.get('authorization') ?? ''), sha256(`Bearer ${secret}`));
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const result = await processWaitingConfirmations();
  return NextResponse.json(result, { status: result.failed > 0 ? 500 : 200 });
}
