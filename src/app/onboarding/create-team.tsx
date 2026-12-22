"use client";

import Link from "next/link";
import { useState } from "react";
import { api, messageOf } from "@/components/client";
import { Button, Field, FormError, Input } from "@/components/ui";

export function CreateTeam({ first }: { first: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-5 rounded-xl border bg-surface p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        setError("");
        try {
          await api("/api/teams", { method: "POST", body });
          location.assign("/projects");
        } catch (problem) {
          setError(messageOf(problem));
          setBusy(false);
        }
      }}
    >
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{first ? "Name your team" : "Create another team"}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {first
            ? "Projects and people live in a team. Were you invited to one? Open the invite link instead."
            : "It starts empty, with its own projects and people."}
        </p>
      </div>
      <FormError>{error}</FormError>
      <Field label="Team name">
        <Input name="name" required maxLength={60} autoFocus />
      </Field>
      <div className="flex items-center gap-4">
        <Button type="submit" busy={busy}>
          Create team
        </Button>
        {!first && (
          <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
