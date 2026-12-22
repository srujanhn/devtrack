import type { Server } from "socket.io";

/** Tells open pages which data to load again. */
export type TeamChange = {
  teamId: string;
  scope: "tasks" | "projects" | "members" | "time" | "team";
  projectId?: string;
  taskId?: string;
};

export type LiveNotification = {
  id: string;
  teamId: string;
  title: string;
  body: string;
  link: string;
  readAt: string | null;
  createdAt: string;
};

export type ServerEvents = {
  change: (change: TeamChange) => void;
  notification: (notification: LiveNotification) => void;
};

export type RealtimeServer = Server<Record<string, never>, ServerEvents>;

// server.ts creates the Socket.io server. Route handlers run in the same
// process but in a separate bundle, so they reach it through globalThis.
const globals = globalThis as typeof globalThis & { __devtrackIo?: RealtimeServer };

export const setRealtime = (io: RealtimeServer | undefined) => void (globals.__devtrackIo = io);

export const userRoom = (id: string) => `user:${id}`;
export const teamRoom = (id: string) => `team:${id}`;

export const emitChange = (change: TeamChange) =>
  void globals.__devtrackIo?.to(teamRoom(change.teamId)).emit("change", change);

export const emitNotification = (userId: string, notification: LiveNotification) =>
  void globals.__devtrackIo?.to(userRoom(userId)).emit("notification", notification);

export const joinTeamRoom = (userId: string, teamId: string) =>
  void globals.__devtrackIo?.in(userRoom(userId)).socketsJoin(teamRoom(teamId));

export const leaveTeamRoom = (userId: string, teamId: string) =>
  void globals.__devtrackIo?.in(userRoom(userId)).socketsLeave(teamRoom(teamId));

/** Used after a password change, so old sessions stop receiving events. */
export const disconnectUser = (userId: string) =>
  void globals.__devtrackIo?.in(userRoom(userId)).disconnectSockets(true);
