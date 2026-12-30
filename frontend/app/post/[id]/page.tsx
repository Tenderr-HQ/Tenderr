
"use client";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast, reportFailure } from "@/lib/toast";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  createComment,
  getComments,
  getCommentReplies,
  getPost,
  toggleReaction,
  toggleSavePost,
  deletePost,
} from "@/lib/api/posts";
import { applyReaction } from "@/lib/reactions";
import type { CommentDto, PostDto, ReactionType } from "@/lib/api/types";
import AuthorChip from "@/components/identity/author-chip";
import PostHeader from "@/components/posts/PostHeader";

import DeleteComment from "@/components/posts/DeleteComment";
import { getCachedMe } from "@/lib/api/accounts";
import type { MeDto } from "@/lib/api/types";

const categoryLabels: Record<string, string> = {
  love: "Love",
  life: "Life",
  mental_health: "Mental Health",
  family: "Family",
};

export default function PostDetailsPage() {
  const [viewer, setViewer] = useState<MeDto | null>(null);
  useEffect(() => {
    let active = true;
    void getCachedMe().then(me => { if (active) setViewer(me); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const postId = params.id;

  const [post, setPost] = useState<PostDto | null>(null);
  const [comments, setComments] = useState<CommentDto[]>([]);
  const [commentText, setCommentText] = useState("");
  const [anonymous, setAnonymous] = useState(false);

  const [loading, setLoading] = useState(true);
  const [commentsFailed, setCommentsFailed] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reactionLoading, setReactionLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pageError, setPageError] = useState("");

  const loadPost = useCallback(async () => {
    if (!postId) return;

    try {
      setLoading(true);
      setPageError("");

      const result = await getPost(postId);
      setPost(result);
    } catch {
      reportFailure(setPageError, "We couldn't load this post. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  const loadComments = useCallback(async () => {
    if (!postId) return;

    try {
      setCommentsLoading(true);
    setCommentsFailed(false);

      const result = await getComments(postId);
      setComments(result.results);
    } catch {
      setCommentsFailed(true);
      toast.error("We couldn't load the comments. Please try again.");
    } finally {
      setCommentsLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    // These functions start async requests and update state after they resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPost();
    loadComments();
  }, [loadPost, loadComments]);

  const handleReaction = async (type: ReactionType) => {
    if (!post || reactionLoading) return;

    setReactionLoading(true);

    try {
      const result = await toggleReaction(post.id, type);
      setPost(current => current?.id === post.id ? {
        ...current, reactions: applyReaction(current.reactions, type, result.toggled),
      } : current);
    } catch {
      toast.error("We couldn't update your reaction. Please try again.");
    } finally {
      setReactionLoading(false);
    }
  };

  const handleSave = async () => {
    if (!post || saving) return;

    setSaving(true);

    try {
      const result = await toggleSavePost(post.id);
      toast.success(result.saved ? "Post saved." : "Post removed from saved posts.");

      setPost((current) =>
        current ? { ...current, is_saved: result.saved } : current
      );
    } catch {
      toast.error("We couldn't update your saved posts. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();


    if (!commentText.trim()) {
      toast.error("Please write something before commenting.");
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
      toast.error("Your comment couldn't be posted. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: "A conversation on Ornder",
          text: "Join this conversation on Ornder.",
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied.");
      }
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === "AbortError")) toast.error("Could not share this post.");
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
        <PostHeader
          author={post.author_info}
          postId={post.id}
          isOwnPost={post.is_mine}
          isAnonymous={post.is_anonymous || post.author_info.type === "anonymous"}
          category={categoryLabels[post.category] || post.category}
          createdAt={post.created_at}
          commentsEnabled={post.allow_comments}
          canArchive={post.is_mine}
          onArchive={post.is_mine ? async () => {
            await deletePost(post.id);
            router.replace("/home");
          } : undefined}
        />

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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
          <button
            onClick={() => handleReaction("love")}
            aria-pressed={hasReacted}
            disabled={reactionLoading}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition hover:bg-purple-500/10 disabled:opacity-50 ${
              hasReacted ? "text-purple-400" : "text-muted"
            }`}
          >
            <span>{hasReacted ? "♥" : "♡"}</span>
            <span>{hasReacted ? "Liked" : "Like"}</span>
          </button>

          <button
            onClick={() => handleReaction("me_too")}
            disabled={reactionLoading}
            aria-pressed={post.reactions.mine.includes("me_too")}
            className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-purple-500/10 aria-pressed:text-purple-500 disabled:opacity-50"
          >
            Me Too ({post.reactions.me_too})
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


        <div className="mt-8 space-y-6">
          {commentsFailed ? <button onClick={loadComments} className="underline">Retry comments</button> : commentsLoading ? (
            <p className="py-6 text-center text-sm text-muted">
              Loading comments...
            </p>
          ) : comments.length > 0 ? (
            comments.map((comment) => (
              <article key={comment.id} className="flex gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {comment.is_anonymous ? "Anonymous" : <AuthorChip author={comment.author_info} showAvatar={false} />}

                    {comment.is_op && (
                      <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] text-purple-400">
                        Original poster
                      </span>
                    )}

                    <RelativeTimestamp value={comment.created_at} separator />
                  </div>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">
                    {comment.content}
                  </p>

                  <DeleteComment comment={comment} viewer={viewer} ownPost={post.is_mine === true}
                    removed={() => {
                      setComments(rows => rows.filter(row => row.id !== comment.id));
                      setPost(current => current && { ...current,
                        comments_count: Math.max(0, (current.comments_count ?? 1) - 1 - comment.replies_count) });
                    }} />
                  {comment.replies_count > 0 && (
                    <Replies comment={comment} viewer={viewer} ownPost={post.is_mine === true}
                      onRemoved={() => {
                        setComments(rows => rows.map(row => row.id !== comment.id ? row :
                          { ...row, replies_count: Math.max(0, row.replies_count - 1) }));
                        setPost(current => current && { ...current, comments_count: Math.max(0, (current.comments_count ?? 1) - 1) });
                      }} />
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

function Replies({ comment, viewer, ownPost, onRemoved }: {
  comment: CommentDto;
  viewer: MeDto | null;
  ownPost: boolean;
  onRemoved: () => void;
}) {
  const [rows, setRows] = useState<CommentDto[]>();
  const [busy, setBusy] = useState(false);
  async function show() {
    if (busy) return;
    if (rows) return setRows(undefined);
    setBusy(true);
    try {
      const page = await getCommentReplies(comment.id);
      setRows(page.results.filter(row => row.parent === comment.id));
    } catch {
      toast.error("Could not load replies. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt-2">
    <button type="button" className="min-h-10 text-sm text-purple-500" onClick={show}
      disabled={busy} aria-expanded={!!rows}>
      {busy ? "Loading replies..." : rows ? "Hide replies" :
        `View ${comment.replies_count} ${comment.replies_count === 1 ? "reply" : "replies"}`}
    </button>
    {rows?.map(row => <div key={row.id} className="mt-2 border-l border-theme pl-3 text-sm">
      {row.is_anonymous ? "Anonymous" : <AuthorChip author={row.author_info} showAvatar={false} />}
      <RelativeTimestamp value={row.created_at} separator />
      <p className="whitespace-pre-wrap break-words">{row.content}</p>
      <DeleteComment comment={row} viewer={viewer} ownPost={ownPost} removed={() => {
        setRows(current => current?.filter(item => item.id !== row.id));
        onRemoved();
      }} />
    </div>)}
  </div>;
}
