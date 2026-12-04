
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  createComment,
  getComments,
  getPost,
  toggleReaction,
  toggleSavePost,
} from "@/lib/api/posts";
import type { CommentDto, PostDto } from "@/lib/api/types";

function formatDate(date: string) {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) return "";

  return value.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const categoryLabels: Record<string, string> = {
  love: "Love",
  life: "Life",
  mental_health: "Mental Health",
  family: "Family",
};

export default function PostDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const postId = params.id;

  const [post, setPost] = useState<PostDto | null>(null);
  const [comments, setComments] = useState<CommentDto[]>([]);
  const [commentText, setCommentText] = useState("");
  const [anonymous, setAnonymous] = useState(false);

  const [loading, setLoading] = useState(true);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reactionLoading, setReactionLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [showShareNotice, setShowShareNotice] = useState(false);

  const loadPost = useCallback(async () => {
    if (!postId) return;

    try {
      setLoading(true);
      setPageError("");

      const result = await getPost(postId);
      setPost(result);
    } catch {
      setPageError("We couldn't load this post. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  const loadComments = useCallback(async () => {
    if (!postId) return;

    try {
      setCommentsLoading(true);

      const result = await getComments(postId);
      setComments(result.results);
    } catch {
      setError("We couldn't load the comments. Please refresh the page.");
    } finally {
      setCommentsLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
    loadComments();
  }, [loadPost, loadComments]);

  const handleReaction = async () => {
    if (!post || reactionLoading) return;

    setReactionLoading(true);

    try {
      await toggleReaction(post.id, "love");
      await loadPost();
    } catch {
      setError("We couldn't update your reaction. Please try again.");
    } finally {
      setReactionLoading(false);
    }
  };

  const handleSave = async () => {
    if (!post || saving) return;

    setSaving(true);

    try {
      const result = await toggleSavePost(post.id);

      setPost((current) =>
        current ? { ...current, is_saved: result.saved } : current
      );
    } catch {
      setError("We couldn't update your saved posts. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!commentText.trim()) {
      setError("Please write something before commenting.");
      return;
    }

    if (!post || !post.allow_comments) return;

    try {
      setSubmitting(true);

      await createComment(post.id, {
        content: commentText.trim(),
        is_anonymous: anonymous,
      });

      setCommentText("");
      await Promise.all([loadComments(), loadPost()]);
    } catch {
      setError("Your comment couldn't be posted. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: "A conversation on Tenderr",
          text: "Join this conversation on Tenderr.",
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        setShowShareNotice(true);
        window.setTimeout(() => setShowShareNotice(false), 2500);
      }
    } catch {
      // Sharing was cancelled or unavailable.
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl py-20 text-center text-muted">
        Loading conversation...
      </div>
    );
  }

  if (pageError || !post) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-12 text-center">
        <p className="text-sm text-red-400">
          {pageError || "This post could not be found."}
        </p>

        <button
          onClick={() => loadPost()}
          className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-500"
        >
          Try again
        </button>

        <div>
          <button
            onClick={() => router.back()}
            className="text-sm text-muted hover:text-foreground"
          >
            Go back
          </button>
        </div>
      </div>
    );
  }

  const hasReacted = post.reactions.mine.includes("love");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
      >
        <span>←</span> Back
      </button>

      {/* Post */}
      <article className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-500/15 text-lg">
              {post.author_info.type === "anonymous" ? "?" : "👤"}
            </div>

            <div className="min-w-0">
              {post.author_info.clickable && post.author_info.username ? (
                <Link
                  href={`/profile/${post.author_info.username}`}
                  className="text-sm font-semibold text-foreground hover:text-purple-400"
                >
                  {post.author_info.display}
                </Link>
              ) : (
                <p className="text-sm font-semibold text-foreground">
                  {post.author_info.display}
                </p>
              )}

              <p className="mt-1 text-xs text-muted">
                {formatDate(post.created_at)}
              </p>
            </div>
          </div>

          <span className="rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-400">
            {categoryLabels[post.category] || post.category}
          </span>
        </div>

        <p className="mt-6 whitespace-pre-wrap text-sm leading-8 text-foreground sm:text-base">
          {post.content}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-theme pb-5 text-xs text-muted">
          <span>
            {post.reactions.love} people found this meaningful
          </span>
          <span>
            {post.comments_count ?? comments.length} comments
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-4">
          <button
            onClick={handleReaction}
            disabled={reactionLoading}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition hover:bg-purple-500/10 disabled:opacity-50 ${
              hasReacted ? "text-purple-400" : "text-muted"
            }`}
          >
            <span>{hasReacted ? "♥" : "♡"}</span>
            <span>{hasReacted ? "Liked" : "Like"}</span>
          </button>

          <button
            onClick={handleShare}
            className="rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-purple-500/10 hover:text-foreground"
          >
            ↗ Share
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className={`rounded-lg px-3 py-2 text-sm transition hover:bg-purple-500/10 disabled:opacity-50 ${
              post.is_saved ? "text-purple-400" : "text-muted"
            }`}
          >
            {post.is_saved ? "★ Saved" : "☆ Save"}
          </button>
        </div>

        {showShareNotice && (
          <p className="mt-3 text-xs text-green-400">
            Link copied to clipboard.
          </p>
        )}
      </article>

      {/* Comments */}
      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-foreground">Comments</h2>
            <p className="mt-1 text-xs text-muted">
              Join the conversation.
            </p>
          </div>

          <span className="rounded-lg bg-surface-elevated px-3 py-2 text-xs text-muted">
            {post.comments_count ?? comments.length} comments
          </span>
        </div>

        {post.allow_comments ? (
          <form onSubmit={handleComment} className="mt-6">
            <div className="rounded-xl border border-theme bg-surface-elevated p-4">
              <textarea
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder="Share your thoughts..."
                rows={4}
                maxLength={1000}
                className="w-full resize-none bg-transparent text-sm leading-6 text-foreground outline-none placeholder:text-muted"
              />

              <div className="mt-3 flex flex-col gap-3 border-t border-theme pt-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(event) => setAnonymous(event.target.checked)}
                    className="accent-purple-500"
                  />
                  Comment anonymously
                </label>

                <span className="text-xs text-muted">
                  {commentText.length}/1000
                </span>
              </div>
            </div>

            {error && (
              <p role="alert" className="mt-2 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-4 w-full rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? "Posting..." : "Post comment"}
            </button>
          </form>
        ) : (
          <div className="mt-6 rounded-xl border border-theme bg-surface-elevated p-4 text-sm text-muted">
            Comments have been turned off for this post.
          </div>
        )}

        {error && !post.allow_comments && (
          <p role="alert" className="mt-3 text-xs text-red-400">
            {error}
          </p>
        )}

        <div className="mt-8 space-y-6">
          {commentsLoading ? (
            <p className="py-6 text-center text-sm text-muted">
              Loading comments...
            </p>
          ) : comments.length > 0 ? (
            comments.map((comment) => (
              <article key={comment.id} className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-sm text-purple-400">
                  {comment.author_info.type === "anonymous"
                    ? "?"
                    : comment.author_info.display.charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {comment.author_info.clickable &&
                    comment.author_info.username ? (
                      <Link
                        href={`/profile/${comment.author_info.username}`}
                        className="text-sm font-semibold text-foreground hover:text-purple-400"
                      >
                        {comment.author_info.display}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold text-foreground">
                        {comment.author_info.display}
                      </p>
                    )}

                    {comment.is_op && (
                      <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] text-purple-400">
                        Original poster
                      </span>
                    )}

                    <span className="text-xs text-muted">
                      · {formatDate(comment.created_at)}
                    </span>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">
                    {comment.content}
                  </p>

                  {comment.replies_count > 0 && (
                    <p className="mt-2 text-xs text-muted">
                      {comment.replies_count}{" "}
                      {comment.replies_count === 1 ? "reply" : "replies"}
                    </p>
                  )}
                </div>
              </article>
            ))
          ) : (
            <p className="py-10 text-center text-sm text-muted">
              No comments yet. Be the first to join the conversation.
            </p>
          )}
        </div>
      </section>

      <div className="pb-4 text-center">
        <Link
          href="/home"
          className="text-sm font-medium text-purple-400 transition hover:text-purple-300"
        >
          Explore more conversations →
        </Link>
      </div>
    </div>
  );
}