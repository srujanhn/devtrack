export const ROLES = ["owner", "admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Everything, including deleting the team" },
  admin: { label: "Admin", description: "Manages people, invites and projects" },
  member: { label: "Member", description: "Works on tasks and logs time" },
  viewer: { label: "Viewer", description: "Can look, but not change anything" },
};

export const STATUSES = ["backlog", "todo", "in_progress", "in_review", "done"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  backlog: "Backlog",
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
  done: "Done",
};

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const SESSION_COOKIE = "devtrack_session";
export const TEAM_COOKIE = "devtrack_team";
