/**
 * communities.ts
 *
 * Client for `/api/communities/*` — community hubs, memberships,
 * community posts (with media), timed discussions, discussion messages.
 *
 * CONCEPTS YOU NEED:
 *   - Community: a curated hub (Survivor Support, Mental Health
 *     Awareness, etc). Created by the Ornder team.
 *   - Membership: user can join/leave. Required to post in discussions.
 *   - CommunityPost: media-rich post inside a community (unlike feed
 *     posts, these can have an image or video).
 *   - Discussion: admin-created, time-boxed topic. Auto-closes at
 *     `close_at`. Members can post messages while open.
 *   - DiscussionMessage: flat, chronological. No threading.
 */
import { apiClient } from './client';
import { getNextCommunityPage } from './communities-v2';
export type { CreateCommunityPostV2Payload as CreateCommunityPostPayload } from "./communities-v2";
export {
  getCommunityV2 as getCommunity,
  getCommunityPostsV2 as getCommunityPosts,
  createCommunityPostV2 as createCommunityPost,
} from "./communities-v2";
export {
  approveCommunityPost, assignCommunityAdmin, assignCommunityModerator, createCommunityPostComment, createCommunityPostV2,
  getCommunityAnalytics, getCommunityHub, getCommunityMembers, getCommunityPost, getCommunityPostComments, getCommunityPostsV2,
  getCommunityV2, getUserWarnings, pinCommunityPost, rejectCommunityPost, removeCommunityComment, removeCommunityMember,
  removeCommunityModerator, removeDiscussionMessage, suspendCommunityMember, unsuspendCommunityMember, warnCommunityMember,
} from "./communities-v2";

import type {
  CommunityDto,
  CreateDiscussionPayload,
  DiscussionDto, DiscussionMessageDto, MembershipDto, Paginated,
} from './types';

// ────────────────────────────────────────────────────────────
// Communities list & detail
// ────────────────────────────────────────────────────────────

/**
 * GET /api/communities/
 *
 * List all official communities with member + post counts.
 * `is_member` is computed for the current viewer — use it to render
 * the "Join" or "Leave" button.
 */
export async function getCommunities(next?: string): Promise<Paginated<CommunityDto>> {
  if (next) return getNextCommunityPage<CommunityDto>(next, 'communities/');
  const { data } = await apiClient.get<Paginated<CommunityDto>>('communities/');
  return data;
}

// Membership
export let membershipRevision = 0;
function membershipChanged() {
  membershipRevision += 1;
  if (typeof window !== "undefined") window.dispatchEvent(new Event("community-membership"));
}
// ────────────────────────────────────────────────────────────

/**
 * POST /api/communities/<slug>/join/
 *
 * Join a community. Idempotent — if already a member, returns 201
 * with `{ joined: true }`.
 */
export async function joinCommunity(slug: string): Promise<{ joined: boolean }> {
  const { data } = await apiClient.post<{ joined: boolean }>(
    `communities/${slug}/join/`,
  );
  if (data.joined !== true) throw new Error("Community membership was not confirmed.");
  membershipChanged();
  return data;
}

/**
 * POST /api/communities/<slug>/leave/
 *
 * Leave a community. Idempotent — returns `{ left: false }` if not a member.
 */
export async function leaveCommunity(slug: string): Promise<{ left: boolean }> {
  const { data } = await apiClient.post<{ left: boolean }>(
    `communities/${slug}/leave/`,
  );
  if (typeof data.left !== "boolean") throw new Error("Community membership was not confirmed.");
  membershipChanged();
  return data;
}

/**
 * GET /api/communities/me/
 *
 * List of communities the current user has joined.
 * Shown on the user's profile "Communities" tab.
 */
export async function getMyCommunities(): Promise<Paginated<MembershipDto>> {
  const { data } = await apiClient.get<Paginated<MembershipDto>>(
    'communities/me/',
  );
  if (!data.results?.every(row => row.community?.slug)) throw new Error("Memberships are unavailable.");
  return data;
}

// ────────────────────────────────────────────────────────────
// Community posts (with media)
// ────────────────────────────────────────────────────────────

/**
 * DELETE /api/communities/<slug>/posts/<post_id>/delete/
 *
 * Soft-archive a community post (author or admin only).
 */
export async function deleteCommunityPost(slug: string, postId: string): Promise<void> {
  await apiClient.delete(`communities/${slug}/posts/${postId}/delete/`);
}

// ────────────────────────────────────────────────────────────
// Discussions
// ────────────────────────────────────────────────────────────

/**
 * GET /api/communities/<slug>/discussions/
 *
 * List all discussions (open + closed) in a community.
 * Query param `status=open|closed` filters.
 *
 * Each discussion has `is_active` (computed live from status + close_at)
 * and `seconds_remaining`. Use `seconds_remaining` to power a countdown
 * timer on the discussion page.
 */
export async function getDiscussions(
  slug: string,
  params: { status?: 'open' | 'closed' } = {},
): Promise<Paginated<DiscussionDto>> {
  const { data } = await apiClient.get<Paginated<DiscussionDto>>(
    `communities/${slug}/discussions/`, { params },
  );
  return data;
}

/**
 * POST /api/communities/<slug>/discussions/create/
 *
 * Create a discussion (admins only).
 * - `close_at` must be 15 minutes to 90 days in the future.
 * - `is_sensitive` triggers a trigger-warning gate on the detail page.
 */
export async function createDiscussion(
  slug: string,
  payload: CreateDiscussionPayload,
): Promise<DiscussionDto> {
  const { data } = await apiClient.post<DiscussionDto>(
    `communities/${slug}/discussions/create/`, payload,
  );
  return data;
}

/**
 * GET /api/communities/discussions/<id>/
 *
 * Discussion detail (works even when closed — history is always readable).
 */
export async function getDiscussion(id: string): Promise<DiscussionDto> {
  const { data } = await apiClient.get<DiscussionDto>(
    `communities/discussions/${id}/`,
  );
  return data;
}

/**
 * POST /api/communities/discussions/<id>/close/
 *
 * Close the discussion immediately (admins only).
 * Idempotent — the Celery task will also close it at `close_at`.
 */
export async function closeDiscussion(id: string): Promise<DiscussionDto> {
  const { data } = await apiClient.post<DiscussionDto>(
    `communities/discussions/${id}/close/`,
  );
  return data;
}

/**
 * GET /api/communities/discussions/<id>/messages/
 *
 * All messages in the discussion, chronological.
 * Works for open and closed discussions.
 */
export async function getDiscussionMessages(
  discussionId: string,
): Promise<Paginated<DiscussionMessageDto>> {
  const { data } = await apiClient.get<Paginated<DiscussionMessageDto>>(
    `communities/discussions/${discussionId}/messages/`,
  );
  return data;
}

/**
 * POST /api/communities/discussions/<id>/messages/create/
 *
 * Post a message. BACKEND RULES:
 *   - 403 if discussion is not active (status !== 'open' or past close_at)
 *   - 403 if the current user is not a community member
 *   - Respects `is_anonymous` from the payload
 *
 * UI BEHAVIOR:
 *   - Hide the composer when `is_active === false` (show "this discussion
 *     has ended" banner instead).
 *   - Show a "join community to participate" CTA if 403 and not a member.
 */
export async function createDiscussionMessage(
  discussionId: string,
  payload: { content: string; is_anonymous: boolean },
): Promise<DiscussionMessageDto> {
  const { data } = await apiClient.post<DiscussionMessageDto>(
    `communities/discussions/${discussionId}/messages/create/`, payload,
  );
  return data;
}
