import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/** Builds the test database from scratch. It must be a database named *_test. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://devtrack:devtrack@localhost:5432/devtrack_test";
  if (!new URL(url).pathname.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL must point at a database whose name ends in _test. Its data is deleted.");
  }
  const pool = new Pool({ connectionString: url });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await migrate(drizzle(pool), { migrationsFolder: path.resolve("drizzle") });
  await pool.end();
}
