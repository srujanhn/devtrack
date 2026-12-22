import { randomUUID } from "node:crypto";
import { eq, lt, notExists } from "drizzle-orm";
import { db } from "@/db";
import { memberships, teams, users } from "@/db/schema";
import { env } from "@/lib/env";
import { SAMPLE_PEOPLE, fillSampleTeam } from "./sample-team";

export const DEMO_HOURS = 24;

export const demoEnabled = () => env().DEMO === "1";

export async function deleteOldDemos(now = new Date()) {
  await db().delete(teams).where(lt(teams.demoExpiresAt, now));
  await db().delete(users).where(lt(users.demoExpiresAt, now));
  // Teams a demo visitor added are empty now. Other teams always keep an owner.
  await db()
    .delete(teams)
    .where(notExists(db().select().from(memberships).where(eq(memberships.teamId, teams.id))));
}

/**
 * Makes a sample team that only this visitor can see, and returns the account
 * to sign in as. Nobody in it has a password, so there is nothing to leak.
 */
export async function startDemo() {
  await deleteOldDemos();
  const demoExpiresAt = new Date(Date.now() + DEMO_HOURS * 3_600_000);
  const tag = randomUUID();
  const { team, people } = await db().transaction(async (tx) => {
    const people = await tx
      .insert(users)
      .values(
        SAMPLE_PEOPLE.map(({ name }) => ({
          name,
          email: `${name.split(" ")[0]!.toLowerCase()}-${tag}@example.com`,
          demoExpiresAt,
        })),
      )
      .returning({ id: users.id, name: users.name, email: users.email, tokenVersion: users.tokenVersion });
    const [team] = await tx
      .insert(teams)
      .values({ name: "Northwind (demo)", demoExpiresAt })
      .returning({ id: teams.id });
    await tx
      .insert(memberships)
      .values(SAMPLE_PEOPLE.map(({ role }, index) => ({ teamId: team!.id, userId: people[index]!.id, role })));
    return { team: team!, people };
  });
  try {
    await fillSampleTeam(team.id, people);
  } catch (error) {
    await db().delete(teams).where(eq(teams.id, team.id));
    throw error;
  }
  return people[0]!;
}
