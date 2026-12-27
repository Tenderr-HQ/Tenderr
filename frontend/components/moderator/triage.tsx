"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast, reportFailure } from "@/lib/toast";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { getFlagQueue, getReportQueue, setContentStatus } from "@/lib/api/moderation";
import type { ContentStatus, ContentType, ModerationFlagDto, ReportDto } from "@/lib/api/types";

const types: ContentType[] = ["post", "comment", "message", "user"];

export default function ContentTriage() {
  const params = useParams<{ type: string; id: string }>();
  const router = useRouter();
  const type = params.type as ContentType;
  const id = params.id;
  const [flags, setFlags] = useState<ModerationFlagDto[]>([]);
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [choice, setChoice] = useState<ContentStatus | null>(null);
  const dialog = useDialogFocus<HTMLElement>(!!choice);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getFlagQueue(), getReportQueue()]).then(([flagData, reportData]) => {
      if (!active) return;
      setFlags(flagData.results.filter((item) => item.content_type === type && item.object_id === id));
      setReports(reportData.results.filter((item) => item.content_type === type && item.object_id === id));
    }).catch((cause: unknown) => { if (active) reportFailure(setError, cause instanceof Error ? cause.message : "Could not load moderation records."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, id]);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => router.replace("/moderator/queue/"), 900);
    return () => window.clearTimeout(timer);
  }, [done, router]);

  async function decide() {
    if (done || !choice || busy || (choice === "removed" && !note.trim())) return;
    setBusy(true); setError("");
    try {
      await setContentStatus(type, id, { status: choice, note: note.trim(), auto_resolve: true });
      window.dispatchEvent(new Event("moderation:refresh-counts"));
      toast.success("Moderation decision saved.");
      setDone(true);
      setChoice(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Could not save the moderation decision."); }
    finally { setBusy(false); }
  }

  if (!types.includes(type)) return <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">Unsupported content type.</p>;
  return <div className="mx-auto max-w-4xl">
    <Link href="/moderator/queue/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-violet-600"><ArrowLeft size={16}/> Back to queue</Link>
    <div className="mt-5"><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-600">Content triage</p><h1 className="mt-2 text-2xl font-bold">{type} review</h1><p className="mt-1 break-all font-mono text-xs text-slate-500">Content ID: {id}</p></div>
    {error && <button type="button" className="my-4 font-semibold text-purple-500 underline" onClick={() => window.location.reload()}>Try again</button>}
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111722]"><h2 className="font-bold">Content information</h2>{loading ? <p className="mt-3 text-sm text-slate-500">Loading queue records…</p> : <><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{flags[0]?.content_preview || reports[0]?.content_preview || "Full content is not available through the current moderation API."}</p><dl className="mt-4 grid gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-800 sm:grid-cols-2"><div><dt className="text-slate-500">Content type</dt><dd className="mt-1 font-semibold capitalize">{type}</dd></div><div><dt className="text-slate-500">Author</dt><dd className="mt-1 font-semibold">{type === "user" ? "User report target; full author fields unavailable" : "Author identity unavailable in the moderation queue response"}</dd></div><div><dt className="text-slate-500">Creation date</dt><dd className="mt-1">Unavailable from queue response</dd></div><div><dt className="text-slate-500">Moderation status</dt><dd className="mt-1">Unavailable from queue response</dd></div></dl></>}</section>
    <section className="mt-5 grid gap-5 md:grid-cols-2"><RecordList title="Flags" flags={flags}/><ReportList reports={reports}/></section>
    {!loading && <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111722]"><h2 className="font-bold">Decision</h2><p className="mt-1 text-sm text-slate-500">Every action is confirmed and recorded with the optional note below. Remove requires a note.</p><textarea aria-label="Moderation note" required={choice === "removed"} value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={3} placeholder="Moderation note" className="mt-4 w-full rounded-xl border border-slate-200 bg-transparent p-3 text-sm outline-none focus:border-violet-500 dark:border-slate-700"/><div className="mt-3 flex flex-wrap gap-2">{(["approved", "flagged", "removed"] as ContentStatus[]).map((status) => <button key={status} onClick={() => setChoice(status)} className={`rounded-lg px-4 py-2 text-sm font-bold capitalize ${status === "removed" ? "bg-red-600 text-white hover:bg-red-700" : "bg-violet-600 text-white hover:bg-violet-700"}`}>{status === "removed" ? "Remove" : status === "approved" ? "Approve" : "Flag"}</button>)}</div></section>}
    {choice && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"><section ref={dialog} tabIndex={-1} onKeyDown={event => { if (!busy && event.key === "Escape") setChoice(null); }} role="alertdialog" aria-modal="true" aria-labelledby="triage-confirm-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#111722]"><h2 id="triage-confirm-title" className="text-lg font-bold">Confirm {choice}?</h2><p className="mt-2 text-sm text-slate-500">{choice === "approved" ? "This content will become visible." : choice === "flagged" ? "This content will remain hidden." : "This content will be hidden and the decision logged."}</p><div className="mt-5 flex justify-end gap-2"><button onClick={() => setChoice(null)} disabled={busy} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-500">Cancel</button><button onClick={() => void decide()} disabled={busy || (choice === "removed" && !note.trim())} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle size={15} className="animate-spin"/>}Confirm</button></div></section></div>}
  </div>;
}

function RecordList({ title, flags }: { title: string; flags: ModerationFlagDto[] }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111722]"><h2 className="font-bold">{title} <span className="text-slate-400">({flags.length})</span></h2>{flags.length ? <ul className="mt-3 space-y-3">{flags.map((item) => <li key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900"><div className="flex justify-between gap-2"><span className="font-bold capitalize">{item.severity_label || item.severity}</span><RelativeTimestamp value={item.created_at} className="text-xs text-slate-500 dark:text-slate-400" /></div><p className="mt-1">{item.reason}</p><p className="mt-1 text-xs text-slate-500">{item.source} · score {item.score ?? "unavailable"}</p></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No matching flags in the available queue response.</p>}</section>;
}
function ReportList({ reports }: { reports: ReportDto[] }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111722]"><h2 className="font-bold">Reports <span className="text-slate-400">({reports.length})</span></h2>{reports.length ? <ul className="mt-3 space-y-3">{reports.map((item) => <li key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900"><div className="flex justify-between gap-2"><span className="font-bold capitalize">{item.reason.replace("_", " ")}</span><RelativeTimestamp value={item.created_at} className="text-xs text-slate-500 dark:text-slate-400" /></div>{item.details && <p className="mt-1">{item.details}</p>}</li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No matching reports in the available queue response.</p>}</section>;
}
