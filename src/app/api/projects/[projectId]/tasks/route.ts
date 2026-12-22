import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { taskInput } from "@/lib/validation";
import { projectAccess } from "@/services/access";
import { createTask, projectTasks } from "@/services/tasks";

type Params = { projectId: string };

export const GET = userRoute<Params>(async ({ params, user }) => {
  await projectAccess(user.id, params.projectId);
  return { tasks: await projectTasks(params.projectId) };
});

export const POST = userRoute<Params>(async ({ req, params, user }) => {
  const { project } = await projectAccess(user.id, params.projectId, "work");
  const task = await createTask(user, project, await body(req, taskInput));
  return NextResponse.json({ id: task.id }, { status: 201 });
});
