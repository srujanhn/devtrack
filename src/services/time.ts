import { and, asc, between, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks, timeEntries, users } from "@/db/schema";
import { badRequest } from "@/lib/errors";
import { emitChange } from "@/lib/realtime";

const ref = sql<string>`${projects.key} || '-' || ${tasks.number}`;

/** One person's logged time in a team, for a range of days. */
export const timesheet = (teamId: string, userId: string, from: string, to: string) =>
  db()
    .select({
      taskId: tasks.id,
      ref,
      title: tasks.title,
      projectId: projects.id,
      projectName: projects.name,
      date: timeEntries.date,
      minutes: timeEntries.minutes,
    })
    .from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(eq(projects.teamId, teamId), eq(timeEntries.userId, userId), between(timeEntries.date, from, to)))
    .orderBy(asc(projects.key), asc(tasks.number), asc(timeEntries.date));

/** Rows for the CSV download. Leave `userId` out for the whole team. */
export const timeExport = (teamId: string, userId: string | undefined, from: string, to: string) =>
  db()
    .select({
      date: timeEntries.date,
      person: users.name,
      project: projects.name,
      ref,
      title: tasks.title,
      minutes: timeEntries.minutes,
    })
    .from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(users, eq(users.id, timeEntries.userId))
    .where(
      and(
        eq(projects.teamId, teamId),
        userId ? eq(timeEntries.userId, userId) : undefined,
        between(timeEntries.date, from, to),
      ),
    )
    .orderBy(asc(timeEntries.date), asc(users.name), asc(projects.key), asc(tasks.number));

type Entry = { teamId: string; userId: string; taskId: string; date: string; minutes: number };

/** Sets the total for a day. Zero clears it. */
export async function setTime({ teamId, ...entry }: Entry) {
  if (entry.minutes === 0) {
    await db()
      .delete(timeEntries)
      .where(
        and(
          eq(timeEntries.userId, entry.userId),
          eq(timeEntries.taskId, entry.taskId),
          eq(timeEntries.date, entry.date),
        ),
      );
  } else {
    await db()
      .insert(timeEntries)
      .values(entry)
      .onConflictDoUpdate({
        target: [timeEntries.userId, timeEntries.taskId, timeEntries.date],
        set: { minutes: entry.minutes },
      });
  }
  emitChange({ teamId, scope: "time", taskId: entry.taskId });
}

/** Adds to whatever is already logged that day. */
export async function addTime({ teamId, ...entry }: Entry) {
  const saved = await db()
    .insert(timeEntries)
    .values(entry)
    .onConflictDoUpdate({
      target: [timeEntries.userId, timeEntries.taskId, timeEntries.date],
      set: { minutes: sql`${timeEntries.minutes} + excluded.minutes` },
      setWhere: sql`${timeEntries.minutes} + excluded.minutes <= 1440`,
    })
    .returning({ minutes: timeEntries.minutes });
  if (saved.length === 0) throw badRequest("That would be more than 24 hours on this task in one day.");
  emitChange({ teamId, scope: "time", taskId: entry.taskId });
}
