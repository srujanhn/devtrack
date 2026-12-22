import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { SESSION_COOKIE } from "@/lib/constants";
import { env } from "@/lib/env";
import { setRealtime, teamRoom, userRoom, type RealtimeServer } from "@/lib/realtime";
import { userFromToken } from "@/lib/session";
import { listTeams } from "@/services/teams";

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
}

/**
 * Sends live updates. Clients only listen: every change goes through the HTTP
 * API, which checks permissions and then tells the right rooms.
 */
export function attachRealtime(server: HttpServer): RealtimeServer {
  const io: RealtimeServer = new Server(server, {
    serveClient: false,
    allowRequest: (req, callback) => {
      const { origin, host } = req.headers;
      const ok = !origin || (URL.canParse(origin) && [host, new URL(env().APP_URL).host].includes(new URL(origin).host));
      callback(null, ok);
    },
  });

  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(readCookie(socket.handshake.headers.cookie, SESSION_COOKIE));
      if (!user) return next(new Error("unauthorized"));
      const teams = await listTeams(user.id);
      await socket.join([userRoom(user.id), ...teams.map((team) => teamRoom(team.id))]);
      next();
    } catch (error) {
      console.error("Could not open a live connection:", error);
      next(new Error("unavailable"));
    }
  });

  setRealtime(io);
  return io;
}
