"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type Status } from "@/lib/constants";
import { api, messageOf, useMembers, useProjects } from "./client";
import { Button, Empty, Field, FormError, Input, LoadState, Modal, Select, Textarea } from "./ui";
import { useWorkspace } from "./workspace";

export function NewTask({
  onClose,
  status = "todo",
  dueDate = "",
}: {
  onClose: () => void;
  status?: Status;
  dueDate?: string;
}) {
  const { team, say } = useWorkspace();
  const { projectId: openProject } = useParams<{ projectId?: string }>();
  const { data, error: loadError, mutate } = useProjects(team.id);
  const { data: people } = useMembers(team.id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const projects = data?.projects.filter((project) => !project.archived);

  async function submit(form: FormData) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/projects/${form.get("project")}/tasks`, {
        method: "POST",
        body: {
          title: form.get("title"),
          description: form.get("description"),
          status: form.get("status"),
          priority: form.get("priority"),
          assigneeId: form.get("assignee") || null,
          dueDate: form.get("dueDate") || null,
        },
      });
      say("Task created");
      onClose();
    } catch (problem) {
      setError(messageOf(problem));
      setBusy(false);
    }
  }

  return (
    <Modal title="New task" onClose={onClose}>
      {!projects ? (
        <LoadState error={loadError} retry={() => mutate()} />
      ) : projects.length === 0 ? (
        <Empty title="Create a project first">
          Every task belongs to a project.{" "}
          <Link href="/projects" onClick={onClose} className="font-medium text-accent underline underline-offset-4">
            Go to projects
          </Link>
        </Empty>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(new FormData(event.currentTarget));
          }}
        >
          <FormError>{error}</FormError>
          <Field label="Title">
            <Input name="title" required maxLength={200} autoFocus />
          </Field>
          <Field label="Description">
            <Textarea name="description" maxLength={10000} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Project">
              <Select name="project" defaultValue={openProject}>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assignee">
              <Select name="assignee" defaultValue="">
                <option value="">Nobody yet</option>
                {people?.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select name="status" defaultValue={status}>
                {STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_LABEL[value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority">
              <Select name="priority" defaultValue="medium">
                {PRIORITIES.map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABEL[value]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Due date">
              <Input type="date" name="dueDate" defaultValue={dueDate} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" busy={busy}>
              Create task
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
