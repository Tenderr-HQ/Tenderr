
"use client";

import { RelationshipBadge } from "@/components/identity/UnityBadge";
import { safeDestination } from "@/lib/api/session-client";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast } from "@/lib/toast";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, Heart, VenetianMask, X } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { useUnreadNotifications } from "@/lib/hooks/useUnreadNotifications";
import { getLetterInbox, markLetterRead } from "@/lib/api/posts";

import type {
  LetterDto,
  NotificationDto,
  NotificationType,
} from "@/lib/api/types";

type Filter = "All" | "Unread" | "Comments" | "Reactions" | "Letters";

const filters: Filter[] = [
  "All",
  "Unread",
  "Comments",
  "Reactions",
  "Letters",
];

const icons: Record<NotificationType, string> = {
  comment: "▤",
  reaction: "♥",
  letter: "✉",
  discussion: "◉",
  moderation: "⚑",
  system: "✦",
};

function displayTitle(row: NotificationDto) {
  // Do not infer the original words or actor from a damaged masked title.
  const title = row.masked_title?.trim();
  if (row.type === "letter") return "You received a new letter";
  if (row.type === "comment") return title === "New reply to your comment" ? title
    : title === "New comment on your post" ? title : "New comment or reply";
  const masked = row.target_is_anonymous !== false || !row.actor_info || row.actor_info.type === "anonymous";
  if (row.type === "reaction" && masked) return "New reaction on your post";
  if (row.type === "discussion" && masked) return "New discussion message";
  if (!masked && title && !/\bSomeone\b.*\bSomeone\b|^New Someone/.test(title)) return title;
  return { reaction: "New reaction on your post", discussion: "New discussion message",
    moderation: "Moderation update", system: "Ornder update" }[row.type] || "Notification";
}

export default function NotificationInbox({ preview = false }: { preview?: boolean }) {
  const router = useRouter();

  const { notifications, unreadCount, loading, loadingMore, hasMore, saving, error, listError, countError,
    retry, mutate, loadMore } = useUnreadNotifications(true);
  const [activeFilter, setActiveFilter] = useState<Filter>("All");
  const [selectedLetter, setSelectedLetter] = useState<LetterDto | null>(null);
  const [openingLetterId, setOpeningLetterId] = useState<number | null>(null);

  const filteredNotifications = notifications.filter((item) => {
    if (preview) return item.type !== "letter";
    if (activeFilter === "Unread") {
      return !item.is_read;
    }

    if (activeFilter === "Comments") {
      return item.type === "comment";
    }

    if (activeFilter === "Reactions") {
      return item.type === "reaction";
    }

    if (activeFilter === "Letters") {
      return item.type === "letter";
    }

    return true;
  });

  async function handleNotificationClick(notification: NotificationDto) {
    if (openingLetterId === notification.id) return;
    if (!await mutate("read", notification.id)) return;

    if (!notification.link) return;
    // Django uses /posts/:id/ while the frontend detail page is /post/:id.
    const destination = safeDestination(notification.link.replace(/^\/posts\//, "/post/"));
    if (notification.type === "letter") {
      const letterId = destination.match(/\/letters\/([^/?#]+)\/?$/)?.[1];

      if (letterId) {
        setOpeningLetterId(notification.id);

        try {
          const inbox = await getLetterInbox();
          const letter = inbox.results.find((item) => item.id === letterId);

          if (letter) {
            setSelectedLetter(letter);

            if (!letter.is_read) {
              setSelectedLetter({ ...letter, is_read: true });
              try {
                await markLetterRead(letter.id);
              } catch {
                setSelectedLetter({ ...letter, is_read: false });
                toast.error("The letter opened, but its read status couldn’t be saved.");
              }
            }
          } else {
            // The inbox endpoint is paginated and has no by-ID endpoint.
            // Keep the existing deep link as a fallback for older letters.
            router.push(destination);
          }
        } catch {
          toast.error("We couldn’t open that letter. Please try again from your inbox.");
        } finally {
          setOpeningLetterId(null);
        }

        return;
      }
    }

    router.push(destination);
  }

  return (
    <div className="mx-auto max-w-3xl text-foreground transition-colors duration-200">

      {preview ? (
        <div className="flex items-center justify-between gap-2">
          <strong>Notifications</strong>
          <Link className="text-sm text-purple-500" href="/notifications">View all</Link>
        </div>
      ) : <>
      {/* Heading */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-purple-500">
            Stay connected
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
            Notifications
          </h1>

          <p className="mt-2 text-sm text-muted">
            Keep up with what&apos;s happening around you.
          </p>
        </div>

        {unreadCount !== null && unreadCount > 0 && (
          <button
            onClick={() => mutate("all")}
            disabled={saving}
            className="text-xs font-semibold text-purple-500 transition hover:text-purple-400 disabled:opacity-50"
          >
            {saving ? "Updating..." : "Mark all as read"}
          </button>
        )}
      </div>

      {/* Summary */}
      <div className="mt-7 flex items-center justify-between rounded-xl border border-theme bg-surface p-4">
        <div>
          <p className="text-sm font-medium text-foreground">
            Your activity
          </p>

          <p className="mt-1 text-xs text-muted">
            {countError ? "Unread count unavailable" : unreadCount === null ? "Loading unread count..." : unreadCount + (unreadCount === 1 ? " unread notification" : " unread notifications")}
          </p>
        </div>

        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-purple-500/10 px-3 text-sm font-semibold text-purple-500">
          {unreadCount ?? "\u2026"}
        </span>
      </div>

      {/* Filters */}
      <div className="mt-7 flex gap-6 overflow-x-auto border-b border-theme">
        {filters.map((filter) => (
          <button
            key={filter}
            onClick={() => setActiveFilter(filter)}
            className={`relative shrink-0 pb-3 text-sm font-medium transition ${
              activeFilter === filter
                ? "text-purple-500"
                : "text-muted hover:text-foreground"
            }`}
          >
            {filter}

            {activeFilter === filter && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-purple-500" />
            )}
          </button>
        ))}
      </div>

      </>}

      {/* Error */}
      {error && (
        <div role="status" className="mt-4 rounded-xl border border-theme p-3 text-sm">
          {error}
          <button
            onClick={retry}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Notification list */}
      <div className="mt-4 space-y-2">

        {loading ? (
          <div className="rounded-xl border border-theme bg-surface px-5 py-14 text-center">
            <OrnderSpinner size={28} label="Loading notifications" className="mx-auto text-purple-500" />
            <p className="mt-3 text-sm text-muted">
              Loading notifications...
            </p>
          </div>
        ) : listError && !filteredNotifications.length ? null : filteredNotifications.length > 0 ? (
          (preview ? filteredNotifications.slice(0, 5) : filteredNotifications).map((notification) => {
            const actor = notification.actor_info;
            const title = displayTitle(notification);
            // Keep comment masking until backend anonymity is verified, including older rows.
            const commentAnonymityVerified = false;
            const isAnonymous = notification.type === "letter"
              || (notification.type === "comment" && !commentAnonymityVerified)
              || notification.target_is_anonymous !== false || !actor || actor.type === "anonymous";
            const isSystem = !isAnonymous && actor.type === "system";

            return (
              <div
                key={notification.id}
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  !notification.is_read
                    ? "border-purple-500/20 bg-purple-500/[0.05]"
                    : "border-theme bg-surface hover:bg-surface-elevated"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleNotificationClick(notification)}
                  disabled={saving || openingLetterId !== null}
                  aria-label={`Open notification: ${title}`}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:cursor-wait"
                >
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-500/10 text-lg text-purple-500">
                    {isAnonymous ? (
                      <Image
                        src="/anonymous-avatar.png"
                        alt="Anonymous"
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : isSystem ? (
                      "✦"
                    ) : actor.type === "public" && actor.avatar_url ? (
                      <Image
                        src={actor.avatar_url}
                        alt={actor.display}
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      actor.display?.charAt(0)?.toUpperCase() || "?"
                    )}
                  </span>

                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="block text-sm font-semibold text-foreground">
                      {title}
                    </span>

                    {notification.body && (
                      <span className="mt-1 block text-sm leading-6 text-muted">
                        {notification.body}
                      </span>
                    )}

                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {!isSystem && (
                        <span>
                          {isAnonymous ? "Anonymous" : actor.display}
                          {!isAnonymous && actor.type === "public" && notification.type !== "moderation" && notification.type !== "system" && (
                            <RelationshipBadge author={actor} size={14} />
                          )}
                          {!isAnonymous && actor.type === "public" && actor.username
                            ? ` · @${actor.username}`
                            : ""}
                        </span>
                      )}
                      {isSystem && <span>Ornder</span>}
                      <RelativeTimestamp value={notification.created_at} separator />
                    </span>
                  </span>

                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-sm text-purple-500">
                    {openingLetterId === notification.id ? "…" : icons[notification.type]}
                  </span>

                  {!notification.is_read && (
                    <span
                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-purple-500"
                      aria-label="Unread"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => mutate("delete", notification.id)}
                  disabled={saving}
                  aria-label="Delete notification"
                  title="Delete notification"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-red-500/10 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      className="h-4 w-4"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 10v6m4-6v6"
                      />
                    </svg>
                </button>
              </div>
            );
          })
        ) : preview ? (
          <p className="py-4 text-center text-sm text-muted">No recent notifications to preview.</p>
        ) : (
          <div className="rounded-xl border border-theme bg-surface px-5 py-14 text-center">
            <p className="font-medium text-foreground">
              {hasMore ? "No matches on these pages" : "Nothing to see here yet"}
            </p>

            <p className="mt-2 text-sm text-muted">
              {hasMore ? "Load more to check older notifications." : activeFilter === "Unread"
                ? "You're all caught up."
                : `You don't have any ${
                    activeFilter === "All"
                      ? "notifications"
                      : activeFilter.toLowerCase()
                  } yet.`}
            </p>
          </div>
        )}

        {/* Pagination */}
        {!preview && !loading && hasMore && (
          <button
            onClick={loadMore}
            disabled={loadingMore || saving}
            className="w-full rounded-xl border border-theme bg-surface py-3 text-sm font-semibold text-purple-500 transition hover:bg-surface-elevated disabled:opacity-50"
          >
            {loadingMore ? "Loading..." : "Load more"}
          </button>
        )}
      </div>

      {selectedLetter && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6">
          <button
            type="button"
            aria-label="Close letter"
            onClick={() => setSelectedLetter(null)}
            className="absolute inset-0"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-letter-title"
            className="letter-reveal relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-theme bg-background p-5 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              aria-label="Close letter"
              onClick={() => setSelectedLetter(null)}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-purple-500">A private note</p>
            <h2 id="notification-letter-title" className="mt-2 pr-9 text-center font-serif text-2xl font-medium sm:text-3xl">Someone thought of you</h2>

            <div className="letter-envelope is-opening mx-auto mt-7" aria-hidden="true">
              <div className="letter-envelope__paper" />
              <div className="letter-envelope__body" />
              <div className="letter-envelope__flap" />
              <div className="letter-envelope__seal"><Heart className="h-4 w-4" fill="currentColor" /></div>
            </div>

            <article className="letter-note letter-reveal mt-7 rounded-2xl border p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-4">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/10 text-purple-500"><VenetianMask className="h-4 w-4" /></span>
                  Anonymous
                </span>
                <RelativeTimestamp value={selectedLetter.created_at} className="text-xs opacity-65" />
              </div>
              <p className="mt-5 whitespace-pre-wrap break-words font-serif text-lg leading-8">{selectedLetter.content}</p>
              {selectedLetter.post_preview?.snippet && (
                <div className="letter-note__context mt-5 rounded-xl border border-current/10 p-3 text-sm">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] opacity-60">About your post</p>
                  <p className="mt-1 line-clamp-3 leading-6 opacity-80">{selectedLetter.post_preview.snippet}</p>
                </div>
              )}
              <p className="mt-5 flex items-center justify-center gap-2 text-xs opacity-60"><Heart className="h-3.5 w-3.5 text-pink-400" /> Sent with care</p>
            </article>

            <button
              type="button"
              onClick={() => setSelectedLetter(null)}
              className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 text-sm font-semibold text-white transition hover:bg-purple-700"
            >
              <Check className="h-4 w-4" /> Close letter
            </button>
          </section>
        </div>
      )}
    </div>
  );
}