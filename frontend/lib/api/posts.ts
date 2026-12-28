
/**
 * posts.ts
 *
 * Client for `/api/posts/*` — feed, posts, comments, reactions,
 * anonymous letters, and saved posts.
 *
 * PAGINATION:
 * Every list endpoint returns:
 * { count, next, previous, results }
 */

import { markRemoved } from "./removed-posts";
import { apiClient } from "./client";

import type {
  CommentDto,
  CreateCommentPayload,
  CreatePostPayload,
  LetterDto,
  Paginated,
  PostCategory,
  PostDto,
  PostIntent,
  ReactionType,
  SendLetterPayload,
} from "./types";

// ────────────────────────────────────────────────────────────
// Feed tabs
// ────────────────────────────────────────────────────────────

export const FEED_TABS = [
  "for_you",
  "most_discussed",
  "latest",
  "recommended",
] as const;

export type FeedTab = (typeof FEED_TABS)[number];

export const FEED_TAB_LABELS: Record<FeedTab, string> = {
  for_you: "For you",
  most_discussed: "Most discussed",
  latest: "Latest",
  recommended: "Recommended",
};

// ────────────────────────────────────────────────────────────
// Feed & post list
// ────────────────────────────────────────────────────────────

/**
 * GET /api/posts/?tab=<tab>&page=<n>
 */
export async function getFeed(
  params: {
    tab?: FeedTab;
    category?: PostCategory;
    intent?: PostIntent;
    page?: number;
    seed?: string;
  } = {},
  signal?: AbortSignal,
): Promise<Paginated<PostDto> & { feedSeed: string | null }> {
  const { seed, ...query } = params;
  const forYou = query.tab === "for_you";
  const continuation = forYou && (query.page ?? 1) > 1;
  if (forYou && query.page === 1) delete query.page;
  const { data, headers } = await apiClient.get<Paginated<PostDto>>("posts/", {
    params: continuation && seed ? { ...query, seed } : query, signal,
  });

  const generated = headers["x-feed-seed"];
  const valid = typeof generated === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(generated);
  return { ...data, feedSeed: continuation ? seed ?? null : forYou && valid ? generated : null };
}

/**
 * GET /api/posts/mine/?page=<n>
 *
 * Returns the current user's own posts.
 */
export async function getMyPosts(
  page: number = 1,
): Promise<Paginated<PostDto>> {
  const { data } = await apiClient.get<Paginated<PostDto>>(
    "posts/mine/",
    {
      params: { page },
    },
  );

  return data;
}

/**
 * GET /api/posts/<id>/
 */
export async function getPost(id: string, signal?: AbortSignal): Promise<PostDto> {
  const { data } = await apiClient.get<PostDto>(`posts/${encodeURIComponent(id)}/`, { signal });

  return data;
}

/**
 * POST /api/posts/create/
 */
export async function createPost(
  payload: CreatePostPayload,
): Promise<PostDto> {
  const { data } = await apiClient.post<PostDto>(
    "posts/create/",
    payload,
  );

  return data;
}

/**
 * DELETE /api/posts/<id>/
 *
 * Soft-delete a post.
 */
export async function deletePost(id: string): Promise<void> {
  const result = await apiClient.delete(`posts/${encodeURIComponent(id)}/`);
  if (result.status !== 204) throw Error("Post deletion not confirmed");
  markRemoved(id);
}

export async function deleteComment(id: string) {
  const result = await apiClient.delete(`posts/comments/${encodeURIComponent(id)}/`);
  if (result.status !== 204) throw Error("Comment deletion not confirmed");
}

// ────────────────────────────────────────────────────────────
// Comments and replies
// ────────────────────────────────────────────────────────────

/**
 * GET /api/posts/<post_id>/comments/
 *
 * Returns top-level comments.
 */
export async function getComments(
  postId: string,
): Promise<Paginated<CommentDto>> {
  const { data } = await apiClient.get<Paginated<CommentDto>>(
    `posts/${postId}/comments/`,
  );

  return data;
}

/**
 * POST /api/posts/<post_id>/comments/create/
 *
 * Creates a top-level comment or a one-level reply.
 */
export async function createComment(
  postId: string,
  payload: CreateCommentPayload,
): Promise<CommentDto> {
  const content = payload.content.trim();

  if (!content) {
    throw new Error("Comment cannot be empty.");
  }

  if (content.length > 1000) {
    throw new Error("Comment cannot exceed 1000 characters.");
  }

  const { data } = await apiClient.post<CommentDto>(
    `posts/${postId}/comments/create/`,
    {
      content,
      parent: payload.parent ?? null,
      is_anonymous: payload.is_anonymous,
    },
  );

  return data;
}

/**
 * GET /api/posts/comments/<comment_id>/replies/
 *
 * Fetches replies belonging to a top-level comment.
 */
export async function getCommentReplies(
  commentId: string,
): Promise<Paginated<CommentDto>> {
  const { data } = await apiClient.get<Paginated<CommentDto>>(
    `posts/comments/${encodeURIComponent(commentId)}/replies/`,
  );

  return data;
}

// ────────────────────────────────────────────────────────────
// Reactions
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/react/
 */
export async function toggleReaction(
  postId: string,
  type: ReactionType,
): Promise<{ toggled: boolean; type: ReactionType }> {
  const { data } = await apiClient.post(
    `posts/${postId}/react/`,
    { type },
  );

  return data;
}

// ────────────────────────────────────────────────────────────
// Anonymous Letters
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/letters/
 */
export async function sendLetter(
  postId: string,
  payload: SendLetterPayload,
): Promise<LetterDto> {
  const { data } = await apiClient.post<LetterDto>(
    `posts/${postId}/letters/`,
    payload,
  );

  return data;
}

/**
 * GET /api/posts/letters/inbox/
 */
export async function getLetterInbox(page = 1): Promise<Paginated<LetterDto>> {
  const { data } = await apiClient.get<Paginated<LetterDto>>(
    "posts/letters/inbox/", page > 1 ? { params: { page } } : undefined,
  );

  return data;
}

/**
 * POST /api/posts/letters/<letter_id>/read/
 */
export async function markLetterRead(letterId: string): Promise<void> {
  await apiClient.post(`posts/letters/${letterId}/read/`);
}

// ────────────────────────────────────────────────────────────
// Saved posts
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/save/
 */
export async function toggleSavePost(
  postId: string,
): Promise<{ saved: boolean }> {
  const { data } = await apiClient.post<{ saved: boolean }>(
    `posts/${postId}/save/`,
  );

  return data;
}

/**
 * GET /api/posts/saved/?page=<n>
 */
export async function getSavedPosts(
  page: number = 1,
): Promise<Paginated<PostDto>> {
  const { data } = await apiClient.get<Paginated<PostDto>>(
    "posts/saved/",
    {
      params: { page },
    },
  );

  return data;
}
