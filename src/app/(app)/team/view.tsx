"use client";

import { Check, Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import { api, messageOf, paths, useInvites, useMembers, type Member } from "@/components/client";
import { Avatar, Button, Field, FormError, Input, LoadState, Modal, Page, Panel, Select } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { ROLES, ROLE_INFO, type Role } from "@/lib/constants";
import { formatDay, toDay } from "@/lib/dates";
import { canAssignRole } from "@/lib/permissions";

export function TeamPage() {
  const { team, canManage } = useWorkspace();
  const { data, error, mutate } = useMembers(team.id);
  const [inviting, setInviting] = useState(false);
  return (
    <Page
      title={team.name}
      description={data && `${data.members.length} ${data.members.length === 1 ? "person" : "people"}`}
      actions={
        canManage && (
          <Button variant="secondary" onClick={() => setInviting(true)}>
            <UserPlus size={16} aria-hidden />
            Invite people
          </Button>
        )
      }
    >
      <div className="space-y-5">
        <Panel title="Members">
          {!data ? (
            <LoadState error={error} retry={() => mutate()} />
          ) : (
            <ul className="divide-y">
              {data.members.map((member) => (
                <MemberRow key={member.id} member={member} />
              ))}
            </ul>
          )}
        </Panel>
        {canManage && <OpenInvites />}
        {canManage && <TeamSettings />}
      </div>
      {inviting && <Invite onClose={() => setInviting(false)} />}
    </Page>
  );
}

function MemberRow({ member }: { member: Member }) {
  const { team, user, say, fail } = useWorkspace();
  const { mutate } = useMembers(team.id);
  const [confirming, setConfirming] = useState(false);
  const self = member.id === user.id;
  const path = `${paths.members(team.id)}/${member.id}`;
  const roles = ROLES.filter((role) => canAssignRole(team.role, member.role, role));
  const removable = self || canAssignRole(team.role, member.role, null);

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Avatar name={member.name} size={32} />
      <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] text-sm sm:basis-0">
        <p className="truncate font-medium">
          {member.name}
          {self && <span className="font-normal text-muted"> (you)</span>}
        </p>
        <p className="truncate text-muted">{member.email}</p>
      </div>
      {roles.length > 0 ? (
        <Select
          aria-label={`Role of ${member.name}`}
          value={member.role}
          className="w-auto!"
          onChange={async (event) => {
            try {
              await api(path, { method: "PATCH", body: { role: event.target.value } });
              await mutate();
            } catch (error) {
              fail(error);
            }
          }}
        >
          {roles.map((role) => (
            <option key={role} value={role}>
              {ROLE_INFO[role].label}
            </option>
          ))}
        </Select>
      ) : (
        <span className="text-sm text-muted">{ROLE_INFO[member.role].label}</span>
      )}
      {removable && (
        <Button
          variant={confirming ? "danger" : "ghost"}
          onBlur={() => setConfirming(false)}
          onClick={async () => {
            if (!confirming) return setConfirming(true);
            try {
              await api(path, { method: "DELETE" });
              if (self) return location.assign("/dashboard");
              say(`${member.name} was removed`);
              await mutate();
            } catch (error) {
              fail(error);
            }
          }}
        >
          {self ? (confirming ? "Yes, leave" : "Leave") : confirming ? "Yes, remove" : "Remove"}
        </Button>
      )}
    </li>
  );
}

function OpenInvites() {
  const { team, fail } = useWorkspace();
  const { data, mutate } = useInvites(team.id, true);
  if (!data?.invites.length) return null;
  return (
    <Panel title="Open invites">
      <ul className="divide-y">
        {data.invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <p className="min-w-0 flex-1">
              <span className="block truncate font-medium">{invite.email ?? "Anyone with the link"}</span>
              <span className="text-muted">
                Joins as {ROLE_INFO[invite.role].label.toLowerCase()}, works until {formatDay(toDay(new Date(invite.expiresAt)))}
              </span>
            </p>
            <Button
              variant="ghost"
              onClick={async () => {
                try {
                  await api(`${paths.invites(team.id)}/${invite.id}`, { method: "DELETE" });
                  await mutate();
                } catch (error) {
                  fail(error);
                }
              }}
            >
              Cancel invite
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Invite({ onClose }: { onClose: () => void }) {
  const { team, fail } = useWorkspace();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role>("member");
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  if (url) {
    return (
      <Modal title="Invite link" onClose={onClose}>
        <p className="text-sm">
          Send this link to the person you&apos;re inviting. It works once, for 7 days. You won&apos;t see it again after
          closing this window.
        </p>
        <div className="mt-4 flex gap-2">
          <Input aria-label="Invite link" readOnly value={url} onFocus={(event) => event.target.select()} className="font-mono text-xs!" />
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                fail(new Error("Couldn't copy the link. Select it and copy it yourself."));
              }
            }}
          >
            {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Invite people" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = Object.fromEntries(new FormData(event.currentTarget));
          setBusy(true);
          setError("");
          try {
            const invite = await api<{ url: string }>(paths.invites(team.id), { method: "POST", body: form });
            setUrl(invite.url);
          } catch (problem) {
            setError(messageOf(problem));
            setBusy(false);
          }
        }}
      >
        <FormError>{error}</FormError>
        <Field label="Email (optional)" hint="If you fill this in, only an account with this email can use the link.">
          <Input type="email" name="email" autoFocus />
        </Field>
        <Field label="Role" hint={ROLE_INFO[role].description}>
          <Select name="role" value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ROLES.filter((value) => canAssignRole(team.role, null, value)).map((value) => (
              <option key={value} value={value}>
                {ROLE_INFO[value].label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            Create invite link
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function TeamSettings() {
  const { team, say, fail } = useWorkspace();
  const [typed, setTyped] = useState("");
  return (
    <Panel title="Team settings">
      <div className="space-y-5 p-4">
        <form
          className="flex max-w-md items-end gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get("name");
            try {
              await api(`/api/teams/${team.id}`, { method: "PATCH", body: { name } });
              say("Team renamed");
            } catch (error) {
              fail(error);
            }
          }}
        >
          <div className="flex-1">
            <Field label="Team name">
              <Input name="name" required maxLength={60} key={team.name} defaultValue={team.name} />
            </Field>
          </div>
          <Button type="submit" variant="secondary">
            Rename
          </Button>
        </form>
        {team.role === "owner" && (
          <details>
            <summary className="w-fit text-sm font-medium text-danger">Delete this team</summary>
            <form
              className="mt-3 max-w-md space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                try {
                  await api(`/api/teams/${team.id}`, { method: "DELETE" });
                  location.assign("/dashboard");
                } catch (error) {
                  fail(error);
                }
              }}
            >
              <p className="text-sm text-muted">
                This deletes every project, task and logged hour for everyone. It can&apos;t be undone. Type{" "}
                <strong className="text-ink">{team.name}</strong> to confirm.
              </p>
              <div className="flex gap-2">
                <Input aria-label="Team name" value={typed} onChange={(event) => setTyped(event.target.value)} />
                <Button type="submit" variant="danger" disabled={typed !== team.name}>
                  Delete team
                </Button>
              </div>
            </form>
          </details>
        )}
      </div>
    </Panel>
  );
}
