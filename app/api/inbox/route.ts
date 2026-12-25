import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getInbox } from '@/src/lib/data';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Please sign in to continue.' }, { status: 401 });
  return NextResponse.json(await getInbox(user.id));
}
