/**
 * posts.ts
 *
 * Client for `/api/posts/*` — feed, posts, comments, reactions,
 * anonymous letters, saved posts.
 *
 * ANONYMITY RULES (must be reflected in UI):
 *   - Posts are anonymous by default. `is_anonymous` decides how
 *     the author chip renders (mask vs avatar).
 *   - After every submit, reset the compose form's `is_anonymous`
 *     toggle back to `true`.
 *   - If `allow_comments === false`, hide the comment composer and
 *     show the "support bar" instead (love / me_too / letters).
 *
 * PAGINATION MODEL — READ THIS FIRST:
 *   Every list endpoint returns `Paginated<T>`:
 *     { count, next, previous, results: T[] }
 *
 *   The frontend uses infinite scroll via TanStack Query's
 *   `useInfiniteQuery`. The `next` field (a full URL) is what
 *   `getNextPageParam` parses to find the next page number.
 *   There is no page-number UI, no "Previous" button, no numbered
 *   pagination anywhere in the app.
 *
 *   Page size is fixed at 20 on the backend (DRF PageNumberPagination).
 *   You do NOT pass page_size from the client.
 */
import { apiClient } from './client';
import type {
  CommentDto, CreateCommentPayload, CreatePostPayload,
  LetterDto, Paginated, PostCategory, PostDto, PostIntent,
  ReactionType, SendLetterPayload,
} from './types';

// ────────────────────────────────────────────────────────────
// Feed tabs
// ────────────────────────────────────────────────────────────

/**
 * The four tabs on the home feed.
 *
 * Exported as a const tuple so:
 *   - `FeedTab` is a literal union ('for_you' | 'most_discussed' | ...)
 *     — not `string`. Typo-proof.
 *   - The tab bar UI can iterate `FEED_TABS` to render every tab.
 *   - Adding a fifth tab later is one line here + one backend case.
 */
export const FEED_TABS = [
  'for_you',
  'most_discussed',
  'latest',
  'recommended',
] as const;

export type FeedTab = (typeof FEED_TABS)[number];

/** Human-readable labels for each tab. The UI reads this map. */
export const FEED_TAB_LABELS: Record<FeedTab, string> = {
  for_you: 'For you',
  most_discussed: 'Most discussed',
  latest: 'Latest',
  recommended: 'Recommended',
};

// ────────────────────────────────────────────────────────────
// Feed & post list
// ────────────────────────────────────────────────────────────

/**
 * GET /api/posts/?tab=<tab>&page=<n>
 *
 * The home feed. Four tabs, one endpoint, one page per request.
 *
 * QUERY PARAMS:
 *   - tab:      for_you | most_discussed | latest | recommended
 *               (optional; backend defaults to for_you)
 *   - category: love | life | mental_health | family   (optional, any tab)
 *   - intent:   vent | advice | similar | talk        (optional, any tab)
 *   - page:     1-based page number (used by infinite scroll)
 *
 * TAB SEMANTICS:
 *   - for_you        — newest approved posts, the default
 *   - most_discussed — sorted by approved-comment count, desc
 *   - latest         — posts from the LAST 7 DAYS only, newest first
 *   - recommended    — engagement-weighted, last 7 days:
 *                      score = love + me_too + (approved_comments × 2)
 *
 * RETURN:
 *   Always `Paginated<PostDto>`:
 *     { count: 137, next: "…/api/posts/?tab=for_you&page=2", previous: null, results: [...] }
 *
 *   The `next` URL is what infinite scroll follows. When `next` is null,
 *   the feed is exhausted — do not fetch again.
 *
 * USAGE (infinite scroll):
 *   const [tab, setTab] = useState<FeedTab>('for_you');
 *
 *   const query = useInfiniteQuery({
 *     queryKey: ['feed', tab, category],
 *     queryFn: ({ pageParam = 1 }) => getFeed({ tab, category, page: pageParam }),
 *     initialPageParam: 1,
 *     getNextPageParam: (lastPage) => {
 *       if (!lastPage.next) return undefined;
 *       return Number(new URL(lastPage.next).searchParams.get('page'));
 *     },
 *   });
 *
 *   const posts = query.data?.pages.flatMap((p) => p.results) ?? [];
 *
 * HOW TAB SWITCHING WORKS:
 *   Changing `tab` changes the queryKey. TanStack Query treats that as
 *   a brand new query — page 1, fresh data, no leftover pages from the
 *   previous tab. Do NOT call `refetch()`. Do NOT clear any state
 *   yourself. Just change the tab and the hook handles everything.
 *
 * URL SYNC:
 *   The feed page should also mirror the tab in the URL (?tab=...).
 *   Read the tab from `useSearchParams()` on mount so a page reload
 *   stays on the same tab. Update the URL via `router.push` when the
 *   user taps a tab. Browser back/forward then works for free.
 */
export async function getFeed(
  params: {
    tab?: FeedTab;
    category?: PostCategory;
    intent?: PostIntent;
    page?: number;
  } = {},
): Promise<Paginated<PostDto>> {
  const { data } = await apiClient.get<Paginated<PostDto>>('posts/', { params });
  return data;
}

/**
 * GET /api/posts/mine/
 *
 * The current user's own posts — approved, pending, AND soft-deleted.
 * Paginated like every list endpoint. Use infinite scroll here too.
 *
 * USAGE:
 *   useInfiniteQuery({ queryKey: ['my-posts'], queryFn: ... })
 */
export async function getMyPosts(): Promise<Paginated<PostDto>> {
  const { data } = await apiClient.get<Paginated<PostDto>>('posts/mine/');
  return data;
}

/**
 * GET /api/posts/<id>/
 *
 * Single post. Used for permalink pages (/feed/<id>).
 * 404 if the post is not approved or has been soft-deleted —
 * unless the requester is the author.
 */
export async function getPost(id: string): Promise<PostDto> {
  const { data } = await apiClient.get<PostDto>(`posts/${id}/`);
  return data;
}

/**
 * POST /api/posts/create/
 *
 * Create a new post. It lands as `status: 'pending'` and a moderation
 * task flips it to `approved` asynchronously (usually within seconds).
 * The author can see it in /me/posts immediately; it does not appear
 * in the public feed until approved.
 *
 * IMPORTANT FOR THE FORM:
 *   After the POST succeeds, reset the compose form's `is_anonymous`
 *   toggle back to `true`. The default is anonymous, and forgetting
 *   to reset means the next post publishes publicly — a bad
 *   surprise for a mental health platform.
 */
export async function createPost(payload: CreatePostPayload): Promise<PostDto> {
  const { data } = await apiClient.post<PostDto>('posts/create/', payload);
  return data;
}

/**
 * DELETE /api/posts/<id>/
 *
 * Soft-delete (author only). Sets `is_removed = true` on the backend.
 * The post disappears from the feed immediately. The row stays in
 * the DB for abuse investigations.
 */
export async function deletePost(id: string): Promise<void> {
  await apiClient.delete(`posts/${id}/`);
}

// ────────────────────────────────────────────────────────────
// Comments (1 level deep)
// ────────────────────────────────────────────────────────────

/**
 * GET /api/posts/<post_id>/comments/
 *
 * Top-level comments (parent = null) on a post. Returns only
 * approved comments. Block-aware.
 *
 * Returns empty results when the post has `allow_comments = false`
 * — the endpoint does not 403; it just returns nothing.
 *
 * PAGINATED. Use infinite scroll. Each comment exposes
 * `replies_count` so you can show "+3 replies" without fetching
 * the replies yet.
 */
export async function getComments(postId: string): Promise<Paginated<CommentDto>> {
  const { data } = await apiClient.get<Paginated<CommentDto>>(
    `posts/${postId}/comments/`,
  );
  return data;
}

/**
 * POST /api/posts/<post_id>/comments/create/
 *
 * Create a comment or reply.
 *   - Omit `parent` (or pass `parent: null`) → top-level comment.
 *   - Pass `parent: <commentId>` → one-level reply.
 *
 * BACKEND REJECTS:
 *   - 403 if `post.allow_comments === false`
 *   - 403 if a block relationship exists between you and the author
 *   - 400 if `parent` is itself a reply (replies are only 1 level deep)
 */
export async function createComment(
  postId: string,
  payload: CreateCommentPayload,
): Promise<CommentDto> {
  const { data } = await apiClient.post<CommentDto>(
    `posts/${postId}/comments/create/`, payload,
  );
  return data;
}

/**
 * GET /api/posts/comments/<comment_id>/replies/
 *
 * The replies to a specific top-level comment. Lazy-loaded when the
 * user expands "View replies".
 *
 * PAGINATED. On a post with many replies, use infinite scroll here
 * too, not a one-shot fetch.
 */
export async function getCommentReplies(
  commentId: string,
): Promise<Paginated<CommentDto>> {
  const { data } = await apiClient.get<Paginated<CommentDto>>(
    `posts/comments/${commentId}/replies/`,
  );
  return data;
}

// ────────────────────────────────────────────────────────────
// Reactions
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/react/
 *
 * Toggle a reaction. One tap adds, the next tap removes.
 * Body: { type: 'love' | 'me_too' }
 * Response: { toggled: boolean, type: 'love' | 'me_too' }
 *
 * USE OPTIMISTIC UPDATES:
 *   The reaction count and the `mine` array on the PostDto should
 *   update immediately on tap, then reconcile with the server
 *   response. The "me too" button especially needs to feel instant —
 *   a delayed response reads as "I'm not being heard."
 *
 *   On network failure, revert and show a toast.
 */
export async function toggleReaction(
  postId: string,
  type: ReactionType,
): Promise<{ toggled: boolean; type: ReactionType }> {
  const { data } = await apiClient.post(
    `posts/${postId}/react/`, { type },
  );
  return data;
}

// ────────────────────────────────────────────────────────────
// Anonymous Letters
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/letters/
 *
 * Send a one-way private letter to the post's author.
 *
 * RULES:
 *   - Max 500 characters.
 *   - One letter per post per sender (409 if you already sent one).
 *   - You cannot send a letter to your own post (400).
 *   - The author can read it but cannot reply inside it — letters
 *     are not DMs.
 *
 * WHERE TO SHOW THE BUTTON:
 *   - "Send a letter" on every PostCard.
 *   - Also inside the "comments disabled" support bar.
 *   - Also in the empty state of the post detail page.
 */
export async function sendLetter(
  postId: string,
  payload: SendLetterPayload,
): Promise<LetterDto> {
  const { data } = await apiClient.post<LetterDto>(
    `posts/${postId}/letters/`, payload,
  );
  return data;
}

/**
 * GET /api/posts/letters/inbox/
 *
 * Letters received on your posts, newest first. Paginated.
 * Use infinite scroll on /letters.
 *
 * Each letter carries: masked sender (or public, depending on
 * `is_sender_anonymous`), a preview of the source post, the content,
 * and `is_read`.
 */
export async function getLetterInbox(): Promise<Paginated<LetterDto>> {
  const { data } = await apiClient.get<Paginated<LetterDto>>(
    'posts/letters/inbox/',
  );
  return data;
}

/**
 * POST /api/posts/letters/<letter_id>/read/
 *
 * Mark a letter as read. Idempotent — safe to call repeatedly.
 * Only the recipient (the post's author) can call this.
 */
export async function markLetterRead(letterId: string): Promise<void> {
  await apiClient.post(`posts/letters/${letterId}/read/`);
}

// ────────────────────────────────────────────────────────────
// Saved posts
// ────────────────────────────────────────────────────────────

/**
 * POST /api/posts/<post_id>/save/
 *
 * Toggle the saved state for the current user.
 * Response: { saved: boolean }
 *
 * USE OPTIMISTIC UPDATES:
 *   Flip the bookmark icon immediately. On network failure, revert
 *   and show a toast. Saving is a lightweight gesture — the UI
 *   should not wait for the round-trip to confirm it.
 *
 * WHERE TO WIRE THIS UP:
 *   - Bookmark icon in the top-right of every PostCard in the feed.
 *   - Same button in the post detail page.
 *   - The /saved page shows the same PostCards with the bookmark
 *     already "on" — tapping removes them from the list.
 */
export async function toggleSavePost(postId: string): Promise<{ saved: boolean }> {
  const { data } = await apiClient.post<{ saved: boolean }>(
    `posts/${postId}/save/`,
  );
  return data;
}

/**
 * GET /api/posts/saved/
 *
 * The current user's saved posts, newest save first. Paginated.
 *
 * AUTH: requires authentication. The /saved page should redirect
 * to /login if the request 401s.
 *
 * A post disappears from this list when:
 *   - the user unsaves it
 *   - the author blocks the user, or the user blocks the author
 *   - the post is soft-deleted or flagged by moderation
 *   - the post's author deactivates their account
 *
 * USAGE (infinite scroll):
 *   useInfiniteQuery({
 *     queryKey: ['saved'],
 *     queryFn: ({ pageParam = 1 }) => getSavedPosts(pageParam),
 *     initialPageParam: 1,
 *     getNextPageParam: (last) => last.next ? extractPage(last.next) : undefined,
 *   });
 *
 * EMPTY STATE:
 *   When `data.pages[0].count === 0`, show:
 *   "Nothing saved yet. Tap the bookmark on any post to save it
 *    for later."
 *
 * NOTE ON SIGNATURE:
 *   This function takes an optional `page` argument so infinite
 *   scroll can walk pages. The other list functions above take a
 *   `params` object because they have more query params (tab,
 *   category, intent). Saved posts have no filters, so a single
 *   `page` argument is cleaner.
 */
export async function getSavedPosts(page: number = 1): Promise<Paginated<PostDto>> {
  const { data } = await apiClient.get<Paginated<PostDto>>(
    'posts/saved/', { params: { page } },
  );
  return data;
}