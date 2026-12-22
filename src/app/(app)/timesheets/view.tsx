"use client";

import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import { api, useMembers, useTeamTasks, useTimesheet } from "@/components/client";
import { TaskRef } from "@/components/task-bits";
import { Button, Empty, LoadState, Page, Select } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { cx } from "@/lib/cx";
import { addDays, formatDay, formatWeekday, startOfWeek, today, weekDays } from "@/lib/dates";
import { formatDuration, parseDuration } from "@/lib/duration";

type Row = { taskId: string; ref: string; title: string; projectName: string; days: Map<string, number> };

export function Timesheets() {
  const { team, user, canWork, canManage, fail } = useWorkspace();
  const [monday, setMonday] = useState(startOfWeek(today()));
  const [person, setPerson] = useState(user.id);
  const [added, setAdded] = useState<string[]>([]);
  const days = weekDays(monday);
  const sunday = days[6]!;
  const { data, error, mutate } = useTimesheet(team.id, person, monday, sunday);
  const { data: allTasks } = useTeamTasks(team.id);
  const { data: people } = useMembers(team.id);
  const mine = person === user.id;
  const editable = mine && canWork;

  const rows = new Map<string, Row>();
  for (const entry of data?.entries ?? []) {
    const row = rows.get(entry.taskId) ?? { ...entry, days: new Map<string, number>() };
    row.days.set(entry.date, entry.minutes);
    rows.set(entry.taskId, row);
  }
  // On your own sheet, what you're working on is ready to fill in.
  for (const task of editable ? (allTasks?.tasks ?? []) : []) {
    const relevant = added.includes(task.id) || (task.assigneeId === user.id && task.status === "in_progress");
    if (relevant && !rows.has(task.id)) {
      rows.set(task.id, { taskId: task.id, ref: task.ref, title: task.title, projectName: task.projectName, days: new Map() });
    }
  }
  const list = [...rows.values()];
  const dayTotal = (day: string) => list.reduce((sum, row) => sum + (row.days.get(day) ?? 0), 0);
  const weekTotal = days.reduce((sum, day) => sum + dayTotal(day), 0);
  const others = allTasks?.tasks.filter((task) => !rows.has(task.id)) ?? [];

  async function save(taskId: string, date: string, minutes: number) {
    try {
      await api(`/api/teams/${team.id}/timesheet`, { method: "PUT", body: { taskId, date, minutes } });
      if (!added.includes(taskId)) setAdded([...added, taskId]); // Clearing the last cell keeps the row.
      await mutate();
    } catch (problem) {
      fail(problem);
    }
  }

  const exportUrl = `/api/teams/${team.id}/timesheet/export?${new URLSearchParams({ from: monday, to: sunday, userId: person })}`;
  return (
    <Page
      title="Timesheets"
      description={`${formatDay(monday)} to ${formatDay(sunday)}, ${formatDuration(weekTotal)} in total`}
      actions={
        <>
          {canManage && (
            <Select aria-label="Whose timesheet" value={person} onChange={(event) => setPerson(event.target.value)} className="w-auto!">
              <option value={user.id}>My timesheet</option>
              {people?.members
                .filter((member) => member.id !== user.id)
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
            </Select>
          )}
          <Button variant="secondary" onClick={() => setMonday(startOfWeek(today()))}>
            This week
          </Button>
          <Button variant="secondary" className="px-2!" aria-label="Previous week" onClick={() => setMonday(addDays(monday, -7))}>
            <ChevronLeft size={18} />
          </Button>
          <Button variant="secondary" className="px-2!" aria-label="Next week" onClick={() => setMonday(addDays(monday, 7))}>
            <ChevronRight size={18} />
          </Button>
          <a
            href={exportUrl}
            className="inline-flex h-9 items-center gap-2 rounded-md border bg-surface px-3.5 text-sm font-medium hover:bg-sunken"
          >
            <Download size={16} aria-hidden />
            Download CSV
          </a>
        </>
      }
    >
      <div className="overflow-x-auto rounded-lg border bg-surface">
        {!data ? (
          <LoadState error={error} retry={() => mutate()} />
        ) : (
          <table className="w-full min-w-3xl text-sm">
            <thead>
              <tr className="border-b bg-sunken text-left text-xs text-muted">
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Task
                </th>
                {days.map((day) => (
                  <th
                    key={day}
                    scope="col"
                    className={cx("w-20 px-1 py-2.5 text-center font-medium", day === today() && "text-accent")}
                  >
                    {formatWeekday(day)} {Number(day.slice(8))}
                  </th>
                ))}
                <th scope="col" className="w-24 px-4 py-2.5 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((row) => (
                <tr key={row.taskId} className="border-b">
                  <th scope="row" className="max-w-72 px-4 py-2 text-left font-normal">
                    <span className="block truncate font-medium">{row.title}</span>
                    <span className="flex gap-2 text-xs text-muted">
                      <TaskRef>{row.ref}</TaskRef> <span className="truncate">{row.projectName}</span>
                    </span>
                  </th>
                  {days.map((day) => (
                    <td key={day} className="px-1 py-1.5 text-center tabular-nums">
                      {editable ? (
                        <TimeCell
                          label={`${row.ref} on ${formatWeekday(day)} ${formatDay(day)}`}
                          minutes={row.days.get(day) ?? 0}
                          onSave={(minutes) => save(row.taskId, day, minutes)}
                        />
                      ) : (
                        formatCell(row.days.get(day))
                      )}
                    </td>
                  ))}
                  <td className="px-4 text-right font-medium tabular-nums">
                    {formatDuration([...row.days.values()].reduce((a, b) => a + b, 0))}
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <Empty title="No time logged this week">
                      {editable && "Pick a task below, then type hours into the days you worked on it."}
                    </Empty>
                  </td>
                </tr>
              )}
            </tbody>
            {list.length > 0 && (
              <tfoot>
                <tr className="text-muted">
                  <th scope="row" className="px-4 py-2.5 text-left text-xs font-medium">
                    Total per day
                  </th>
                  {days.map((day) => (
                    <td key={day} className="px-1 text-center tabular-nums">
                      {formatCell(dayTotal(day))}
                    </td>
                  ))}
                  <td className="px-4 text-right font-semibold text-ink tabular-nums">{formatDuration(weekTotal)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
      {editable && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Select
            aria-label="Add a task to this week"
            value=""
            onChange={(event) => setAdded([...added, event.target.value])}
            className="w-full! sm:w-80!"
          >
            <option value="" disabled>
              Add a task to this week
            </option>
            {others.map((task) => (
              <option key={task.id} value={task.id}>
                {task.ref} {task.title}
              </option>
            ))}
          </Select>
          <p className="text-sm text-muted">Type 2 for two hours, or 45m, 1h 30m, 1:30. Clear a box to remove the time.</p>
        </div>
      )}
    </Page>
  );
}

const formatCell = (minutes?: number) => (minutes ? formatDuration(minutes) : <span className="text-muted/50">0</span>);

function TimeCell({ label, minutes, onSave }: { label: string; minutes: number; onSave: (minutes: number) => Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  return (
    <input
      aria-label={label}
      aria-invalid={invalid || undefined}
      title={invalid ? 'Write the time like "2h", "45m" or "1h 30m", up to 24h.' : undefined}
      value={draft ?? (minutes ? formatDuration(minutes) : "")}
      placeholder="0"
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        setDraft(event.target.value);
        setInvalid(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
      onBlur={async () => {
        if (draft === null) return;
        const next = parseDuration(draft);
        if (next === null || next > 1440) return setInvalid(true);
        if (next !== minutes) await onSave(next);
        setDraft(null);
      }}
      className={cx(
        "h-9 w-full rounded-md border border-transparent bg-transparent text-center placeholder:text-muted/50 hover:border-line focus:border-accent focus:bg-surface focus:outline-none",
        invalid && "border-danger! text-danger",
      )}
    />
  );
}
