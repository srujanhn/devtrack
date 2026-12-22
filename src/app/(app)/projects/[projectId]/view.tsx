"use client";

import { Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Board } from "@/components/board";
import { api, messageOf, paths, useProject, useProjectTasks, type Project } from "@/components/client";
import { Button, Field, FormError, Input, LoadState, Modal, Select, Textarea } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

export function ProjectView({ projectId }: { projectId: string }) {
  const { canWork, canManage } = useWorkspace();
  const { data: project, error: projectError, mutate: reloadProject } = useProject(projectId);
  const { data, error, mutate } = useProjectTasks(projectId);
  const [settings, setSettings] = useState(false);
  const [who, setWho] = useState("");

  if (!project) return <LoadState error={projectError} retry={() => reloadProject()} />;

  const people = [...new Map(data?.tasks.filter((t) => t.assigneeId).map((t) => [t.assigneeId!, t.assigneeName!]))];
  const shown = data?.tasks.filter((task) => !who || (who === "none" ? !task.assigneeId : task.assigneeId === who));
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col pt-6 sm:pt-8">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 px-4 sm:px-8">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
          {project.description && <p className="mt-1 max-w-prose text-sm text-muted">{project.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Select aria-label="Show tasks of" value={who} onChange={(event) => setWho(event.target.value)} className="w-40!">
            <option value="">Everyone</option>
            <option value="none">Unassigned</option>
            {people.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          {canManage && (
            <Button variant="secondary" onClick={() => setSettings(true)}>
              <Settings2 size={16} aria-hidden />
              Edit project
            </Button>
          )}
        </div>
      </header>
      {project.archived && (
        <p className="mx-4 mb-4 rounded-md border bg-surface px-4 py-2.5 text-sm text-muted sm:mx-8">
          This project is archived. You can look around, but not change tasks.
        </p>
      )}
      {!shown ? (
        <LoadState error={error} retry={() => mutate()} />
      ) : (
        <Board projectId={projectId} tasks={shown} readOnly={!canWork || project.archived} />
      )}
      {settings && <ProjectSettings project={project} onClose={() => setSettings(false)} />}
    </div>
  );
}

function ProjectSettings({ project, onClose }: { project: Project; onClose: () => void }) {
  const router = useRouter();
  const { say } = useWorkspace();
  const { mutate } = useProject(project.id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function run(action: () => Promise<unknown>, done: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      done();
    } catch (problem) {
      setError(messageOf(problem));
      setBusy(false);
    }
  }
  const patch = (body: Partial<Project>) => api(paths.project(project.id), { method: "PATCH", body });

  return (
    <Modal title="Edit project" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          void run(() => patch(form), () => {
            void mutate();
            onClose();
          });
        }}
      >
        <FormError>{error}</FormError>
        <Field label="Name">
          <Input name="name" required maxLength={80} defaultValue={project.name} />
        </Field>
        <Field label="Description">
          <Textarea name="description" maxLength={2000} defaultValue={project.description} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" busy={busy}>
            Save changes
          </Button>
        </div>
      </form>
      <div className="mt-6 space-y-3 border-t pt-5">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted">
            {project.archived
              ? "Restore the project to work on it again."
              : "Archiving hides the project's tasks and keeps everything."}
          </p>
          <Button
            variant="secondary"
            busy={busy}
            onClick={() =>
              run(() => patch({ archived: !project.archived }), () => {
                void mutate();
                say(project.archived ? "Project restored" : "Project archived");
                onClose();
              })
            }
          >
            {project.archived ? "Restore" : "Archive"}
          </Button>
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted">
            {confirming
              ? "This deletes every task, comment and logged hour in it. It can't be undone."
              : "Deleting removes the project for good."}
          </p>
          <Button
            variant="danger"
            busy={busy}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              void run(
                () => api(paths.project(project.id), { method: "DELETE" }),
                () => {
                  say("Project deleted");
                  router.replace("/projects");
                },
              );
            }}
          >
            {confirming ? "Delete for good" : "Delete"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
