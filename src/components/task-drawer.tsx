"use client";

import { Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "@/lib/constants";
import { timeAgo, today } from "@/lib/dates";
import { formatDuration, parseDuration } from "@/lib/duration";
import { describeActivity } from "./activity-text";
import { api, messageOf, paths, useMembers, useProject, useTask, type TaskDetail } from "./client";
import { Avatar, Button, FormError, Input, LoadState, Modal, Select, Textarea } from "./ui";
import { useTaskLink } from "./use-task-link";
import { useWorkspace } from "./workspace";

export function TaskDrawer() {
  const { taskId, closeTask } = useTaskLink();
  return taskId ? <Drawer key={taskId} id={taskId} onClose={closeTask} /> : null;
}

function Drawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: task, error, mutate } = useTask(id);
  return (
    <Modal
      side
      onClose={onClose}
      title={
        task ? (
          <>
            <span className="font-mono text-sm">{task.ref}</span>
            <span className="ml-3 text-sm font-normal text-muted">{task.projectName}</span>
          </>
        ) : (
          "Task"
        )
      }
    >
      {task ? <Details task={task} onClose={onClose} /> : <LoadState error={error} retry={() => mutate()} />}
    </Modal>
  );
}

/** Keeps what is being typed safe from live updates, and saves on leaving the box. */
function useDraft(value: string, save: (next: string) => Promise<void>) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: async () => {
      if (draft !== null && draft.trim() !== value) await save(draft);
      setDraft(null);
    },
  };
}

function Details({ task, onClose }: { task: TaskDetail; onClose: () => void }) {
  const { team, user, canWork, canManage, fail, say } = useWorkspace();
  const { mutate } = useTask(task.id);
  const { data: project } = useProject(task.projectId);
  const { data: people } = useMembers(team.id);
  const [confirming, setConfirming] = useState(false);
  const editable = canWork && project !== undefined && !project.archived;

  async function save(patch: Partial<TaskDetail>) {
    try {
      await mutate(
        async () => {
          await api(paths.task(task.id), { method: "PATCH", body: patch });
          return api<TaskDetail>(paths.task(task.id));
        },
        { optimisticData: { ...task, ...patch }, rollbackOnError: true, revalidate: false },
      );
    } catch (error) {
      fail(error);
    }
  }

  const title = useDraft(task.title, (next) => (next.trim() ? save({ title: next.trim() }) : Promise.resolve()));
  const description = useDraft(task.description, (next) => save({ description: next.trim() }));
  const labels = useDraft(task.labels.join(", "), (next) =>
    save({ labels: next.split(",").map((label) => label.trim()).filter(Boolean) }),
  );
  const estimate = useDraft(task.estimateMinutes ? formatDuration(task.estimateMinutes) : "", (next) => {
    const minutes = parseDuration(next);
    if (minutes === null) {
      fail(new Error('Write the estimate like "3h" or "1h 30m".'));
      return Promise.resolve();
    }
    return save({ estimateMinutes: minutes || null });
  });

  return (
    <div className="space-y-6">
      {project?.archived && (
        <p className="rounded-md bg-sunken px-3 py-2 text-sm text-muted">
          This project is archived, so its tasks can&apos;t be changed.
        </p>
      )}
      <Textarea
        aria-label="Title"
        rows={1}
        maxLength={200}
        readOnly={!editable}
        {...title}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="field-sizing-content -mx-2 min-h-0! w-[calc(100%+1rem)] resize-none border-transparent bg-transparent px-2 text-xl! font-semibold tracking-tight hover:border-line"
      />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        <Property label="Status">
          <Select
            value={task.status}
            disabled={!editable}
            onChange={(event) => save({ status: event.target.value as TaskDetail["status"] })}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABEL[value]}
              </option>
            ))}
          </Select>
        </Property>
        <Property label="Assignee">
          <Select
            value={task.assigneeId ?? ""}
            disabled={!editable}
            onChange={(event) => save({ assigneeId: event.target.value || null })}
          >
            <option value="">Nobody yet</option>
            {people?.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </Property>
        <Property label="Priority">
          <Select
            value={task.priority}
            disabled={!editable}
            onChange={(event) => save({ priority: event.target.value as TaskDetail["priority"] })}
          >
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {PRIORITY_LABEL[value]}
              </option>
            ))}
          </Select>
        </Property>
        <Property label="Due date">
          <Input
            type="date"
            key={task.dueDate}
            defaultValue={task.dueDate ?? ""}
            disabled={!editable}
            onBlur={(event) => {
              const next = event.target.value || null;
              if (next !== task.dueDate) void save({ dueDate: next });
            }}
          />
        </Property>
        <Property label="Estimate">
          <Input placeholder="3h" readOnly={!editable} {...estimate} />
        </Property>
        <Property label="Labels">
          <Input placeholder="bug, api" readOnly={!editable} {...labels} />
        </Property>
      </dl>

      <Section title="Description">
        <Textarea
          aria-label="Description"
          placeholder={editable ? "What needs to happen, and how will you know it's done?" : "No description"}
          maxLength={10000}
          readOnly={!editable}
          className="field-sizing-content min-h-24"
          {...description}
        />
      </Section>

      <Section title="Time">
        <p className="mb-3 text-sm text-muted">
          <strong className="font-semibold text-ink">{formatDuration(task.minutesLogged)}</strong> logged
          {task.estimateMinutes ? ` of ${formatDuration(task.estimateMinutes)} estimated` : ""}
          {task.minutesMine > 0 && `, ${formatDuration(task.minutesMine)} by you`}
        </p>
        {editable && <LogTime taskId={task.id} onSaved={() => mutate()} />}
      </Section>

      <Section title="Comments">
        <ul className="mb-4 space-y-4">
          {task.comments.map((comment) => (
            <li key={comment.id} className="group flex gap-3">
              <Avatar name={comment.author ?? "?"} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-medium">{comment.author ?? "Someone who left"}</span>
                  <span className="ml-2 text-xs text-muted">{timeAgo(comment.createdAt)}</span>
                </p>
                <p className="mt-0.5 text-sm leading-relaxed break-words whitespace-pre-wrap">{comment.body}</p>
              </div>
              {canWork && (comment.userId === user.id || canManage) && (
                <button
                  type="button"
                  aria-label="Delete comment"
                  className="self-start rounded p-1 text-muted hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  onClick={async () => {
                    try {
                      await api(`/api/tasks/${task.id}/comments/${comment.id}`, { method: "DELETE" });
                      await mutate();
                    } catch (error) {
                      fail(error);
                    }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {editable ? (
          <CommentForm taskId={task.id} onSaved={() => mutate()} />
        ) : (
          task.comments.length === 0 && <p className="text-sm text-muted">No comments.</p>
        )}
      </Section>

      <Section title="History">
        <ul className="space-y-1.5 text-sm text-muted">
          {task.activity.map((item) => (
            <li key={item.id}>
              <span className="text-ink">{item.actor ?? "Someone who left"}</span> {describeActivity(item, false)},{" "}
              {timeAgo(item.createdAt)}
            </li>
          ))}
        </ul>
      </Section>

      {editable && (task.createdBy === user.id || canManage) && (
        <div className="border-t pt-4">
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-sm">Delete {task.ref} with its comments and logged time?</p>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  try {
                    await api(paths.task(task.id), { method: "DELETE" });
                    say(`${task.ref} deleted`);
                    onClose();
                  } catch (error) {
                    fail(error);
                  }
                }}
              >
                Delete task
              </Button>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirming(true)}>
              <Trash2 size={15} aria-hidden />
              Delete task
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

const Property = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block min-w-0">
    <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
    {children}
  </label>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-2 text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

function LogTime({ taskId, onSaved }: { taskId: string; onSaved: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const minutes = parseDuration(String(data.get("time")));
        if (!minutes) return setError('Write the time like "2h", "45m" or "1h 30m".');
        setBusy(true);
        setError("");
        try {
          await api(`/api/tasks/${taskId}/time`, { method: "POST", body: { date: data.get("date"), minutes } });
          form.reset();
          onSaved();
        } catch (problem) {
          setError(messageOf(problem));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input name="time" aria-label="Time spent" placeholder="1h 30m" className="w-28!" />
        <Input name="date" type="date" aria-label="Day" defaultValue={today()} required className="w-40!" />
        <Button type="submit" variant="secondary" busy={busy}>
          Log time
        </Button>
      </div>
      <FormError>{error}</FormError>
    </form>
  );
}

function CommentForm({ taskId, onSaved }: { taskId: string; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { fail } = useWorkspace();
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await api(`/api/tasks/${taskId}/comments`, { method: "POST", body: { body: text } });
      setText("");
      onSaved();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <Textarea
        aria-label="Write a comment"
        placeholder="Write a comment"
        value={text}
        maxLength={5000}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void send();
        }}
      />
      <div className={cx("mt-2 flex justify-end", !text && "invisible")}>
        <Button type="submit" busy={busy}>
          Comment
        </Button>
      </div>
    </form>
  );
}
