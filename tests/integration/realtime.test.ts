import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as member from "@/app/api/teams/[teamId]/members/[userId]/route";
import { SESSION_COOKIE } from "@/lib/constants";
import type { RealtimeServer } from "@/lib/realtime";
import { attachRealtime } from "@/realtime/server";
import { call, join, person, project, task, team, type Person } from "./helpers";

let io: RealtimeServer;
let url: string;
const open: Socket[] = [];

beforeAll(async () => {
  const server = createServer();
  io = attachRealtime(server);
  await new Promise<void>((done) => server.listen(0, done));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterEach(() => open.splice(0).forEach((socket) => socket.close()));
afterAll(() => io.close());

function socketFor(who?: Person, headers: Record<string, string> = {}) {
  const cookie: Record<string, string> = who ? { cookie: `other=1; ${SESSION_COOKIE}=${who.session}` } : {};
  const socket = connect(url, { transports: ["websocket"], reconnection: false, extraHeaders: { ...cookie, ...headers } });
  open.push(socket);
  return new Promise<{ socket: Socket; events: [string, Record<string, unknown>][] }>((resolve, reject) => {
    const events: [string, Record<string, unknown>][] = [];
    socket.onAny((name, data) => events.push([name, data]));
    socket.on("connect", () => resolve({ socket, events }));
    socket.on("connect_error", reject);
  });
}

const settle = () => new Promise((done) => setTimeout(done, 100));

describe("live updates", () => {
  it("need a valid session from this site", async () => {
    await expect(socketFor()).rejects.toThrow("unauthorized");
    await expect(socketFor(await person(), { origin: "https://evil.example" })).rejects.toThrow();
  });

  it("send changes to the team and notifications to one person", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const projectId = await project(owner, teamId);
    const ben = await join(owner, teamId, "member");
    const eve = await person("Eve");
    const [ownerLive, benLive, eveLive] = await Promise.all([socketFor(owner), socketFor(ben), socketFor(eve)]);

    const taskId = await task(owner, projectId, { assigneeId: ben.id });
    await settle();
    const change = ["change", { teamId, scope: "tasks", projectId, taskId }];
    expect(ownerLive.events).toEqual([change]);
    expect(benLive.events).toEqual([
      change,
      ["notification", expect.objectContaining({ title: "Asha assigned you WEB-1", readAt: null })],
    ]);
    expect(eveLive.events).toEqual([]);
  });

  it("stop as soon as someone is removed from the team", async () => {
    const owner = await person();
    const teamId = await team(owner);
    const projectId = await project(owner, teamId);
    const ben = await join(owner, teamId, "member");
    const { events } = await socketFor(ben);
    await call(member.DELETE, { as: owner, params: { teamId, userId: ben.id } });
    await task(owner, projectId);
    await settle();
    expect(events).toEqual([["change", { teamId, scope: "members" }]]);
  });
});
