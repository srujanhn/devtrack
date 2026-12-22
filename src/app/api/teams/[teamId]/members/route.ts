import { userRoute } from "@/lib/api";
import { teamAccess } from "@/services/access";
import { listMembers } from "@/services/teams";

export const GET = userRoute<{ teamId: string }>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId);
  return { members: await listMembers(params.teamId) };
});
