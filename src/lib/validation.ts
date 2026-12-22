import { z } from "zod";
import { PRIORITIES, ROLES, STATUSES } from "./constants";
import { isDay } from "./dates";

const line = (label: string, max: number) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} can be at most ${max} characters.`);

const longText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} can be at most ${max} characters.`);

export const uuid = z.guid("That id isn't valid.");
export const day = z.string().refine(isDay, "That date isn't valid.");
const role = z.enum(ROLES, "Pick a role.");
const email = z
  .string({ error: "Enter an email address." })
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("That email address doesn't look right."));
// bcrypt only reads the first 72 bytes, so anything longer would be ignored.
const password = z
  .string({ error: "Enter a password." })
  .min(8, "Use at least 8 characters for the password.")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "That password is too long.");

export const registerInput = z.object({ name: line("Name", 80), email, password });
export const loginInput = z.object({ email, password: z.string({ error: "Enter your password." }).min(1, "Enter your password.") });
export const profileInput = z.object({ name: line("Name", 80) });
export const passwordInput = z.object({ current: z.string().optional(), next: password });

export const teamInput = z.object({ name: line("Team name", 60) });
export const roleInput = z.object({ role });
export const inviteInput = z.object({
  email: z.union([z.literal("").transform(() => null), email]).nullish().transform((value) => value ?? null),
  role,
});
export const tokenInput = z.object({ token: z.string().min(1).max(200) });

const projectKey = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{1,5}$/, "The key needs 2 to 6 letters or numbers, starting with a letter.");
export const projectInput = z.object({
  name: line("Project name", 80),
  key: projectKey,
  description: longText("Description", 2000).default(""),
});
export const projectPatch = z.object({
  name: line("Project name", 80).optional(),
  description: longText("Description", 2000).optional(),
  archived: z.boolean().optional(),
});

const labels = z
  .array(z.string().trim().min(1).max(24, "Labels can be at most 24 characters."))
  .max(8, "A task can have at most 8 labels.")
  .transform((list) => [...new Set(list)]);
const taskFields = {
  title: line("Title", 200),
  description: longText("Description", 10_000),
  status: z.enum(STATUSES),
  priority: z.enum(PRIORITIES),
  labels,
  assigneeId: uuid.nullable(),
  dueDate: day.nullable(),
  estimateMinutes: z.number().int().min(1).max(60_000).nullable(),
};
export const taskPatch = z.object(taskFields).partial();
export const taskInput = taskPatch.extend({ title: taskFields.title });
export const moveInput = z.object({
  status: z.enum(STATUSES),
  /** The card goes right before this one. Null puts it at the end. */
  beforeId: uuid.nullable(),
});
export const commentInput = z.object({ body: line("Comment", 5000) });

const minutes = z.number().int().max(1440, "A day only has 24 hours.");
export const logTimeInput = z.object({ date: day, minutes: minutes.min(1, "Enter how long you worked.") });
export const timesheetInput = z.object({ taskId: uuid, date: day, minutes: minutes.min(0) });

const DAY_MS = 86_400_000;
export const rangeQuery = z
  .object({ from: day, to: day, userId: uuid.optional() })
  .refine(({ from, to }) => from <= to, "The start date must be before the end date.")
  .refine(({ from, to }) => Date.parse(to) - Date.parse(from) <= 366 * DAY_MS, "Pick a range of at most one year.");

export const markReadInput = z.object({ ids: z.array(uuid).max(100).optional() });
