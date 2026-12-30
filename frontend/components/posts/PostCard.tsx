
"use client";

import NextImage from "next/image";
import { applyReaction } from "@/lib/reactions";

import { RelationshipBadge } from "@/components/identity/UnityBadge";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast, reportFailure } from "@/lib/toast";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Bookmark,
  Check,
  Heart,
  MessageCircle,
  Mail,
  Send,
  X,
  Reply,
  ChevronDown,
  ChevronUp,
  VenetianMask,
} from "lucide-react";

import {
  toggleReaction,
  sendLetter,
  getComments,
  getCommentReplies,
  createComment,
  deletePost,
  toggleSavePost,
} from "@/lib/api/posts";
import DeleteComment from "./DeleteComment";
import { useRemovedPosts } from "@/lib/api/removed-posts";
import { getCachedMe } from "@/lib/api/accounts";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import PostHeader from "@/components/posts/PostHeader";
import ReportContentButton from "@/components/moderator/report-content-button";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import type {
  ReactionType,
  ReactionSummary,
  CommentDto,
  MeDto,
  PostIntent,
} from "@/lib/api/types";

const reactions: {
  type: ReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: "love", emoji: "❤️", label: "Love" },
  { type: "me_too", emoji: "🤝", label: "Me Too" },
];

export type PostCardData = {
  id: number | string;
  author: string;
  username?: string;
  avatar?: string;
  anonymous: boolean;
  verified?: boolean;
  isMine?: boolean;
  category: string;
  intent: PostIntent;
  allowComments: boolean;
  content: string;
  createdAt?: string;
  likes: number;
  comments: number;
  saved?: boolean;
  reactions?: ReactionSummary;
};

type PostCardProps = {
  post: PostCardData;
  historyOnly?: boolean;
  showAuthorLink?: boolean;
  onArchived?: () => void;
  onSavedChange?: (saved: boolean) => void;
};

export default function PostCard({
  post,
  historyOnly = false,
  showAuthorLink = true,
  onArchived,
  onSavedChange,
}: PostCardProps) {
  const [reactionCounts, setReactionCounts] = useState<ReactionSummary>(
    post.reactions ?? { love: 0, me_too: 0, mine: [] }
  );
  const myReaction = reactionCounts.mine[0];
  const hasLove = post.reactions?.mine?.includes("love") ?? false;
  const hasMeToo = post.reactions?.mine?.includes("me_too") ?? false;

  const [reactionLoading, setReactionLoading] = useState(false);
  const [reactionPanelOpen, setReactionPanelOpen] = useState(false);

  const [saved, setSaved] = useState(post.saved ?? false);
  const [saveLoading, setSaveLoading] = useState(false);
  const removedPosts = useRemovedPosts();
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);

  // Comments state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsList, setCommentsList] = useState<CommentDto[]>([]);
  const [threadCount, setThreadCount] = useState(0);
  const [commentsCount, setCommentsCount] = useState(post.comments ?? 0);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [commentsError, setCommentsError] = useState("");
  const [showAllComments, setShowAllComments] = useState(false);
  const [replyTo, setReplyTo] = useState<CommentDto | null>(null);
  const [commentReplies, setCommentReplies] = useState<Record<string, CommentDto[]>>({});
  const [expandedReplies, setExpandedReplies] = useState<string[]>([]);
  const [repliesLoading, setRepliesLoading] = useState<string[]>([]);

  const [commentContent, setCommentContent] = useState("");
  const [anonymousComment, setAnonymousComment] = useState(true);
  const [identityMenuOpen, setIdentityMenuOpen] = useState(false);
  const [showIdentityHint, setShowIdentityHint] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);

  // Private letter state
  const [letterOpen, setLetterOpen] = useState(false);
  const letterDialog = useDialogFocus<HTMLElement>(letterOpen);
  const [letterContent, setLetterContent] = useState("");
  const [letterSubmitting, setLetterSubmitting] = useState(false);


  const contentRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  const identityHintShownRef = useRef(false);

  // Profile URL
  const profileUrl = post.username
    ? `/user/${post.username.replace(/^@/, "")}`
    : null;

  const canViewProfile =
    showAuthorLink && !post.anonymous && Boolean(profileUrl);
  const isOwnPost = post.isMine === true || Boolean(
    currentUser?.username &&
    post.username?.replace(/^@/, "").toLowerCase() === currentUser.username.toLowerCase()
  );

  // Fetch the authenticated user's real profile for normal comments.
  useEffect(() => {
    let mounted = true;

    async function loadCurrentUser() {
      try {
        const user = await getCachedMe();
        if (mounted) setCurrentUser(user);
      } catch (error) {
        console.error("Unable to load current user for comments:", error);
      }
    }

    loadCurrentUser();

    return () => {
      mounted = false;
    };
  }, []);

  // Show the identity tip immediately when the comments composer opens.
  useEffect(() => {
    if (
      !commentsOpen ||
      identityMenuOpen ||
      identityHintShownRef.current
    ) {
      return;
    }

    identityHintShownRef.current = true;
    setShowIdentityHint(true);

    const timeout = window.setTimeout(() => {
      setShowIdentityHint(false);
    }, 5000);

    return () => window.clearTimeout(timeout);
  }, [commentsOpen, identityMenuOpen]);

  const currentUserName =
    currentUser?.display_name ||
    currentUser?.full_name ||
    currentUser?.username ||
    "Your profile";

  const currentUserInitial = currentUserName.charAt(0).toUpperCase();

  // Synchronize reactions with the latest server data.
  useEffect(() => {
    // These effects reconcile local interaction state with updated post props.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReactionCounts({
      love: post.reactions?.love ?? 0,
      me_too: post.reactions?.me_too ?? 0,
      mine: (["love", "me_too"] as const).filter(type => type === "love" ? hasLove : hasMeToo),
    });
  }, [post.id, post.reactions?.love, post.reactions?.me_too, hasLove, hasMeToo]);

  // Synchronize saved state.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(post.saved ?? false);
  }, [post.id, post.saved]);

  // Synchronize comment count.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCommentsCount(post.comments ?? 0);
  }, [post.id, post.comments]);

  // Detect whether the post exceeds five lines.
  useEffect(() => {
    const element = contentRef.current;

    if (!element) return;

    const checkHeight = () => {
      if (expanded) return;

      setIsClamped(element.scrollHeight > element.clientHeight + 1);
    };

    const frame = requestAnimationFrame(checkHeight);
    const observer = new ResizeObserver(checkHeight);

    observer.observe(element);
    window.addEventListener("resize", checkHeight);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", checkHeight);
    };
  }, [post.content, expanded]);

  // Load comments from Django.
  const loadComments = useCallback(async () => {
    if (commentsLoaded || commentsLoading) return;

    setCommentsLoading(true);
    setCommentsError("");

    try {
      const response = await getComments(String(post.id));

      const results = response.results ?? [];

      setCommentsList(results);
      // The list counts roots. The post total also includes replies.
      setThreadCount(response.count ?? results.length);
      setCommentsLoaded(true);
    } catch (error) {
      console.error("Could not load comments:", error);
      reportFailure(setCommentsError, "Could not load comments. Please try again.");
    } finally {
      setCommentsLoading(false);
    }
  }, [post.id, commentsLoaded, commentsLoading]);

  // Open comments only when the post author has enabled them.
  const handleOpenComments = () => {
    if (!post.allowComments) return;
    setCommentsOpen(true);
    setShowAllComments(false);
  };

  useEffect(() => {
    if (commentsOpen && !commentsLoaded) {
      // Loading is asynchronous and updates state after the API call completes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadComments();
    }
  }, [commentsOpen, commentsLoaded, loadComments]);

  // Submit a comment to the backend.
  const handleSubmitComment = async () => {
    const content = commentContent.trim();

    if (!content || commentSubmitting) return;

    setCommentSubmitting(true);
    setCommentsError("");

    try {
      const newComment = await createComment(String(post.id), {
        content,
        parent: replyTo?.id ?? null,
        is_anonymous: anonymousComment,
      });

      // Only update the UI after the backend confirms success.
      if (replyTo) {
        setCommentReplies((current) => ({
          ...current,
          [replyTo.id]: [...(current[replyTo.id] ?? []), newComment],
        }));
        setExpandedReplies((current) =>
          current.includes(replyTo.id) ? current : [...current, replyTo.id]
        );
        setCommentsList((current) =>
          current.map((item) =>
            item.id === replyTo.id
              ? { ...item, replies_count: item.replies_count + 1 }
              : item
          )
        );
      } else {
        setCommentsList((current) => [...current, newComment]);
        setThreadCount(current => current + 1);
      }
      setCommentsCount(current => current + 1);

      setCommentContent("");
      setAnonymousComment(true);
      setReplyTo(null);
      setCommentsLoaded(true);
    } catch (error) {
      console.error("Could not submit comment:", error);
      toast.error("Your comment could not be sent. Please try again.");
    } finally {
      setCommentSubmitting(false);
    }
  };

  // Load replies lazily; replies cannot themselves receive replies.
  const handleToggleReplies = async (comment: CommentDto) => {
    const commentId = comment.id;

    if (expandedReplies.includes(commentId)) {
      setExpandedReplies((current) => current.filter((id) => id !== commentId));
      return;
    }

    if (commentReplies[commentId]) {
      setExpandedReplies((current) => [...current, commentId]);
      return;
    }

    setRepliesLoading((current) => [...current, commentId]);
    try {
      const response = await getCommentReplies(commentId);
      setCommentReplies((current) => ({
        ...current,
        [commentId]: response.results ?? [],
      }));
      setExpandedReplies((current) => [...current, commentId]);
    } catch (error) {
      console.error("Could not load comment replies:", error);
      reportFailure(setCommentsError, "Could not load replies. Please try again.");
    } finally {
      setRepliesLoading((current) => current.filter((id) => id !== commentId));
    }
  };

  // Send a private letter to the post author.
  const handleSendLetter = async () => {
    const content = letterContent.trim();

    if (isOwnPost || !content || content.length > 500 || letterSubmitting) {
      return;
    }

    setLetterSubmitting(true);


    try {
      await sendLetter(String(post.id), {
        content,
        is_sender_anonymous: true,
      });

      toast.success("Anonymous letter sent.");
      setLetterOpen(false);
      setLetterContent("");
    } catch (error) {
      console.error("Could not send letter:", error);
      toast.error(
        "Your letter could not be sent. You may have already sent a letter to this post, or the author may not be eligible to receive one."
      );
    } finally {
      setLetterSubmitting(false);
    }
  };

  const handleToggleSaved = async () => {
    if (saveLoading) return;

    const previousSaved = saved;
    setSaved(!previousSaved);
    setSaveLoading(true);

    try {
      const result = await toggleSavePost(String(post.id));
      toast.success(result.saved ? "Post saved." : "Post removed from saved posts.");
      setSaved(result.saved);
      onSavedChange?.(result.saved);
    } catch {
      setSaved(previousSaved);
      toast.error("Unable to update your saved posts. Please try again.");
    } finally {
      setSaveLoading(false);
    }
  };

  const handleArchive = async () => {
    await deletePost(String(post.id));
    onArchived?.();
  };

  // Add, replace or remove a reaction.
  async function handleReaction(type: ReactionType) {
    if (reactionLoading) return;

    const previous = reactionCounts;
    setReactionCounts(applyReaction(previous, type, !previous.mine.includes(type)));
    setReactionLoading(true);
    try {
      const result = await toggleReaction(String(post.id), type);
      setReactionCounts(applyReaction(previous, type, result.toggled));
    } catch {
      setReactionCounts(previous);
      toast.error("Could not update your reaction.");
    } finally {
      setReactionLoading(false);
      setReactionPanelOpen(false);
    }
  }

  const totalReactions = reactionCounts.love + reactionCounts.me_too;

  const showVerifiedBadge =
    !post.anonymous && post.verified === true;

  if (removedPosts.has(String(post.id))) return null;

  const intentLabels: Record<PostIntent, string> = {
    vent: "Just venting",
    advice: "Looking for advice",
    similar: "Looking for similar experiences",
    talk: "Open to talking",
  };

  // Render a comment or a one-level reply.
  const renderComment = (comment: CommentDto, isReply = false) => {
    const author = comment.author_info;
    const displayName = comment.is_anonymous
      ? "Anonymous"
      : author?.display || "User";

    const authorProfileUrl =
      !comment.is_anonymous && author?.type === "public" && author.clickable && author.username
        ? `/user/${author.username.replace(/^@/, "")}`
        : null;

    return (
      <div key={comment.id} className={`flex gap-3 py-3 ${isReply ? "ml-8" : ""}`}>
        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-purple-500/10">
          {comment.is_anonymous ? (
            <NextImage width={176} height={176} loading="eager" src="/anonymous-avatar.png" alt="Anonymous avatar" className="h-full w-full rounded-full object-cover" />
          ) : author?.avatar_url ? (
            <NextImage width={176} height={176} loading="eager" unoptimized src={author.avatar_url} alt={displayName} className="h-full w-full rounded-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-purple-500">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="inline-block max-w-full rounded-2xl bg-background px-3 py-2.5">
            <div className="mb-1 flex min-w-0 items-center gap-1">
              {authorProfileUrl ? (
                <Link href={authorProfileUrl} className="truncate text-xs font-semibold text-foreground hover:text-purple-500">
                  {displayName}
                </Link>
              ) : (
                <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
              )}
              {author?.is_verified_admin && !comment.is_anonymous && <VerifiedAdminBadge size={15} />}
              {!comment.is_anonymous && <RelationshipBadge author={author} size={14} />}
              <RelativeTimestamp value={comment.created_at} separator className="text-[10px] text-muted" />
            </div>

            <div className="mb-1 flex items-center gap-2">
              {comment.is_op && (
                <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-500">
                  OP
                </span>
              )}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
              {comment.content}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReportContentButton type="comment" id={comment.id} />
            <DeleteComment comment={comment} viewer={currentUser} ownPost={post.isMine === true}
              disabled={commentSubmitting || repliesLoading.includes(comment.id)}
              removed={() => {
                const parent = comment.parent;
                const removedCount = parent ? 1 : 1 + (comment.replies_count ?? 0);
                setCommentsCount(count => Math.max(0, count - removedCount));
                if (parent) {
                  setCommentReplies(current => ({ ...current, [parent]: (current[parent] ?? []).filter(row => row.id !== comment.id) }));
                  setCommentsList(rows => rows.map(row => row.id === parent
                    ? { ...row, replies_count: Math.max(0, row.replies_count - 1) } : row));
                } else {
                  setCommentsList(rows => rows.filter(row => row.id !== comment.id));
                  setThreadCount(count => Math.max(0, count - 1));
                  setExpandedReplies(ids => ids.filter(id => id !== comment.id));
                  setCommentReplies(current => {
                    const next = { ...current };
                    delete next[comment.id];
                    return next;
                  });
                  setReplyTo(current => current?.id === comment.id ? null : current);
                }
                commentInputRef.current?.focus({ preventScroll: true });
              }} />
          </div>

          {!isReply && comment.can_reply && (
            <button
              type="button"
              onClick={() => {
                setReplyTo(comment);
                setCommentContent("");
                commentInputRef.current?.focus();
              }}
              className="mt-1 flex items-center gap-1 px-2 text-xs font-semibold text-purple-500 hover:text-purple-400"
            >
              <Reply className="h-3.5 w-3.5" />
              Reply
            </button>
          )}

          {!isReply && comment.replies_count > 0 && (
            <button
              type="button"
              onClick={() => handleToggleReplies(comment)}
              className="mt-1 flex items-center gap-1 px-2 text-xs font-semibold text-purple-500 hover:text-purple-400"
            >
              {repliesLoading.includes(comment.id) ? (
                <OrnderSpinner size={16} label="Updating post" className="text-current" />
              ) : expandedReplies.includes(comment.id) ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              {expandedReplies.includes(comment.id)
                ? "Hide replies"
                : `View ${comment.replies_count} ${comment.replies_count === 1 ? "reply" : "replies"}`}
            </button>
          )}

          {!isReply && expandedReplies.includes(comment.id) && (
            <div className="mt-1 border-l border-theme pl-2">
              {(commentReplies[comment.id] ?? []).map((reply) =>
                renderComment(reply, true)
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Comment composer shared by desktop and mobile.
  const renderCommentComposer = () => (
    <div className="border-t border-theme bg-surface p-3">
      {replyTo && (
        <div className="mb-2 flex items-center justify-between rounded-lg bg-purple-500/10 px-3 py-2">
          <p className="text-xs text-purple-500">
            Replying to {replyTo.is_anonymous ? "Anonymous" : replyTo.author_info?.display || "User"}
            {!replyTo.is_anonymous && <RelationshipBadge author={replyTo.author_info} size={14} />}
          </p>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="text-xs font-semibold text-muted hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
        <p className="text-[11px] font-medium text-muted">
          {replyTo ? "Write a supportive reply" : "Choose how you want to comment"}
        </p>
        <p className="text-[11px] text-purple-500">
          {anonymousComment
            ? "Posting anonymously"
            : `Posting as ${currentUserName}`}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {/* Profile picture with identity dropdown */}
        <div className="relative shrink-0">
          {/* Explanatory tip appears as soon as the comments composer opens. */}
          {showIdentityHint && !identityMenuOpen && (
            <div className="absolute bottom-[calc(100%+14px)] left-0 z-[60] w-64 max-w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="relative rounded-2xl border border-purple-500/20 bg-surface p-3.5 text-left shadow-2xl shadow-black/20">
                <button
                  type="button"
                  onClick={() => setShowIdentityHint(false)}
                  aria-label="Dismiss identity explanation"
                  className="absolute right-2 top-2 rounded-full p-1 text-muted transition hover:bg-purple-500/10 hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <p className="pr-5 text-xs font-semibold text-foreground">
                  Choose your identity
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Comment anonymously to keep your profile hidden, or choose your profile picture to comment publicly.
                </p>
                <span className="absolute -bottom-1.5 left-4 h-3 w-3 rotate-45 border-b border-r border-purple-500/20 bg-surface" />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowIdentityHint(false);
              setIdentityMenuOpen((open) => !open);
            }}
            aria-label="Choose comment identity"
            aria-expanded={identityMenuOpen}
            className="relative h-11 w-11 overflow-hidden rounded-full transition"
          >
            {anonymousComment ? (
              <NextImage width={176} height={176} loading="eager"
                src="/anonymous-avatar.png"
                alt="Anonymous"
                className="h-full w-full object-cover"
              />
            ) : currentUser?.avatar_url ? (
              <NextImage width={176} height={176} loading="eager" unoptimized
                src={currentUser.avatar_url}
                alt={currentUserName}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-purple-500/10 text-sm font-semibold text-purple-500">
                {currentUserInitial}
              </div>
            )}
          </button>

          {/* Identity dropdown */}
          {identityMenuOpen && (
            <>
              <button
                type="button"
                aria-label="Close identity menu"
                onClick={() => setIdentityMenuOpen(false)}
                className="fixed inset-0 z-40 cursor-default"
              />

              <div className="absolute bottom-14 left-0 z-50 w-52 overflow-hidden rounded-xl border border-theme bg-surface p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAnonymousComment(true);
                    setIdentityMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition hover:bg-purple-500/10 ${
                    anonymousComment ? "bg-purple-500/10" : ""
                  }`}
                >
                  <NextImage width={176} height={176} loading="eager"
                    src="/anonymous-avatar.png"
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                  />
                  <span className="flex-1 text-sm font-medium text-foreground">
                    Anonymous
                  </span>
                  {anonymousComment && (
                    <Check className="h-4 w-4 text-purple-500" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAnonymousComment(false);
                    setIdentityMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition hover:bg-purple-500/10 ${
                    !anonymousComment ? "bg-purple-500/10" : ""
                  }`}
                >
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-purple-500/10">
                    {currentUser?.avatar_url ? (
                      <NextImage width={176} height={176} loading="eager" unoptimized
                        src={currentUser.avatar_url}
                        alt={currentUserName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-purple-500">
                        {currentUserInitial}
                      </div>
                    )}
                  </div>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {currentUserName}
                  </span>
                  {!anonymousComment && (
                    <Check className="h-4 w-4 text-purple-500" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Rounded comment input */}
        <div className="flex min-h-14 flex-1 items-center rounded-full border border-theme bg-background px-4 transition-colors focus-within:border-purple-500">
          <textarea
            ref={commentInputRef}
            value={commentContent}
            onChange={(event) => setCommentContent(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                handleSubmitComment();
              }
            }}
            rows={1}
            placeholder={replyTo ? "Write a reply..." : "Add a comment..."}
            className="max-h-24 min-h-8 flex-1 resize-none bg-transparent py-2 text-sm text-foreground outline-none placeholder:text-muted"
          />

          <button
            type="button"
            onClick={handleSubmitComment}
            disabled={!commentContent.trim() || commentSubmitting}
            aria-label="Send comment"
            className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-purple-500 transition hover:bg-purple-500/10 disabled:opacity-40"
          >
            {commentSubmitting ? (
              <OrnderSpinner size={22} label="Loading comments" className="text-purple-500" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

    </div>
  );

  // Comments list shared by desktop and mobile.
  const renderCommentsList = () => {
    const visibleComments = showAllComments
      ? commentsList
      : commentsList.slice(-3);

    if (commentsLoading && !commentsLoaded) {
      return (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
          <OrnderSpinner size={18} label="Submitting comment" className="text-current" />
          Loading comments...
        </div>
      );
    }

    if (commentsError && !commentsLoaded) {
      return (
        <div className="py-6 text-center">
          <button
            type="button"
            onClick={loadComments}
            className="mt-2 text-xs font-semibold text-purple-500 hover:text-purple-400"
          >
            Try again
          </button>
        </div>
      );
    }

    if (commentsList.length === 0) {
      return (
        <div className="py-8 text-center">
          <MessageCircle className="mx-auto mb-2 h-7 w-7 text-muted/60" />
          <p className="text-sm font-medium text-foreground">
            No comments yet
          </p>
          <p className="mt-1 text-xs text-muted">
            Be the first to join the conversation.
          </p>
        </div>
      );
    }

    return (
      <div>
        {commentsList.length > 3 && !showAllComments && (
          <button
            type="button"
            onClick={() => setShowAllComments(true)}
            className="mb-2 text-xs font-semibold text-purple-500 hover:text-purple-400"
          >
            View all comments ({commentsCount})
          </button>
        )}

        {visibleComments.map((comment) => renderComment(comment))}

        {showAllComments && commentsList.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAllComments(false)}
            className="mt-2 text-xs font-semibold text-purple-500 hover:text-purple-400"
          >
            Show less
          </button>
        )}

        {commentsLoaded && commentsList.length < threadCount && (
          <p className="mt-3 text-center text-xs text-muted">
            Showing {commentsList.length} of {threadCount} top-level comments.
          </p>
        )}
      </div>
    );
  };

  return (
    <article className="overflow-visible rounded-2xl border border-theme bg-surface p-4 shadow-sm transition-all duration-200 hover:border-purple-500/35 hover:shadow-lg hover:shadow-purple-500/5 sm:p-6">

      <PostHeader
        postId={String(post.id)}
        authorUsername={!isOwnPost && !post.anonymous ? post.username?.replace(/^@/, "") : undefined}
        isOwnPost={isOwnPost}
        isAnonymous={post.anonymous}
        category={post.category}
        intent={intentLabels[post.intent]}
        createdAt={post.createdAt}
        commentsEnabled={post.allowComments}
        canArchive={post.isMine === true}
        onArchive={post.isMine ? handleArchive : undefined}
      >
        {/* Author avatar */}
        {canViewProfile ? (
          <Link
            data-post-avatar
            href={profileUrl!}
            aria-label={`View ${post.author}'s profile`}
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 text-sm font-semibold text-white transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-purple-500 sm:h-12 sm:w-12 sm:text-base"
          >
            {post.avatar ? (
              <NextImage width={176} height={176} loading="eager" unoptimized
                src={post.avatar}
                alt={post.author}
                className="h-full w-full object-cover"
              />
            ) : (
              post.author.charAt(0).toUpperCase()
            )}
          </Link>
        ) : (
          <div data-post-avatar className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-semibold text-white sm:h-12 sm:w-12 sm:text-base ${post.anonymous ? "bg-purple-500/10 text-purple-500" : "bg-gradient-to-br from-purple-500 to-indigo-600"}`}>
            {post.anonymous ? (
              <NextImage width={176} height={176} loading="eager"
                src="/anonymous-avatar.png"
                alt="Anonymous avatar"
                className="h-full w-full object-cover"
              />
            ) : post.avatar ? (
              <NextImage width={176} height={176} loading="eager" unoptimized
                src={post.avatar}
                alt={post.author}
                className="h-full w-full object-cover"
              />
            ) : (
              post.author.charAt(0).toUpperCase()
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-nowrap items-center gap-1">
          {canViewProfile ? (
            <Link
              href={profileUrl!}
              className="truncate text-[13px] font-semibold text-foreground outline-none transition-colors hover:text-purple-500 focus-visible:text-purple-500 sm:text-sm"
            >
              {post.author}
            </Link>
          ) : (
            <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
              {post.anonymous ? "Anonymous" : post.author}
            </p>
          )}

          {showVerifiedBadge && (
            <VerifiedAdminBadge size={16} />
          )}
          {!post.anonymous && !isOwnPost && <RelationshipBadge username={post.username} />}
        </div>
      </PostHeader>

      {/* Post content */}
      <div
        ref={contentRef}
        className="mt-3 whitespace-pre-wrap break-words text-foreground sm:mt-5"
        style={{
          fontSize: "var(--post-font-size, 14px)",
          lineHeight: "var(--post-line-height, 1.65)",
          display: expanded ? "block" : "-webkit-box",
          WebkitLineClamp: expanded ? "unset" : 5,
          WebkitBoxOrient: "vertical",
          overflow: expanded ? "visible" : "hidden",
        }}
      >
        {post.content}
      </div>

      {/* See more / See less */}
      {(isClamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((previous) => !previous)}
          aria-expanded={expanded}
          className="mt-2 rounded text-xs font-semibold text-purple-500 outline-none transition-colors hover:text-purple-400 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:text-sm"
        >
          {expanded ? "See less" : "See more"}
        </button>
      )}

      {/* Support Bar for posts where comments are disabled */}
      {!historyOnly && !post.allowComments && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-purple-500/5 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              This post is a quiet space.
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {isOwnPost
                ? "Comments are turned off on this post."
                : "Comments are turned off, but you can still send the author a private, supportive letter."}
            </p>
          </div>
          {!isOwnPost && <button
            type="button"
            onClick={() => {
              setLetterOpen(true);

            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-purple-700 active:scale-95"
          >
            <Mail className="h-4 w-4" />
            Send a letter
          </button>}
        </div>
      )}

      {/* Engagement */}
      {!historyOnly && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-theme pt-3 sm:mt-5 sm:gap-3">
        <div className="flex items-center gap-0.5 sm:gap-1">

          {/* Reaction selector */}
          <div
            className="relative"
            onMouseEnter={() => setReactionPanelOpen(true)}
            onMouseLeave={() => setReactionPanelOpen(false)}
          >
            <div
              role="group"
              aria-label="Choose a reaction"
              className={`absolute bottom-full left-0 z-30 mb-3 flex items-center gap-1.5 rounded-2xl border border-purple-500/20 bg-surface p-2 shadow-xl shadow-purple-950/15 transition-all duration-200 ${
                reactionPanelOpen
                  ? "visible translate-y-0 scale-100 opacity-100"
                  : "invisible translate-y-2 scale-90 opacity-0"
              }`}
            >
              {reactions.map((reaction) => {
                const active = reactionCounts.mine.includes(reaction.type);

                return (
                  <button
                    key={reaction.type}
                    type="button"
                    onClick={() => handleReaction(reaction.type)}
                    disabled={reactionLoading}
                    aria-label={reaction.label}
                    aria-pressed={active}
                    title={reaction.label}
                    className={`group flex h-11 w-11 flex-col items-center justify-center rounded-xl transition-all duration-200 hover:-translate-y-1 hover:bg-purple-500/10 active:scale-90 disabled:cursor-wait disabled:opacity-50 sm:h-12 sm:w-12 ${
                      active
                        ? "bg-purple-500/15 ring-1 ring-purple-500/40"
                        : ""
                    }`}
                  >
                    <span className="text-xl transition-transform duration-200 group-hover:scale-125 sm:text-2xl">
                      {reaction.emoji}
                    </span>

                    <span className="mt-0.5 text-[9px] font-medium text-muted">
                      {reaction.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setReactionPanelOpen((open) => !open)}
              aria-label="Choose a reaction"
              aria-expanded={reactionPanelOpen}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-2 max-[410px]:gap-1 max-[410px]:px-1 max-sm:text-[11px]! text-[11px] font-medium outline-none transition-all duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-2 sm:px-3 sm:text-xs ${
                myReaction
                  ? "bg-purple-500/10 text-purple-500"
                  : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
              }`}
            >
              {myReaction ? (
                <span className="text-base leading-none sm:text-lg">
                  {
                    reactions.find(
                      (reaction) => reaction.type === myReaction
                    )?.emoji
                  }
                </span>
              ) : (
                <Heart className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              )}

              {totalReactions}
            </button>
          </div>

          {/* Comments button: only available when comments are enabled */}
          {post.allowComments && (
            <button
              type="button"
              onClick={handleOpenComments}
              aria-label="Open comments"
              aria-expanded={commentsOpen}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-2 max-[410px]:gap-1 max-[410px]:px-1 max-sm:text-[11px]! text-[11px] font-medium text-muted outline-none transition-colors hover:bg-purple-500/10 hover:text-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-2 sm:px-3 sm:text-xs"
            >
              <MessageCircle className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              {commentsCount} comments
            </button>
          )}
          {post.allowComments && !isOwnPost && (
            <button
              type="button"
              onClick={() => {
                setLetterOpen(true);

              }}
              aria-label="Send a private letter"
              className="flex items-center gap-1.5 rounded-full px-2.5 py-2 max-[410px]:gap-1 max-[410px]:px-1 max-sm:text-[11px]! text-[11px] font-medium text-muted outline-none transition-colors hover:bg-purple-500/10 hover:text-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-2 sm:px-3 sm:text-xs"
            >
              <Mail className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              <span>Letter</span>
            </button>
          )}
        </div>

        {/* Share and save */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => void handleToggleSaved()}
            disabled={saveLoading}
            aria-label={saved ? "Remove saved post" : "Save post"}
            aria-pressed={saved}
            className={`flex h-8 w-8 items-center justify-center rounded-full outline-none transition-all duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 disabled:cursor-wait disabled:opacity-50 sm:h-9 sm:w-9 ${
              saved
                ? "bg-purple-500/10 text-purple-500"
                : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
            }`}
          >
            <Bookmark
              className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
              fill={saved ? "currentColor" : "none"}
            />
          </button>
        </div>
      </div>}

      {/* Desktop inline comments */}
      {post.allowComments && commentsOpen && (
        <div className="mt-4 hidden overflow-hidden rounded-xl border border-theme md:block">
          <div className="flex items-center justify-between border-b border-theme px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">
              Comments ({commentsCount})
            </h3>

            <button
              type="button"
              onClick={() => setCommentsOpen(false)}
              aria-label="Close comments"
              className="rounded-full p-1.5 text-muted transition-colors hover:bg-purple-500/10 hover:text-purple-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[420px] overflow-y-auto px-4 py-2">
            {renderCommentsList()}
          </div>

          {renderCommentComposer()}
        </div>
      )}

      {/* Mobile comments bottom sheet */}
      {post.allowComments && commentsOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close comments"
            onClick={() => setCommentsOpen(false)}
            className="absolute inset-0 bg-black/60"
          />

          <section
            role="dialog"
            aria-modal="true"
            aria-label="Post comments"
            className="absolute bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-0 flex max-h-[calc(85dvh-6.5rem-env(safe-area-inset-bottom))] w-full flex-col overflow-hidden rounded-t-3xl border-t border-theme bg-surface shadow-2xl animate-in slide-in-from-bottom duration-200"
          >
            <div className="flex justify-center py-2">
              <div className="h-1 w-10 rounded-full bg-muted/40" />
            </div>

            <div className="flex items-center justify-between border-b border-theme px-4 pb-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Comments
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  {commentsCount} comments
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Close comments"
                className="rounded-full p-2 text-muted transition-colors hover:bg-purple-500/10 hover:text-purple-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2">
              {renderCommentsList()}
            </div>

            <div className="shrink-0 border-t border-theme pb-[env(safe-area-inset-bottom)]">
              {renderCommentComposer()}
            </div>
          </section>
        </div>
      )}

      {/* Send Letter modal */}
      {letterOpen && !isOwnPost && (
        createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close letter dialog"
            onClick={() => setLetterOpen(false)}
            className="absolute inset-0"
          />
          <section
            role="dialog"
            aria-modal="true"
            ref={letterDialog}
            tabIndex={-1}
            onKeyDown={event => { if (event.key === "Escape" && !letterSubmitting) setLetterOpen(false); }}
            aria-labelledby={`letter-title-${post.id}`}
            className="relative z-10 max-h-full w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-theme bg-surface p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id={`letter-title-${post.id}`} className="text-lg font-semibold text-foreground">
                  Send a private letter
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Share a little support with the person behind this post.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLetterOpen(false)}
                aria-label="Close"
                className="rounded-full p-2 text-muted transition hover:bg-purple-500/10 hover:text-purple-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

                <textarea
                  value={letterContent}
                  onChange={(event) => setLetterContent(event.target.value.slice(0, 500))}
                  rows={5}
                  maxLength={500}
                  placeholder="Write something kind..."
                  className="mt-5 w-full resize-none rounded-2xl border border-theme bg-background p-3 text-sm text-foreground outline-none transition focus:border-purple-500"
                />

                <div className="mt-1 flex items-center justify-between text-xs text-muted">
                  <span>Maximum 500 characters</span>
                  <span>{letterContent.length}/500</span>
                </div>

                <div className="mt-4 flex items-center gap-3 rounded-xl border border-purple-500/15 bg-purple-500/5 p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-purple-500">
                    <VenetianMask className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <p className="text-sm leading-relaxed text-muted">
                    Your letter will be sent anonymously. Your identity won&apos;t be shared with the recipient.
                  </p>
                </div>


                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLetterOpen(false)}
                    className="rounded-full px-4 py-2.5 text-sm font-medium text-muted transition hover:bg-purple-500/10 hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSendLetter}
                    disabled={!letterContent.trim() || letterSubmitting}
                    className="inline-flex items-center gap-2 rounded-full bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {letterSubmitting && (
                      <OrnderSpinner size={18} label="Sending letter" className="text-current" />
                    )}
                    Send letter
                  </button>
                </div>
          </section>
        </div>,
        document.body
        )
      )}
    </article>
  );
}
