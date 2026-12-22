import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { TEAM_COOKIE } from "@/lib/constants";
import { cookieOptions } from "@/lib/session";
import { teamInput } from "@/lib/validation";
import { createTeam, listTeams } from "@/services/teams";

export const GET = userRoute(async ({ user }) => ({ teams: await listTeams(user.id) }));

export const POST = userRoute(async ({ req, user }) => {
  const team = await createTeam(user, (await body(req, teamInput)).name);
  const response = NextResponse.json(team, { status: 201 });
  response.cookies.set(TEAM_COOKIE, team.id, cookieOptions(60 * 60 * 24 * 365));
  return response;
});
