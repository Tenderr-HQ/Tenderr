"use client";

import { useEffect, useState } from "react";
import { getBlockedUsers, getSessions, toggleBlock } from "@/lib/api/accounts";
import type { BlockItem, SessionItem } from "@/lib/api/types";
import { toast } from "@/lib/toast";

export function AccountRecords({ kind }: { kind: "blocks" | "sessions" }) {
  const [rows, setRows] = useState<(BlockItem | SessionItem)[]>([]);
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const request = kind === "blocks" ? getBlockedUsers : getSessions;
    request(page, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data?.results)) throw Error("Invalid records");
      setRows(previous => {
        const items = new Map(previous.map(row => [row.id, row]));
        for (const row of data.results) items.set(row.id, row);
        return [...items.values()];
      });
      setMore(Boolean(data.next && data.results.length));
      setLoaded(page);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [kind, page, attempt]);

  async function unblock(item: BlockItem) {
    if (saving || !window.confirm("Unblock @" + item.blocked.username + "?")) return;
    setSaving(true);
    try {
      const result = await toggleBlock(item.blocked.username);
      if (result.blocked !== false) throw Error("Block unchanged");
      setRows([]);
      setLoaded(0);
      setPage(1);
      retry(value => value + 1);
      toast.success("Account unblocked.");
    } catch {
      toast.error("Unable to confirm the change. Refresh before trying again.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="mt-6 space-y-4 rounded-2xl border border-theme bg-surface p-5">
    <h2 className="font-semibold">{kind === "blocks" ? "Blocked accounts" : "Recorded sign-ins"}</h2>
    {rows.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-theme pt-3 text-sm">
      {"blocked" in row ? <>
        <span className="break-all">@{row.blocked.username}</span>
        <button disabled={saving || loaded !== page} className="min-h-11 px-2 font-semibold text-purple-500" onClick={() => void unblock(row)}>Unblock</button>
      </> : <div className="min-w-0 break-words">
        <p>{row.device_type || row.user_agent || "Unknown device"}</p>
        <p className="text-muted">{[row.location, row.ip].filter(Boolean).join(" / ")}</p>
        <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>
        {(row.ended_at || row.is_active === false) && <span> (ended)</span>}
      </div>}
    </div>)}
    {failed ? <p role="alert">Unable to load records. <button className="underline" onClick={() => { setFailed(false); retry(value => value + 1); }}>Try again</button></p>
      : loaded !== page ? <p role="status">Loading...</p>
      : more ? <button disabled={saving} className="min-h-11 font-semibold text-purple-500" onClick={() => setPage(page + 1)}>Load more</button>
      : !rows.length && <p role="status">{kind === "blocks" ? "No blocked accounts." : "No recorded sign-ins."}</p>}
  </section>;
}
