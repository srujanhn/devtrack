"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { useTeamTasks, type TaskRow } from "@/components/client";
import { NewTask } from "@/components/new-task";
import { StatusIcon } from "@/components/task-bits";
import { TaskList } from "@/components/task-table";
import { Button, Empty, LoadState, Page, Select } from "@/components/ui";
import { useTaskLink } from "@/components/use-task-link";
import { useWorkspace } from "@/components/workspace";
import { cx } from "@/lib/cx";
import { addMonths, formatDayLong, formatMonth, formatWeekday, monthGrid, today } from "@/lib/dates";

const VISIBLE = 3;

export function Calendar() {
  const { team, user, canWork } = useWorkspace();
  const { data, error, mutate } = useTeamTasks(team.id);
  const { openTask } = useTaskLink();
  const now = today();
  const [month, setMonth] = useState(now.slice(0, 7));
  const [who, setWho] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const byDay = new Map<string, TaskRow[]>();
  for (const task of data?.tasks ?? []) {
    if (!task.dueDate || (who && task.assigneeId !== who)) continue;
    byDay.set(task.dueDate, [...(byDay.get(task.dueDate) ?? []), task]);
  }
  const grid = monthGrid(month);
  const agenda = grid.filter((day) => day.startsWith(month) && byDay.has(day));

  return (
    <Page
      title={formatMonth(month)}
      description="Tasks on the day they are due."
      actions={
        <>
          <Select aria-label="Whose tasks" value={who} onChange={(event) => setWho(event.target.value)} className="w-auto!">
            <option value="">Everyone&apos;s tasks</option>
            <option value={user.id}>My tasks</option>
          </Select>
          <Button variant="secondary" onClick={() => setMonth(now.slice(0, 7))}>
            Today
          </Button>
          <Button variant="secondary" className="px-2!" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft size={18} />
          </Button>
          <Button variant="secondary" className="px-2!" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight size={18} />
          </Button>
        </>
      }
    >
      {!data ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border bg-surface md:block">
            <div className="grid grid-cols-7 border-b bg-sunken">
              {grid.slice(0, 7).map((day) => (
                <div key={day} className="px-2.5 py-2 text-xs font-medium text-muted">
                  {formatWeekday(day)}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {grid.map((day, index) => {
                const tasks = byDay.get(day) ?? [];
                const shown = expanded === day ? tasks : tasks.slice(0, VISIBLE);
                return (
                  <div
                    key={day}
                    className={cx(
                      "group min-h-28 min-w-0 p-1.5",
                      index % 7 !== 6 && "border-r",
                      index < 35 && "border-b",
                      !day.startsWith(month) && "bg-sunken",
                    )}
                  >
                    <div className="mb-1 flex h-6 items-center justify-between">
                      <time
                        dateTime={day}
                        aria-current={day === now ? "date" : undefined}
                        className={cx(
                          "grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs tabular-nums",
                          day === now ? "bg-accent font-semibold text-accent-ink" : "text-muted",
                        )}
                      >
                        {Number(day.slice(8))}
                      </time>
                      {canWork && (
                        <button
                          type="button"
                          aria-label={`New task due ${formatDayLong(day)}`}
                          onClick={() => setAdding(day)}
                          className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
                        >
                          <Plus size={15} />
                        </button>
                      )}
                    </div>
                    <ul className="space-y-1">
                      {shown.map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            title={`${task.ref} ${task.title}`}
                            onClick={() => openTask(task.id)}
                            className={cx(
                              "flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs",
                              task.status === "done"
                                ? "text-muted line-through"
                                : day < now
                                  ? "bg-danger-soft text-danger"
                                  : "bg-accent-soft",
                            )}
                          >
                            <StatusIcon status={task.status} size={11} />
                            <span className="truncate">{task.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {tasks.length > shown.length && (
                      <button type="button" onClick={() => setExpanded(day)} className="mt-1 px-1.5 text-xs text-muted hover:underline">
                        {tasks.length - shown.length} more
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border bg-surface md:hidden">
            {agenda.length === 0 ? (
              <Empty title="Nothing due this month" />
            ) : (
              agenda.map((day) => (
                <section key={day} className="border-b last:border-0">
                  <h2 className="bg-sunken px-4 py-1.5 text-xs font-medium text-muted">{formatDayLong(day)}</h2>
                  <TaskList tasks={byDay.get(day)!} />
                </section>
              ))
            )}
          </div>
        </>
      )}
      {adding && <NewTask dueDate={adding} onClose={() => setAdding(null)} />}
    </Page>
  );
}
