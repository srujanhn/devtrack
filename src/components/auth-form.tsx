"use client";

import Link from "next/link";
import { useState } from "react";
import { api, messageOf } from "./client";
import { Button, Field, FormError, Input } from "./ui";

const GoogleLogo = () => (
  <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z" />
    <path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
  </svg>
);
const GitHubLogo = () => (
  <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
    <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.550-.170.55-.380v-1.33c-2.23.480-2.7-1.07-2.7-1.07-.360-.930-.890-1.18-.890-1.18-.730-.5.05-.490.05-.490.8.06 1.23.830 1.23.830.72 1.22 1.87.870 2.33.660.07-.520.28-.870.5-1.07-1.78-.2-3.64-.890-3.64-3.95 0-.870.31-1.59.820-2.15-.080-.200-.360-1.02.080-2.12 0 0 .670-.210 2.2.820a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.820 2.2-.820.44 1.1.160 1.92.080 2.12.510.56.820 1.27.820 2.15 0 3.07-1.87 3.75-3.65 3.95.290.25.540.73.540 1.48v2.19c0 .210.15.460.55.380A8 8 0 0 0 8 0z" />
  </svg>
);

const PROVIDERS = [
  { id: "google", label: "Continue with Google", Logo: GoogleLogo },
  { id: "github", label: "Continue with GitHub", Logo: GitHubLogo },
] as const;

export function AuthForm({
  mode,
  next,
  problem,
  enabled,
  demo,
}: {
  mode: "login" | "register";
  next: string;
  problem?: string;
  enabled: Record<"google" | "github", boolean>;
  demo: boolean;
}) {
  const [error, setError] = useState(problem ?? "");
  const [busy, setBusy] = useState(false);
  const [openingDemo, setOpeningDemo] = useState(false);
  const isLogin = mode === "login";
  const query = next === "/dashboard" ? "" : `?next=${encodeURIComponent(next)}`;
  const missing = PROVIDERS.filter(({ id }) => !enabled[id]);

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">{isLogin ? "Sign in" : "Create your account"}</h1>
      {demo && (
        <div className="mt-6">
          <Button
            busy={openingDemo}
            className="h-10 w-full"
            onClick={async () => {
              setOpeningDemo(true);
              setError("");
              try {
                await api("/api/auth/demo", { method: "POST" });
                location.assign("/dashboard");
              } catch (problem) {
                setError(messageOf(problem));
                setOpeningDemo(false);
              }
            }}
          >
            Try the demo
          </Button>
          <p className="mt-2 text-center text-xs text-muted">
            No sign-up. Your own sample team, deleted after a day.
          </p>
        </div>
      )}
      <div className="mt-6 space-y-2">
        {PROVIDERS.map(({ id, label, Logo }) =>
          enabled[id] ? (
            <a
              key={id}
              href={`/api/auth/oauth/${id}${query}`}
              className="flex h-10 items-center justify-center gap-2.5 rounded-md border bg-surface text-sm font-medium hover:bg-sunken"
            >
              <Logo />
              {label}
            </a>
          ) : (
            <Button key={id} variant="secondary" disabled className="h-10 w-full">
              <Logo />
              {label}
            </Button>
          ),
        )}
        {missing.length > 0 && (
          <p className="text-center text-xs text-muted">
            {missing.length === 2 ? "Google and GitHub sign-in aren't" : `${missing[0]!.id === "google" ? "Google" : "GitHub"} sign-in isn't`}{" "}
            set up on this server yet.
          </p>
        )}
      </div>
      <p className="my-5 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or with email
      </p>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
          setBusy(true);
          setError("");
          try {
            await api(`/api/auth/${mode}`, { method: "POST", body });
            location.assign(next);
          } catch (problem) {
            setError(messageOf(problem));
            setBusy(false);
          }
        }}
      >
        <FormError>{error}</FormError>
        {!isLogin && (
          <Field label="Name">
            <Input name="name" required maxLength={80} autoComplete="name" />
          </Field>
        )}
        <Field label="Email">
          <Input name="email" type="email" required autoComplete="email" />
        </Field>
        <Field label="Password" hint={isLogin ? undefined : "At least 8 characters."}>
          <Input
            name="password"
            type="password"
            required
            minLength={isLogin ? undefined : 8}
            autoComplete={isLogin ? "current-password" : "new-password"}
          />
        </Field>
        <Button type="submit" busy={busy} className="h-10 w-full">
          {isLogin ? "Sign in" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        {isLogin ? "New here?" : "Already have an account?"}{" "}
        <Link
          href={`${isLogin ? "/register" : "/login"}${query}`}
          className="font-medium text-accent underline underline-offset-4"
        >
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}
