import { STATUS_LABEL, type Status } from "@/lib/constants";
import type { ActivityRow } from "./client";

const statusName = (value?: string) => (value && value in STATUS_LABEL ? STATUS_LABEL[value as Status] : value);

/** The part after the person's name, for example "moved WEB-3 to Done". */
export function describeActivity({ type, data }: ActivityRow, withTask = true): string {
  const task = withTask ? `${data.taskRef} ${data.taskTitle}` : "this task";
  switch (type) {
    case "task_created":
      return `created ${task}`;
    case "task_status":
      return `moved ${task} from ${statusName(data.from)} to ${statusName(data.to)}`;
    case "task_assigned":
      return data.person ? `assigned ${task} to ${data.person}` : `unassigned ${task}`;
    case "task_deleted":
      return `deleted ${task}`;
    case "project_created":
      return `created the project ${data.projectName}`;
    case "member_joined":
      return "joined the team";
    default:
      return "made a change";
  }
}
