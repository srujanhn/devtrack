"use client";

import Link from "next/link";
import { describeActivity } from "@/components/activity-text";
import { useActivity, useProjects, useTeamTasks, type TaskRow } from "@/components/client";
import { TaskList } from "@/components/task-table";
import { Avatar, Empty, LoadState, Page, Panel } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { addDays, formatDayLong, timeAgo, today } from "@/lib/dates";

export function Dashboard() {
  const { team, user } = useWorkspace();
  const { data, error, mutate } = useTeamTasks(team.id);
  const now = today();
  const mine = data?.tasks.filter((task) => task.assigneeId === user.id && task.status !== "done") ?? [];
  const soon = addDays(now, 7);
  const groups: [string, TaskRow[]][] = [
    ["Overdue", mine.filter((task) => task.dueDate && task.dueDate < now)],
    ["Due in the next 7 days", mine.filter((task) => task.dueDate && task.dueDate >= now && task.dueDate <= soon)],
    ["Everything else", mine.filter((task) => !task.dueDate || task.dueDate > soon)],
  ];

  return (
    <Page title="Dashboard" description={formatDayLong(now)}>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel
          title={`Your open tasks${data ? ` (${mine.length})` : ""}`}
          action={
            <Link href="/tasks" className="text-sm font-medium text-accent hover:underline">
              All tasks
            </Link>
          }
        >
          {!data ? (
            <LoadState error={error} retry={() => mutate()} />
          ) : mine.length === 0 ? (
            <Empty title="Nothing on your plate">Tasks assigned to you show up here, most urgent first.</Empty>
          ) : (
            groups
              .filter(([, tasks]) => tasks.length > 0)
              .map(([label, tasks]) => (
                <section key={label} className="border-b last:border-0">
                  <h3 className="bg-sunken px-4 py-1.5 text-xs font-medium text-muted">{label}</h3>
                  <TaskList tasks={tasks} />
                </section>
              ))
          )}
        </Panel>
        <div className="space-y-5">
          <ProjectProgress />
          <Activity />
        </div>
      </div>
    </Page>
  );
}

function ProjectProgress() {
  const { team } = useWorkspace();
  const { data, error, mutate } = useProjects(team.id);
  const active = data?.projects.filter((project) => !project.archived);
  return (
    <Panel title="Projects">
      {!active ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : active.length === 0 ? (
        <Empty title="No projects yet">
          <Link href="/projects" className="font-medium text-accent underline underline-offset-4">
            Create the first one
          </Link>
        </Empty>
      ) : (
        <ul className="divide-y">
          {active.map((project) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`} className="block px-4 py-3 hover:bg-sunken">
                <span className="flex justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{project.name}</span>
                  <span className="shrink-0 text-muted tabular-nums">
                    {project.done} of {project.total} done
                  </span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-accent-soft">
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${project.total ? (project.done / project.total) * 100 : 0}%` }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Activity() {
  const { team } = useWorkspace();
  const { data, error, mutate } = useActivity(team.id);
  return (
    <Panel title="Recent activity">
      {!data ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : data.activity.length === 0 ? (
        <Empty title="No activity yet" />
      ) : (
        <ul className="space-y-3 p-4">
          {data.activity.slice(0, 10).map((item) => (
            <li key={item.id} className="flex gap-2.5 text-sm">
              <Avatar name={item.actor ?? "?"} />
              <p className="min-w-0 break-words">
                <span className="font-medium">{item.actor ?? "Someone who left"}</span>{" "}
                {item.taskId && item.projectId ? (
                  <Link href={`/projects/${item.projectId}?task=${item.taskId}`} className="hover:underline">
                    {describeActivity(item)}
                  </Link>
                ) : (
                  describeActivity(item)
                )}
                <span className="block text-xs text-muted">{timeAgo(item.createdAt)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
