"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { useSWRConfig } from "swr";
import type { Role } from "@/lib/constants";
import { canManage, canWork } from "@/lib/permissions";
import type { ServerEvents, TeamChange } from "@/lib/realtime";
import type { SessionUser } from "@/lib/session";
import { paths } from "./client";

type Team = { id: string; name: string; role: Role };
type Toast = { id: number; text: string; tone: "info" | "error" };

type Workspace = {
  user: SessionUser;
  team: Team;
  teams: Team[];
  canWork: boolean;
  canManage: boolean;
  say: (text: string) => void;
  fail: (error: unknown) => void;
};

const Context = createContext<Workspace | null>(null);

export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("useWorkspace needs a WorkspaceProvider");
  return value;
}

/** Which cached requests a change makes out of date. */
function isStale(key: string, change: TeamChange) {
  const team = `/api/teams/${change.teamId}`;
  const inTeam = (...names: string[]) => names.some((name) => key.startsWith(`${team}/${name}`));
  switch (change.scope) {
    case "tasks":
      return (
        inTeam("tasks", "projects", "activity", "reports", "timesheet") ||
        key === paths.projectTasks(change.projectId!) ||
        key === paths.task(change.taskId!)
      );
    case "projects":
      return inTeam("tasks", "projects", "activity", "reports") || key.startsWith(paths.project(change.projectId!));
    case "time":
      return inTeam("timesheet", "reports") || key === paths.task(change.taskId!);
    case "members":
      return key.startsWith(team) || key.startsWith("/api/projects/") || key.startsWith("/api/tasks/");
    case "team":
      return false;
  }
}

let nextToast = 1;

export function WorkspaceProvider({
  user,
  team,
  teams,
  children,
}: {
  user: SessionUser;
  team: Team;
  teams: Team[];
  children: ReactNode;
}) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((text: string, tone: Toast["tone"]) => {
    const id = nextToast++;
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 6000);
  }, []);
  const say = useCallback((text: string) => push(text, "info"), [push]);
  const fail = useCallback(
    (error: unknown) => push(error instanceof Error ? error.message : "Something went wrong.", "error"),
    [push],
  );

  useEffect(() => {
    const socket: Socket<ServerEvents> = io();
    let connectedBefore = false;
    socket.on("connect", () => {
      // Catch up on whatever happened while the connection was down.
      if (connectedBefore) void mutate((key) => typeof key === "string");
      connectedBefore = true;
    });
    socket.on("change", (change) => {
      void mutate((key) => typeof key === "string" && isStale(key, change));
      // Names and roles come from the server-rendered layout.
      if (change.scope === "members" || change.scope === "team") router.refresh();
    });
    socket.on("notification", (notification) => {
      void mutate(paths.notifications);
      say(notification.title);
    });
    return () => void socket.close();
  }, [mutate, router, say]);

  const value = useMemo(
    () => ({ user, team, teams, canWork: canWork(team.role), canManage: canManage(team.role), say, fail }),
    [user, team, teams, say, fail],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2">
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={
              toast.tone === "error"
                ? "rounded-md border border-danger/40 bg-danger-soft px-4 py-2.5 text-sm text-danger shadow-raised"
                : "rounded-md border bg-surface px-4 py-2.5 text-sm shadow-raised"
            }
          >
            {toast.text}
          </p>
        ))}
      </div>
    </Context.Provider>
  );
}
