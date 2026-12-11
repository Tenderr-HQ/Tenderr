"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ReactionTotal } from "@/components/posts/ReactionEmoji";
import Link from "next/link";
import { createPortal } from "react-dom";
import { communityError, getNextCommunityPage } from "@/lib/api/communities-v2";
import type { CommunityPostV2 } from "@/lib/api/communities-v2";
import type { AuthorInfo, Paginated } from "@/lib/api/types";
import AuthorChip from "@/components/identity/author-chip";

export const panel = "rounded-2xl border border-theme bg-surface p-4 sm:p-6";
export const button = "inline-flex min-h-10 items-center justify-center rounded-xl border border-theme px-3 py-2 text-sm font-semibold hover:border-purple-500 disabled:opacity-50";
export const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50";
export const input = "w-full rounded-xl border border-theme bg-surface-elevated px-3 py-2 text-foreground focus:outline-2 focus:outline-purple-500";

export function Loading() {
  return <div role="status" aria-label="Loading" className="space-y-3" ><div className="h-24 animate-pulse rounded-2xl bg-surface-elevated" /><div className="h-16 animate-pulse rounded-2xl bg-surface-elevated" /></div>;
}

export function Feedback({ error, retry }: { error: string; retry?: () => void }) {
  return <div role="alert" className="rounded-xl border border-red-500/30 p-3 text-sm"><p>{error}</p>{retry && <button className={`${button} mt-2`} onClick={retry}>Try again</button>}</div>;
}

export function useRequest<T>(load: () => Promise<T>, notFound?: string) {
  const [result, setResult] = useState<{ load: typeof load; data?: T; error?: string }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    void load().then(data => {
      if (active) setResult({ load, data });
    }).catch(error => {
      if (active) setResult({ load, error: communityError(error, notFound) });
    });
    return () => { active = false; };
  }, [load, notFound, revision]);
  return { data: result?.load === load ? result.data : undefined, error: result?.load === load ? result.error : undefined, refresh };
}

export function usePaged<T extends { id: number | string }>(load: () => Promise<Paginated<T>>, endpoint: string, notFound?: string) {
  const request = useRequest(load, notFound);
  const [extra, setExtra] = useState<{ base: Paginated<T>; rows: T[]; next: string | null }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const base = request.data;
  const current = extra?.base === base ? extra : undefined;
  const next = current ? current.next : base?.next;
  const rows = [...new Map([...(base?.results ?? []), ...(current?.rows ?? [])].map(row => [row.id, row])).values()];
  async function more() {
    if (!base || !next || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const page = await getNextCommunityPage<T>(next, endpoint);
      setExtra({ base, rows: [...(current?.rows ?? []), ...page.results], next: page.next });
    } catch (error) {
      setError(communityError(error, notFound));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { ...request, rows, next, more, busy, pageError: error };
}

export function ConfirmAction({ title, description, reason, reasonLabel = "Reason", duration, run, close, notFound }: {
  title: string;
  description?: string;
  reason?: boolean;
  reasonLabel?: string;
  duration?: boolean;
  run: (reason: string, days: number) => Promise<void>;
  close: () => void;
  notFound?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const id = useId();
  const [message, setMessage] = useState("");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  return createPortal(<dialog ref={ref} aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!lock.current) close(); }}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-theme bg-surface p-5 text-foreground backdrop:bg-black/60">
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault();
      event.stopPropagation();
      if (lock.current || (reason && !message.trim())) return;
      lock.current = true;
      setBusy(true);
      setError("");
      try { await run(message.trim(), Number(days)); close(); }
      catch (error) { setError(communityError(error, notFound)); }
      finally { lock.current = false; setBusy(false); }
    }}>
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
      {duration && <label className="block text-sm">Duration in days<input className={input} type="number" min={1} step={1} required value={days} onChange={event => setDays(event.target.value)} /></label>}
      {reason && <label className="block text-sm">{reasonLabel}<textarea className={input} required value={message} onChange={event => setMessage(event.target.value)} /></label>}
      {error && <Feedback error={error} />}
      <div className="flex justify-end gap-2"><button type="button" className={button} disabled={busy} onClick={close}>Cancel</button><button className={primary} disabled={busy || (reason && !message.trim())}>{busy ? "Saving…" : title}</button></div>
    </form>
  </dialog>, document.body);
}

export const warningRule = "Three warnings within seven days result in automatic suspension for three months.";

export function CommunityAuthor({ author, anonymous }: { author: AuthorInfo; anonymous: boolean }) {
  return <AuthorChip author={anonymous ? { type: "anonymous", display: "Anonymous", clickable: false, username: null, avatar_url: null } : author} />;
}

export function safeUrl(value?: string | null) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch { return; }
}

export function excerpt(content: string, limit: number) {
  const plain = content.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return plain.length > limit ? `${plain.slice(0, limit)}…` : plain;
}

export function CommunityMedia({ post }: { post: CommunityPostV2 }) {
  const url = safeUrl(post.media_url);
  if (!url) return null;
  if (post.media_type === "video") return <video aria-label="Attached video" controls preload="metadata" src={url} className="w-full rounded-xl" />;
  if (post.media_type === "image") return (
    // eslint-disable-next-line @next/next/no-img-element -- API supplies external media URLs.
    <img loading="lazy" src={url} alt="Attached image" className="w-full rounded-xl" />
  );
  return null;
}

export function Engagement({ post }: { post: CommunityPostV2 }) {
  return <span className="flex flex-wrap gap-4 text-sm text-muted">
    {typeof post.reaction_count === "number" && <ReactionTotal count={post.reaction_count} />}
    {typeof post.comments_count === "number" && <span>{post.comments_count} comments</span>}
  </span>;
}

export function ContentLink({ post, slug, children }: { post: CommunityPostV2; slug?: string; children: React.ReactNode }) {
  const path = `/communities/posts/${encodeURIComponent(post.id)}`;
  const query = new URLSearchParams({ kind: post.kind });
  if (slug) query.set("community", slug);
  else query.set("communityId", post.community);
  const search = `?${query}`;
  return <Link className="hover:text-purple-500" href={path + search}>{children}</Link>;
}

export function relativeDate(value: string) {
  const seconds = Math.round((Date.parse(value) - Date.now()) / 1000);
  if (!Number.isFinite(seconds)) return "";
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(seconds) < 60) return format.format(seconds, "second");
  if (Math.abs(seconds) < 3600) return format.format(Math.round(seconds / 60), "minute");
  if (Math.abs(seconds) < 86400) return format.format(Math.round(seconds / 3600), "hour");
  return format.format(Math.round(seconds / 86400), "day");
}
