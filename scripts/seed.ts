import { randomBytes } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";
import { db, getPool } from "@/db";
import { timeEntries, users } from "@/db/schema";
import type { Priority, Status } from "@/lib/constants";
import { addDays, startOfWeek, today } from "@/lib/dates";
import { register } from "@/services/accounts";
import { projectAccess } from "@/services/access";
import { createProject } from "@/services/projects";
import { addComment, createTask, updateTask } from "@/services/tasks";
import { acceptInvite, createInvite, createTeam } from "@/services/teams";

/**
 * Fills the database with a demo team. Run it once the app has started, so the
 * tables exist. Sign in with any of the addresses below. The password is
 * DEMO_PASSWORD, or a random one that is printed at the end.
 */
const PEOPLE = [
  { name: "Asha Rao", email: "asha@example.com", role: "owner" },
  { name: "Ben Ortiz", email: "ben@example.com", role: "admin" },
  { name: "Chloe Lin", email: "chloe@example.com", role: "member" },
  { name: "Dev Patel", email: "dev@example.com", role: "member" },
] as const;

type Sample = [title: string, status: Status, priority: Priority, who: number | null, due: number | null, labels: string[]];

const PROJECTS: { name: string; key: string; description: string; tasks: Sample[] }[] = [
  {
    name: "Customer portal",
    key: "WEB",
    description: "Where customers see invoices and manage their plan.",
    tasks: [
      ["Login loops after a password reset", "in_progress", "urgent", 0, -1, ["bug", "auth"]],
      ["Show invoice totals in the local currency", "in_progress", "medium", 2, 3, ["billing"]],
      ["Upgrade the date picker", "in_review", "low", 3, 1, ["chore"]],
      ["Let admins download invoices in bulk", "todo", "high", 1, 6, ["billing"]],
      ["Add keyboard shortcuts to the plan table", "todo", "low", null, null, []],
      ["Explain the difference between plans", "backlog", "medium", null, 20, ["copy"]],
      ["Cache customer avatars", "done", "medium", 0, -5, ["speed"]],
      ["Fix wrong tax rate on yearly plans", "done", "urgent", 2, -8, ["bug", "billing"]],
    ],
  },
  {
    name: "Mobile app",
    key: "APP",
    description: "The iOS and Android apps.",
    tasks: [
      ["Push notifications arrive twice", "in_progress", "high", 3, 0, ["bug"]],
      ["Offline mode for the task list", "todo", "high", 0, 9, ["offline"]],
      ["Dark theme for the settings screens", "in_review", "medium", 2, 2, ["design"]],
      ["Drop support for Android 9", "backlog", "low", null, null, ["chore"]],
      ["Shrink the download size", "todo", "medium", 1, 13, ["speed"]],
      ["Release 4.2 to the stores", "done", "high", 1, -3, ["release"]],
    ],
  },
];

async function main() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const [existing] = await db().select({ id: users.id }).from(users).where(eq(users.email, PEOPLE[0].email));
  if (existing) {
    console.log("The demo team is already there. Nothing was changed.");
    return;
  }
  const password = process.env.DEMO_PASSWORD ?? randomBytes(9).toString("base64url");
  const people = await Promise.all(
    PEOPLE.map(async ({ name, email }) => ({ name, email, ...(await register({ name, email, password })) })),
  );
  const owner = people[0]!;
  const team = await createTeam(owner, "Northwind Engineering");
  for (const [index, { role }] of PEOPLE.entries()) {
    if (index === 0) continue;
    const { url } = await createInvite({ id: owner.id, role: "owner" }, team.id, { email: null, role });
    await acceptInvite(people[index]!, url.split("/invite/")[1]!);
  }

  const now = today();
  const monday = startOfWeek(now);
  const hours: (typeof timeEntries.$inferInsert)[] = [];
  for (const { tasks, ...input } of PROJECTS) {
    const { id } = await createProject(owner.id, team.id, input);
    for (const [index, [title, status, priority, who, due, labels]] of tasks.entries()) {
      const { project } = await projectAccess(owner.id, id);
      const assignee = who === null ? null : people[who]!;
      const task = await createTask(people[index % people.length]!, project, {
        title,
        priority,
        labels,
        status: "todo",
        assigneeId: assignee?.id ?? null,
        dueDate: due === null ? null : addDays(now, due),
      });
      if (status !== "todo") await updateTask(assignee ?? owner, project, task.id, { status });
      if (status === "in_review") await addComment(assignee ?? owner, project, task, "Ready for a look. The steps to test it are in the pull request.");
      if (assignee && status !== "todo") {
        for (const offset of [0, 1, 2]) {
          const date = addDays(status === "done" ? addDays(monday, -7) : monday, offset);
          if (date <= now) hours.push({ userId: assignee.id, taskId: task.id, date, minutes: 45 + ((index * 35 + offset * 50) % 150) });
        }
      }
    }
  }
  await db().insert(timeEntries).values(hours);
  console.log(`Created the demo team "${team.name}". Sign in as ${owner.email} with the password ${password}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => getPool().end());
