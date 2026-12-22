"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";

const BUTTON = {
  primary: "bg-accent text-accent-ink hover:brightness-110",
  secondary: "border bg-surface text-ink hover:bg-sunken",
  ghost: "text-muted hover:bg-sunken hover:text-ink",
  danger: "border border-danger/40 text-danger hover:bg-danger-soft",
};

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof BUTTON; busy?: boolean };

export function Button({ variant = "primary", busy, className, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3.5 text-sm font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-55",
        BUTTON[variant],
        className,
      )}
      {...props}
    />
  );
}

export const inputClass =
  "w-full rounded-md border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:opacity-60";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cx(inputClass, className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cx(inputClass, "min-h-20 leading-relaxed", className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cx(inputClass, "pr-8", className)} {...props} />
);

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const FormError = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
      {children}
    </p>
  ) : null;

/** A native dialog, so focus, Escape and the backdrop work by themselves. */
export function Modal({
  title,
  onClose,
  children,
  side = false,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cx(
        "bg-surface text-ink shadow-raised",
        side
          ? "m-0 ml-auto h-dvh max-h-none w-full max-w-2xl sm:border-l"
          : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border",
      )}
    >
      <div className={cx("flex flex-col", side && "min-h-full")}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b bg-surface px-5 py-3">
          <h2 id={titleId} className="min-w-0 truncate font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </dialog>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

function hueOf(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
}

export function Avatar({ name, size = 24 }: { name: string; size?: number }) {
  const hue = hueOf(name);
  return (
    <span
      title={name}
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `oklch(0.9 0.06 ${hue})`,
        color: `oklch(0.35 0.09 ${hue})`,
      }}
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold select-none"
    >
      {initials(name)}
    </span>
  );
}

export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export const Panel = ({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx("rounded-lg border bg-surface", className)}>
    {title && (
      <header className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="px-6 py-12 text-center">
    <p className="font-medium">{title}</p>
    {children && <div className="mx-auto mt-1.5 max-w-sm text-sm text-muted">{children}</div>}
  </div>
);

/** Covers the first load and a failed load. Shows nothing once there is data. */
export function LoadState({ error, retry }: { error?: Error; retry: () => void }) {
  if (error) {
    return (
      <Empty title="This didn't load">
        <p>{error.message}</p>
        <Button variant="secondary" className="mt-4" onClick={retry}>
          Try again
        </Button>
      </Empty>
    );
  }
  return (
    <p role="status" className="px-6 py-12 text-center text-sm text-muted">
      Loading…
    </p>
  );
}

export const Label = ({ children }: { children: ReactNode }) => (
  <span className="rounded bg-sunken px-1.5 py-0.5 text-xs text-muted ring-1 ring-line ring-inset">{children}</span>
);
