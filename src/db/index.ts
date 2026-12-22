import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
/** A database handle or an open transaction. */
export type DbLike = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

// The custom server and the Next.js bundles each load this module. Sharing the
// pool through globalThis keeps it at one pool per process.
const globals = globalThis as typeof globalThis & { __devtrackPool?: Pool };

let instance: Db | undefined;

export function getPool(): Pool {
  if (!globals.__devtrackPool) {
    const pool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
    // Hosted databases close idle connections. The pool opens new ones by
    // itself, but without a listener this event would stop the whole app.
    pool.on("error", (error) => console.warn("An idle database connection closed:", error.message));
    globals.__devtrackPool = pool;
  }
  return globals.__devtrackPool;
}

export function db(): Db {
  instance ??= drizzle(getPool(), { schema });
  return instance;
}
