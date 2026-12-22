import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { oauthAccounts, users } from "@/db/schema";
import { HttpError, badRequest, conflict } from "@/lib/errors";
import type { OAuthProfile } from "./oauth";

const ROUNDS = 12;
type Account = { id: string; tokenVersion: number };
const accountColumns = { id: users.id, tokenVersion: users.tokenVersion };

export async function register(input: { name: string; email: string; password: string }): Promise<Account> {
  const passwordHash = await bcrypt.hash(input.password, ROUNDS);
  const [user] = await db()
    .insert(users)
    .values({ name: input.name, email: input.email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning(accountColumns);
  if (!user) throw conflict("An account with that email already exists. Try signing in.");
  return user;
}

let decoyHash: Promise<string> | undefined;

export async function checkPassword(email: string, password: string): Promise<Account> {
  const [user] = await db()
    .select({ ...accountColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));
  // Hash even when there is no such user, so timing doesn't reveal who has an account.
  decoyHash ??= bcrypt.hash("no such user", ROUNDS);
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await decoyHash));
  if (!user?.passwordHash || !matches) throw new HttpError(401, "Wrong email or password.");
  return { id: user.id, tokenVersion: user.tokenVersion };
}

export async function changePassword(userId: string, current: string | undefined, next: string): Promise<Account> {
  const [user] = await db().select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId));
  if (user?.passwordHash && !(await bcrypt.compare(current ?? "", user.passwordHash))) {
    throw badRequest("Your current password isn't right.");
  }
  const [updated] = await db()
    .update(users)
    .set({ passwordHash: await bcrypt.hash(next, ROUNDS), tokenVersion: sql`${users.tokenVersion} + 1` })
    .where(eq(users.id, userId))
    .returning(accountColumns);
  return updated!;
}

/** Finds or creates the user behind a Google or GitHub profile. */
export async function signInWithOAuth(profile: OAuthProfile): Promise<Account> {
  return db().transaction(async (tx) => {
    const [linked] = await tx
      .select(accountColumns)
      .from(oauthAccounts)
      .innerJoin(users, eq(users.id, oauthAccounts.userId))
      .where(
        and(eq(oauthAccounts.provider, profile.provider), eq(oauthAccounts.providerAccountId, profile.accountId)),
      );
    if (linked) return linked;

    const [created] = await tx
      .insert(users)
      .values({ name: profile.name, email: profile.email, emailVerified: true })
      .onConflictDoNothing({ target: users.email })
      .returning(accountColumns);

    let account = created;
    if (!account) {
      const [existing] = await tx
        .select({ ...accountColumns, emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.email, profile.email))
        .for("update");
      if (existing!.emailVerified) {
        account = { id: existing!.id, tokenVersion: existing!.tokenVersion };
      } else {
        // Nobody proved they own this email when the account was made, and now
        // someone has. Drop the old password and sessions, or whoever
        // registered first could still get in.
        const [claimed] = await tx
          .update(users)
          .set({ emailVerified: true, passwordHash: null, tokenVersion: sql`${users.tokenVersion} + 1` })
          .where(eq(users.id, existing!.id))
          .returning(accountColumns);
        account = claimed!;
      }
    }
    await tx
      .insert(oauthAccounts)
      .values({ provider: profile.provider, providerAccountId: profile.accountId, userId: account.id });
    return account;
  });
}

export async function getProfile(userId: string) {
  const [user] = await db()
    .select({ id: users.id, name: users.name, email: users.email, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId));
  const linked = await db()
    .select({ provider: oauthAccounts.provider })
    .from(oauthAccounts)
    .where(eq(oauthAccounts.userId, userId));
  return {
    id: user!.id,
    name: user!.name,
    email: user!.email,
    hasPassword: user!.passwordHash !== null,
    providers: linked.map((row) => row.provider),
  };
}

export async function updateProfile(userId: string, input: { name: string }) {
  await db().update(users).set(input).where(eq(users.id, userId));
  return getProfile(userId);
}
