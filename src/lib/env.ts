import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  DATABASE_URL: z.string({ error: "is missing" }).min(1, "is missing"),
  JWT_SECRET: z.string({ error: "is missing" }).min(32, "must be at least 32 characters"),
  APP_URL: z.url("must be a full address such as http://localhost:3000"),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  GITHUB_CLIENT_ID: optional,
  GITHUB_CLIENT_SECRET: optional,
  DEMO: optional,
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Read lazily, so `next build` works without any secrets. */
export function env(): Env {
  if (cached) return cached;
  const result = schema.safeParse({
    ...process.env,
    // Render sets RENDER_EXTERNAL_URL by itself, so APP_URL is optional there.
    APP_URL: (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/+$/, ""),
  });
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")} ${issue.message}`);
    throw new Error(`DevTrack is not configured correctly:\n${problems.join("\n")}\nSee .env.example.`);
  }
  cached = result.data;
  return cached;
}

export const isHttps = () => env().APP_URL.startsWith("https://");
