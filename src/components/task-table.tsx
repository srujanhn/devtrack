"use client";

import type { TaskRow } from "./client";
import { DueDate, PriorityIcon, StatusIcon, TaskRef } from "./task-bits";
import { Avatar, Label } from "./ui";
import { useTaskLink } from "./use-task-link";

export function TaskList({ tasks, showProject = true }: { tasks: TaskRow[]; showProject?: boolean }) {
  const { openTask } = useTaskLink();
  return (
    <ul className="divide-y">
      {tasks.map((task) => (
        <li key={task.id}>
          <button
            type="button"
            onClick={() => openTask(task.id)}
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-sunken"
          >
            <StatusIcon status={task.status} />
            <span className="hidden w-16 shrink-0 sm:block">
              <TaskRef>{task.ref}</TaskRef>
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{task.title}</span>
            <span className="hidden shrink-0 gap-1 lg:flex">
              {task.labels.slice(0, 2).map((label) => (
                <Label key={label}>{label}</Label>
              ))}
            </span>
            {showProject && (
              <span className="hidden max-w-40 shrink-0 truncate text-xs text-muted md:block">{task.projectName}</span>
            )}
            {task.dueDate && <DueDate day={task.dueDate} done={task.status === "done"} />}
            <PriorityIcon priority={task.priority} />
            <span className="w-6 shrink-0">{task.assigneeName && <Avatar name={task.assigneeName} />}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
