import { and, between, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks, timeEntries, users } from "@/db/schema";
import { STATUSES } from "@/lib/constants";
import { addDays, startOfWeek } from "@/lib/dates";

/**
 * Everything on the reports page. Hours per person are only included for team
 * admins, the same rule as for timesheets.
 */
export async function teamReport(teamId: string, from: string, to: string, includePeople: boolean) {
  const inTeam = and(eq(projects.teamId, teamId), eq(projects.archived, false));
  const weekOf = (column: typeof tasks.createdAt | typeof tasks.completedAt) =>
    sql<string>`to_char(date_trunc('week', ${column} at time zone 'UTC'), 'YYYY-MM-DD')`;
  const dayOf = (column: typeof tasks.createdAt | typeof tasks.completedAt) =>
    sql`(${column} at time zone 'UTC')::date`;
  const total = sql<number>`count(*)::int`;
  const minutes = sql<number>`sum(${timeEntries.minutes})::int`;
  // Time stays in the report when its project is archived later.
  const timeInRange = and(eq(projects.teamId, teamId), between(timeEntries.date, from, to));

  const [byStatus, created, completed, workload, byProject, byPerson] = await Promise.all([
    db()
      .select({ status: tasks.status, total })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(inTeam)
      .groupBy(tasks.status),
    db()
      .select({ week: weekOf(tasks.createdAt), total })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(inTeam, sql`${dayOf(tasks.createdAt)} between ${from} and ${to}`))
      .groupBy(sql`1`),
    db()
      .select({ week: weekOf(tasks.completedAt), total })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(inTeam, isNotNull(tasks.completedAt), sql`${dayOf(tasks.completedAt)} between ${from} and ${to}`))
      .groupBy(sql`1`),
    db()
      .select({ name: users.name, total })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .leftJoin(users, eq(users.id, tasks.assigneeId))
      .where(and(inTeam, ne(tasks.status, "done")))
      .groupBy(users.id, users.name)
      .orderBy(sql`2 desc`, users.name),
    db()
      .select({ name: projects.name, minutes })
      .from(timeEntries)
      .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(timeInRange)
      .groupBy(projects.id)
      .orderBy(sql`2 desc`, projects.name),
    includePeople
      ? db()
          .select({ name: users.name, minutes })
          .from(timeEntries)
          .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
          .innerJoin(projects, eq(projects.id, tasks.projectId))
          .innerJoin(users, eq(users.id, timeEntries.userId))
          .where(timeInRange)
          .groupBy(users.id)
          .orderBy(sql`2 desc`, users.name)
      : null,
  ]);

  const weeks: { week: string; created: number; completed: number }[] = [];
  const find = (rows: { week: string; total: number }[], week: string) =>
    rows.find((row) => row.week === week)?.total ?? 0;
  for (let week = startOfWeek(from); week <= to; week = addDays(week, 7)) {
    weeks.push({ week, created: find(created, week), completed: find(completed, week) });
  }

  return {
    byStatus: STATUSES.map((status) => ({
      status,
      total: byStatus.find((row) => row.status === status)?.total ?? 0,
    })),
    weeks,
    workload: workload.map((row) => ({ name: row.name ?? "Unassigned", total: row.total })),
    hoursByProject: byProject,
    hoursByPerson: byPerson,
  };
}
