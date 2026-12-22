import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { commentInput } from "@/lib/validation";
import { taskAccess } from "@/services/access";
import { addComment } from "@/services/tasks";

export const POST = userRoute<{ taskId: string }>(async ({ req, params, user }) => {
  const { task, project } = await taskAccess(user.id, params.taskId, "work");
  const comment = await addComment(user, project, task, (await body(req, commentInput)).body);
  return NextResponse.json({ id: comment.id }, { status: 201 });
});
