import { createServer } from "node:http";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import next from "next";
import { db, getPool } from "@/db";
import { env } from "@/lib/env";
import { attachRealtime } from "@/realtime/server";
import { deleteOldDemos } from "@/services/demo";

const dev = process.env.NODE_ENV !== "production";

async function main() {
  loadEnvConfig(process.cwd(), dev);
  env(); // Stops here with a clear message when a setting is missing.
  await migrate(db(), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await deleteOldDemos();

  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  const app = next({ dev, port, httpServer: server });
  const handle = app.getRequestHandler();
  await app.prepare();
  server.on("request", (req, res) => {
    if (!req.url?.startsWith("/socket.io/")) void handle(req, res);
  });
  const io = attachRealtime(server);
  server.listen(port, () => console.log(`DevTrack is running on ${env().APP_URL} (port ${port})`));

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await io.close(); // Closes the HTTP server too.
    await getPool().end();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
