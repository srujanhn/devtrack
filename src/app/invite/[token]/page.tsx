import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvite } from "./accept";
import { Logo } from "@/components/shell";
import { ROLE_INFO } from "@/lib/constants";
import { currentUser } from "@/lib/current";
import { previewInvite } from "@/services/teams";

export const metadata: Metadata = { title: "Join a team", referrer: "no-referrer" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, user] = await Promise.all([previewInvite(token), currentUser()]);
  const next = `?next=${encodeURIComponent(`/invite/${token}`)}`;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
      <Logo />
      <div className="rounded-xl border bg-surface p-6">
        {!invite ? (
          <>
            <h1 className="text-xl font-semibold tracking-tight">This invite doesn&apos;t work anymore</h1>
            <p className="mt-2 text-sm text-muted">
              It was already used, cancelled or is more than 7 days old. Ask for a new link.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight">Join {invite.team}</h1>
            <p className="mt-2 mb-6 text-sm text-muted">
              {invite.inviter ?? "Someone"} invited you as {ROLE_INFO[invite.role].label.toLowerCase()}.{" "}
              {invite.email && `Use an account with the email ${invite.email}.`}
            </p>
            {user ? (
              <AcceptInvite token={token} email={user.email} />
            ) : (
              <div className="flex flex-wrap gap-3">
                <Link
                  href={`/register${next}`}
                  className="inline-flex h-9 items-center rounded-md bg-accent px-3.5 text-sm font-medium text-accent-ink"
                >
                  Create an account
                </Link>
                <Link
                  href={`/login${next}`}
                  className="inline-flex h-9 items-center rounded-md border px-3.5 text-sm font-medium hover:bg-sunken"
                >
                  Sign in
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
