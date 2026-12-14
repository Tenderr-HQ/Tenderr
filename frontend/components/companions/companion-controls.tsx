"use client";

import { toast } from "sonner";

import { useRef, useState } from "react";
import {
  cancelCompanionRequest,
  readCompanionConflict,
  respondToCompanion,
  sendCompanionRequest,
} from "@/lib/api/accounts";
import { ApiError } from "@/lib/api/errors";
import type { PublicUserDto } from "@/lib/api/types";

type Relationship = NonNullable<PublicUserDto["companion_status"]>;
type Action = "send" | "accept" | "decline" | "cancel";

const button = "rounded-xl border border-theme px-3 py-2 text-sm font-semibold transition hover:border-purple-500 disabled:opacity-50";
const primary = `${button} border-transparent bg-purple-600 text-white hover:bg-purple-700`;

export default function CompanionControls({ username, relationship, onResolved }: {
  username: string;
  relationship?: Relationship | null;
  onResolved?: () => void;
}) {
  const [current, setCurrent] = useState(relationship ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function run(action: Action) {
    if (lock.current || (action === "send" ? current : current?.status !== "pending")) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "send") {
        const result = await sendCompanionRequest(username);
        if (!Number.isSafeInteger(result.id) || result.id < 1 || result.status !== "pending" || !result.initiated_by_me) {
          throw new Error("Unexpected request response.");
        }
        setCurrent(result);
        toast.success("Companion request sent.");
        return;
      }

      if (!current) return;
      if (action === "cancel") {
        await cancelCompanionRequest(current.id);
        setCurrent(null);
        toast.success("Companion request cancelled.");
      } else {
        const result = await respondToCompanion(current.id, action);
        if (result.id !== current.id || result.status !== (action === "accept" ? "accepted" : "declined")) {
          throw new Error("Unexpected response to the companion request.");
        }
        setCurrent(result);
        toast.success(action === "accept" ? "Companion request accepted." : "Companion request declined.");
        onResolved?.();
      }
    } catch (error) {
      const conflict = action === "send" ? readCompanionConflict(error) : null;
      if (conflict) {
        setCurrent(conflict);
        return;
      }
      setError(error instanceof ApiError && error.status < 500
        ? error.message
        : "Unable to update this companion request. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {!current && <button type="button" className={primary} disabled={busy} onClick={() => void run("send")}>{busy ? "Sending…" : "Send companion request"}</button>}
      {current?.status === "pending" && current.initiated_by_me && <>
        <span role="status" className="text-sm text-muted">Request sent</span>
        <button type="button" className={button} disabled={busy} onClick={() => void run("cancel")}>{busy ? "Cancelling…" : "Cancel request"}</button>
      </>}
      {current?.status === "pending" && !current.initiated_by_me && <>
        <button type="button" className={primary} disabled={busy} onClick={() => void run("accept")}>Accept request</button>
        <button type="button" className={button} disabled={busy} onClick={() => void run("decline")}>Decline</button>
      </>}
      {current?.status === "accepted" && <span role="status" className="rounded-full bg-purple-500/10 px-3 py-1 text-sm font-semibold text-purple-500">Companion</span>}
      {current?.status === "declined" && <span role="status" className="text-sm text-muted">Request declined</span>}
    </div>
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
  </div>;
}
