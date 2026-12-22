import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/shell";
import { PriorityIcon, StatusIcon, TaskRef } from "@/components/task-bits";
import { STATUS_LABEL, type Priority, type Status } from "@/lib/constants";
import { currentUser } from "@/lib/current";

const SAMPLE: { status: Status; cards: [string, string, Priority][] }[] = [
  { status: "todo", cards: [["APP-31", "Show invoices offline", "medium"], ["APP-34", "Rename “Archive” to “Hide”", "low"]] },
  { status: "in_progress", cards: [["APP-28", "Login loops after a password reset", "urgent"], ["APP-30", "Cache project avatars", "medium"]] },
  { status: "done", cards: [["APP-25", "Move builds to Node 22", "high"]] },
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/dashboard");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col bg-surface px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center justify-center py-10">{children}</div>
        <Link href="/privacy" className="self-start text-sm text-muted underline underline-offset-4">
          Privacy
        </Link>
      </main>
      <aside className="hidden flex-col justify-center overflow-hidden border-l pl-14 lg:flex">
        <p className="max-w-md text-3xl leading-tight font-semibold tracking-tight text-balance">
          See what the team is on, what&apos;s late and where the hours went.
        </p>
        <div aria-hidden className="mt-10 flex gap-3">
          {SAMPLE.map(({ status, cards }) => (
            <div key={status} className="w-60 shrink-0 rounded-lg border bg-sunken p-2">
              <p className="flex items-center gap-2 px-1 pt-1 pb-3 text-sm font-semibold">
                <StatusIcon status={status} />
                {STATUS_LABEL[status]}
              </p>
              <div className="space-y-2">
                {cards.map(([ref, title, priority]) => (
                  <div key={ref} className="rounded-md border bg-surface p-3">
                    <div className="flex justify-between">
                      <TaskRef>{ref}</TaskRef>
                      <PriorityIcon priority={priority} />
                    </div>
                    <p className="mt-1.5 text-sm leading-snug font-medium">{title}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
