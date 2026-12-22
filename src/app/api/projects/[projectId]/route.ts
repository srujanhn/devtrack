import { body, userRoute } from "@/lib/api";
import { projectPatch } from "@/lib/validation";
import { projectAccess } from "@/services/access";
import { deleteProject, toProject, updateProject } from "@/services/projects";

type Params = { projectId: string };

export const GET = userRoute<Params>(async ({ params, user }) =>
  toProject((await projectAccess(user.id, params.projectId)).project),
);

export const PATCH = userRoute<Params>(async ({ req, params, user }) => {
  const { project } = await projectAccess(user.id, params.projectId, "manage");
  return updateProject(project, await body(req, projectPatch));
});

export const DELETE = userRoute<Params>(async ({ params, user }) => {
  const { project } = await projectAccess(user.id, params.projectId, "manage");
  await deleteProject(project);
  return { ok: true };
});
