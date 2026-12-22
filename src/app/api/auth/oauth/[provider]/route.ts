import { NextResponse } from "next/server";
import { publicRoute } from "@/lib/api";
import { env } from "@/lib/env";
import { notFound } from "@/lib/errors";
import { safeNext } from "@/lib/safe-next";
import { cookieOptions } from "@/lib/session";
import { isProvider, startOAuth } from "@/services/oauth";

export const GET = publicRoute<{ provider: string }>(async ({ req, params }) => {
  if (!isProvider(params.provider)) throw notFound("Sign-in method");
  const started = startOAuth(params.provider);
  if (!started) return NextResponse.redirect(`${env().APP_URL}/login?error=not_configured`);
  const response = NextResponse.redirect(started.url);
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const saved = JSON.stringify({ state: started.state, verifier: started.verifier, next });
  response.cookies.set(`oauth_${params.provider}`, saved, cookieOptions(600));
  return response;
});
