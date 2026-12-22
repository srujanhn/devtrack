"use client";

import { useState, type ReactNode } from "react";
import { BarList, WeeklyChart } from "@/components/charts";
import { useReport, useTeamTasks } from "@/components/client";
import { Empty, LoadState, Page, Panel, Select } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { STATUS_LABEL } from "@/lib/constants";
import { addDays, startOfWeek, today } from "@/lib/dates";
import { formatDuration } from "@/lib/duration";

const RANGES = [4, 8, 12, 26];
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function Reports() {
  const { team } = useWorkspace();
  const [weeks, setWeeks] = useState(8);
  const to = today();
  const from = addDays(startOfWeek(to), -7 * (weeks - 1));
  const { data, error, mutate } = useReport(team.id, from, to);
  const { data: all } = useTeamTasks(team.id);
  const overdue = all?.tasks.filter((task) => task.status !== "done" && task.dueDate && task.dueDate < to).length;

  return (
    <Page
      title="Reports"
      description="How work is moving across the team's active projects."
      actions={
        <Select aria-label="Period" value={weeks} onChange={(event) => setWeeks(Number(event.target.value))} className="w-auto!">
          {RANGES.map((value) => (
            <option key={value} value={value}>
              Last {value} weeks
            </option>
          ))}
        </Select>
      }
    >
      {!data ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-line lg:col-span-2 lg:grid-cols-4">
            <Stat label="Completed in this period" value={sum(data.weeks.map((week) => week.completed))} />
            <Stat label="Created in this period" value={sum(data.weeks.map((week) => week.created))} />
            <Stat label="Time logged in this period" value={formatDuration(sum(data.hoursByProject.map((row) => row.minutes)))} />
            <Stat label="Overdue right now" value={overdue ?? "…"} />
          </dl>
          <Panel title="Tasks created and completed per week" className="lg:col-span-2">
            <WeeklyChart weeks={data.weeks} />
          </Panel>
          <Panel title="Tasks by status, right now">
            <BarList rows={data.byStatus.map((row) => ({ label: STATUS_LABEL[row.status], value: row.total }))} />
          </Panel>
          <Panel title="Open tasks per person, right now">
            {data.workload.length ? (
              <BarList rows={data.workload.map((row) => ({ label: row.name, value: row.total }))} />
            ) : (
              <Empty title="No open tasks" />
            )}
          </Panel>
          <Panel title="Time per project">
            <Hours rows={data.hoursByProject} />
          </Panel>
          {data.hoursByPerson && (
            <Panel title="Time per person">
              <Hours rows={data.hoursByPerson} />
            </Panel>
          )}
        </div>
      )}
    </Page>
  );
}

const Stat = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="bg-surface p-4">
    <dt className="text-xs text-muted">{label}</dt>
    <dd className="mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
  </div>
);

const Hours = ({ rows }: { rows: { name: string; minutes: number }[] }) =>
  rows.length ? (
    <BarList rows={rows.map((row) => ({ label: row.name, value: row.minutes }))} format={formatDuration} />
  ) : (
    <Empty title="No time logged in this period" />
  );
