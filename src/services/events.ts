import { desc, eq, and, isNull, inArray, count } from "drizzle-orm";
import { db, type DbLike } from "@/db";
import { activity, memberships, notifications, users, type ActivityData } from "@/db/schema";
import { emitNotification, type LiveNotification } from "@/lib/realtime";

type ActivityInput = {
  teamId: string;
  projectId?: string;
  taskId?: string;
  userId: string;
  type: string;
  data?: ActivityData;
};

export const record = (tx: DbLike, input: ActivityInput) => tx.insert(activity).values(input);

const activityColumns = {
  id: activity.id,
  type: activity.type,
  data: activity.data,
  taskId: activity.taskId,
  projectId: activity.projectId,
  createdAt: activity.createdAt,
  actor: users.name,
};

export const teamActivity = (teamId: string, limit = 20) =>
  db()
    .select(activityColumns)
    .from(activity)
    .leftJoin(users, eq(users.id, activity.userId))
    .where(eq(activity.teamId, teamId))
    .orderBy(desc(activity.createdAt))
    .limit(limit);

export const taskActivity = (taskId: string) =>
  db()
    .select(activityColumns)
    .from(activity)
    .leftJoin(users, eq(users.id, activity.userId))
    .where(eq(activity.taskId, taskId))
    .orderBy(desc(activity.createdAt))
    .limit(50);

export async function notify(
  userIds: Iterable<string | null>,
  input: { actorId: string; teamId: string; title: string; body?: string; link: string },
) {
  const { actorId, ...content } = input;
  const wanted = [...new Set(userIds)].filter((id): id is string => id !== null && id !== actorId);
  if (wanted.length === 0) return;
  // People who have left the team no longer hear about it.
  const recipients = await db()
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.teamId, content.teamId), inArray(memberships.userId, wanted)));
  if (recipients.length === 0) return;
  const rows = await db()
    .insert(notifications)
    .values(recipients.map(({ userId }) => ({ userId, ...content })))
    .returning();
  for (const row of rows) emitNotification(row.userId, toLive(row));
}

const toLive = (row: typeof notifications.$inferSelect): LiveNotification => ({
  id: row.id,
  teamId: row.teamId,
  title: row.title,
  body: row.body,
  link: row.link,
  readAt: row.readAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
});

export async function listNotifications(userId: string) {
  const unreadOnly = and(eq(notifications.userId, userId), isNull(notifications.readAt));
  const [rows, [unread]] = await Promise.all([
    db()
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(30),
    db().select({ value: count() }).from(notifications).where(unreadOnly),
  ]);
  return { items: rows.map(toLive), unread: unread!.value };
}

/** Marks the given notifications as read, or all of them. */
export async function markRead(userId: string, ids?: string[]) {
  if (ids?.length === 0) return;
  await db()
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        ids ? inArray(notifications.id, ids) : undefined,
      ),
    );
}

export const taskRef = (project: { key: string }, task: { number: number }) => `${project.key}-${task.number}`;
export const taskLink = (task: { id: string; projectId: string }) => `/projects/${task.projectId}?task=${task.id}`;
