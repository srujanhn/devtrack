import { db } from "@/db";
import { timeEntries } from "@/db/schema";
import type { Priority, Role, Status } from "@/lib/constants";
import { addDays, startOfWeek, today } from "@/lib/dates";
import type { SessionUser } from "@/lib/session";
import { projectAccess } from "./access";
import { createProject } from "./projects";
import { addComment, createTask, updateTask } from "./tasks";

/** The sample team's people. The tasks below refer to them by position. */
export const SAMPLE_PEOPLE: { name: string; role: Role }[] = [
  { name: "Asha Rao", role: "owner" },
  { name: "Ben Ortiz", role: "admin" },
  { name: "Chloe Lin", role: "member" },
  { name: "Dev Patel", role: "member" },
];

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

/** Adds projects, tasks, comments and hours to a team. `people` is in the order of SAMPLE_PEOPLE. */
export async function fillSampleTeam(teamId: string, people: SessionUser[]) {
  const [owner] = people;
  const now = today();
  const monday = startOfWeek(now);
  const hours: (typeof timeEntries.$inferInsert)[] = [];
  for (const { tasks, ...input } of PROJECTS) {
    const { id } = await createProject(owner!.id, teamId, input);
    for (const [index, [title, status, priority, who, due, labels]] of tasks.entries()) {
      const { project } = await projectAccess(owner!.id, id);
      const assignee = who === null ? null : people[who]!;
      const task = await createTask(people[index % people.length]!, project, {
        title,
        priority,
        labels,
        status: "todo",
        assigneeId: assignee?.id ?? null,
        dueDate: due === null ? null : addDays(now, due),
      });
      if (status !== "todo") await updateTask(assignee ?? owner!, project, task.id, { status });
      if (status === "in_review") await addComment(assignee ?? owner!, project, task, "Ready for a look. The steps to test it are in the pull request.");
      if (assignee && status !== "todo") {
        for (const offset of [0, 1, 2]) {
          const date = addDays(status === "done" ? addDays(monday, -7) : monday, offset);
          if (date <= now) hours.push({ userId: assignee.id, taskId: task.id, date, minutes: 45 + ((index * 35 + offset * 50) % 150) });
        }
      }
    }
  }
  if (hours.length > 0) await db().insert(timeEntries).values(hours);
}
