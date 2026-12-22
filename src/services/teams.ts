import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, type DbLike } from "@/db";
import { invites, memberships, projects, tasks, teams, users } from "@/db/schema";
import type { Role } from "@/lib/constants";
import { env } from "@/lib/env";
import { HttpError, badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { canAssignRole, canManage } from "@/lib/permissions";
import { emitChange, joinTeamRoom, leaveTeamRoom } from "@/lib/realtime";
import type { SessionUser } from "@/lib/session";
import { uuid } from "@/lib/validation";
import { notify, record } from "./events";

export const listTeams = (userId: string) =>
  db()
    .select({ id: teams.id, name: teams.name, role: memberships.role })
    .from(memberships)
    .innerJoin(teams, eq(teams.id, memberships.teamId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(memberships.createdAt));

export async function createTeam(user: SessionUser, name: string) {
  const team = await db().transaction(async (tx) => {
    const [created] = await tx.insert(teams).values({ name }).returning({ id: teams.id, name: teams.name });
    await tx.insert(memberships).values({ teamId: created!.id, userId: user.id, role: "owner" });
    return created!;
  });
  joinTeamRoom(user.id, team.id);
  return team;
}

export async function renameTeam(teamId: string, name: string) {
  await db().update(teams).set({ name }).where(eq(teams.id, teamId));
  emitChange({ teamId, scope: "team" });
}

export async function deleteTeam(teamId: string) {
  await db().delete(teams).where(eq(teams.id, teamId));
  emitChange({ teamId, scope: "team" });
}

export const listMembers = (teamId: string) =>
  db()
    .select({ id: users.id, name: users.name, email: users.email, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.teamId, teamId))
    .orderBy(asc(users.name));

/** Locks the owner rows, so two requests can't both remove "the other" owner. */
async function assertNotLastOwner(tx: DbLike, teamId: string, userId: string) {
  const owners = await tx
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.teamId, teamId), eq(memberships.role, "owner")))
    .orderBy(asc(memberships.userId))
    .for("update");
  if (owners.length === 1 && owners[0]!.userId === userId) {
    throw badRequest("A team needs at least one owner. Make someone else an owner first.");
  }
}

async function roleOf(tx: DbLike, teamId: string, userId: string): Promise<Role> {
  if (!uuid.safeParse(userId).success) throw notFound("Member");
  const [row] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.teamId, teamId), eq(memberships.userId, userId)));
  if (!row) throw notFound("Member");
  return row.role;
}

export async function changeRole(actorRole: Role, teamId: string, userId: string, role: Role) {
  await db().transaction(async (tx) => {
    const current = await roleOf(tx, teamId, userId);
    if (!canAssignRole(actorRole, current, role)) throw forbidden("Only owners can change admin and owner roles.");
    if (role !== "owner") await assertNotLastOwner(tx, teamId, userId);
    await tx
      .update(memberships)
      .set({ role })
      .where(and(eq(memberships.teamId, teamId), eq(memberships.userId, userId)));
  });
  emitChange({ teamId, scope: "members" });
}

/** Removes someone, or lets them leave. Their open tasks become unassigned. */
export async function removeMember(actor: { id: string; role: Role }, teamId: string, userId: string) {
  await db().transaction(async (tx) => {
    const current = await roleOf(tx, teamId, userId);
    const leaving = actor.id === userId;
    if (!leaving && !canManage(actor.role)) throw forbidden("Only team admins can do that.");
    if (!leaving && !canAssignRole(actor.role, current, null)) throw forbidden("Only owners can remove an admin.");
    await assertNotLastOwner(tx, teamId, userId);
    await tx.delete(memberships).where(and(eq(memberships.teamId, teamId), eq(memberships.userId, userId)));
    const teamProjects = tx.select({ id: projects.id }).from(projects).where(eq(projects.teamId, teamId));
    await tx
      .update(tasks)
      .set({ assigneeId: null })
      .where(and(eq(tasks.assigneeId, userId), inArray(tasks.projectId, teamProjects)));
  });
  emitChange({ teamId, scope: "members" });
  leaveTeamRoom(userId, teamId);
}

// Invites ------------------------------------------------------------------

const INVITE_DAYS = 7;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const isOpen = () => and(isNull(invites.acceptedAt), gt(invites.expiresAt, new Date()));

export const listInvites = (teamId: string) =>
  db()
    .select({ id: invites.id, email: invites.email, role: invites.role, expiresAt: invites.expiresAt })
    .from(invites)
    .where(and(eq(invites.teamId, teamId), isOpen()))
    .orderBy(asc(invites.createdAt));

export async function createInvite(
  actor: { id: string; role: Role },
  teamId: string,
  input: { email: string | null; role: Role },
) {
  if (!canAssignRole(actor.role, null, input.role)) throw forbidden("Only owners can invite admins and owners.");
  if (input.email) {
    const [existing] = await db()
      .select({ value: count() })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.teamId, teamId), eq(users.email, input.email)));
    if (existing!.value > 0) throw conflict("That person is already on the team.");
  }
  const token = randomBytes(24).toString("base64url");
  await db()
    .insert(invites)
    .values({
      teamId,
      email: input.email,
      role: input.role,
      tokenHash: hashToken(token),
      invitedBy: actor.id,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
    });
  emitChange({ teamId, scope: "members" });
  return { url: `${env().APP_URL}/invite/${token}` };
}

export async function revokeInvite(teamId: string, inviteId: string) {
  if (!uuid.safeParse(inviteId).success) throw notFound("Invite");
  const gone = await db()
    .delete(invites)
    .where(and(eq(invites.id, inviteId), eq(invites.teamId, teamId), isNull(invites.acceptedAt)))
    .returning({ id: invites.id });
  if (gone.length === 0) throw notFound("Invite");
  emitChange({ teamId, scope: "members" });
}

/** What the invite page shows. Null when the link is used, expired or wrong. */
export async function previewInvite(token: string) {
  const [invite] = await db()
    .select({ team: teams.name, role: invites.role, email: invites.email, inviter: users.name })
    .from(invites)
    .innerJoin(teams, eq(teams.id, invites.teamId))
    .leftJoin(users, eq(users.id, invites.invitedBy))
    .where(and(eq(invites.tokenHash, hashToken(token)), isOpen()));
  return invite ?? null;
}

export async function acceptInvite(user: SessionUser, token: string) {
  const invite = await db().transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(invites)
      .where(and(eq(invites.tokenHash, hashToken(token)), isOpen()))
      .for("update");
    if (!found) throw new HttpError(410, "This invite has expired or was already used. Ask for a new link.");
    if (found.email && found.email !== user.email) {
      throw forbidden(`This invite is for ${found.email}. Sign in with that email to accept it.`);
    }
    const joined = await tx
      .insert(memberships)
      .values({ teamId: found.teamId, userId: user.id, role: found.role })
      .onConflictDoNothing()
      .returning({ userId: memberships.userId });
    // Someone who is already on the team doesn't use up the link.
    if (joined.length === 0) return { ...found, joined: false };
    await tx.update(invites).set({ acceptedAt: new Date() }).where(eq(invites.id, found.id));
    await record(tx, { teamId: found.teamId, userId: user.id, type: "member_joined", data: { person: user.name } });
    return { ...found, joined: true };
  });
  if (invite.joined) {
    joinTeamRoom(user.id, invite.teamId);
    emitChange({ teamId: invite.teamId, scope: "members" });
    await notify([invite.invitedBy], {
      actorId: user.id,
      teamId: invite.teamId,
      title: `${user.name} joined the team`,
      link: "/team",
    });
  }
  return { teamId: invite.teamId };
}
