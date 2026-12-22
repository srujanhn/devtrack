"use client";

import useSWR from "swr";
import type { Priority, Role, Status } from "@/lib/constants";
import type { ActivityData } from "@/db/schema";
import type { LiveNotification } from "@/lib/realtime";

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown };

/** Calls the API. Throws an Error whose message can be shown as it is. */
export async function api<T = unknown>(path: string, { method = "GET", body }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach DevTrack. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  if (response.status === 401 && !location.pathname.startsWith("/login")) {
    location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
  }
  throw new Error(data?.error ?? "Something went wrong. Please try again.");
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

const useApi = <T,>(path: string | null) => useSWR<T, Error>(path, api);

export type Member = { id: string; name: string; email: string; role: Role };
export type Project = {
  id: string;
  teamId: string;
  name: string;
  key: string;
  description: string;
  archived: boolean;
};
export type ProjectWithCounts = Project & { total: number; done: number };
export type TaskRow = {
  id: string;
  projectId: string;
  projectName: string;
  ref: string;
  title: string;
  status: Status;
  priority: Priority;
  labels: string[];
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  position: number;
  commentCount: number;
};
export type ActivityRow = {
  id: string;
  type: string;
  data: ActivityData;
  taskId: string | null;
  projectId: string | null;
  createdAt: string;
  actor: string | null;
};
export type TaskDetail = Omit<TaskRow, "assigneeName" | "position" | "commentCount"> & {
  description: string;
  estimateMinutes: number | null;
  createdBy: string | null;
  creatorName: string | null;
  createdAt: string;
  minutesLogged: number;
  minutesMine: number;
  comments: { id: string; body: string; userId: string | null; author: string | null; createdAt: string }[];
  activity: ActivityRow[];
};
export type TimeRow = {
  taskId: string;
  ref: string;
  title: string;
  projectId: string;
  projectName: string;
  date: string;
  minutes: number;
};
export type Report = {
  byStatus: { status: Status; total: number }[];
  weeks: { week: string; created: number; completed: number }[];
  workload: { name: string; total: number }[];
  hoursByProject: { name: string; minutes: number }[];
  hoursByPerson: { name: string; minutes: number }[] | null;
};

export const paths = {
  members: (team: string) => `/api/teams/${team}/members`,
  invites: (team: string) => `/api/teams/${team}/invites`,
  projects: (team: string) => `/api/teams/${team}/projects`,
  teamTasks: (team: string) => `/api/teams/${team}/tasks`,
  activity: (team: string) => `/api/teams/${team}/activity`,
  project: (id: string) => `/api/projects/${id}`,
  projectTasks: (id: string) => `/api/projects/${id}/tasks`,
  task: (id: string) => `/api/tasks/${id}`,
  notifications: "/api/notifications",
};

export const useMembers = (team: string) => useApi<{ members: Member[] }>(paths.members(team));
export const useProjects = (team: string) => useApi<{ projects: ProjectWithCounts[] }>(paths.projects(team));
export const useTeamTasks = (team: string) => useApi<{ tasks: TaskRow[] }>(paths.teamTasks(team));
export const useActivity = (team: string) => useApi<{ activity: ActivityRow[] }>(paths.activity(team));
export const useProject = (id: string) => useApi<Project>(paths.project(id));
export const useProjectTasks = (id: string) => useApi<{ tasks: TaskRow[] }>(paths.projectTasks(id));
export const useTask = (id: string) => useApi<TaskDetail>(paths.task(id));
export const useNotifications = () => useApi<{ items: LiveNotification[]; unread: number }>(paths.notifications);
export const useInvites = (team: string, enabled: boolean) =>
  useApi<{ invites: { id: string; email: string | null; role: Role; expiresAt: string }[] }>(
    enabled ? paths.invites(team) : null,
  );
export const useTimesheet = (team: string, userId: string, from: string, to: string) =>
  useApi<{ entries: TimeRow[] }>(`/api/teams/${team}/timesheet?${new URLSearchParams({ userId, from, to })}`);
export const useReport = (team: string, from: string, to: string) =>
  useApi<Report>(`/api/teams/${team}/reports?${new URLSearchParams({ from, to })}`);
