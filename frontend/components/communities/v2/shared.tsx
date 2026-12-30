"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Heart, HandHeart, Mail } from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { communityError, getNextCommunityPage } from "@/lib/api/communities-v2";
import type { CommunityPostV2 } from "@/lib/api/communities-v2";
import type { AuthorInfo, Paginated } from "@/lib/api/types";
import PostHeader from "@/components/posts/PostHeader";
import AuthorChip from "@/components/identity/author-chip";

export const panel = "rounded-2xl border border-theme bg-surface p-4 sm:p-6";
export const button = "inline-flex min-h-10 items-center justify-center rounded-xl border border-theme px-3 py-2 text-sm font-semibold hover:border-purple-500 disabled:opacity-50";
export const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50";
export const input = "w-full rounded-xl border border-theme bg-surface-elevated px-3 py-2 text-foreground focus:outline-2 focus:outline-purple-500";

export function Loading() {
  return <div role="status" aria-label="Loading" className="space-y-3" ><div className="h-24 animate-pulse rounded-2xl bg-surface-elevated" /><div className="h-16 animate-pulse rounded-2xl bg-surface-elevated" /></div>;
}

export function Feedback({ error, retry }: { error: string; retry?: () => void }) {
  useEffect(() => { if (!retry) toast.error(error); }, [error, retry]);
  return retry ? <button className={button} onClick={retry}>Try again</button> : null;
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
      if (!active) return;
      const message = communityError(error, notFound);
      toast.error(message);
      setResult({ load, error: message });
    });
    return () => { active = false; };
  }, [load, notFound, revision]);
  return { data: result?.load === load ? result.data : undefined, error: result?.load === load ? result.error : undefined, refresh };
}

export function usePaged<T extends { id: number | string }>(load: () => Promise<Paginated<T>>, endpoint: string, notFound?: string) {
  const request = useRequest(load, notFound);
  const [extra, setExtra] = useState<{ base: Paginated<T>; rows: T[]; next: string | null }>();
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
    try {
      const page = await getNextCommunityPage<T>(next, endpoint);
      setExtra({ base, rows: [...(current?.rows ?? []), ...page.results], next: page.next });
    } catch (error) {
      toast.error(communityError(error, notFound));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { ...request, rows, next, more, busy };
}

export function ConfirmAction({ title, description, reason, reasonLabel = "Reason", duration, run, close, notFound }: {
  title: string;
  description?: React.ReactNode;
  reason?: boolean;
  reasonLabel?: string;
  duration?: boolean;
  run: (reason: string, days: number) => Promise<void>;
  close: () => void;
  notFound?: string;
}) {
  const ref = useDialogFocus<HTMLDialogElement>(true);
  const lock = useRef(false);
  const id = useId();
  const [message, setMessage] = useState("");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);

  return createPortal(<dialog ref={ref} aria-labelledby={id} onCancel={event => { event.preventDefault(); if (!lock.current) close(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain w-[calc(100%-2rem)] max-w-md rounded-2xl border border-theme bg-surface p-5 text-foreground backdrop:bg-black/60">
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault();
      event.stopPropagation();
      if (lock.current || (reason && !message.trim())) return;
      lock.current = true;
      setBusy(true);

      try { await run(message.trim(), Number(days)); close(); }
      catch (error) {
        const message = communityError(error, notFound);
        toast.error(message);

      }
      finally { lock.current = false; setBusy(false); }
    }}>
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
      {duration && <label className="block text-sm">Duration in days<input className={input} type="number" min={1} step={1} required value={days} onChange={event => setDays(event.target.value)} /></label>}
      {reason && <label className="block text-sm">{reasonLabel}<textarea className={input} required value={message} onChange={event => setMessage(event.target.value)} /></label>}
      <div className="flex justify-end gap-2"><button type="button" className={button} disabled={busy} onClick={close}>Cancel</button><button className={primary} disabled={busy || (reason && !message.trim())}>{busy ? "Saving…" : title}</button></div>
    </form>
  </dialog>, document.body);
}

export const warningRule = "3 warnings within 7 days results in automatic suspension.";

export function CommunityPostHeader({ post, slug }: { post: CommunityPostV2; slug?: string }) {
  return <PostHeader
    postId={post.id}
    author={post.author_info}
    isAnonymous={post.is_anonymous}
    createdAt={post.created_at}
    postHref={contentHref(post, slug)}
    communityActions={{ pinned: post.is_pinned }}
  />;
}

export function CommunityAuthor({ author, anonymous, createdAt }: { author: AuthorInfo; anonymous: boolean; createdAt: string }) {
  return <div className="flex min-w-0 flex-wrap items-center gap-1.5">
    <AuthorChip className="min-w-0 max-w-full" author={anonymous || author.type === "anonymous" ? { type: "anonymous", display: "Anonymous", clickable: false, username: null, avatar_url: null } : author} />
    <RelativeTimestamp value={createdAt} separator />
  </div>;
}

export function safeUrl(value?: string | null) {
  if (!value) return;
  if (/^\/(?![\/\\])/.test(value) && !/[\r\n\t]/.test(value)) return value;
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

export function Engagement({ post, actions = false, letters = false }: {
  post: CommunityPostV2; actions?: boolean; letters?: boolean;
}) {
  // Feed reactions and letters only accept main-feed IDs.
  return <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
    {actions && <>
      <button type="button" className={button} disabled><Heart size={16} className="mr-1" />Love</button>
      <button type="button" className={button} disabled><HandHeart size={16} className="mr-1" />Me too</button>
      {letters && <button type="button" className={button} disabled><Mail size={16} className="mr-1" />Send letter</button>}
    </>}
    {typeof post.comments_count === "number" && <span>{post.comments_count} comments</span>}
    {actions && <span className="basis-full text-xs">{letters ? "Reactions and letters are" : "Reactions are"} unavailable for community content.</span>}
  </div>;
}

export function ContentLink({ post, slug, children, stretch }: { stretch?: boolean; post: CommunityPostV2; slug?: string; children: React.ReactNode }) {
  return <Link className={stretch ? "after:absolute after:inset-0 hover:text-purple-500" : "hover:text-purple-500"} href={contentHref(post, slug)}>{children}</Link>;
}

export function contentHref(post: CommunityPostV2, slug?: string) {
  const path = `/communities/posts/${encodeURIComponent(post.id)}`;
  const query = new URLSearchParams({ kind: post.kind });
  if (slug) query.set("community", slug);
  else query.set("communityId", post.community);
  const search = `?${query}`;
  return path + search;
}
