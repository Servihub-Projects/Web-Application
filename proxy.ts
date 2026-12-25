import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/src/lib/auth/session-constants';
import { parseSessionToken } from '@/src/lib/auth/session-token-node';

const PROVIDER_DETAILS_PATH = '/dashboard/add-details';

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = raw ? parseSessionToken(raw) : null;
  const isProviderDetailsPage =
    pathname === PROVIDER_DETAILS_PATH ||
    pathname === `${PROVIDER_DETAILS_PATH}/`;
  const isProtected = pathname.startsWith('/dashboard') || isProviderDetailsPage;
  const needsProviderDetails =
    session?.role === 'PROVIDER' && !session.providerDetailsCompleted;

  if (isProtected && !session) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('from', `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (isProtected && needsProviderDetails && !isProviderDetailsPage) {
    return NextResponse.redirect(new URL(PROVIDER_DETAILS_PATH, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard', '/dashboard/:path*'],
};
