import { cookies } from "next/headers";
import { cache } from "react";
import { listTeams } from "@/services/teams";
import { SESSION_COOKIE, TEAM_COOKIE } from "./constants";
import { userFromToken } from "./session";

/** The signed-in user, for server components. */
export const currentUser = cache(async () => userFromToken((await cookies()).get(SESSION_COOKIE)?.value));

/** The user's teams, and the one they last had open. */
export const currentTeams = cache(async (userId: string) => {
  const teams = await listTeams(userId);
  const chosen = (await cookies()).get(TEAM_COOKIE)?.value;
  return { teams, team: teams.find((team) => team.id === chosen) ?? teams[0] ?? null };
});
