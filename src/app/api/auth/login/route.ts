import { NextResponse } from "next/server";
import { body, clientIp, publicRoute } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { clearHits, hit } from "@/lib/rate-limit";
import { setSession } from "@/lib/session";
import { loginInput } from "@/lib/validation";
import { checkPassword } from "@/services/accounts";

const WINDOW = 15 * 60_000;

export const POST = publicRoute(async ({ req }) => {
  const { email, password } = await body(req, loginInput);
  const perClient = `login:${clientIp(req)}:${email}`;
  // The address header can be faked, so each account also has a limit of its own.
  const allowed = [hit(perClient, 10, WINDOW), hit(`login:${email}`, 50, WINDOW)];
  if (allowed.includes(false)) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.");
  const account = await checkPassword(email, password);
  clearHits(perClient);
  const response = NextResponse.json({ ok: true });
  await setSession(response, account);
  return response;
});
