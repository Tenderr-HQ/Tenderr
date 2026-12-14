"use client";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast } from "@/lib/toast";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Ban,
  Copy,
  Flag,
  Info,
  MoreVertical,
  Pin,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { getPublicProfile, toggleBlock } from "@/lib/api/accounts";
import { submitReport } from "@/lib/api/moderation";
import { ApiError } from "@/lib/api/errors";
import type { ReportReason } from "@/lib/api/types";

import { StandWithAction, type StandWithState } from "./StandWith";

export interface PostCardToolsProps {
  standWith: StandWithState;
  postId: string;
  postHref?: string;
  authorUsername?: string;
  isOwnPost?: boolean;
  isAnonymous: boolean;
  category?: string;
  intent?: string;
  community?: string;
  createdAt?: string;
  commentsEnabled?: boolean;
  canArchive?: boolean;
  onArchive?: () => Promise<void>;
  archiveLabel?: string;
  communityActions?: { pin?: () => void; pinned: boolean };
}

export default function PostCardTools({
  postId,
  standWith,
  postHref,
  authorUsername,
  isOwnPost = false,
  category,
  intent,
  community,
  createdAt,
  canArchive = false,
  onArchive,
  archiveLabel = "Delete post",
  communityActions,
}: PostCardToolsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason | "">("");
  const [reportDetails, setReportDetails] = useState("");
  const [reported, setReported] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const reconcile = useEffectEvent(standWith.reconcile);
  const [profileFailed, setProfileFailed] = useState(false);

  // The top layer keeps menus reachable inside horizontally scrolling cards.
  useLayoutEffect(() => {
    const element = popup.current;
    const anchor = menuRef.current;
    if (!element || !anchor) return;
    element.showPopover?.();
    function position() {
      if (!element || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const below = rect.bottom + 4;
      const top = below + element.offsetHeight <= window.innerHeight - 8
        ? below : Math.max(8, rect.top - element.offsetHeight - 4);
      element.style.top = top + "px";
      element.style.left = Math.max(8, Math.min(rect.right, window.innerWidth - 8) - element.offsetWidth) + "px";
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(element);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      element.hidePopover?.();
    };
  }, [menuOpen, infoOpen]);

  useEffect(() => {
    if (!menuOpen || !authorUsername || blocked !== null || profileFailed) return;

    let active = true;
    getPublicProfile(authorUsername)
      .then((profile) => {
        if (!active) return;
        reconcile(profile);
        setBlocked(profile.blocked_by_me ?? false);
      })
      .catch(() => {
        if (!active) return;
        setProfileFailed(true);
        toast.error("Unable to load account controls. Please retry.");
      });

    return () => {
      active = false;
    };
  }, [menuOpen, authorUsername, blocked, profileFailed]);

  useEffect(() => {
    if (!menuOpen && !infoOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
        setInfoOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [menuOpen, infoOpen]);

  useEffect(() => {
    if (!menuOpen && !infoOpen && !confirmOpen && !reportOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setMenuOpen(false);
        setInfoOpen(false);
        setConfirmOpen(false);
        setReportOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen, infoOpen, confirmOpen, reportOpen, busy]);

  async function copyPostLink() {
    try {
      const href = postHref ?? `/post/${postId}`;
      await navigator.clipboard.writeText(new URL(href, window.location.origin).toString());
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy the link");
    }
  }

  async function sharePost() {
    const url = new URL(postHref ?? `/post/${postId}`, window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title: "Join this conversation on Ornder", url });
        setMenuOpen(false);
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Could not share this post");
    }
  }

  async function toggleAuthorBlock() {
    if (!authorUsername || actionBusy) return;
    setActionBusy(true);
    try {
      const result = await toggleBlock(authorUsername);
      if (result.blocked) standWith.block();
      setBlocked(result.blocked ? true : null);
      toast.success(result.blocked ? "User blocked" : "User unblocked");
    } catch {
      toast.error("Unable to update block. Please try again.");
    } finally {
      setActionBusy(false);
    }
  }

  async function reportPost() {
    if (!reportReason || actionBusy) return;
    setActionBusy(true);
    try {
      await submitReport({
        content_type: "post",
        object_id: postId,
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReported(true);
      setReportOpen(false);
      setReportReason("");
      setReportDetails("");
      setMenuOpen(false);
      toast.success("Post reported");
    } catch (error) {
      toast.error(error instanceof ApiError && error.status === 409
        ? "You already reported this."
        : error instanceof Error ? error.message : "Unable to submit your report.");
    } finally {
      setActionBusy(false);
    }
  }

  async function archivePost() {
    if (!onArchive || busy) return;

    setBusy(true);
    try {
      await onArchive();
      toast.success(communityActions ? "Post deleted." : "Post archived.");
      setConfirmOpen(false);
      setMenuOpen(false);
    } catch {
      toast.error(communityActions ? "Unable to delete this post. Please try again." : "Unable to archive this post. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div ref={menuRef} className="relative flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => {
            setInfoOpen(false);
            setMenuOpen((open) => !open);
          }}
          aria-label="More post actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
        >
          <MoreVertical className="h-5 w-5" />
        </button>

        {(menuOpen || infoOpen) && (
          <div ref={popup} popover="manual" className="fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-auto rounded-xl bg-surface text-foreground shadow-xl">
            {menuOpen && (
              <div
              role="menu"
              aria-label="Post actions"
              className="w-52 rounded-xl border border-theme bg-surface p-1.5 shadow-xl shadow-black/15 animate-in fade-in zoom-in-95 duration-150"
            >
              <button type="button" role="menuitem"
                onClick={() => { setMenuOpen(false); setInfoOpen(true); }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-elevated">
                <Info size={16} className="text-muted" />Post information
              </button>
              {profileFailed && authorUsername && (
                <button type="button" role="menuitem" onClick={() => setProfileFailed(false)}
                  className="w-full rounded-lg p-2 text-left text-sm text-muted hover:bg-surface-elevated">
                  Retry author actions
                </button>
              )}
              {blocked === false && <StandWithAction state={standWith} disabled={actionBusy} close={() => setMenuOpen(false)} />}
              {authorUsername && blocked !== null && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void toggleAuthorBlock()}
                    disabled={actionBusy || standWith.pending}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-surface-elevated disabled:opacity-50"
                  >
                    <Ban className="h-4 w-4 text-muted" />
                    {blocked ? "Unblock user" : "Block user"}
                  </button>
              )}
              {communityActions?.pin && (
                <button type="button" role="menuitem"
                  onClick={() => { setMenuOpen(false); communityActions.pin?.(); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-elevated">
                  <Pin size={16} />{communityActions.pinned ? "Unpin" : "Pin"}
                </button>
              )}
              {!communityActions && !isOwnPost && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    if (reported) toast.info("You already reported this.");
                    else setReportOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-surface-elevated"
                >
                  <Flag className="h-4 w-4 text-muted" />
                  Report post
                </button>
              )}
              {(communityActions || !isOwnPost) && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void sharePost()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-surface-elevated"
                  >
                    <Share2 className="h-4 w-4 text-muted" />
                    Share post
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void copyPostLink()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-surface-elevated"
                  >
                    <Copy className="h-4 w-4 text-muted" />
                    Copy post link
                  </button>
                </>
              )}
              {canArchive && onArchive && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-red-500 transition hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                  {archiveLabel}
                </button>
              )}
            </div>
          )}

          {infoOpen && (
            <section
              role="dialog"
              aria-labelledby={`post-info-title-${postId}`}
              className="w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-theme bg-surface p-4 shadow-xl shadow-black/15 animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id={`post-info-title-${postId}`} className="text-sm font-semibold text-foreground">
                    About this post
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setInfoOpen(false)}
                  className="rounded-full p-2 text-muted transition hover:bg-surface-elevated hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <dl className="mt-3 divide-y divide-theme rounded-xl border border-theme bg-background px-3">
                {category && (
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-sm text-muted">Topic</dt>
                    <dd className="text-right text-sm font-medium text-foreground">{category}</dd>
                  </div>
                )}
                {intent && (
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-sm text-muted">Intent</dt>
                    <dd className="text-right text-sm font-medium text-foreground">{intent}</dd>
                  </div>
                )}
                {community && (
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-sm text-muted">Community</dt>
                    <dd className="text-right text-sm font-medium text-foreground">{community}</dd>
                  </div>
                )}
                {createdAt && (
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-sm text-muted">Posted</dt>
                    <dd className="text-right text-sm font-medium text-foreground">
                      <RelativeTimestamp value={createdAt} />
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}
          </div>
        )}
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <button
            type="button"
            aria-label="Close archive confirmation"
            onClick={() => !busy && setConfirmOpen(false)}
            className="absolute inset-0"
          />
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`post-archive-title-${postId}`}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-theme bg-surface p-5 shadow-2xl"
          >
            <h2 id={`post-archive-title-${postId}`} className="text-lg font-semibold text-foreground">
              Delete this post?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
                This post will be removed from the feed.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted transition hover:bg-surface-elevated disabled:opacity-50"
              >
                Keep post
              </button>
              <button
                type="button"
                onClick={() => void archivePost()}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Deleting..." : archiveLabel}
              </button>
            </div>
          </section>
        </div>
      )}

      {reportOpen && createPortal(
        <div className="fixed inset-0 z-[90] flex h-screen min-h-screen items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <button
            type="button"
            aria-label="Close report dialog"
            onClick={() => setReportOpen(false)}
            className="absolute inset-0"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`post-report-title-${postId}`}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-theme bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id={`post-report-title-${postId}`} className="text-lg font-semibold text-foreground">
                  Report post
                </h2>
                <p className="mt-1 text-sm text-muted">Choose the reason that best describes the issue.</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setReportOpen(false)}
                className="rounded-full p-2 text-muted transition hover:bg-surface-elevated hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {!reported && <>
            <select
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value as ReportReason | "")}
              className="mt-4 w-full rounded-xl border border-theme bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-purple-500"
            >
              <option value="">Select a reason</option>
              <option value="harassment">Harassment or bullying</option>
              <option value="hate">Hate speech</option>
              <option value="self_harm">Self-harm or suicide risk</option>
              <option value="violence">Violence or threats</option>
              <option value="spam">Spam or scam</option>
              <option value="misinformation">Misinformation</option>
              <option value="other">Other</option>
            </select>
            <textarea
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value.slice(0, 1000))}
              maxLength={1000}
              rows={3}
              placeholder="Add details (optional)"
              className="mt-3 w-full resize-none rounded-xl border border-theme bg-background p-3 text-sm text-foreground outline-none focus:border-purple-500"
            />
            </>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                disabled={actionBusy}
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted transition hover:bg-surface-elevated disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void reportPost()}
                disabled={!reportReason || actionBusy || reported}
                className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {actionBusy ? "Submitting..." : "Submit report"}
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
