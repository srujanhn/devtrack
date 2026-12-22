import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { db, type DbLike } from "@/db";
import { comments, projects, tasks, timeEntries, users } from "@/db/schema";
import { STATUS_LABEL, type Role, type Status } from "@/lib/constants";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { canManage } from "@/lib/permissions";
import { emitChange } from "@/lib/realtime";
import type { SessionUser } from "@/lib/session";
import { uuid, type taskInput, type taskPatch } from "@/lib/validation";
import { isMember } from "./access";
import { notify, record, taskActivity, taskLink, taskRef } from "./events";

type Task = typeof tasks.$inferSelect;
type Project = typeof projects.$inferSelect;

const assignee = alias(users, "assignee");

const listColumns = {
  id: tasks.id,
  projectId: tasks.projectId,
  projectName: projects.name,
  ref: sql<string>`${projects.key} || '-' || ${tasks.number}`,
  title: tasks.title,
  status: tasks.status,
  priority: tasks.priority,
  labels: tasks.labels,
  assigneeId: tasks.assigneeId,
  assigneeName: assignee.name,
  dueDate: tasks.dueDate,
  position: tasks.position,
  commentCount: sql<number>`(select count(*)::int from ${comments} where ${comments.taskId} = ${tasks.id})`,
};

const listQuery = () =>
  db()
    .select(listColumns)
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(assignee, eq(assignee.id, tasks.assigneeId));

export const projectTasks = (projectId: string) =>
  listQuery().where(eq(tasks.projectId, projectId)).orderBy(asc(tasks.position), asc(tasks.number));

/** Every task in the team's active projects. */
export const teamTasks = (teamId: string) =>
  listQuery()
    .where(and(eq(projects.teamId, teamId), eq(projects.archived, false)))
    .orderBy(sql`${tasks.dueDate} asc nulls last`, desc(tasks.priority), asc(projects.key), asc(tasks.number));

export async function taskDetail(task: Task, project: Project, userId: string) {
  const author = alias(users, "author");
  const [people, thread, history, [time]] = await Promise.all([
    db().select({ name: author.name }).from(author).where(sql`${author.id} = ${task.createdBy}`),
    db()
      .select({
        id: comments.id,
        body: comments.body,
        userId: comments.userId,
        author: users.name,
        createdAt: comments.createdAt,
      })
      .from(comments)
      .leftJoin(users, eq(users.id, comments.userId))
      .where(eq(comments.taskId, task.id))
      .orderBy(asc(comments.createdAt)),
    taskActivity(task.id),
    db()
      .select({
        total: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::int`,
        mine: sql<number>`coalesce(sum(${timeEntries.minutes}) filter (where ${timeEntries.userId} = ${userId}), 0)::int`,
      })
      .from(timeEntries)
      .where(eq(timeEntries.taskId, task.id)),
  ]);
  return {
    id: task.id,
    ref: taskRef(project, task),
    projectId: project.id,
    projectName: project.name,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    labels: task.labels,
    assigneeId: task.assigneeId,
    dueDate: task.dueDate,
    estimateMinutes: task.estimateMinutes,
    createdBy: task.createdBy,
    creatorName: people[0]?.name ?? null,
    createdAt: task.createdAt,
    minutesLogged: time!.total,
    minutesMine: time!.mine,
    comments: thread,
    activity: history,
  };
}

async function assertAssignable(teamId: string, assigneeId: string | null | undefined) {
  if (assigneeId && !(await isMember(teamId, assigneeId))) throw badRequest("That person isn't on this team.");
}

async function nextPosition(tx: DbLike, projectId: string, status: Status) {
  const [row] = await tx
    .select({ value: sql<number>`coalesce(max(${tasks.position}), -1)::int + 1` })
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), eq(tasks.status, status)));
  return row!.value;
}

/** One board change per project at a time, so positions and numbers never clash. */
const lockProject = (tx: DbLike, projectId: string) =>
  tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for("update");

function assertActive(project: Project) {
  if (project.archived) throw badRequest("This project is archived. Restore it to make changes.");
}

export async function createTask(user: SessionUser, project: Project, input: z.output<typeof taskInput>) {
  assertActive(project);
  await assertAssignable(project.teamId, input.assigneeId);
  const task = await db().transaction(async (tx) => {
    const [counter] = await tx
      .update(projects)
      .set({ lastTaskNumber: sql`${projects.lastTaskNumber} + 1` })
      .where(eq(projects.id, project.id))
      .returning({ number: projects.lastTaskNumber });
    if (!counter) throw notFound("Project");
    const status = input.status ?? "todo";
    const [created] = await tx
      .insert(tasks)
      .values({
        ...input,
        status,
        projectId: project.id,
        number: counter.number,
        createdBy: user.id,
        position: await nextPosition(tx, project.id, status),
        completedAt: status === "done" ? new Date() : null,
      })
      .returning();
    await record(tx, {
      teamId: project.teamId,
      projectId: project.id,
      taskId: created!.id,
      userId: user.id,
      type: "task_created",
      data: { taskRef: taskRef(project, created!), taskTitle: created!.title },
    });
    return created!;
  });
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId: task.id });
  await notifyAssigned(user, project, task);
  return task;
}

const notifyAssigned = (user: SessionUser, project: Project, task: Task) =>
  notify([task.assigneeId], {
    actorId: user.id,
    teamId: project.teamId,
    title: `${user.name} assigned you ${taskRef(project, task)}`,
    body: task.title,
    link: taskLink(task),
  });

const announceStatus = (user: SessionUser, project: Project, task: Task) =>
  notify([task.assigneeId, task.createdBy], {
    actorId: user.id,
    teamId: project.teamId,
    title: `${user.name} moved ${taskRef(project, task)} to ${STATUS_LABEL[task.status]}`,
    body: task.title,
    link: taskLink(task),
  });

const recordStatus = (tx: DbLike, user: SessionUser, project: Project, task: Task, from: Status) =>
  record(tx, {
    teamId: project.teamId,
    projectId: project.id,
    taskId: task.id,
    userId: user.id,
    type: "task_status",
    data: { taskRef: taskRef(project, task), taskTitle: task.title, from, to: task.status },
  });

const completion = (from: Status, to: Status) =>
  from === to ? {} : { completedAt: to === "done" ? new Date() : null };

export async function updateTask(
  user: SessionUser,
  project: Project,
  taskId: string,
  patch: z.output<typeof taskPatch>,
) {
  assertActive(project);
  await assertAssignable(project.teamId, patch.assigneeId);
  const { before, after } = await db().transaction(async (tx) => {
    await lockProject(tx, project.id);
    const [old] = await tx.select().from(tasks).where(eq(tasks.id, taskId));
    if (!old) throw notFound("Task");
    const status = patch.status ?? old.status;
    const moved = status !== old.status;
    const [updated] = await tx
      .update(tasks)
      .set({
        ...patch,
        ...completion(old.status, status),
        ...(moved ? { position: await nextPosition(tx, project.id, status) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();
    if (moved) await recordStatus(tx, user, project, updated!, old.status);
    if (updated!.assigneeId !== old.assigneeId) {
      const [person] = updated!.assigneeId
        ? await tx.select({ name: users.name }).from(users).where(eq(users.id, updated!.assigneeId))
        : [];
      await record(tx, {
        teamId: project.teamId,
        projectId: project.id,
        taskId,
        userId: user.id,
        type: "task_assigned",
        data: { taskRef: taskRef(project, updated!), taskTitle: updated!.title, person: person?.name },
      });
    }
    return { before: old, after: updated! };
  });
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId });
  if (after.assigneeId !== before.assigneeId) await notifyAssigned(user, project, after);
  if (after.status !== before.status) await announceStatus(user, project, after);
  return after;
}

/** Puts a card in a column, right before another card or at the end. */
export async function moveTask(
  user: SessionUser,
  project: Project,
  taskId: string,
  target: { status: Status; beforeId: string | null },
) {
  assertActive(project);
  const { before, after } = await db().transaction(async (tx) => {
    await lockProject(tx, project.id);
    const [old] = await tx.select().from(tasks).where(eq(tasks.id, taskId));
    if (!old) throw notFound("Task");
    const column = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.projectId, project.id), eq(tasks.status, target.status), ne(tasks.id, taskId)))
      .orderBy(asc(tasks.position), asc(tasks.number));
    const order = column.map((row) => row.id);
    const index = target.beforeId ? order.indexOf(target.beforeId) : -1;
    // The card we were aiming for may have moved away meanwhile: use the end.
    order.splice(index === -1 ? order.length : index, 0, taskId);

    const [updated] = await tx
      .update(tasks)
      .set({ status: target.status, ...completion(old.status, target.status), updatedAt: new Date() })
      .where(eq(tasks.id, taskId))
      .returning();
    await tx.execute(sql`
      update ${tasks} set position = ordered.position - 1
      from unnest(array[${sql.join(order.map((id) => sql`${id}::uuid`), sql`, `)}]) with ordinality as ordered(id, position)
      where ${tasks.id} = ordered.id`);
    if (updated!.status !== old.status) await recordStatus(tx, user, project, updated!, old.status);
    return { before: old, after: updated! };
  });
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId });
  if (after.status !== before.status) await announceStatus(user, project, after);
}

export async function deleteTask(user: SessionUser, role: Role, project: Project, task: Task) {
  assertActive(project);
  if (task.createdBy !== user.id && !canManage(role)) {
    throw forbidden("Only the person who created this task or a team admin can delete it.");
  }
  await db().transaction(async (tx) => {
    await record(tx, {
      teamId: project.teamId,
      projectId: project.id,
      userId: user.id,
      type: "task_deleted",
      data: { taskRef: taskRef(project, task), taskTitle: task.title },
    });
    await tx.delete(tasks).where(eq(tasks.id, task.id));
  });
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId: task.id });
}

// Comments -----------------------------------------------------------------

export async function addComment(user: SessionUser, project: Project, task: Task, text: string) {
  assertActive(project);
  const earlier = await db()
    .selectDistinct({ userId: comments.userId })
    .from(comments)
    .where(eq(comments.taskId, task.id));
  const [comment] = await db().insert(comments).values({ taskId: task.id, userId: user.id, body: text }).returning();
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId: task.id });

  await notify([task.assigneeId, task.createdBy, ...earlier.map((row) => row.userId)], {
    actorId: user.id,
    teamId: project.teamId,
    title: `${user.name} commented on ${taskRef(project, task)}`,
    body: text.length > 140 ? `${text.slice(0, 139)}…` : text,
    link: taskLink(task),
  });
  return comment!;
}

export async function deleteComment(user: SessionUser, role: Role, project: Project, task: Task, commentId: string) {
  if (!uuid.safeParse(commentId).success) throw notFound("Comment");
  const [comment] = await db()
    .select({ userId: comments.userId })
    .from(comments)
    .where(and(eq(comments.id, commentId), eq(comments.taskId, task.id)));
  if (!comment) throw notFound("Comment");
  if (comment.userId !== user.id && !canManage(role)) throw forbidden("You can only delete your own comments.");
  await db().delete(comments).where(eq(comments.id, commentId));
  emitChange({ teamId: project.teamId, scope: "tasks", projectId: project.id, taskId: task.id });
}
