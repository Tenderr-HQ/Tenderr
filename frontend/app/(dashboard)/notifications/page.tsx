
"use client";

import { toast } from "sonner";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, Heart, VenetianMask, X } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
} from "@/lib/api/notifications";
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

function formatTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (Number.isNaN(seconds) || seconds < 0) return "Just now";
  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== now.getFullYear()
      ? "numeric"
      : undefined,
  });
}

export default function NotificationsPage() {
  const router = useRouter();

  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeFilter, setActiveFilter] = useState<Filter>("All");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [deletingIds, setDeletingIds] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [selectedLetter, setSelectedLetter] = useState<LetterDto | null>(null);
  const [openingLetterId, setOpeningLetterId] = useState<number | null>(null);
  const [letterReadError, setLetterReadError] = useState("");

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const loadNotifications = useCallback(async (pageNumber = 1) => {
    try {
      setError("");

      if (pageNumber === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const [notificationData, unreadData] = await Promise.all([
        getNotifications({ page: pageNumber }),
        getUnreadCount(),
      ]);

      setNotifications((current) =>
        pageNumber === 1
          ? notificationData.results
          : [
              ...current,
              ...notificationData.results.filter(
                (item) =>
                  !current.some((existing) => existing.id === item.id)
              ),
            ]
      );

      setUnreadCount(unreadData.count);
      setPage(pageNumber);
      setHasMore(Boolean(notificationData.next));
    } catch {
      setError("We couldn't load your notifications. Please try again.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    // Intentional async fetch on mount; state is updated after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadNotifications();
  }, [loadNotifications]);

  const filteredNotifications = notifications.filter((item) => {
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

  async function markAsRead(id: number) {
    const notification = notifications.find((item) => item.id === id);

    if (!notification || notification.is_read) return;

    // Update the UI immediately.
    setNotifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_read: true } : item
      )
    );

    setUnreadCount((current) => Math.max(0, current - 1));

    try {
      await markNotificationRead(id);
    } catch {
      // Restore the unread state if the request fails.
      setNotifications((current) =>
        current.map((item) =>
          item.id === id ? { ...item, is_read: false } : item
        )
      );

      setUnreadCount((current) => current + 1);
      toast.error("Couldn't update this notification. Please try again.");
    }
  }

  async function markAllAsRead() {
    if (unreadCount === 0 || markingAll) return;

    setMarkingAll(true);

    const previousNotifications = notifications;
    const previousCount = unreadCount;

    setNotifications((current) =>
      current.map((item) => ({ ...item, is_read: true }))
    );
    setUnreadCount(0);

    try {
      await markAllNotificationsRead();
      toast.success("All notifications marked as read.");
    } catch {
      setNotifications(previousNotifications);
      setUnreadCount(previousCount);
      toast.error("Couldn't mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }


  async function handleDeleteNotification(id: number) {
    const notification = notifications.find((item) => item.id === id);
    if (!notification || deletingIds.includes(id)) return;

    const previousNotifications = notifications;
    const wasUnread = !notification.is_read;

    setNotifications((current) => current.filter((item) => item.id !== id));
    if (wasUnread) {
      setUnreadCount((current) => Math.max(0, current - 1));
    }
    setDeletingIds((current) => [...current, id]);

    try {
      await deleteNotification(id);
      toast.success("Notification deleted.");
    } catch {
      setNotifications(previousNotifications);
      if (wasUnread) {
        setUnreadCount((current) => current + 1);
      }
      toast.error("Couldn't delete this notification. Please try again.");
    } finally {
      setDeletingIds((current) => current.filter((item) => item !== id));
    }
  }

  async function handleNotificationClick(notification: NotificationDto) {
    if (openingLetterId === notification.id) return;
    await markAsRead(notification.id);

    if (notification.type === "letter" && notification.link) {
      const letterId = notification.link.match(/\/letters\/([^/?#]+)\/?$/)?.[1];

      if (letterId) {
        setOpeningLetterId(notification.id);
        setLetterReadError("");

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
                setLetterReadError("The letter opened, but its read status couldn’t be saved.");
              }
            }
          } else {
            // The inbox endpoint is paginated and has no by-ID endpoint.
            // Keep the existing deep link as a fallback for older letters.
            router.push(notification.link);
          }
        } catch {
          setError("We couldn’t open that letter. Please try again from your inbox.");
        } finally {
          setOpeningLetterId(null);
        }

        return;
      }
    }

    if (notification.link) {
      router.push(notification.link);
    }
  }

  function loadMore() {
    if (!loadingMore && hasMore) {
      loadNotifications(page + 1);
    }
  }

  return (
    <div className="mx-auto max-w-3xl text-foreground transition-colors duration-200">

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

        {unreadCount > 0 && (
          <button
            onClick={markAllAsRead}
            disabled={markingAll}
            className="text-xs font-semibold text-purple-500 transition hover:text-purple-400 disabled:opacity-50"
          >
            {markingAll ? "Updating..." : "Mark all as read"}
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
            {unreadCount} unread notifications
          </p>
        </div>

        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-purple-500/10 px-3 text-sm font-semibold text-purple-500">
          {unreadCount}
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

      {/* Error */}
      {error && (
        <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-500">
          {error}

          <button
            onClick={() => loadNotifications()}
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
        ) : filteredNotifications.length > 0 ? (
          filteredNotifications.map((notification) => {
            const actor = notification.actor_info;
            const isAnonymous = notification.type === "letter" || actor.type === "anonymous";
            const isSystem = actor.type === "system";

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
                  disabled={openingLetterId === notification.id}
                  aria-label={`Open notification: ${notification.masked_title}`}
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
                    ) : actor.avatar_url ? (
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

                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      {notification.masked_title}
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
                          {!isAnonymous && actor.type === "public" && actor.username
                            ? ` · @${actor.username}`
                            : ""}
                        </span>
                      )}
                      {isSystem && <span>Ornder</span>}
                      <span>·</span>
                      <span>{formatTime(notification.created_at)}</span>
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
                  onClick={() => handleDeleteNotification(notification.id)}
                  disabled={deletingIds.includes(notification.id)}
                  aria-label="Delete notification"
                  title="Delete notification"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-red-500/10 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingIds.includes(notification.id) ? (
                    <OrnderSpinner size={16} label="Deleting notification" className="text-current" />
                  ) : (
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
                  )}
                </button>
              </div>
            );
          })
        ) : (
          <div className="rounded-xl border border-theme bg-surface px-5 py-14 text-center">
            <p className="font-medium text-foreground">
              Nothing to see here yet
            </p>

            <p className="mt-2 text-sm text-muted">
              {activeFilter === "Unread"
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
        {!loading && hasMore && (
          <button
            onClick={loadMore}
            disabled={loadingMore}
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
                <time className="text-xs opacity-65" dateTime={selectedLetter.created_at}>{formatTime(selectedLetter.created_at)}</time>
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

            {letterReadError && <p role="status" className="mt-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-200">{letterReadError}</p>}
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
