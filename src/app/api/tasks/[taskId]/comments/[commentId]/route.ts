import { userRoute } from "@/lib/api";
import { taskAccess } from "@/services/access";
import { deleteComment } from "@/services/tasks";

export const DELETE = userRoute<{ taskId: string; commentId: string }>(async ({ params, user }) => {
  const { task, project, role } = await taskAccess(user.id, params.taskId, "work");
  await deleteComment(user, role, project, task, params.commentId);
  return { ok: true };
});
