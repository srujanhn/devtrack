import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, projects, tasks } from "@/db/schema";
import type { Role } from "@/lib/constants";
import { forbidden, notFound } from "@/lib/errors";
import { canManage, canWork } from "@/lib/permissions";
import { uuid } from "@/lib/validation";

export type Need = "view" | "work" | "manage";

function check(role: Role, need: Need) {
  if (need === "work" && !canWork(role)) throw forbidden("Viewers can't make changes.");
  if (need === "manage" && !canManage(role)) throw forbidden("Only team admins can do that.");
}

// People outside the team get "not found", so ids can't be probed.

export async function teamAccess(userId: string, teamId: string, need: Need = "view") {
  if (!uuid.safeParse(teamId).success) throw notFound("Team");
  const [row] = await db()
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.teamId, teamId), eq(memberships.userId, userId)));
  if (!row) throw notFound("Team");
  check(row.role, need);
  return row;
}

export async function projectAccess(userId: string, projectId: string, need: Need = "view") {
  if (!uuid.safeParse(projectId).success) throw notFound("Project");
  const [row] = await db()
    .select({ project: projects, role: memberships.role })
    .from(projects)
    .innerJoin(memberships, and(eq(memberships.teamId, projects.teamId), eq(memberships.userId, userId)))
    .where(eq(projects.id, projectId));
  if (!row) throw notFound("Project");
  check(row.role, need);
  return row;
}

export async function taskAccess(userId: string, taskId: string, need: Need = "view") {
  if (!uuid.safeParse(taskId).success) throw notFound("Task");
  const [row] = await db()
    .select({ task: tasks, project: projects, role: memberships.role })
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(memberships, and(eq(memberships.teamId, projects.teamId), eq(memberships.userId, userId)))
    .where(eq(tasks.id, taskId));
  if (!row) throw notFound("Task");
  check(row.role, need);
  return row;
}

export async function isMember(teamId: string, userId: string) {
  const rows = await db()
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.teamId, teamId), eq(memberships.userId, userId)));
  return rows.length > 0;
}
