import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/lib/auth/auth';
import { updateSession } from '@/src/lib/auth/session';

export const dynamic = 'force-dynamic';

/** Pages cannot write cookies, so an out-of-date session cookie is corrected here. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  await updateSession({
    role: user.role,
    providerDetailsCompleted: user.providerDetailsCompleted ?? false,
  });
  redirect('/dashboard');
}
