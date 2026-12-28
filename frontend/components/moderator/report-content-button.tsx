"use client";

import { toast } from "@/lib/toast";

import { createPortal } from "react-dom";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { useState } from "react";
import { Flag, X } from "lucide-react";
import { submitReport } from "@/lib/api/moderation";
import { ApiError } from "@/lib/api/errors";
import type { ContentType, ReportReason } from "@/lib/api/types";

const reasons: Array<[ReportReason, string]> = [["harassment", "Harassment or bullying"], ["hate", "Hate speech"], ["self_harm", "Self-harm or suicide risk"], ["violence", "Violence or threats"], ["spam", "Spam or scam"], ["misinformation", "Misinformation"], ["other", "Other"]];

export default function ReportContentButton({ type, id }: { type: ContentType; id: string }) {
  const [open, setOpen] = useState(false);
  const dialog = useDialogFocus<HTMLElement>(open);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);

  async function submit() {
    if (!reason || busy) return;
    setBusy(true);
    try { await submitReport({ content_type: type, object_id: id, reason, details: details.trim() }); setReported(true); setOpen(false); toast.success("Report submitted for review."); }
    catch (error) {
      if (error instanceof ApiError && error.status === 409) { setReported(true); setOpen(false); }
      toast.error(error instanceof ApiError && error.status === 409 ? "You already reported this." : error instanceof Error ? error.message : "Could not submit your report.");
    }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" disabled={reported} onClick={() => { setOpen(true); }} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-red-500/10 hover:text-red-600" aria-label={`Report ${type}`}><Flag size={13}/> Report</button>
    {open && createPortal(<div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4"><section ref={dialog} tabIndex={-1} onKeyDown={event => { if (!busy && event.key === "Escape") setOpen(false); }} role="dialog" aria-modal="true" aria-labelledby={`report-${type}-${id}`} className="max-h-full overflow-y-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#111722]"><div className="flex justify-between gap-3"><div><h2 id={`report-${type}-${id}`} className="text-lg font-bold">Report {type}</h2><p className="mt-1 text-sm text-slate-500">Choose the reason that best describes the issue.</p></div><button onClick={() => setOpen(false)} aria-label="Close report dialog" className="h-fit rounded-full p-2 hover:bg-slate-500/10"><X size={17}/></button></div><label className="mt-4 block text-sm font-semibold">Reason<select value={reason} onChange={(event) => setReason(event.target.value as ReportReason | "")} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2.5 text-sm dark:border-slate-700"><option value="">Select a reason</option>{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="mt-3 block text-sm font-semibold">Details <span className="font-normal text-slate-500">(optional)</span><textarea value={details} onChange={(event) => setDetails(event.target.value.slice(0, 1000))} rows={3} maxLength={1000} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-transparent p-3 text-sm dark:border-slate-700"/></label><div className="mt-4 flex justify-end gap-2"><button onClick={() => setOpen(false)} disabled={busy} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-500">Close</button><button onClick={() => void submit()} disabled={!reason || busy || reported} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit report"}</button></div></section></div>, document.body)}
  </>;
}
