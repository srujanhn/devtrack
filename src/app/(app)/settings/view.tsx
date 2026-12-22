"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { api, messageOf } from "@/components/client";
import { Button, Field, FormError, Input, LoadState, Page, Panel } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

type Profile = { name: string; email: string; hasPassword: boolean; providers: string[] };
const PROVIDER: Record<string, string> = { google: "Google", github: "GitHub" };

export function SettingsPage() {
  const { say, fail } = useWorkspace();
  const router = useRouter();
  const { data, error, mutate } = useSWR<Profile, Error>("/api/me", api);
  return (
    <Page title="Settings">
      {!data ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : (
        <div className="max-w-xl space-y-5">
          <Panel title="Profile">
            <form
              className="space-y-4 p-4"
              onSubmit={async (event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get("name");
                try {
                  await mutate(api<Profile>("/api/me", { method: "PATCH", body: { name } }), { revalidate: false });
                  router.refresh();
                  say("Profile saved");
                } catch (problem) {
                  fail(problem);
                }
              }}
            >
              <Field label="Name">
                <Input name="name" required maxLength={80} defaultValue={data.name} autoComplete="name" />
              </Field>
              <Field
                label="Email"
                hint={data.providers.length > 0 && `Connected to ${data.providers.map((id) => PROVIDER[id]).join(" and ")}.`}
              >
                <Input value={data.email} readOnly disabled />
              </Field>
              <Button type="submit">Save profile</Button>
            </form>
          </Panel>
          <Password hasPassword={data.hasPassword} onSaved={() => mutate()} />
        </div>
      )}
    </Page>
  );
}

function Password({ hasPassword, onSaved }: { hasPassword: boolean; onSaved: () => void }) {
  const { say } = useWorkspace();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Panel title={hasPassword ? "Change password" : "Set a password"}>
      <form
        className="space-y-4 p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          setBusy(true);
          setError("");
          try {
            await api("/api/me/password", { method: "POST", body: Object.fromEntries(new FormData(form)) });
            form.reset();
            onSaved();
            say("Password saved. Your other devices are signed out.");
          } catch (problem) {
            setError(messageOf(problem));
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormError>{error}</FormError>
        {hasPassword && (
          <Field label="Current password">
            <Input type="password" name="current" required autoComplete="current-password" />
          </Field>
        )}
        <Field label="New password" hint="At least 8 characters. This signs you out everywhere else.">
          <Input type="password" name="next" required minLength={8} autoComplete="new-password" />
        </Field>
        <Button type="submit" busy={busy}>
          Save password
        </Button>
      </form>
    </Panel>
  );
}
