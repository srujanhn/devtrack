import { body, userRoute } from "@/lib/api";
import { taskPatch } from "@/lib/validation";
import { taskAccess } from "@/services/access";
import { deleteTask, taskDetail, updateTask } from "@/services/tasks";

type Params = { taskId: string };

export const GET = userRoute<Params>(async ({ params, user }) => {
  const { task, project } = await taskAccess(user.id, params.taskId);
  return taskDetail(task, project, user.id);
});

export const PATCH = userRoute<Params>(async ({ req, params, user }) => {
  const { task, project } = await taskAccess(user.id, params.taskId, "work");
  await updateTask(user, project, task.id, await body(req, taskPatch));
  return { ok: true };
});

export const DELETE = userRoute<Params>(async ({ params, user }) => {
  const { task, project, role } = await taskAccess(user.id, params.taskId, "work");
  await deleteTask(user, role, project, task);
  return { ok: true };
});
