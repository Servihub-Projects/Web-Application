import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { getMessageFile } from '@/src/lib/data/messages';
import { getPrivateObject } from '@/src/lib/storage';

function contentDisposition(contentType: string, name: string): string {
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${contentType.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const user = await getCurrentUser();
  const file = user && (await getMessageFile(user, (await params).fileId));
  if (!file) return NextResponse.json({ error: 'File not found.' }, { status: 404 });

  try {
    return new NextResponse(await getPrivateObject(file.storageKey), {
      headers: {
        'cache-control': 'private, no-store',
        'content-disposition': contentDisposition(file.contentType, file.name),
        'content-security-policy': "default-src 'none'; sandbox",
        'content-type': file.contentType,
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('File download error:', error);
    return NextResponse.json({ error: 'We could not open this file. Please try again.' }, { status: 502 });
  }
}
