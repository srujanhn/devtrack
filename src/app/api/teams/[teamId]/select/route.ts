import { NextResponse } from "next/server";
import { userRoute } from "@/lib/api";
import { TEAM_COOKIE } from "@/lib/constants";
import { cookieOptions } from "@/lib/session";
import { teamAccess } from "@/services/access";

export const POST = userRoute<{ teamId: string }>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(TEAM_COOKIE, params.teamId, cookieOptions(60 * 60 * 24 * 365));
  return response;
});
