import { NextResponse, type NextRequest } from "next/server";

// UX-only gate: presence of the session cookie. Real authentication/authorization is enforced by the API.
export function proxy(req: NextRequest) {
  const hasSession = Boolean(req.cookies.get("rf_token")?.value);
  const { pathname } = req.nextUrl;
  if (pathname === "/login") {
    return hasSession
      ? NextResponse.redirect(new URL("/tenants", req.url))
      : NextResponse.next();
  }
  if (!hasSession) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
