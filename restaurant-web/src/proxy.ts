import { NextResponse, type NextRequest } from 'next/server';

// UX-only gate: presence of the session cookie. Real authentication/authorization is enforced by the API,
// and /login is never redirected away from here so a stale cookie can't cause a redirect loop.
export function proxy(req: NextRequest) {
  const hasSession = Boolean(req.cookies.get('rf_token')?.value);
  if (!hasSession && req.nextUrl.pathname !== '/login') {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
