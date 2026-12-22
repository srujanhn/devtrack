import { NextResponse } from "next/server";
import { body, clientIp, publicRoute } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { hit } from "@/lib/rate-limit";
import { setSession } from "@/lib/session";
import { registerInput } from "@/lib/validation";
import { register } from "@/services/accounts";

export const POST = publicRoute(async ({ req }) => {
  if (!hit(`register:${clientIp(req)}`, 20, 60 * 60_000)) {
    throw new HttpError(429, "Too many new accounts from here. Try again later.");
  }
  const account = await register(await body(req, registerInput));
  const response = NextResponse.json({ ok: true }, { status: 201 });
  await setSession(response, account);
  return response;
});
