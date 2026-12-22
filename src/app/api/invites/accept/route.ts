import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { TEAM_COOKIE } from "@/lib/constants";
import { cookieOptions } from "@/lib/session";
import { tokenInput } from "@/lib/validation";
import { acceptInvite } from "@/services/teams";

export const POST = userRoute(async ({ req, user }) => {
  const { teamId } = await acceptInvite(user, (await body(req, tokenInput)).token);
  const response = NextResponse.json({ teamId });
  response.cookies.set(TEAM_COOKIE, teamId, cookieOptions(60 * 60 * 24 * 365));
  return response;
});
