import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/constants";

/**
 * Sends signed-out visitors to the login page and remembers where they were
 * going. The real check happens on every page and API call, not here.
 */
export function middleware(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = new URL("/login", req.url);
  const { pathname, search } = req.nextUrl;
  if (pathname !== "/" && pathname !== "/dashboard") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/dashboard",
    "/projects/:path*",
    "/tasks",
    "/calendar",
    "/timesheets",
    "/reports",
    "/team",
    "/settings",
    "/onboarding",
  ],
};
