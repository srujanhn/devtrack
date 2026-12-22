import { afterEach, describe, expect, it, vi } from "vitest";
import * as login from "@/app/api/auth/login/route";
import * as oauthStart from "@/app/api/auth/oauth/[provider]/route";
import * as oauthCallback from "@/app/api/auth/oauth/[provider]/callback/route";
import * as register from "@/app/api/auth/register/route";
import * as me from "@/app/api/me/route";
import * as password from "@/app/api/me/password/route";
import { SESSION_COOKIE } from "@/lib/constants";
import { call, cookieFrom, person, type Person } from "./helpers";

const as = (session: string) => ({ session }) as Person;

describe("email and password", () => {
  it("registers, then signs in with any letter case", async () => {
    const asha = await person();
    const result = await call(login.POST, { body: { email: asha.email.toUpperCase(), password: asha.password } });
    expect(result.status).toBe(200);
    const profile = await call(me.GET, { as: as(cookieFrom(result.response, SESSION_COOKIE)!) });
    expect(profile.data).toMatchObject({ id: asha.id, email: asha.email, hasPassword: true });
    expect(profile.data).not.toHaveProperty("passwordHash");
  });

  it("sets a cookie that scripts can't read", async () => {
    const asha = await person();
    const { response } = await call(login.POST, { body: { email: asha.email, password: asha.password } });
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
    expect(response.headers.get("set-cookie")).toMatch(/SameSite=lax/i);
  });

  it("rejects a wrong password and an unknown email the same way", async () => {
    const asha = await person();
    const wrong = await call(login.POST, { body: { email: asha.email, password: "nope nope" } });
    const unknown = await call(login.POST, { body: { email: "nobody@example.com", password: "nope nope" } });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.data).toEqual(unknown.data);
  });

  it("rejects a second account with the same email", async () => {
    const asha = await person();
    const again = await call(register.POST, { body: { name: "X", email: asha.email, password: "longenough" } });
    expect(again.status).toBe(409);
  });

  it("slows down password guessing", async () => {
    const asha = await person();
    const headers = { "x-forwarded-for": "203.0.113.9" };
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await call(login.POST, { body: { email: asha.email, password: "bad guess" }, headers })).status;
    }
    expect(last).toBe(429);
  });

  it("refuses forged tokens and requests from other sites", async () => {
    const asha = await person();
    const [head, payload] = asha.session.split(".");
    expect((await call(me.GET, { as: as(`${head}.${payload}.AAAA`) })).status).toBe(401);
    expect((await call(me.GET)).status).toBe(401);
    const cross = await call(me.PATCH, { as: asha, body: { name: "Z" }, headers: { origin: "https://evil.example" } });
    expect(cross.status).toBe(403);
  });

  it("signs out other devices when the password changes", async () => {
    const asha = await person();
    const bad = await call(password.POST, { as: asha, body: { current: "wrong", next: "another good one" } });
    expect(bad.status).toBe(400);
    const good = await call(password.POST, { as: asha, body: { current: asha.password, next: "another good one" } });
    expect(good.status).toBe(200);
    expect((await call(me.GET, { as: asha })).status).toBe(401);
    expect((await call(me.GET, { as: as(cookieFrom(good.response, SESSION_COOKIE)!) })).status).toBe(200);
  });
});

describe("Google and GitHub", () => {
  afterEach(() => vi.unstubAllGlobals());

  function fakeProvider(replies: Record<string, unknown>) {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      void init;
      const reply = replies[String(url)];
      return reply === undefined ? new Response("no", { status: 500 }) : Response.json(reply);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const google = (profile: object) =>
    fakeProvider({
      "https://oauth2.googleapis.com/token": { access_token: "t" },
      "https://openidconnect.googleapis.com/v1/userinfo": { email_verified: true, name: "Gita", ...profile },
    });

  async function roundTrip(provider: string, next = "/calendar", changeState = false) {
    const start = await call(oauthStart.GET, { params: { provider }, query: { next } });
    const target = new URL(start.response.headers.get("location")!);
    const cookie = decodeURIComponent(cookieFrom(start.response, `oauth_${provider}`)!);
    const state = changeState ? "x" : target.searchParams.get("state")!;
    const end = await call(oauthCallback.GET, {
      params: { provider },
      query: { code: "abc", state },
      cookies: { [`oauth_${provider}`]: cookie },
    });
    return { target, location: end.response.headers.get("location"), session: cookieFrom(end.response, SESSION_COOKIE) };
  }

  it("signs in with Google, using state and PKCE", async () => {
    const id = crypto.randomUUID();
    const fetchMock = google({ sub: id, email: `${id}@Example.com` });
    const first = await roundTrip("google");
    expect(first.target.searchParams.get("code_challenge_method")).toBe("S256");
    expect(first.target.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/oauth/google/callback");
    expect(first.location).toBe("http://localhost:3000/calendar");
    expect(String(fetchMock.mock.calls[0]![1]!.body)).toContain("code_verifier=");
    const profile = await call(me.GET, { as: as(first.session!) });
    expect(profile.data).toMatchObject({ name: "Gita", email: `${id}@example.com`, hasPassword: false });

    const second = await roundTrip("google");
    expect((await call(me.GET, { as: as(second.session!) })).data.id).toBe(profile.data.id);
  });

  it("signs in with GitHub using the primary verified email", async () => {
    const number = Math.floor(Math.random() * 1e9);
    fakeProvider({
      "https://github.com/login/oauth/access_token": { access_token: "t" },
      "https://api.github.com/user": { id: number, login: "octo", name: null },
      "https://api.github.com/user/emails": [
        { email: "old@example.com", primary: false, verified: true },
        { email: `octo${number}@example.com`, primary: true, verified: true },
      ],
    });
    const { session } = await roundTrip("github");
    const profile = await call(me.GET, { as: as(session!) });
    expect(profile.data).toMatchObject({ name: "octo", email: `octo${number}@example.com`, providers: ["github"] });
  });

  it("stops when the state doesn't match or the provider fails", async () => {
    google({ sub: "1", email: "a@example.com" });
    const tampered = await roundTrip("google", "/calendar", true);
    expect(tampered).toMatchObject({ location: "http://localhost:3000/login?error=expired", session: undefined });
    fakeProvider({});
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await roundTrip("google")).location).toBe("http://localhost:3000/login?error=failed");
  });

  it("locks out whoever pre-registered someone else's email", async () => {
    const squatter = await person("Mallory");
    google({ sub: crypto.randomUUID(), email: squatter.email });
    const { session } = await roundTrip("google");
    expect((await call(me.GET, { as: as(session!) })).data.id).toBe(squatter.id);
    expect((await call(me.GET, { as: squatter })).status).toBe(401);
    const retry = await call(login.POST, { body: { email: squatter.email, password: squatter.password } });
    expect(retry.status).toBe(401);
  });
});
