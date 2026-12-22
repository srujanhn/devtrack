import type { Role } from "./constants";

const RANK: Record<Role, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

export const atLeast = (role: Role, minimum: Role) => RANK[role] >= RANK[minimum];

/** Create and edit tasks, comment, log time, create projects. */
export const canWork = (role: Role) => atLeast(role, "member");
/** Edit and delete projects, manage people and invites, see everyone's timesheets. */
export const canManage = (role: Role) => atLeast(role, "admin");

/** Only owners can hand out or take away the admin and owner roles. */
export function canAssignRole(actor: Role, currentRole: Role | null, nextRole: Role | null): boolean {
  if (actor === "owner") return true;
  if (actor !== "admin") return false;
  const touchesManager = [currentRole, nextRole].some((role) => role !== null && canManage(role));
  return !touchesManager;
}
