import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getMessages } from '@/src/lib/data/messages';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Please sign in to continue.' }, { status: 401 });

  const before = request.nextUrl.searchParams.get('before') ?? undefined;
  const page = await getMessages(user.id, (await params).conversationId, before);
  if (!page) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  return NextResponse.json(page);
}
