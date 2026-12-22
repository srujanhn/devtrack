import { randomBytes } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";
import { db, getPool } from "@/db";
import { users } from "@/db/schema";
import { register } from "@/services/accounts";
import { SAMPLE_PEOPLE, fillSampleTeam } from "@/services/sample-team";
import { acceptInvite, createInvite, createTeam } from "@/services/teams";

/**
 * Fills the database with a demo team. Run it once the app has started, so the
 * tables exist. Sign in as asha, ben, chloe or dev @example.com. The password is
 * DEMO_PASSWORD, or a random one that is printed at the end.
 */
const emailOf = (name: string) => `${name.split(" ")[0]!.toLowerCase()}@example.com`;

async function main() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const [existing] = await db()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, emailOf(SAMPLE_PEOPLE[0]!.name)));
  if (existing) {
    console.log("The demo team is already there. Nothing was changed.");
    return;
  }
  const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString("base64url");
  const people = await Promise.all(
    SAMPLE_PEOPLE.map(async ({ name }) => {
      const email = emailOf(name);
      return { name, email, ...(await register({ name, email, password })) };
    }),
  );
  const owner = people[0]!;
  const team = await createTeam(owner, "Northwind Engineering");
  for (const [index, { role }] of SAMPLE_PEOPLE.entries()) {
    if (index === 0) continue;
    const { url } = await createInvite({ id: owner.id, role: "owner" }, team.id, { email: null, role });
    await acceptInvite(people[index]!, url.split("/invite/")[1]!);
  }
  await fillSampleTeam(team.id, people);
  console.log(`Created the demo team "${team.name}". Sign in as ${owner.email} with the password ${password}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => getPool().end());
