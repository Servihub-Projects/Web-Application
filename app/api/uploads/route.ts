import { after, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { deleteUnusedFiles, detectFileKind, storeFile } from '@/src/lib/files';
import { isRateLimited, RATE_LIMIT_MESSAGE } from '@/src/lib/rate-limit';

// Vercel rejects request bodies above 4.5 MB.
const MAX_FILE_BYTES = 4 * 1024 * 1024;

const uploadSchema = z.object({
  purpose: z.enum(['AVATAR', 'PORTFOLIO', 'MESSAGE']),
  file: z.instanceof(File),
});

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail('Please sign in to continue.', 401);
  if (await isRateLimited('upload', user.id, 100, 60)) return fail(RATE_LIMIT_MESSAGE, 429);

  const form = await request.formData().catch(() => null);
  const parsed = uploadSchema.safeParse({ purpose: form?.get('purpose'), file: form?.get('file') });
  if (!parsed.success) return fail('Choose a file to upload.', 400);

  const { purpose, file } = parsed.data;
  if (purpose === 'PORTFOLIO' && user.role !== 'PROVIDER') return fail('Only providers have a portfolio.', 403);
  if (purpose === 'MESSAGE' && user.role === 'ADMIN') return fail('Admins cannot send messages.', 403);
  if (file.size > MAX_FILE_BYTES) return fail('This file is too large. The limit is 4 MB.', 413);

  const data = new Uint8Array(await file.arrayBuffer());
  const kind = detectFileKind(data);
  if (!kind) return fail('Only photos and PDF files are supported.', 415);
  if (kind !== 'jpeg' && purpose !== 'MESSAGE') return fail('This file is not a supported photo.', 415);

  after(() => deleteUnusedFiles(user.id));

  try {
    return NextResponse.json(await storeFile(user.id, purpose, kind, data));
  } catch (error) {
    console.error('Upload error:', error);
    return fail('We could not upload your file. Please try again.', 502);
  }
}
