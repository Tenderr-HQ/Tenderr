"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast, reportFailure } from "@/lib/toast";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Eye, Flag, LoaderCircle, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { getFlagQueue, getReportQueue, setContentStatus } from "@/lib/api/moderation";
import type { ContentStatus, ContentType, ModerationFlagDto, ReportDto, Severity } from "@/lib/api/types";
import { ApiError } from "@/lib/api/errors";

type QueueMode = "all" | "flags" | "reports";
type Decision = { type: ContentType; id: string; status: ContentStatus; title: string };
const severityRank: Record<Severity, number> = { critical: 0, medium: 1, low: 2 };

export default function ModerationQueue({ mode = "all" }: { mode?: QueueMode }) {
  const [flags, setFlags] = useState<ModerationFlagDto[]>([]);
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [flagCount, setFlagCount] = useState(0);
  const [reportCount, setReportCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [contentType, setContentType] = useState<ContentType | "all">("all");
  const [decision, setDecision] = useState<Decision | null>(null);
  const dialog = useDialogFocus<HTMLElement>(!!decision);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [exiting, setExiting] = useState<string[]>([]);

  const pending = useRef<AbortController | null>(null);
  const exitTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!loading && !error) {
      window.dispatchEvent(new CustomEvent("moderation:queue-counts", {
        detail: { flags: flagCount, reports: reportCount },
      }));
    }
  }, [flagCount, reportCount, loading, error]);

  const refresh = useCallback(async (silent = false) => {
    if (pending.current || (silent && document.hidden)) return;
    const controller = new AbortController();
    pending.current = controller;
    if (!silent) setLoading(true);
    try {
      const [flagData, reportData] = await Promise.all([getFlagQueue(controller.signal), getReportQueue(controller.signal)]);
      if (controller.signal.aborted) return;
      setError("");
      setFlags(flagData.results);
      setReports(reportData.results);
      setFlagCount(flagData.count);
      setReportCount(reportData.count);
    } catch {
      if (!controller.signal.aborted && !silent) reportFailure(setError, "Could not load the moderation queues.");
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(true), 300_000);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(exitTimer.current);
      window.clearInterval(timer);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  const shownFlags = useMemo(() => flags.filter((item) => (severity === "all" || item.severity === severity) && (contentType === "all" || item.content_type === contentType)).sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [flags, severity, contentType]);
  const shownReports = useMemo(() => reports.filter((item) => contentType === "all" || item.content_type === contentType).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [reports, contentType]);

  async function submitDecision() {
    if (!decision || busy || exiting.length > 0 || (decision.status === "removed" && !note.trim())) return;
    setBusy(true);
    try {
      await setContentStatus(decision.type, decision.id, { status: decision.status, note: note.trim(), auto_resolve: true });
      pending.current?.abort();
      setLoading(false);
      const exitFlagIds = flags.filter((item) => item.content_type === decision.type && item.object_id === decision.id).map((item) => `flag-${item.id}`);
      const exitReportIds = reports.filter((item) => item.content_type === decision.type && item.object_id === decision.id).map((item) => `report-${item.id}`);
      setExiting([...exitFlagIds, ...exitReportIds]);
      exitTimer.current = window.setTimeout(() => {
        setFlags((items) => items.filter((item) => !(item.content_type === decision.type && item.object_id === decision.id)));
        setReports((items) => items.filter((item) => !(item.content_type === decision.type && item.object_id === decision.id)));
        setFlagCount((n) => Math.max(0, n - exitFlagIds.length));
        setReportCount((n) => Math.max(0, n - exitReportIds.length));
        setExiting([]);
      }, 300);
      toast.success(`${decision.title} decision saved.`);
      setDecision(null); setNote("");
    } catch (cause) {
      toast.error(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : "The moderation decision failed.");
    } finally { setBusy(false); }
  }

  const title = mode === "flags" ? "Flag queue" : mode === "reports" ? "Report queue" : "Moderation queue";
  const intro = mode === "flags" ? "Review content flagged by automated safety checks." : mode === "reports" ? "Review content reported by the Ornder community." : "Review content that needs a moderator’s attention.";
  return <div>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-600">Moderator workspace</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1><p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">{intro}</p></div><button onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"><RefreshCw size={16}/> Refresh</button></div>

    {mode === "all" && <div className="mt-7 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">{[["/moderator/queue/", "All"], ["/moderator/queue/flags/", `Flags · ${flagCount}`], ["/moderator/queue/reports/", `Reports · ${reportCount}`]].map(([href, label]) => <Link key={href} href={href} className="border-b-2 border-transparent px-3 py-3 text-sm font-semibold text-slate-500 hover:border-violet-500 hover:text-violet-600">{label}</Link>)}</div>}

    <section className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111722]"><span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">Filters</span>{mode !== "reports" && <select aria-label="Filter by severity" value={severity} onChange={(event) => setSeverity(event.target.value as Severity | "all")} className="rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-700"><option value="all">All severities</option><option value="critical">Critical</option><option value="medium">Medium</option><option value="low">Low</option></select>}<select aria-label="Filter by content type" value={contentType} onChange={(event) => setContentType(event.target.value as ContentType | "all")} className="rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-700"><option value="all">All content types</option>{(["post", "comment", "message", "user"] as ContentType[]).map((type) => <option key={type} value={type}>{type}</option>)}</select><span className="ml-auto text-xs text-slate-500">{mode === "reports" ? reportCount : mode === "flags" ? flagCount : flagCount + reportCount} unresolved items</span></section>

    {error && <div className="mt-5"><button onClick={() => void refresh()} className="font-semibold underline">Retry</button></div>}
    {loading ? <div className="mt-6 grid gap-4">{[0,1,2].map((n) => <div key={n} className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111722]"/>)}</div> : <div className="mt-5 grid gap-4">
      {mode !== "reports" && shownFlags.map((item) => <article key={`flag-${item.id}`} data-exiting={exiting.includes(`flag-${item.id}`)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 data-[exiting=true]:-translate-y-2 data-[exiting=true]:opacity-0 dark:border-slate-800 dark:bg-[#111722]"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${item.severity === "critical" ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : item.severity === "medium" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"}`}>{item.severity_label || item.severity}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize dark:bg-slate-800">{item.content_type}</span>{flags.filter((candidate) => candidate.content_type === item.content_type && candidate.object_id === item.object_id).length > 1 && <span className="text-xs text-slate-500">{flags.filter((candidate) => candidate.content_type === item.content_type && candidate.object_id === item.object_id).length} associated flags</span>}<RelativeTimestamp value={item.created_at} className="text-xs text-slate-500 dark:text-slate-400" /></div><span className="text-xs text-slate-500">{item.source.replace("_", " ")}{item.score !== null && ` · score ${item.score}`}</span></div><h2 className="mt-3 font-semibold">{item.reason}</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{item.content_preview || "No preview was provided."}</p><div className="mt-4 flex flex-wrap items-center gap-2"><Link href={`/moderator/content/${item.content_type}/${item.object_id}/`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Eye size={15}/> View full</Link><DecisionButton icon={<Check size={15}/>} label="Approve" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "approved", title: "Approval" }); }}/><DecisionButton icon={<Flag size={15}/>} label="Flag" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "flagged", title: "Flag" }); }}/><DecisionButton danger icon={<Trash2 size={15}/>} label="Remove" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "removed", title: "Removal" }); }}/></div></article>)}
      {mode !== "flags" && shownReports.map((item) => <article key={`report-${item.id}`} data-exiting={exiting.includes(`report-${item.id}`)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 data-[exiting=true]:-translate-y-2 data-[exiting=true]:opacity-0 dark:border-slate-800 dark:bg-[#111722]"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold uppercase text-violet-700 dark:bg-violet-950 dark:text-violet-300">Report</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize dark:bg-slate-800">{item.content_type}</span><RelativeTimestamp value={item.created_at} className="text-xs text-slate-500 dark:text-slate-400" /></div><h2 className="mt-3 font-semibold capitalize">{item.reason.replace("_", " ")}</h2>{item.details && <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{item.details}</p>}<p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{item.content_preview || "No preview was provided."}</p><div className="mt-4 flex flex-wrap items-center gap-2"><Link href={`/moderator/content/${item.content_type}/${item.object_id}/`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"><Eye size={15}/> View full</Link><DecisionButton icon={<Check size={15}/>} label="Approve" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "approved", title: "Approval" }); }}/><DecisionButton icon={<Flag size={15}/>} label="Flag" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "flagged", title: "Flag" }); }}/><DecisionButton danger icon={<Trash2 size={15}/>} label="Remove" onClick={() => { setNote(""); setDecision({ type: item.content_type, id: item.object_id, status: "removed", title: "Removal" }); }}/></div></article>)}
      {!loading && !error && ((mode === "flags" && shownFlags.length === 0) || (mode === "reports" && shownReports.length === 0) || (mode === "all" && shownFlags.length + shownReports.length === 0)) && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111722]"><div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-600"><ShieldCheck/></div><h2 className="mt-4 text-lg font-bold">You’re all caught up</h2><p className="mt-1 text-sm text-slate-500">There are no items matching these filters.</p></div>}
    </div>}

    {decision && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4" role="presentation"><section ref={dialog} tabIndex={-1} onKeyDown={event => { if (event.key === "Escape" && !busy) setDecision(null); }} role="alertdialog" aria-modal="true" aria-labelledby="moderation-decision-title" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111722]"><h2 id="moderation-decision-title" className="text-lg font-bold">Confirm {decision.status} decision</h2><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{decision.status === "approved" ? "This content will become visible to the community." : decision.status === "flagged" ? "This content will remain hidden for further review." : "This content will be hidden, and the reason will be recorded in the moderation log."} Related flags and reports will be resolved.</p><label className="mt-4 block text-sm font-semibold">Moderation note {decision.status === "removed" ? <span className="text-red-600">(required)</span> : <span className="font-normal text-slate-500">(optional)</span>}<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={3} className="mt-2 w-full rounded-xl border border-slate-200 bg-transparent p-3 text-sm outline-none focus:border-violet-500 dark:border-slate-700" placeholder="Add an audit note"/></label><div className="mt-5 flex justify-end gap-2"><button disabled={busy} onClick={() => setDecision(null)} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-500/10">Cancel</button><button disabled={busy || exiting.length > 0 || (decision.status === "removed" && !note.trim())} onClick={() => void submitDecision()} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-50">{busy && <LoaderCircle size={15} className="animate-spin"/>}Confirm decision</button></div></section></div>}
  </div>;
}

function DecisionButton({ label, icon, danger = false, onClick }: { label: string; icon: React.ReactNode; danger?: boolean; onClick: () => void }) {
  return <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${danger ? "text-red-600 hover:bg-red-500/10" : "text-slate-700 hover:bg-slate-500/10 dark:text-slate-200"}`}>{icon}{label}</button>;
}
