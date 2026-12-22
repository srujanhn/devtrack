import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { hit } from "@/lib/rate-limit";
import { disconnectUser } from "@/lib/realtime";
import { setSession } from "@/lib/session";
import { passwordInput } from "@/lib/validation";
import { changePassword } from "@/services/accounts";

/** Signs out every other device; this one gets a fresh session. */
export const POST = userRoute(async ({ req, user }) => {
  const input = await body(req, passwordInput);
  if (!hit(`password:${user.id}`, 10, 15 * 60_000)) {
    throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.");
  }
  const account = await changePassword(user.id, input.current, input.next);
  disconnectUser(user.id);
  const response = NextResponse.json({ ok: true });
  await setSession(response, account);
  return response;
});
