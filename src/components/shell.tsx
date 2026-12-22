"use client";

import {
  BarChart3,
  Bell,
  CalendarDays,
  Clock,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useSWRConfig } from "swr";
import { cx } from "@/lib/cx";
import { timeAgo } from "@/lib/dates";
import { api, paths, useNotifications } from "./client";
import { NewTask } from "./new-task";
import { TaskDrawer } from "./task-drawer";
import { Avatar, Button, Empty } from "./ui";
import { useWorkspace } from "./workspace";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/timesheets", label: "Timesheets", icon: Clock },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/team", label: "Team", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const Logo = () => (
  <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
    <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--accent)" />
      <g fill="var(--accent-ink)">
        <rect x="7" y="8" width="5" height="16" rx="1.5" />
        <rect x="13.5" y="8" width="5" height="10" rx="1.5" />
        <rect x="20" y="8" width="5" height="6" rx="1.5" />
      </g>
    </svg>
    DevTrack
  </span>
);

function TeamSwitcher() {
  const { team, teams, fail } = useWorkspace();
  return (
    <select
      aria-label="Team"
      value={team.id}
      onChange={async (event) => {
        const { value } = event.target;
        if (value === "new") return location.assign("/onboarding");
        try {
          await api(`/api/teams/${value}/select`, { method: "POST" });
          // A full load, so nothing from the previous team stays on screen.
          location.assign("/dashboard");
        } catch (error) {
          fail(error);
        }
      }}
      className="w-full truncate rounded-md border bg-surface px-2.5 py-2 text-sm font-medium"
    >
      {teams.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
      <option value="new">New team…</option>
    </select>
  );
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Private windows may block storage. The theme still changes for this visit.
  }
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, fail } = useWorkspace();
  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <Link href="/dashboard" onClick={onNavigate} className="px-1 pt-1">
        <Logo />
      </Link>
      <TeamSwitcher />
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium",
                active ? "bg-accent-soft text-accent" : "text-muted hover:bg-sunken hover:text-ink",
              )}
            >
              <Icon size={17} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2.5 border-t pt-4">
        <Avatar name={user.name} size={30} />
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
          onClick={async () => {
            try {
              await api("/api/auth/logout", { method: "POST" });
              location.assign("/login");
            } catch (error) {
              fail(error);
            }
          }}
        >
          <LogOut size={16} />
        </button>
      </div>
    </div>
  );
}

function Notifications() {
  const { data } = useNotifications();
  const { team, fail } = useWorkspace();
  const { mutate } = useSWRConfig();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = data?.unread ?? 0;

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const read = async (ids?: string[]) => {
    try {
      await api("/api/notifications/read", { method: "POST", body: { ids } });
      await mutate(paths.notifications);
    } catch (error) {
      fail(error);
    }
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen(!open)}
        className="relative rounded-md p-2 text-muted hover:bg-surface hover:text-ink"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-ink">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-14 z-40 rounded-lg border bg-surface shadow-raised sm:absolute sm:inset-x-auto sm:top-11 sm:right-0 sm:w-96">
          <header className="flex h-11 items-center justify-between border-b px-4">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {unread > 0 && (
              <button type="button" onClick={() => read()} className="text-xs font-medium text-accent hover:underline">
                Mark all as read
              </button>
            )}
          </header>
          {data?.items.length ? (
            <ul className="max-h-96 overflow-y-auto">
              {data.items.map((item) => (
                <li key={item.id} className="border-b last:border-0">
                  <button
                    type="button"
                    className="flex w-full gap-3 px-4 py-3 text-left hover:bg-sunken"
                    onClick={async () => {
                      setOpen(false);
                      if (!item.readAt) await read([item.id]);
                      if (item.teamId === team.id) return router.push(item.link);
                      try {
                        await api(`/api/teams/${item.teamId}/select`, { method: "POST" });
                        location.assign(item.link);
                      } catch (error) {
                        fail(error);
                      }
                    }}
                  >
                    <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", item.readAt ? "bg-transparent" : "bg-accent")} />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className={cx("block", !item.readAt && "font-medium")}>{item.title}</span>
                      {item.body && <span className="block truncate text-muted">{item.body}</span>}
                      <span className="mt-0.5 block text-xs text-muted">{timeAgo(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="You're all caught up">
              You&apos;ll hear about tasks assigned to you, and comments and moves on your tasks.
            </Empty>
          )}
        </div>
      )}
    </div>
  );
}

const noChanges = () => () => {};

/**
 * Pages start in the browser. They depend on the viewer's own date, which the
 * server doesn't know, and load their data there anyway.
 */
const useInBrowser = () =>
  useSyncExternalStore(
    noChanges,
    () => true,
    () => false,
  );

export function Shell({ children }: { children: ReactNode }) {
  const inBrowser = useInBrowser();
  const { canWork } = useWorkspace();
  const [menu, setMenu] = useState(false);
  const [creating, setCreating] = useState(false);
  return (
    <div className="lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 border-r bg-surface lg:block">
        <Sidebar />
      </aside>
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setMenu(false)} />
          <aside className="relative h-full w-72 max-w-[85%] overflow-y-auto bg-surface">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMenu(false)}
              className="absolute top-4 right-3 rounded-md p-1.5 text-muted"
            >
              <X size={18} />
            </button>
            <Sidebar onNavigate={() => setMenu(false)} />
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-10 flex h-14 items-center justify-end gap-1.5 border-b bg-canvas/90 px-4 backdrop-blur sm:px-8">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setMenu(true)}
          className="mr-auto rounded-md p-2 text-muted hover:bg-surface lg:hidden"
        >
          <Menu size={18} />
        </button>
        <button
          type="button"
          aria-label="Switch between light and dark"
          title="Switch between light and dark"
          onClick={toggleTheme}
          className="rounded-md p-2 text-muted hover:bg-surface hover:text-ink"
        >
          <Moon size={18} />
        </button>
        <Notifications />
        {canWork && (
          <Button className="ml-1.5" onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden />
            New task
          </Button>
        )}
      </header>
      <main>{inBrowser && children}</main>
      {creating && <NewTask onClose={() => setCreating(false)} />}
      <Suspense>
        <TaskDrawer />
      </Suspense>
    </div>
  );
}
