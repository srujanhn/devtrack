import { cx } from "@/lib/cx";
import { PRIORITY_LABEL, STATUS_LABEL, type Priority, type Status } from "@/lib/constants";
import { addDays, formatDay, today } from "@/lib/dates";

const FILL: Record<Status, number> = { backlog: 0, todo: 0, in_progress: 0.5, in_review: 0.75, done: 1 };

/** A small dial that fills up as the task moves along. */
export function StatusIcon({ status, size = 14 }: { status: Status; size?: number }) {
  const around = 2 * Math.PI * 2.5;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      role="img"
      aria-label={STATUS_LABEL[status]}
      className={cx("shrink-0", status === "backlog" || status === "todo" ? "text-muted" : "text-accent")}
    >
      {status === "done" ? (
        <>
          <circle cx="7" cy="7" r="6.5" fill="currentColor" />
          <path d="M4 7.2 6.2 9.3 10 5" fill="none" stroke="var(--surface)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <circle
            cx="7"
            cy="7"
            r="5.7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeDasharray={status === "backlog" ? "2 1.6" : undefined}
          />
          <circle
            cx="7"
            cy="7"
            r="2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeDasharray={`${FILL[status] * around} ${around}`}
            transform="rotate(-90 7 7)"
            className={cx(FILL[status] === 0 && "hidden")}
          />
        </>
      )}
    </svg>
  );
}

const BARS: Record<Priority, number> = { low: 1, medium: 2, high: 3, urgent: 3 };

export function PriorityIcon({ priority }: { priority: Priority }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      role="img"
      aria-label={`${PRIORITY_LABEL[priority]} priority`}
      className={cx("shrink-0", priority === "urgent" ? "text-danger" : "text-muted")}
    >
      {[0, 1, 2].map((bar) => (
        <rect
          key={bar}
          x={1 + bar * 4.5}
          y={9 - bar * 3.5}
          width="3"
          height={4 + bar * 3.5}
          rx="0.8"
          fill="currentColor"
          opacity={bar < BARS[priority] ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

export const TaskRef = ({ children }: { children: string }) => (
  <span className="font-mono text-xs whitespace-nowrap text-muted">{children}</span>
);

export function DueDate({ day, done }: { day: string; done: boolean }) {
  const now = today();
  const late = !done && day < now;
  const text = day === now ? "Today" : day === addDays(now, 1) ? "Tomorrow" : formatDay(day);
  return (
    <time
      dateTime={day}
      className={cx("text-xs whitespace-nowrap", late ? "font-medium text-danger" : !done && day === now ? "text-warn" : "text-muted")}
    >
      {late ? `${text}, overdue` : text}
    </time>
  );
}
