import { describe, expect, it } from "vitest";
import * as accept from "@/app/api/invites/accept/route";
import * as notifications from "@/app/api/notifications/route";
import * as projectRoute from "@/app/api/projects/[projectId]/route";
import * as taskRoute from "@/app/api/tasks/[taskId]/route";
import * as teamRoute from "@/app/api/teams/[teamId]/route";
import * as invites from "@/app/api/teams/[teamId]/invites/route";
import * as inviteRoute from "@/app/api/teams/[teamId]/invites/[inviteId]/route";
import * as members from "@/app/api/teams/[teamId]/members/route";
import * as member from "@/app/api/teams/[teamId]/members/[userId]/route";
import * as projects from "@/app/api/teams/[teamId]/projects/route";
import { call, join, person, project, task, team } from "./helpers";

const tokenOf = (url: string) => url.split("/invite/")[1]!;

describe("invites", () => {
  it("work once, give the chosen role and tell the inviter", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const { data } = await call(invites.POST, { as: owner, params: { teamId }, body: { role: "viewer" } });
    const ben = await person("Ben");
    const token = tokenOf(data.url);
    expect((await call(accept.POST, { as: ben, body: { token } })).data).toEqual({ teamId });
    expect((await call(accept.POST, { as: await person("Cy"), body: { token } })).status).toBe(410);
    const list = await call(members.GET, { as: ben, params: { teamId } });
    expect(list.data.members).toContainEqual({ id: ben.id, name: "Ben", email: ben.email, role: "viewer" });
    const inbox = await call(notifications.GET, { as: owner });
    expect(inbox.data).toMatchObject({ unread: 1, items: [{ title: "Ben joined the team" }] });
  });

  it("only let two people race for one link once", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const { data } = await call(invites.POST, { as: owner, params: { teamId }, body: { role: "member" } });
    const people = await Promise.all(["A", "B", "C"].map((name) => person(name)));
    const results = await Promise.all(
      people.map((who) => call(accept.POST, { as: who, body: { token: tokenOf(data.url) } })),
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 410, 410]);
  });

  it("with an email only work for that email", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const ben = await person("Ben");
    const body = { role: "member", email: ben.email };
    const { data } = await call(invites.POST, { as: owner, params: { teamId }, body });
    const token = tokenOf(data.url);
    expect((await call(accept.POST, { as: await person("Cy"), body: { token } })).status).toBe(403);
    expect((await call(accept.POST, { as: ben, body: { token } })).status).toBe(200);
    expect((await call(invites.POST, { as: owner, params: { teamId }, body })).status).toBe(409);
  });

  it("stop working when revoked, and never show the token again", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const { data } = await call(invites.POST, { as: owner, params: { teamId }, body: { role: "member" } });
    const list = await call(invites.GET, { as: owner, params: { teamId } });
    expect(JSON.stringify(list.data)).not.toContain(tokenOf(data.url));
    const inviteId = list.data.invites[0].id;
    await call(inviteRoute.DELETE, { as: owner, params: { teamId, inviteId } });
    expect((await call(accept.POST, { as: await person(), body: { token: tokenOf(data.url) } })).status).toBe(410);
  });
});

describe("roles", () => {
  it("hide everything from people outside the team", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const projectId = await project(owner, teamId);
    const taskId = await task(owner, projectId);
    const stranger = await person("Eve");
    expect((await call(projects.GET, { as: stranger, params: { teamId } })).status).toBe(404);
    expect((await call(projectRoute.GET, { as: stranger, params: { projectId } })).status).toBe(404);
    expect((await call(taskRoute.GET, { as: stranger, params: { taskId } })).status).toBe(404);
    expect((await call(taskRoute.GET, { as: owner, params: { taskId: "not-an-id" } })).status).toBe(404);
  });

  it("keep viewers read-only", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const projectId = await project(owner, teamId);
    const taskId = await task(owner, projectId);
    const viewer = await join(owner, teamId, "viewer");
    expect((await call(taskRoute.GET, { as: viewer, params: { taskId } })).status).toBe(200);
    const patch = await call(taskRoute.PATCH, { as: viewer, params: { taskId }, body: { title: "x" } });
    expect(patch.status).toBe(403);
    const create = await call(projects.POST, { as: viewer, params: { teamId }, body: { name: "x", key: "XX" } });
    expect(create.status).toBe(403);
  });

  it("stop admins from promoting themselves or touching owners", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const admin = await join(owner, teamId, "admin");
    const set = (userId: string, role: string) =>
      call(member.PATCH, { as: admin, params: { teamId, userId }, body: { role } });
    expect((await set(admin.id, "owner")).status).toBe(403);
    expect((await set(owner.id, "viewer")).status).toBe(403);
    expect((await call(member.DELETE, { as: admin, params: { teamId, userId: owner.id } })).status).toBe(403);
    expect((await call(invites.POST, { as: admin, params: { teamId }, body: { role: "owner" } })).status).toBe(403);
    expect((await call(teamRoute.DELETE, { as: admin, params: { teamId } })).status).toBe(403);
  });

  it("always leave one owner, even when two leave at once", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const leave = (who: typeof owner) => call(member.DELETE, { as: who, params: { teamId, userId: who.id } });
    expect((await leave(owner)).status).toBe(400);
    const second = await join(owner, teamId, "owner");
    const results = await Promise.all([leave(owner), leave(second)]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
  });

  it("unassign tasks when someone leaves, in that team only", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const ben = await join(owner, teamId, "member");
    const taskId = await task(owner, await project(owner, teamId), { assigneeId: ben.id });
    const other = await task(ben, await project(ben, await team(ben)), { assigneeId: ben.id });
    await call(member.DELETE, { as: owner, params: { teamId, userId: ben.id } });
    expect((await call(taskRoute.GET, { as: owner, params: { taskId } })).data.assigneeId).toBeNull();
    expect((await call(taskRoute.GET, { as: ben, params: { taskId: other } })).data.assigneeId).toBe(ben.id);
  });
});
