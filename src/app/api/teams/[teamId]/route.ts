import { body, userRoute } from "@/lib/api";
import { forbidden } from "@/lib/errors";
import { teamInput } from "@/lib/validation";
import { teamAccess } from "@/services/access";
import { deleteTeam, renameTeam } from "@/services/teams";

type Params = { teamId: string };

export const PATCH = userRoute<Params>(async ({ req, params, user }) => {
  await teamAccess(user.id, params.teamId, "manage");
  await renameTeam(params.teamId, (await body(req, teamInput)).name);
  return { ok: true };
});

export const DELETE = userRoute<Params>(async ({ params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId);
  if (role !== "owner") throw forbidden("Only an owner can delete the team.");
  await deleteTeam(params.teamId);
  return { ok: true };
});
