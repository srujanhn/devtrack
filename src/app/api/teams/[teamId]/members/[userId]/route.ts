import { body, userRoute } from "@/lib/api";
import { roleInput } from "@/lib/validation";
import { teamAccess } from "@/services/access";
import { changeRole, removeMember } from "@/services/teams";

type Params = { teamId: string; userId: string };

export const PATCH = userRoute<Params>(async ({ req, params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId, "manage");
  await changeRole(role, params.teamId, params.userId, (await body(req, roleInput)).role);
  return { ok: true };
});

export const DELETE = userRoute<Params>(async ({ params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId);
  await removeMember({ id: user.id, role }, params.teamId, params.userId);
  return { ok: true };
});
