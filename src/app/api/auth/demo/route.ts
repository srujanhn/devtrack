import { NextResponse } from "next/server";
import { clientIp, publicRoute } from "@/lib/api";
import { HttpError, notFound } from "@/lib/errors";
import { hit } from "@/lib/rate-limit";
import { setSession } from "@/lib/session";
import { demoEnabled, startDemo } from "@/services/demo";

const HOUR = 60 * 60_000;

export const POST = publicRoute(async ({ req }) => {
  if (!demoEnabled()) throw notFound("Demo");
  // The second limit caps how much sample data all visitors together can create.
  if (!hit(`demo:${clientIp(req)}`, 10, HOUR) || !hit("demo", 100, HOUR)) {
    throw new HttpError(429, "The demo is busy. Try again in an hour.");
  }
  const response = NextResponse.json({ ok: true }, { status: 201 });
  await setSession(response, await startDemo());
  return response;
});
