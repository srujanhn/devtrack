import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/errors";

export const PROVIDERS = ["google", "github"] as const;
export type Provider = (typeof PROVIDERS)[number];
export type OAuthProfile = { provider: Provider; accountId: string; name: string; email: string };

export const isProvider = (value: string): value is Provider => (PROVIDERS as readonly string[]).includes(value);

const ENDPOINTS = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
  },
  github: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
  },
} as const;

function credentials(provider: Provider) {
  const e = env();
  const [id, secret] =
    provider === "google"
      ? [e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET]
      : [e.GITHUB_CLIENT_ID, e.GITHUB_CLIENT_SECRET];
  return id && secret ? { id, secret } : null;
}

export const enabledProviders = (): Record<Provider, boolean> => ({
  google: credentials("google") !== null,
  github: credentials("github") !== null,
});

const redirectUri = (provider: Provider) => `${env().APP_URL}/api/auth/oauth/${provider}/callback`;
const challenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

/** `state` ties the callback to this browser; the verifier (PKCE) ties the code to it. */
export function startOAuth(provider: Provider) {
  const client = credentials(provider);
  if (!client) return null;
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const url = new URL(ENDPOINTS[provider].authorize);
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri(provider),
    response_type: "code",
    scope: ENDPOINTS[provider].scope,
    state,
    code_challenge: challenge(verifier),
    code_challenge_method: "S256",
  }).toString();
  return { url: url.toString(), state, verifier };
}

const failed = (provider: Provider) =>
  new HttpError(502, `Couldn't sign in with ${provider === "google" ? "Google" : "GitHub"}. Please try again.`);

async function getJson<T extends z.ZodType>(provider: Provider, schema: T, url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw failed(provider);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw failed(provider);
  return parsed.data as z.output<T>;
}

const tokenShape = z.object({ access_token: z.string().min(1) });
const googleShape = z.object({
  sub: z.string(),
  name: z.string().optional(),
  email: z.string(),
  email_verified: z.boolean(),
});
const githubShape = z.object({ id: z.number(), login: z.string(), name: z.string().nullable() });
const githubEmailsShape = z.array(z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }));

export async function finishOAuth(provider: Provider, code: string, verifier: string): Promise<OAuthProfile> {
  const client = credentials(provider);
  if (!client) throw failed(provider);

  const { access_token } = await getJson(provider, tokenShape, ENDPOINTS[provider].token, {
    method: "POST",
    headers: { accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.id,
      client_secret: client.secret,
      code,
      redirect_uri: redirectUri(provider),
      code_verifier: verifier,
    }),
  });
  const headers = { authorization: `Bearer ${access_token}`, accept: "application/json", "user-agent": "DevTrack" };

  if (provider === "google") {
    const profile = await getJson(provider, googleShape, "https://openidconnect.googleapis.com/v1/userinfo", {
      headers,
    });
    if (!profile.email_verified) throw new HttpError(403, "Verify your email with Google first.");
    const email = profile.email.toLowerCase();
    return { provider, accountId: profile.sub, name: profile.name || email.split("@")[0]!, email };
  }

  const profile = await getJson(provider, githubShape, "https://api.github.com/user", { headers });
  const emails = await getJson(provider, githubEmailsShape, "https://api.github.com/user/emails", { headers });
  const primary = emails.find((entry) => entry.primary && entry.verified);
  if (!primary) throw new HttpError(403, "Verify your email with GitHub first.");
  return {
    provider,
    accountId: String(profile.id),
    name: profile.name || profile.login,
    email: primary.email.toLowerCase(),
  };
}
