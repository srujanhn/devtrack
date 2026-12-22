import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { env, isHttps } from "./env";
import { SESSION_COOKIE } from "./constants";

const MAX_AGE = 60 * 60 * 24 * 7;
const secret = () => new TextEncoder().encode(env().JWT_SECRET);

export type SessionUser = { id: string; name: string; email: string };

export function signSession(user: { id: string; tokenVersion: number }): Promise<string> {
  return new SignJWT({ v: user.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .setAudience("session")
    .sign(secret());
}

/** The signature says who it is; the database says whether it still counts. */
export async function userFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  let id: string | undefined;
  let version: unknown;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"], audience: "session" });
    id = payload.sub;
    version = payload.v;
  } catch {
    return null;
  }
  if (!id) return null;
  const [user] = await db()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      tokenVersion: users.tokenVersion,
      demoExpiresAt: users.demoExpiresAt,
    })
    .from(users)
    .where(eq(users.id, id));
  if (!user || user.tokenVersion !== version) return null;
  if (user.demoExpiresAt && user.demoExpiresAt <= new Date()) return null;
  return { id: user.id, name: user.name, email: user.email };
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isHttps(),
  path: "/",
  maxAge,
});

type CookieJar = { cookies: { set(name: string, value: string, options: object): unknown } };

export async function setSession(response: CookieJar, user: { id: string; tokenVersion: number }) {
  response.cookies.set(SESSION_COOKIE, await signSession(user), cookieOptions(MAX_AGE));
}

export function clearSession(response: CookieJar) {
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
}
