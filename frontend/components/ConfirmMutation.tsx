"use client";

import { useRef, useState } from "react";
import ViewportModal from "@/components/ui/ViewportModal";
import { rateMessage } from "@/lib/api/rate-limit";

export default function ConfirmMutation({ action, title, description, run, disabled, onMissing }: {
  action: string;
  title: string;
  description: string;
  run: () => Promise<void>;
  disabled?: boolean;
  onMissing?: () => void;
}) {
  const trigger = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { if (!lock.current) setOpen(false); };
  async function confirm() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await run();
      setOpen(false);
    } catch (cause) {
      const status = (cause as { status?: number } | null)?.status;
      if (status === 404) onMissing?.();
      setError(status === 403 ? "You do not have permission to do this."
        : status === 404 ? "This item is no longer available."
        : status === 429 ? rateMessage : "Could not confirm this change. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return <div ref={trigger} className="inline-block">
    <button type="button" disabled={disabled} className="min-h-10 px-2 text-sm font-semibold text-red-600 dark:text-red-400"
      onClick={() => { setError(""); setOpen(true); }}>{action}</button>
    {open && <ViewportModal trigger={trigger} label="Close confirmation" dismiss={close}>
      <section role="dialog" aria-modal="true" aria-label={title} aria-busy={busy}
        onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); close(); } }}
        className="relative max-h-[85dvh] w-[min(26rem,92vw)] overflow-auto rounded-2xl border border-theme bg-surface p-5 text-left text-foreground shadow-xl">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="my-4 text-sm text-muted">{description}</p>
        {error && <p role="alert" className="mb-3 text-sm">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" disabled={busy} className="min-h-11 px-3" onClick={close}>Cancel</button>
          <button type="button" disabled={busy} className="min-h-11 rounded-xl bg-red-700 px-4 text-white" onClick={confirm}>
            {busy ? "Please wait..." : action}
          </button>
        </div>
      </section>
    </ViewportModal>}
  </div>;
}
