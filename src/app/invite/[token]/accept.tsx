"use client";

import { useState } from "react";
import { api, messageOf } from "@/components/client";
import { Button, FormError } from "@/components/ui";

export function AcceptInvite({ token, email }: { token: string; email: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <FormError>{error}</FormError>
      <Button
        busy={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await api("/api/invites/accept", { method: "POST", body: { token } });
            location.assign("/dashboard");
          } catch (problem) {
            setError(messageOf(problem));
            setBusy(false);
          }
        }}
      >
        Join as {email}
      </Button>
      <button
        type="button"
        className="block text-sm text-muted hover:text-ink"
        onClick={async () => {
          try {
            await api("/api/auth/logout", { method: "POST" });
            location.assign(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
          } catch (problem) {
            setError(messageOf(problem));
          }
        }}
      >
        Use a different account
      </button>
    </div>
  );
}
