import { userRoute } from "@/lib/api";
import { teamAccess } from "@/services/access";
import { teamActivity } from "@/services/events";

export const GET = userRoute<{ teamId: string }>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId);
  return { activity: await teamActivity(params.teamId) };
});
