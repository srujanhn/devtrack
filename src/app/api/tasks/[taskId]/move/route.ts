import { body, userRoute } from "@/lib/api";
import { moveInput } from "@/lib/validation";
import { taskAccess } from "@/services/access";
import { moveTask } from "@/services/tasks";

export const POST = userRoute<{ taskId: string }>(async ({ req, params, user }) => {
  const { task, project } = await taskAccess(user.id, params.taskId, "work");
  await moveTask(user, project, task.id, await body(req, moveInput));
  return { ok: true };
});
