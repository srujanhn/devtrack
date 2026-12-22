import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { publicRoute } from "@/lib/api";
import { env } from "@/lib/env";
import { notFound } from "@/lib/errors";
import { safeNext } from "@/lib/safe-next";
import { cookieOptions, setSession } from "@/lib/session";
import { signInWithOAuth } from "@/services/accounts";
import { finishOAuth, isProvider } from "@/services/oauth";

const savedShape = z.object({ state: z.string(), verifier: z.string(), next: z.string() });

function readSaved(value: string | undefined) {
  try {
    return savedShape.parse(JSON.parse(value ?? ""));
  } catch {
    return null;
  }
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const GET = publicRoute<{ provider: string }>(async ({ req, params }) => {
  const { provider } = params;
  if (!isProvider(provider)) throw notFound("Sign-in method");
  const cookie = `oauth_${provider}`;
  const saved = readSaved(req.cookies.get(cookie)?.value);
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const back = (path: string) => {
    const response = NextResponse.redirect(`${env().APP_URL}${path}`);
    response.cookies.set(cookie, "", cookieOptions(0));
    return response;
  };

  if (searchParams.get("error")) return back("/login?error=cancelled");
  if (!saved || !code || !state || !same(state, saved.state)) return back("/login?error=expired");

  try {
    const account = await signInWithOAuth(await finishOAuth(provider, code, saved.verifier));
    const response = back(safeNext(saved.next));
    await setSession(response, account);
    return response;
  } catch (error) {
    console.error(`Sign-in with ${provider} failed:`, error);
    return back("/login?error=failed");
  }
});
