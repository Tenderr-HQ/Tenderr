import { apiClient, withMultipart } from "./client";
import { ApiError } from "./errors";
import type { AuthorInfo, CommunityDetailDto, CommunityDto, CommunityPostDto, Paginated } from "./types";

export type CommunityKind = "post" | "article";
export type CommunityRole = "admin" | "moderator" | "member";
export type CommunityStatus = "approved" | "pending" | "rejected";

export type CommunityV2 = CommunityDto & { icon_url?: string | null };
export type CommunityDetailV2 = CommunityDetailDto & CommunityV2 & {
  viewer_role: CommunityRole | null;
  viewer_is_suspended?: boolean;
  twitter_url?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
  discord_url?: string | null;
  website_url?: string | null;
};

export type CommunityPostV2 = CommunityPostDto & {
  kind: CommunityKind;
  status: CommunityStatus;
  can_delete?: boolean;
  can_moderate?: boolean;
  comments_count?: number;
};

export interface HubResponse {
  random_posts: CommunityPostV2[];
  suggested_communities: CommunityV2[];
  trending_articles: CommunityPostV2[];
}

export type CreateCommunityPostV2Payload = (
  | { kind: "post"; title?: never }
  | { kind: "article"; title: string }
) & {
  content: string;
  media?: File | null;
  is_anonymous: boolean;
}

export interface CommunityCommentDto {
  id: string;
  content: string;
  parent?: string | null;
  is_anonymous: boolean;
  author_info: AuthorInfo;
  created_at: string;
  replies_count?: number;
  can_reply?: boolean;
  can_remove?: boolean;
}

export interface CommunityAnalytics {
  member_count: number;
  moderator_count: number;
  admin_count: number;
  pending_posts: number;
  approved_posts: number;
  rejected_posts: number;
  suspended_members: number;
}

export interface CommunityMembership {
  id: number;
  user: { id: string; username: string; display_name: string; avatar_url: string | null };
  role: CommunityRole;
  joined_at: string;
  is_suspended: boolean;
  suspended_until: string | null;
  suspension_reason: string;
  warning_count: number;
}

export interface CommunityWarning {
  id: string;
  reason: string;
  issued_by: string;
  issued_by_name: string;
  created_at: string;
}

async function read<T>(path: string): Promise<T> {
  return (await apiClient.get<T>(path)).data;
}

async function write<T>(path: string, payload?: object): Promise<T> {
  return (await apiClient.post<T>(path, payload)).data;
}

export async function getCommunityHub() {
  const hub = await read<HubResponse>("communities/hub/");
  if (![hub?.random_posts, hub?.trending_articles, hub?.suggested_communities].every(Array.isArray)) {
    throw new Error("Invalid community hub response");
  }
  return hub;
}
export const getCommunityV2 = (slug: string) => read<CommunityDetailV2>(`communities/${slug}/`);
export const getCommunityPost = (id: string) => read<CommunityPostV2>(`communities/posts/${id}/`);

export async function getCommunityPostsV2(slug: string, kind: CommunityKind = "post") {
  return (await apiClient.get<Paginated<CommunityPostV2>>(`communities/${slug}/posts/`, { params: { kind } })).data;
}

export async function getNextCommunityPage<T>(next: string, endpoint: string): Promise<Paginated<T>> {
  const url = new URL(next, "https://pagination.invalid");
  const path = url.pathname.replace(/^\/(?:api\/proxy\/|api\/)?/, "");
  if (path !== endpoint) throw new Error("Invalid community pagination link.");
  return read<Paginated<T>>(`${endpoint}${url.search}`);
}

export async function createCommunityPostV2(slug: string, payload: CreateCommunityPostV2Payload) {
  if (payload.kind === "article" && !payload.title.trim()) throw new Error("An article title is required.");
  const form = new FormData();
  form.append("kind", payload.kind);
  if (payload.kind === "article" && payload.title) form.append("title", payload.title);
  form.append("content", payload.content);
  form.append("is_anonymous", String(payload.is_anonymous));
  if (payload.media) form.append("media", payload.media);
  return (await apiClient.post<CommunityPostV2>(`communities/${slug}/posts/create/`, form, withMultipart())).data;
}

export const getCommunityPostComments = (id: string) =>
  read<Paginated<CommunityCommentDto>>(`communities/posts/${id}/comments/`);
export const createCommunityPostComment = (id: string, payload: { content: string; parent?: string | null; is_anonymous: boolean }) =>
  write<CommunityCommentDto>(`communities/posts/${id}/comments/create/`, payload);
export async function deleteCommunityComment(id: string) {
  // The staging URLconf uses /delete/ for author deletion. /remove/ is moderation.
  const response = await apiClient.delete(`communities/posts/comments/${encodeURIComponent(id)}/delete/`);
  if (response.status !== 204) throw Error("Comment deletion not confirmed");
}
export const removeCommunityComment = (id: string, reason = "") =>
  write<void>(`communities/posts/comments/${id}/remove/`, { reason });
export const pinCommunityPost = (slug: string, id: string) =>
  write<CommunityPostV2>(`communities/${slug}/posts/${id}/pin/`);
export const approveCommunityPost = (id: string) => write<CommunityPostV2>(`communities/posts/${id}/approve/`);
export const rejectCommunityPost = (id: string, reason: string) =>
  write<CommunityPostV2>(`communities/posts/${id}/reject/`, { reason });
export const removeDiscussionMessage = (id: string, reason = "") =>
  write<void>(`communities/discussions/messages/${id}/delete/`, { reason });
export const warnCommunityMember = (slug: string, id: string, reason: string) =>
  write<{ warning_count: number; is_suspended: boolean }>(`communities/${slug}/members/${id}/warn/`, { reason });

export const getCommunityAnalytics = (slug: string) => read<CommunityAnalytics>(`communities/${slug}/manage/analytics/`);
export const getCommunityMembers = (slug: string) => read<Paginated<CommunityMembership>>(`communities/${slug}/manage/members/`);
export const getUserWarnings = (slug: string, id: string) =>
  read<Paginated<CommunityWarning>>(`communities/${slug}/manage/members/${id}/warnings/`);
export const suspendCommunityMember = (slug: string, id: string, days: number, reason: string) =>
  write<void>(`communities/${slug}/members/${id}/suspend/`, { days, reason });
export const unsuspendCommunityMember = (slug: string, id: string) =>
  write<void>(`communities/${slug}/members/${id}/unsuspend/`);
export const removeCommunityMember = (slug: string, id: string) =>
  write<void>(`communities/${slug}/members/${id}/remove/`);
export const assignCommunityModerator = (slug: string, id: string) =>
  write<CommunityMembership>(`communities/${slug}/moderators/assign/`, { user_id: id });
export const removeCommunityModerator = (slug: string, id: string) =>
  write<void>(`communities/${slug}/moderators/remove/`, { user_id: id });
export const assignCommunityAdmin = (slug: string, id: string) =>
  write<CommunityMembership>(`communities/${slug}/admins/assign/`, { user_id: id });

export function isCommunityModerator(role: CommunityDetailV2["viewer_role"]) {
  return role === "admin" || role === "moderator";
}

export function canReview(community: CommunityDetailV2, post?: CommunityPostV2) {
  return !community.viewer_is_suspended && isCommunityModerator(community.viewer_role) && post?.can_moderate !== false;
}

export function canPublish(community: CommunityDetailV2) {
  return !community.viewer_is_suspended && (isCommunityModerator(community.viewer_role) || (community.is_member && community.viewer_role === "member"));
}

export function visiblePost(community: CommunityDetailV2, post: CommunityPostV2) {
  return [community.id, community.slug].includes(post.community) && !post.is_archived &&
    (post.status === "approved" || (canReview(community, post) && ["pending", "rejected"].includes(post.status)));
}

export function communityError(error: unknown, notFound = "This Communities feature is currently unavailable.") {
  if (error instanceof ApiError) {
    if (error.status === 403) return "You don't have permission.";
    if (error.status === 404 || error.status === 405 || error.status === 501) return notFound;
    if (error.status < 500) return error.message;
    if (process.env.NODE_ENV === "development") {
      console.warn("Communities request failed", { status: error.status, code: error.code });
    }
  }
  return "Unable to complete this request. Please try again.";
}
