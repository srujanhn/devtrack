"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatDay } from "@/lib/dates";

type Bar = { label: string; value: number };

/** One measure across a few names. Every bar carries its own number. */
export function BarList({ rows, format = String }: { rows: Bar[]; format?: (value: number) => string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <dl className="space-y-2.5 p-4">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 text-sm">
          <dt className="truncate text-muted" title={row.label}>
            {row.label}
          </dt>
          <dd className="flex items-center gap-2">
            {row.value > 0 && (
              <span
                className="h-4 min-w-1 rounded-r bg-(--series-1)"
                style={{ width: `calc((100% - 4.5rem) * ${row.value / max})` }}
              />
            )}
            <span className="tabular-nums">{format(row.value)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Week = { week: string; created: number; completed: number };
const SERIES = [
  { key: "created", label: "Created", color: "var(--series-1)" },
  { key: "completed", label: "Completed", color: "var(--series-2)" },
] as const;

/** A round step, so the axis reads 0, 5, 10 and never 0, 3.7, 7.4. */
function niceMax(value: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((size) => size * 4 >= value) ?? Math.ceil(value / 4);
  return { step, max: step * Math.max(1, Math.ceil(value / step)) };
}

export function WeeklyChart({ weeks }: { weeks: Week[] }) {
  const [active, setActive] = useState<number | null>(null);
  const { step, max } = niceMax(Math.max(1, ...weeks.flatMap((week) => [week.created, week.completed])));
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const labelEvery = Math.ceil(weeks.length / 8);
  return (
    <div className="p-4">
      <Legend />
      <div className="relative mt-3 ml-8 h-52">
        {ticks.map((tick) => (
          <div key={tick} className="absolute inset-x-0 border-t" style={{ bottom: `${(tick / max) * 100}%` }}>
            <span className="absolute right-full -translate-y-1/2 pr-2 text-xs text-muted tabular-nums">{tick}</span>
          </div>
        ))}
        <ul className="absolute inset-0 flex">
          {weeks.map((week, index) => (
            <li
              key={week.week}
              tabIndex={0}
              aria-label={`Week of ${formatDay(week.week)}: ${week.created} created, ${week.completed} completed`}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className={cx("relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-0.5", active === index && "bg-ink/5")}
            >
              {SERIES.map(({ key, color }) => (
                <span
                  key={key}
                  className="w-full max-w-5 rounded-t"
                  style={{ height: `${(week[key] / max) * 100}%`, background: color }}
                />
              ))}
              {active === index && (
                <Tooltip side={index > weeks.length / 2 ? "right" : "left"}>
                  <p className="mb-1 font-medium">Week of {formatDay(week.week)}</p>
                  {SERIES.map(({ key, label, color }) => (
                    <p key={key} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-sm" style={{ background: color }} />
                      <span className="text-muted">{label}</span>
                      <span className="ml-auto pl-3 font-medium tabular-nums">{week[key]}</span>
                    </p>
                  ))}
                </Tooltip>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 ml-8 flex text-xs text-muted" aria-hidden>
        {weeks.map((week, index) => (
          <span key={week.week} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
            {index % labelEvery === 0 && (
              <span className={cx(index % (labelEvery * 2) !== 0 && "hidden sm:inline")}>{formatDay(week.week)}</span>
            )}
          </span>
        ))}
      </div>
      <details className="mt-4 text-sm">
        <summary className="w-fit text-muted hover:text-ink">Show as a table</summary>
        <table className="mt-2 w-full max-w-md tabular-nums">
          <thead>
            <tr className="border-b text-left text-xs text-muted">
              <th className="py-1.5 font-medium">Week of</th>
              <th className="py-1.5 text-right font-medium">Created</th>
              <th className="py-1.5 text-right font-medium">Completed</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.week} className="border-b last:border-0">
                <td className="py-1.5">{formatDay(week.week)}</td>
                <td className="py-1.5 text-right">{week.created}</td>
                <td className="py-1.5 text-right">{week.completed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

const Legend = () => (
  <ul className="flex gap-4 text-xs text-muted">
    {SERIES.map(({ key, label, color }) => (
      <li key={key} className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-sm" style={{ background: color }} />
        {label}
      </li>
    ))}
  </ul>
);

const Tooltip = ({ side, children }: { side: "left" | "right"; children: ReactNode }) => (
  <div
    className={cx(
      "pointer-events-none absolute top-0 z-10 w-44 rounded-md border bg-surface p-2.5 text-xs shadow-raised",
      side === "left" ? "left-full ml-1" : "right-full mr-1",
    )}
  >
    {children}
  </div>
);
