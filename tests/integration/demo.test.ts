import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import * as demo from "@/app/api/auth/demo/route";
import * as me from "@/app/api/me/route";
import * as teamsRoute from "@/app/api/teams/route";
import * as projectsRoute from "@/app/api/teams/[teamId]/projects/route";
import * as teamTasks from "@/app/api/teams/[teamId]/tasks/route";
import { db } from "@/db";
import { teams, users } from "@/db/schema";
import { SESSION_COOKIE } from "@/lib/constants";
import { env } from "@/lib/env";
import { deleteOldDemos } from "@/services/demo";
import { call, cookieFrom, person, team, type Person } from "./helpers";

async function visitor() {
  const { status, response } = await call(demo.POST, { body: {} });
  expect(status).toBe(201);
  const as = { session: cookieFrom(response, SESSION_COOKIE)! } as Person;
  const [own] = (await call(teamsRoute.GET, { as })).data.teams;
  const { id } = (await call(me.GET, { as })).data;
  return { as, id: id as string, teamId: own.id as string };
}

const TOMORROW = () => new Date(Date.now() + 25 * 3_600_000);

describe("the demo", () => {
  afterEach(() => void (env().DEMO = "1"));

  it("opens a filled team without a password", async () => {
    const { as, teamId } = await visitor();
    expect((await call(me.GET, { as })).data).toMatchObject({ name: "Asha Rao", hasPassword: false });
    expect((await call(projectsRoute.GET, { as, params: { teamId } })).data.projects).toHaveLength(2);
    expect((await call(teamTasks.GET, { as, params: { teamId } })).data.tasks).toHaveLength(14);
  });

  it("keeps visitors apart", async () => {
    const [one, two] = [await visitor(), await visitor()];
    expect(one.teamId).not.toBe(two.teamId);
    const peek = await call(projectsRoute.GET, { as: one.as, params: { teamId: two.teamId } });
    expect(peek.status).toBe(404);
  });

  it("deletes old demos and leaves everyone else alone", async () => {
    const asha = await person();
    const real = await team(asha);
    const { as, id, teamId } = await visitor();
    const extra = await team(as, "Made in the demo");

    await deleteOldDemos();
    expect((await call(me.GET, { as })).status).toBe(200);

    await deleteOldDemos(TOMORROW());
    expect((await call(me.GET, { as })).status).toBe(401);
    const left = await db().select({ id: teams.id }).from(teams).where(inArray(teams.id, [real, teamId, extra]));
    expect(left).toEqual([{ id: real }]);
    expect(await db().select().from(users).where(eq(users.id, id))).toEqual([]);
    expect((await call(me.GET, { as: asha })).status).toBe(200);
  });

  it("stops working after a day, even before it is deleted", async () => {
    const { as, id } = await visitor();
    await db().update(users).set({ demoExpiresAt: new Date(Date.now() - 1000) }).where(eq(users.id, id));
    expect((await call(me.GET, { as })).status).toBe(401);
  });

  it("limits how many one visitor can open", async () => {
    const headers = { "x-forwarded-for": "203.0.113.77" };
    env().DEMO = undefined;
    expect((await call(demo.POST, { body: {}, headers })).status).toBe(404);
    env().DEMO = "1";
    for (let i = 0; i < 10; i++) expect((await call(demo.POST, { body: {}, headers })).status).toBe(201);
    expect((await call(demo.POST, { body: {}, headers })).status).toBe(429);
  });
});
