import { query, userRoute } from "@/lib/api";
import { canManage } from "@/lib/permissions";
import { rangeQuery } from "@/lib/validation";
import { teamAccess } from "@/services/access";
import { teamReport } from "@/services/reports";

export const GET = userRoute<{ teamId: string }>(async ({ req, params, user }) => {
  const { role } = await teamAccess(user.id, params.teamId);
  const { from, to } = query(req, rangeQuery);
  return teamReport(params.teamId, from, to, canManage(role));
});
