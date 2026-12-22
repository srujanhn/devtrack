import { describe, expect, it } from "vitest";
import * as notifications from "@/app/api/notifications/route";
import * as read from "@/app/api/notifications/read/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as projectTasks from "@/app/api/projects/[projectId]/tasks/route";
import * as taskRoute from "@/app/api/tasks/[taskId]/route";
import * as commentsRoute from "@/app/api/tasks/[taskId]/comments/route";
import * as commentRoute from "@/app/api/tasks/[taskId]/comments/[commentId]/route";
import * as move from "@/app/api/tasks/[taskId]/move/route";
import * as logTime from "@/app/api/tasks/[taskId]/time/route";
import * as projects from "@/app/api/teams/[teamId]/projects/route";
import * as reports from "@/app/api/teams/[teamId]/reports/route";
import * as teamTasks from "@/app/api/teams/[teamId]/tasks/route";
import * as timesheet from "@/app/api/teams/[teamId]/timesheet/route";
import * as timeExport from "@/app/api/teams/[teamId]/timesheet/export/route";
import { startOfWeek } from "@/lib/dates";
import { call, join, person, project, task, team, type Person } from "./helpers";

async function setup() {
  const owner = await person();
  const teamId = await team(owner);
  const projectId = await project(owner, teamId);
  return { owner, teamId, projectId };
}

type Row = { id: string; ref: string; title: string; status: string };
const board = async (as: Person, projectId: string): Promise<Row[]> =>
  (await call(projectTasks.GET, { as, params: { projectId } })).data.tasks;

describe("projects", () => {
  it("have a key that is unique in the team", async () => {
    const { owner, teamId } = await setup();
    const create = (key: string) =>
      call(projects.POST, { as: owner, params: { teamId }, body: { name: "Again", key } });
    expect((await create("web")).status).toBe(409);
    expect((await create("1X")).status).toBe(400);
    expect((await create("api")).data.key).toBe("API");
  });

  it("freeze and leave the task list when archived", async () => {
    const { owner, teamId, projectId } = await setup();
    const taskId = await task(owner, projectId);
    await call(projectRoute.PATCH, { as: owner, params: { projectId }, body: { archived: true } });
    expect((await call(teamTasks.GET, { as: owner, params: { teamId } })).data.tasks).toEqual([]);
    const edit = await call(taskRoute.PATCH, { as: owner, params: { taskId }, body: { title: "x" } });
    expect(edit.status).toBe(400);
  });
});

describe("tasks", () => {
  it("get their own number, even when created at the same time", async () => {
    const { owner, projectId } = await setup();
    await Promise.all(Array.from({ length: 8 }, () => task(owner, projectId)));
    const refs = (await board(owner, projectId)).map((row) => row.ref).sort();
    expect(refs).toEqual(Array.from({ length: 8 }, (_, i) => `WEB-${i + 1}`));
  });

  it("can only go to someone on the team", async () => {
    const { owner, projectId } = await setup();
    const stranger = await person("Eve");
    const body = { title: "x", assigneeId: stranger.id };
    expect((await call(projectTasks.POST, { as: owner, params: { projectId }, body })).status).toBe(400);
  });

  it("move between and inside columns", async () => {
    const { owner, projectId } = await setup();
    const [a, b, c] = [
      await task(owner, projectId, { title: "a" }),
      await task(owner, projectId, { title: "b" }),
      await task(owner, projectId, { title: "c", status: "done" }),
    ];
    const go = (taskId: string, status: string, beforeId: string | null) =>
      call(move.POST, { as: owner, params: { taskId }, body: { status, beforeId } });
    const column = async (status: string) =>
      (await board(owner, projectId)).filter((row) => row.status === status).map((row) => row.title);

    await go(b!, "todo", a!);
    expect(await column("todo")).toEqual(["b", "a"]);
    await go(a!, "done", c!);
    expect(await column("done")).toEqual(["a", "c"]);
    await go(b!, "done", null);
    expect(await column("done")).toEqual(["a", "c", "b"]);
    expect(await column("todo")).toEqual([]);
  });

  it("keep a history, and only the author or an admin can delete them", async () => {
    const { owner, teamId, projectId } = await setup();
    const ben = await join(owner, teamId, "member");
    const taskId = await task(owner, projectId);
    await call(taskRoute.PATCH, { as: ben, params: { taskId }, body: { status: "in_review" } });
    const detail = await call(taskRoute.GET, { as: ben, params: { taskId } });
    expect(detail.data.activity[0]).toMatchObject({
      type: "task_status",
      actor: "Ben",
      data: { from: "todo", to: "in_review" },
    });
    expect((await call(taskRoute.DELETE, { as: ben, params: { taskId } })).status).toBe(403);
    expect((await call(taskRoute.DELETE, { as: owner, params: { taskId } })).status).toBe(200);
    expect(await board(owner, projectId)).toEqual([]);
  });
});

describe("notifications", () => {
  it("reach the people involved, but not the person acting", async () => {
    const { owner, teamId, projectId } = await setup();
    const ben = await join(owner, teamId, "member");
    const titles = async (who: Person) =>
      (await call(notifications.GET, { as: who })).data.items.map((item: { title: string }) => item.title);

    const taskId = await task(owner, projectId, { assigneeId: ben.id });
    expect(await titles(ben)).toEqual(["Asha assigned you WEB-1"]);

    await call(commentsRoute.POST, { as: ben, params: { taskId }, body: { body: "On it" } });
    await call(taskRoute.PATCH, { as: ben, params: { taskId }, body: { status: "done" } });
    expect((await titles(owner)).slice(0, 2)).toEqual(["Ben moved WEB-1 to Done", "Ben commented on WEB-1"]);
    expect(await titles(ben)).toHaveLength(1);

    await call(read.POST, { as: ben, body: {} });
    expect((await call(notifications.GET, { as: ben })).data.unread).toBe(0);
    expect((await call(notifications.GET, { as: owner })).data.unread).toBe(3);
  });

  it("let people delete only their own comments", async () => {
    const { owner, teamId, projectId } = await setup();
    const ben = await join(owner, teamId, "member");
    const taskId = await task(owner, projectId);
    const { data } = await call(commentsRoute.POST, { as: owner, params: { taskId }, body: { body: "Hi" } });
    const remove = (as: Person) => call(commentRoute.DELETE, { as, params: { taskId, commentId: data.id } });
    expect((await remove(ben)).status).toBe(403);
    expect((await remove(owner)).status).toBe(200);
  });
});

describe("time", () => {
  const range = { from: "2026-12-21", to: "2026-12-27" };

  it("adds up when logged, and is replaced in the timesheet", async () => {
    const { owner, teamId, projectId } = await setup();
    const taskId = await task(owner, projectId);
    const log = (minutes: number) =>
      call(logTime.POST, { as: owner, params: { taskId }, body: { date: "2026-12-22", minutes } });
    const entries = async () =>
      (await call(timesheet.GET, { as: owner, params: { teamId }, query: range })).data.entries;
    await log(60);
    await log(30);
    expect(await entries()).toMatchObject([{ ref: "WEB-1", date: "2026-12-22", minutes: 90 }]);
    expect((await log(1400)).status).toBe(400);

    const put = (minutes: number) =>
      call(timesheet.PUT, { as: owner, params: { teamId }, body: { taskId, date: "2026-12-22", minutes } });
    await put(45);
    expect((await entries())[0].minutes).toBe(45);
    await put(0);
    expect(await entries()).toEqual([]);
  });

  it("is private to each person and the admins", async () => {
    const { owner, teamId, projectId } = await setup();
    const ben = await join(owner, teamId, "member");
    const taskId = await task(owner, projectId, { title: "=cmd" });
    await call(logTime.POST, { as: ben, params: { taskId }, body: { date: "2026-12-22", minutes: 100 } });

    const ask = (as: Person, userId?: string) =>
      call(timesheet.GET, { as, params: { teamId }, query: userId ? { ...range, userId } : range });
    expect((await ask(owner, ben.id)).data.entries).toHaveLength(1);
    expect((await ask(ben, owner.id)).status).toBe(403);
    expect((await call(timeExport.GET, { as: ben, params: { teamId }, query: range })).status).toBe(403);

    const csv = await call(timeExport.GET, { as: owner, params: { teamId }, query: range });
    expect(csv.data).toContain("2026-12-22,Ben,Project WEB,WEB-1,'=cmd,1.67");
  });
});

describe("reports", () => {
  it("count tasks and hours, with hours per person for admins only", async () => {
    const { owner, teamId, projectId } = await setup();
    const ben = await join(owner, teamId, "member");
    const day = new Date().toISOString().slice(0, 10);
    const first = await task(owner, projectId, { assigneeId: ben.id });
    await task(owner, projectId, { status: "done" });
    await call(logTime.POST, { as: ben, params: { taskId: first }, body: { date: day, minutes: 120 } });

    const query = { from: startOfWeek(day), to: day };
    const report = (await call(reports.GET, { as: owner, params: { teamId }, query })).data;
    expect(report.byStatus).toContainEqual({ status: "done", total: 1 });
    expect(report.weeks).toEqual([{ week: startOfWeek(day), created: 2, completed: 1 }]);
    expect(report.workload).toEqual([{ name: "Ben", total: 1 }]);
    expect(report.hoursByProject).toEqual([{ name: "Project WEB", minutes: 120 }]);
    expect(report.hoursByPerson).toEqual([{ name: "Ben", minutes: 120 }]);
    const forBen = await call(reports.GET, { as: ben, params: { teamId }, query });
    expect(forBen.data.hoursByPerson).toBeNull();
  });
});
