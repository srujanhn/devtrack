"use client";
import { cx } from "@/lib/cx";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, messageOf, useProjects, type Project } from "@/components/client";
import { Button, Empty, Field, FormError, Input, LoadState, Modal, Page, Textarea } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

export function Projects() {
  const { team, canWork } = useWorkspace();
  const { data, error, mutate } = useProjects(team.id);
  const [creating, setCreating] = useState(false);
  const button = canWork && (
    <Button variant="secondary" onClick={() => setCreating(true)}>
      <Plus size={16} aria-hidden />
      New project
    </Button>
  );
  return (
    <Page title="Projects" actions={button}>
      {!data ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : data.projects.length === 0 ? (
        <div className="rounded-lg border bg-surface">
          <Empty title="No projects yet">
            A project holds a board of tasks, for example a website or an app.
            {canWork ? " Create one to get going." : " Ask a team admin to create one."}
          </Empty>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className={cx(
                  "flex h-full flex-col rounded-lg border bg-surface p-4 hover:border-muted/50",
                  project.archived && "opacity-65",
                )}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="truncate font-semibold">{project.name}</span>
                  <span className="font-mono text-xs text-muted">{project.archived ? "Archived" : project.key}</span>
                </span>
                <span className="mt-1.5 mb-4 line-clamp-2 text-sm text-muted">
                  {project.description || "No description"}
                </span>
                <span className="mt-auto text-sm text-muted tabular-nums">
                  {project.total === 0 ? "No tasks yet" : `${project.done} of ${project.total} tasks done`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {creating && <NewProject onClose={() => setCreating(false)} />}
    </Page>
  );
}

/** "Mobile app" suggests MA, "Website" suggests WEB. */
function suggestKey(name: string) {
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
  const key = words.length > 1 ? words.map((word) => word[0]).join("") : (words[0] ?? "").slice(0, 3);
  return key.replace(/^[0-9]+/, "").slice(0, 6);
}

function NewProject({ onClose }: { onClose: () => void }) {
  const { team } = useWorkspace();
  const router = useRouter();
  const [name, setName] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="New project" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setBusy(true);
          setError("");
          try {
            const project = await api<Project>(`/api/teams/${team.id}/projects`, {
              method: "POST",
              body: Object.fromEntries(form),
            });
            router.push(`/projects/${project.id}`);
          } catch (problem) {
            setError(messageOf(problem));
            setBusy(false);
          }
        }}
      >
        <FormError>{error}</FormError>
        <Field label="Name">
          <Input name="name" required maxLength={80} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Key" hint={`Goes in front of task numbers, like ${key || suggestKey(name) || "WEB"}-12.`}>
          <Input
            name="key"
            required
            maxLength={6}
            className="w-32! font-mono uppercase"
            value={key ?? suggestKey(name)}
            onChange={(event) => setKey(event.target.value)}
          />
        </Field>
        <Field label="Description">
          <Textarea name="description" maxLength={2000} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            Create project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
