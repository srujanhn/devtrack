import { body, userRoute } from "@/lib/api";
import { logTimeInput } from "@/lib/validation";
import { taskAccess } from "@/services/access";
import { addTime } from "@/services/time";

export const POST = userRoute<{ taskId: string }>(async ({ req, params, user }) => {
  const { task, project } = await taskAccess(user.id, params.taskId, "work");
  await addTime({ teamId: project.teamId, userId: user.id, taskId: task.id, ...(await body(req, logTimeInput)) });
  return { ok: true };
});
