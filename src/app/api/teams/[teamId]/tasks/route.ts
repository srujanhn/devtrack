import { userRoute } from "@/lib/api";
import { teamAccess } from "@/services/access";
import { teamTasks } from "@/services/tasks";

export const GET = userRoute<{ teamId: string }>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId);
  return { tasks: await teamTasks(params.teamId) };
});
