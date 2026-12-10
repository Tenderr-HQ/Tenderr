"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Info,
  MoreHorizontal,
  Trash2,
  X,
} from "lucide-react";

interface PostCardToolsProps {
  postId: string;
  postHref?: string;
  isAnonymous: boolean;
  category?: string;
  community?: string;
  createdAt?: string;
  commentsEnabled?: boolean;
  canArchive?: boolean;
  onArchive?: () => Promise<void>;
  archiveLabel?: string;
}

export default function PostCardTools({
  postId,
  postHref,
  isAnonymous,
  category,
  community,
  createdAt,
  commentsEnabled,
  canArchive = false,
  onArchive,
  archiveLabel = "Archive post",
}: PostCardToolsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!infoOpen && !confirmOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setInfoOpen(false);
        setConfirmOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [infoOpen, confirmOpen, busy]);

  async function copyPostLink() {
    try {
      const href = postHref ?? `/post/${postId}`;
      await navigator.clipboard.writeText(new URL(href, window.location.origin).toString());
      setFeedback("Link copied");
    } catch {
      setFeedback("Could not copy the link");
    }
  }

  async function archivePost() {
    if (!onArchive || busy) return;

    setBusy(true);
    setFeedback("");
    try {
      await onArchive();
      setConfirmOpen(false);
      setMenuOpen(false);
    } catch {
      setFeedback("Unable to archive this post. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div ref={menuRef} className="relative flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          aria-label="Post information"
          title="Post information"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-purple-500/10 hover:text-purple-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
        >
          <Info className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => {
            setFeedback("");
            setMenuOpen((open) => !open);
          }}
          aria-label="More post actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Post actions"
            className="absolute right-0 top-11 z-40 w-52 rounded-xl border border-theme bg-surface p-1.5 shadow-xl shadow-black/15 animate-in fade-in zoom-in-95 duration-150"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => void copyPostLink()}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground transition hover:bg-surface-elevated"
            >
              <Check className="h-4 w-4 text-muted" />
              Copy post link
            </button>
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
            {feedback && (
              <p role="status" className="px-3 py-2 text-xs text-muted">
                {feedback}
              </p>
            )}
          </div>
        )}
      </div>

      {infoOpen && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Close post information"
            onClick={() => setInfoOpen(false)}
            className="absolute inset-0"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`post-info-title-${postId}`}
            className="relative z-10 w-full max-w-sm rounded-t-3xl border border-theme bg-surface p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-purple-500">
                  Post information
                </p>
                <h2 id={`post-info-title-${postId}`} className="mt-1 text-lg font-semibold text-foreground">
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
            <dl className="mt-5 divide-y divide-theme rounded-xl border border-theme bg-background px-4">
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-sm text-muted">Identity</dt>
                <dd className="text-right text-sm font-medium text-foreground">
                  {isAnonymous ? "Anonymous" : "Public identity"}
                </dd>
              </div>
              {category && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-sm text-muted">Topic</dt>
                  <dd className="text-right text-sm font-medium text-foreground">{category}</dd>
                </div>
              )}
              {community && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-sm text-muted">Community</dt>
                  <dd className="text-right text-sm font-medium text-foreground">{community}</dd>
                </div>
              )}
              {typeof commentsEnabled === "boolean" && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-sm text-muted">Comments</dt>
                  <dd className="text-right text-sm font-medium text-foreground">
                    {commentsEnabled ? "Enabled" : "Disabled"}
                  </dd>
                </div>
              )}
              {createdAt && (
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-sm text-muted">Posted</dt>
                  <dd className="text-right text-sm font-medium text-foreground">
                    {new Date(createdAt).toLocaleString()}
                  </dd>
                </div>
              )}
            </dl>
            {isAnonymous && (
              <p className="mt-4 text-xs leading-5 text-muted">
                The author chose to post anonymously. Their identity is not shown in this information panel.
              </p>
            )}
          </section>
        </div>
      )}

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
              Archive this post?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              This post will be removed from the feed.
            </p>
            {feedback && <p role="alert" className="mt-3 text-sm text-red-500">{feedback}</p>}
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
                {busy ? "Archiving..." : archiveLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
