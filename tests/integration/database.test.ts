import { Client } from "pg";
import { expect, it, vi } from "vitest";
import { getPool } from "@/db";

it("keeps working after the database closes an idle connection", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { rows } = await getPool().query<{ pid: number }>("select pg_backend_pid() as pid");
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  await admin.query("select pg_terminate_backend($1)", [rows[0]!.pid]);
  await admin.end();
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  expect((await getPool().query("select 1 as ok")).rows).toEqual([{ ok: 1 }]);
});
