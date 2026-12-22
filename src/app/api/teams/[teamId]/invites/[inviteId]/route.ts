import { userRoute } from "@/lib/api";
import { teamAccess } from "@/services/access";
import { revokeInvite } from "@/services/teams";

export const DELETE = userRoute<{ teamId: string; inviteId: string }>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId, "manage");
  await revokeInvite(params.teamId, params.inviteId);
  return { ok: true };
});
