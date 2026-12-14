"use client";

import { toast } from "sonner";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  AlertTriangle,
  Clock3,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  Send,
  Users,
  Eye,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import AuthorChip from "@/components/identity/author-chip";
import ReportContentButton from "@/components/moderator/report-content-button";
import {
  closeDiscussion,
  createDiscussionMessage,
  getCommunities,
  getDiscussion,
  getDiscussionMessages,
  getCommunity,
  joinCommunity,
} from "@/lib/api/communities";
import { communitiesV2Enabled, isCommunityModerator, removeDiscussionMessage } from "@/lib/api/communities-v2";
import { button, ConfirmAction } from "@/components/communities/v2/shared";
import { getCachedMe } from "@/lib/api/accounts";
import { apiClient } from "@/lib/api/client";
import type {
  CommunityDetailDto,
  CommunityDto,
  DiscussionDto,
  DiscussionMessageDto,
  MeDto,
  Paginated,
} from "@/lib/api/types";

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCountdown(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const days = Math.floor(safeSeconds / 86400);
  const hours = Math.floor((safeSeconds % 86400) / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  if (days) return `${days}d ${hours}h remaining`;
  if (hours) return `${hours}h ${minutes}m remaining`;
  if (minutes) return `${minutes}m ${remainingSeconds}s remaining`;
  return `${remainingSeconds}s remaining`;
}

async function getCommunityById(communityId: string) {
  let page = await getCommunities();
  while (true) {
    const match = page.results.find((item) => item.id === communityId);
    if (match) return getCommunity(match.slug);
    if (!page.next) break;
    const { data } = await apiClient.get<Paginated<CommunityDto>>(page.next);
    page = data;
  }
  throw new Error("The community for this discussion could not be found.");
}

async function getAllDiscussionMessages(discussionId: string) {
  let page = await getDiscussionMessages(discussionId);
  const allMessages = [...(page.results ?? [])];
  while (page.next) {
    const { data } = await apiClient.get<Paginated<DiscussionMessageDto>>(page.next);
    allMessages.push(...(data.results ?? []));
    page = data;
  }
  return allMessages.sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export default function DiscussionDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-72 items-center justify-center text-foreground">
          <OrnderSpinner size={36} label="Loading discussion" className="text-purple-500" />
        </main>
      }
    >
      <DiscussionDetailContent />
    </Suspense>
  );
}

function DiscussionDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  return <DiscussionContent key={id} id={id} />;
}

function DiscussionContent({ id }: { id: string }) {
  const [discussion, setDiscussion] = useState<DiscussionDto | null>(null);
  const [messages, setMessages] = useState<DiscussionMessageDto[]>([]);
  const [community, setCommunity] = useState<CommunityDetailDto | null>(null);
  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [content, setContent] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [warningDismissed, setWarningDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const pollingRef = useRef(false);
  const [removingMessage, setRemovingMessage] = useState<string>();
  const [removedMessages, setRemovedMessages] = useState<string[]>([]);
  const canRemoveMessages = communitiesV2Enabled && isCommunityModerator(community?.viewer_role ?? null);

  const loadDiscussion = useCallback(async () => {
    try {
      setIsLoading(true);
      setError("");

      const [discussionData, messageData, me] =
        await Promise.all([
          getDiscussion(id),
          getAllDiscussionMessages(id),
          getCachedMe(),
        ]);

      const communityData = await getCommunityById(discussionData.community);
      setDiscussion(discussionData);
      setMessages(messageData);
      setCommunity(communityData);
      setCurrentUser(me);
      setSecondsRemaining(discussionData.seconds_remaining ?? 0);
    } catch (err) {
      console.error("Discussion detail fetch error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this discussion. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) void Promise.resolve().then(loadDiscussion);
  }, [id, loadDiscussion]);

  useEffect(() => {
    if (!discussion?.is_active || secondsRemaining <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [discussion?.is_active, secondsRemaining]);

  const isOpen = Boolean(
    discussion?.status === "open" &&
      discussion.is_active &&
      secondsRemaining > 0,
  );
  const isMember = Boolean(community?.is_member);
  const isAdmin = useMemo(
    () =>
      Boolean(
        currentUser &&
          (currentUser.is_staff ||
            community?.admins.some((admin) => admin.id === currentUser.id)),
      ),
    [community, currentUser],
  );

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    const timer = window.setInterval(async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const latest = await getAllDiscussionMessages(id);
        if (mounted) setMessages(latest);
      } catch (err) {
        console.error("Discussion message refresh error:", err);
      } finally {
        pollingRef.current = false;
      }
    }, 5000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [id, isOpen]);

  const submitMessage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || isSending || !isOpen || !isMember) return;

    try {
      setIsSending(true);
      setActionError("");
      const created = await createDiscussionMessage(id, {
        content: trimmed,
        is_anonymous: isAnonymous,
      });
      setMessages((previous) => [...previous, created]);
      setContent("");
      setIsAnonymous(true);
      setDiscussion((previous) =>
        previous
          ? { ...previous, message_count: previous.message_count + 1 }
          : previous,
      );
    } catch (err) {
      console.error("Discussion message submit error:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to send your message. Please try again.",
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleJoin = async () => {
    if (!community || isJoining) return;
    try {
      setIsJoining(true);
      setActionError("");
      await joinCommunity(community.slug);
      toast.success("Community joined.");
      setCommunity((previous) =>
        previous
          ? {
              ...previous,
              is_member: true,
              member_count: previous.member_count + 1,
            }
          : previous,
      );
    } catch (err) {
      console.error("Discussion community join error:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to join this community. Please try again.",
      );
    } finally {
      setIsJoining(false);
    }
  };

  const handleClose = async () => {
    if (!discussion || isClosing) return;
    const confirmed = window.confirm(
      "Close this discussion now? Members will no longer be able to add messages.",
    );
    if (!confirmed) return;
    try {
      setIsClosing(true);
      setActionError("");
      const updated = await closeDiscussion(id);
      toast.success("Discussion closed.");
      setDiscussion({ ...updated, status: "closed", is_active: false, seconds_remaining: 0 });
      setSecondsRemaining(0);
    } catch (err) {
      console.error("Discussion close error:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to close this discussion. Please try again.",
      );
    } finally {
      setIsClosing(false);
    }
  };

  if (isLoading) {
    return (
      <main className="flex min-h-72 items-center justify-center text-foreground">
        <OrnderSpinner size={36} label="Loading discussion" className="text-purple-500" />
      </main>
    );
  }

  if (error || !discussion || !community) {
    return (
      <main className="mx-auto w-full max-w-4xl pb-12 text-foreground">
        <Link href="/communities" className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500">
          <ArrowLeft size={17} /> Communities
        </Link>
        <section className="mt-6 rounded-2xl border border-theme bg-surface p-7 text-center">
          <p role="alert" className="text-sm text-red-500">{error || "This discussion could not be found."}</p>
          <button type="button" onClick={() => void loadDiscussion()} className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-purple-500">
            <RefreshCw size={15} /> Try again
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl pb-12 text-foreground">
      {discussion.is_sensitive && !warningDismissed && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="sensitive-warning-title" className="w-full max-w-md rounded-2xl border border-theme bg-surface p-6 shadow-2xl sm:p-7">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500"><AlertTriangle size={22} /></div>
            <h2 id="sensitive-warning-title" className="mt-4 text-lg font-semibold">Take care of yourself</h2>
            <p className="mt-2 text-sm leading-6 text-muted">This discussion contains sensitive content. Take care of yourself before continuing.</p>
            <button type="button" autoFocus onClick={() => setWarningDismissed(true)} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-purple-700">
              <Eye size={16} /> Show content
            </button>
          </section>
        </div>
      )}
      <div
        aria-hidden={discussion.is_sensitive && !warningDismissed}
        inert={discussion.is_sensitive && !warningDismissed}
        className={discussion.is_sensitive && !warningDismissed ? "pointer-events-none select-none blur-sm" : ""}
      >
      <Link
        href={`/communities/${community.slug}/discussions`}
        className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500"
      >
        <ArrowLeft size={17} /> Back to discussions
      </Link>

      <section className="overflow-hidden rounded-2xl border border-theme bg-surface">
        <div className="h-2 bg-gradient-to-r from-purple-600 via-fuchsia-500 to-purple-400" />
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <Link
                href={`/communities/${community.slug}`}
                className="inline-flex items-center gap-2 text-sm font-medium text-purple-500 hover:text-purple-400"
              >
                <Users size={16} /> {community.name}
              </Link>
              <h1 className="mt-3 break-words text-2xl font-bold leading-tight sm:text-3xl">
                {discussion.title}
              </h1>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted sm:text-base">
                {discussion.description}
              </p>
            </div>

            <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${isOpen ? "bg-green-500/10 text-green-500" : "bg-gray-500/10 text-muted"}`}>
              {isOpen ? <MessageCircle size={14} /> : <LockKeyhole size={14} />}
              {isOpen ? "Open" : "Closed"}
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-4 border-t border-theme pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-muted">
              <div>
                <span className="mb-1 block text-[11px]">Started by</span>
                <AuthorChip author={discussion.admin_info} showAvatar={false} />
              </div>
              <span>{formatDate(discussion.created_at)}</span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle size={15} />
                {discussion.message_count.toLocaleString()} messages
              </span>
              {discussion.is_sensitive && (
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <AlertTriangle size={14} /> Sensitive topic
                </span>
              )}
              {isOpen && (
                <span className="inline-flex items-center gap-1.5 font-medium text-purple-500" aria-live="polite">
                  <Clock3 size={15} /> {formatCountdown(secondsRemaining)}
                </span>
              )}
            </div>

            {isAdmin && isOpen && (
              <button
                type="button"
                onClick={() => void handleClose()}
                disabled={isClosing}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-theme px-4 py-2.5 text-sm font-semibold transition hover:border-red-500/40 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isClosing ? <OrnderSpinner size={18} label="Closing discussion" className="text-current" /> : <LockKeyhole size={16} />}
                Close discussion early
              </button>
            )}
          </div>
        </div>
      </section>

      {!isOpen && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-theme bg-surface-elevated p-4 sm:p-5">
          <LockKeyhole size={18} className="mt-0.5 shrink-0 text-muted" />
          <div>
            <p className="text-sm font-semibold">This discussion has ended</p>
            <p className="mt-1 text-sm leading-6 text-muted">This discussion has ended. Thank you to everyone who shared.</p>
          </div>
        </div>
      )}

      <section className="mt-7" aria-labelledby="messages-heading">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="messages-heading" className="text-lg font-semibold">Conversation</h2>
            <p className="mt-1 text-sm text-muted">Share support and listen to other community members.</p>
          </div>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-theme bg-surface px-5 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/10">
              <MessageCircle size={22} className="text-purple-500" />
            </div>
            <h3 className="mt-4 font-semibold">No messages yet</h3>
            <p className="mt-2 text-sm leading-6 text-muted">Be the first to add a thoughtful message to this discussion.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.filter(message => !removedMessages.includes(message.id)).map((message) => (
              <article key={message.id} className="rounded-2xl border border-theme bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <AuthorChip author={message.author_info} />
                  <time dateTime={message.created_at} className="text-xs text-muted">{formatDate(message.created_at)}</time>
                </div>
                <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{message.content}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ReportContentButton type="message" id={message.id} />
                  {canRemoveMessages && <details>
                    <summary className="cursor-pointer list-none px-2" aria-label="Discussion message actions">⋯</summary>
                    <button className={button} onClick={() => setRemovingMessage(message.id)}>Remove message</button>
                  </details>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {isOpen && !isMember && (
        <section className="mt-5 rounded-2xl border border-purple-500/20 bg-purple-500/5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Users size={20} className="mt-0.5 shrink-0 text-purple-500" />
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">Join {community.name} to participate</h3>
              <p className="mt-1 text-sm leading-6 text-muted">You can read the conversation now. Join this community to share a message.</p>
              <button
                type="button"
                onClick={() => void handleJoin()}
                disabled={isJoining}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isJoining && <OrnderSpinner size={18} label="Joining community" className="text-current" />}
                Join community
              </button>
            </div>
          </div>
        </section>
      )}

      {isOpen && isMember && (
        <form onSubmit={submitMessage} className="mt-5 rounded-2xl border border-theme bg-surface p-4 sm:p-5">
          <label htmlFor="discussion-message" className="mb-2 block text-sm font-semibold">Add to the conversation</label>
          <textarea
            id="discussion-message"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Write a supportive message..."
            className="w-full resize-y rounded-xl border border-theme bg-surface-elevated px-4 py-3 text-sm leading-6 text-foreground outline-none transition placeholder:text-muted focus:border-purple-500"
          />
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(event) => setIsAnonymous(event.target.checked)}
                className="h-4 w-4 accent-purple-600"
              />
              Send anonymously
            </label>
            <span className="text-right text-xs text-muted">{content.length}/1,000</span>
            <button
              type="submit"
              disabled={!content.trim() || isSending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isSending ? <OrnderSpinner size={18} label="Sending message" className="text-current" /> : <Send size={16} />}
              {isSending ? "Sending..." : "Send message"}
            </button>
          </div>
        </form>
      )}

      {removingMessage && canRemoveMessages && <ConfirmAction title="Remove message" reason close={() => setRemovingMessage(undefined)} run={async reason => {
        await removeDiscussionMessage(removingMessage, reason);
        toast.success("Message removed.");
        setRemovedMessages(previous => [...previous, removingMessage]);
        setDiscussion(previous => previous ? { ...previous, message_count: Math.max(0, previous.message_count - 1) } : previous);
      }} />}
      {actionError && <p role="alert" className="mt-3 text-sm text-red-500">{actionError}</p>}
      </div>
    </main>
  );
}
