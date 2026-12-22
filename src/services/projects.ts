import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks } from "@/db/schema";
import { conflict } from "@/lib/errors";
import { emitChange } from "@/lib/realtime";
import { record } from "./events";

type Project = typeof projects.$inferSelect;

const columns = {
  id: projects.id,
  teamId: projects.teamId,
  name: projects.name,
  key: projects.key,
  description: projects.description,
  archived: projects.archived,
};

export const toProject = ({ id, teamId, name, key, description, archived }: Project) => ({
  id,
  teamId,
  name,
  key,
  description,
  archived,
});

export const listProjects = (teamId: string) =>
  db()
    .select({
      ...columns,
      total: sql<number>`count(${tasks.id})::int`,
      done: sql<number>`(count(${tasks.id}) filter (where ${tasks.status} = 'done'))::int`,
    })
    .from(projects)
    .leftJoin(tasks, eq(tasks.projectId, projects.id))
    .where(eq(projects.teamId, teamId))
    .groupBy(projects.id)
    .orderBy(asc(projects.archived), asc(projects.name));

export async function createProject(
  userId: string,
  teamId: string,
  input: { name: string; key: string; description: string },
) {
  const project = await db().transaction(async (tx) => {
    const [created] = await tx
      .insert(projects)
      .values({ teamId, ...input })
      .onConflictDoNothing({ target: [projects.teamId, projects.key] })
      .returning(columns);
    if (!created) throw conflict(`Another project already uses the key ${input.key}.`);
    await record(tx, {
      teamId,
      projectId: created.id,
      userId,
      type: "project_created",
      data: { projectName: created.name },
    });
    return created;
  });
  emitChange({ teamId, scope: "projects", projectId: project.id });
  return project;
}

export async function updateProject(
  project: Project,
  patch: { name?: string; description?: string; archived?: boolean },
) {
  if (Object.values(patch).some((value) => value !== undefined)) {
    await db()
      .update(projects)
      .set(patch)
      .where(eq(projects.id, project.id));
    emitChange({ teamId: project.teamId, scope: "projects", projectId: project.id });
  }
  return toProject({ ...project, ...patch } as Project);
}

export async function deleteProject(project: Project) {
  await db().delete(projects).where(eq(projects.id, project.id));
  emitChange({ teamId: project.teamId, scope: "projects", projectId: project.id });
}
