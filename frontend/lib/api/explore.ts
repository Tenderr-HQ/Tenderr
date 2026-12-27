import { discoverable, publicResults } from "./profile-privacy";
import { apiClient } from './client';
import type {
  CommunityDto, PostCategory, PostDto, PublicUserDto,
} from './types';

// ---------- Universal search ----------

export interface SearchResults {
  query: string;
  users:       { count: number; results: PublicUserDto[] };
  posts:       { count: number; results: PostDto[] };
  communities: { count: number; results: CommunityDto[] };
}

/**
 * GET /api/posts/explore/search/?q=<query>
 *
 * Universal search across users, posts, and communities.
 * Returns 20 results per type (not paginated beyond 20 in v1).
 *
 * UI behavior:
 *   - Debounce input at 300ms.
 *   - Minimum 2 chars to trigger a request (backend returns empty
 *     below 2).
 *   - Show results in three tabs: Users | Posts | Communities.
 *   - Each tab's count comes from the response.
 *   - If all three are empty: "No results for '<query>'."
 */
export async function searchEverything(query: string): Promise<SearchResults> {
  const { data } = await apiClient.get<SearchResults>(
    'posts/explore/search/', { params: { q: query } },
  );
  return { ...data, users: publicResults(data.users) };
}

// ────────────────────────────────────────────────────────────
// Explore page — five sections
// ────────────────────────────────────────────────────────────

// 1. Universal search (already exists in this file)
//    export async function searchEverything(query): Promise<SearchResults>

// 2. Top searched / most-discussed topics

export interface TopicStat {
  category: PostCategory;
  label: string;
  post_count: number;
}

export interface TopTopicsResponse {
  topics: TopicStat[];
}

/**
 * GET /api/posts/explore/top-topics/
 *
 * The top 5 categories ranked by post count in the last 30 days.
 * MVP naming: "Most discussed topics" on the UI.
 *
 * Use this for the "Top 5 most searched topics" section on
 * Explore. If you want to change the copy to "Trending topics"
 * later, the endpoint doesn't change.
 */
export async function getTopTopics(): Promise<TopTopicsResponse> {
  const { data } = await apiClient.get<TopTopicsResponse>(
    'posts/explore/top-topics/',
  );
  return data;
}

// 3. Explore topics — all categories + 5 random recent posts each

export interface TopicWithSamples {
  category: PostCategory;
  label: string;
  total_recent: number;
  sample_posts: PostDto[];
}

export interface ExploreTopicsResponse {
  topics: TopicWithSamples[];
}

/**
 * GET /api/posts/explore/topics/
 *
 * Every category, each with 5 random posts from the last 7 days.
 *
 * IMPORTANT — refreshing:
 *   The backend randomizes on every request. To get a fresh
 *   shuffle when the user pulls-to-refresh or navigates away and
 *   back, set `staleTime: 0` on the useQuery:
 *
 *     useQuery({
 *       queryKey: ['explore-topics'],
 *       queryFn: getExploreTopics,
 *       staleTime: 0,
 *     });
 *
 *   This means every page mount → new request → new shuffle.
 *   Do not add manual cache busting. Do not add a refetch
 *   interceptor. `staleTime: 0` is the entire mechanism.
 *
 * Empty state per topic:
 *   If `sample_posts.length === 0`, show "No posts in the last
 *   7 days." and hide the cards, but keep the topic chip visible
 *   (it's still clickable — future versions may show more).
 */
export async function getExploreTopics(): Promise<ExploreTopicsResponse> {
  const { data } = await apiClient.get<ExploreTopicsResponse>(
    'posts/explore/topics/',
  );
  return data;
}

// 4. Suggested communities

export interface SuggestedCommunitiesResponse {
  communities: CommunityDto[];
}

/**
 * GET /api/posts/explore/communities/
 *
 * Up to 5 official communities the viewer hasn't joined, ordered
 * by member count. For anonymous viewers, returns the 5 most
 * popular.
 *
 * UI USAGE:
 *   For each community, render a `<CommunityCard>` with the
 *   existing "Join" button. On join, optimistic-update the
 *   community's `is_member` flag and let useQuery refetch
 *   (staleTime low so it drops out of the list quickly).
 */
export async function getSuggestedCommunities(): Promise<SuggestedCommunitiesResponse> {
  const { data } = await apiClient.get<SuggestedCommunitiesResponse>(
    'posts/explore/communities/',
  );
  return data;
}

// 5. Suggested users

export interface SuggestedUsersResponse {
  users: PublicUserDto[];
}

/**
 * GET /api/posts/explore/users/
 *
 * Up to 5 users the viewer can send a Companion request to right
 * now. The backend excludes the viewer, existing companions,
 * blocked relationships, and users who opted out of requests.
 *
 * UI USAGE:
 *   For each user, render a card with an avatar, display name,
 *   and a "Send companion request" button. The button calls
 *   `sendCompanionRequest(user.username)` from `lib/api/accounts.ts`.
 *
 * Empty state: if `users.length === 0`, show "You've already
 * sent companion requests to everyone active right now. Check
 * back later."
 */
export async function getSuggestedUsers(): Promise<SuggestedUsersResponse> {
  const { data } = await apiClient.get<SuggestedUsersResponse>(
    'posts/explore/users/',
  );
  return { ...data, users: data.users.filter(discoverable) };
}