"use client";

import { useState } from "react";
import { useMembers, useProjects, useTeamTasks } from "@/components/client";
import { TaskList } from "@/components/task-table";
import { Button, Empty, Input, LoadState, Page, Select } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "@/lib/constants";

const ALL = { text: "", who: "", project: "", status: "open", priority: "" };

export function Tasks() {
  const { team, user } = useWorkspace();
  const { data, error, mutate } = useTeamTasks(team.id);
  const { data: people } = useMembers(team.id);
  const { data: projects } = useProjects(team.id);
  const [filter, setFilter] = useState(ALL);
  const set = (name: keyof typeof ALL) => (event: { target: { value: string } }) =>
    setFilter({ ...filter, [name]: event.target.value });

  const words = filter.text.trim().toLowerCase();
  const shown = data?.tasks.filter(
    (task) =>
      (!words || `${task.ref} ${task.title} ${task.labels.join(" ")}`.toLowerCase().includes(words)) &&
      (!filter.who || (filter.who === "none" ? !task.assigneeId : task.assigneeId === filter.who)) &&
      (!filter.project || task.projectId === filter.project) &&
      (!filter.priority || task.priority === filter.priority) &&
      (!filter.status || (filter.status === "open" ? task.status !== "done" : task.status === filter.status)),
  );

  return (
    <Page title="Tasks" description="Every task in your team's active projects, soonest deadline first.">
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          type="search"
          aria-label="Search tasks"
          placeholder="Search by title, id or label"
          value={filter.text}
          onChange={set("text")}
          className="sm:w-64!"
        />
        <Select aria-label="Assignee" value={filter.who} onChange={set("who")} className="w-auto!">
          <option value="">Anyone</option>
          <option value={user.id}>Assigned to me</option>
          <option value="none">Unassigned</option>
          {people?.members
            .filter((member) => member.id !== user.id)
            .map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
        </Select>
        <Select aria-label="Status" value={filter.status} onChange={set("status")} className="w-auto!">
          <option value="open">Open</option>
          <option value="">Any status</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </Select>
        <Select aria-label="Project" value={filter.project} onChange={set("project")} className="w-auto! max-w-52">
          <option value="">All projects</option>
          {projects?.projects
            .filter((project) => !project.archived)
            .map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
        </Select>
        <Select aria-label="Priority" value={filter.priority} onChange={set("priority")} className="w-auto!">
          <option value="">Any priority</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABEL[priority]}
            </option>
          ))}
        </Select>
      </div>
      <div className="overflow-hidden rounded-lg border bg-surface">
        {!shown ? (
          <LoadState error={error} retry={() => mutate()} />
        ) : shown.length > 0 ? (
          <TaskList tasks={shown} />
        ) : data?.tasks.length === 0 ? (
          <Empty title="No tasks yet">Use “New task” at the top to add the first one.</Empty>
        ) : (
          <Empty title="No tasks match these filters">
            <Button variant="secondary" className="mt-3" onClick={() => setFilter({ ...ALL, status: "" })}>
              Clear filters
            </Button>
          </Empty>
        )}
      </div>
    </Page>
  );
}
