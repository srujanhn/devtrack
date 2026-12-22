import { NextResponse } from "next/server";
import { body, userRoute } from "@/lib/api";
import { projectInput } from "@/lib/validation";
import { teamAccess } from "@/services/access";
import { createProject, listProjects } from "@/services/projects";

type Params = { teamId: string };

export const GET = userRoute<Params>(async ({ params, user }) => {
  await teamAccess(user.id, params.teamId);
  return { projects: await listProjects(params.teamId) };
});

export const POST = userRoute<Params>(async ({ req, params, user }) => {
  await teamAccess(user.id, params.teamId, "work");
  const project = await createProject(user.id, params.teamId, await body(req, projectInput));
  return NextResponse.json(project, { status: 201 });
});
