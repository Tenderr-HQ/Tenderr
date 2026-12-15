
/**
 * accounts.ts
 *
 * Client for `/api/accounts/*` — profile, avatar, companions,
 * stand-with, blocks, search, deactivation.
 *
 * CONCEPTS YOU NEED:
 *   - Stand With: a private one-way bookmark. The target NEVER sees it.
 *     Shown only on the current user's "People I stand with" list.
 *   - Companion: a mutual connection requiring acceptance.
 *     States: pending, accepted, declined.
 *   - Block: one-way, prevents all interaction in both directions.
 */
import { apiClient, withMultipart } from './client';
import { ApiError } from './errors';
import type {
  AvatarHistoryItem, BlockItem, CompanionItem, DeactivatePayload,
  MeDto, Paginated, PublicUserDto, SessionItem, StandWithItem,
  UpdateProfilePayload,
} from './types';

// Self

/**
 * Shared current-user cache.
 *
 * Prevents multiple components (e.g. Sidebar and PostCard)
 * from sending separate GET /accounts/me/ requests.
 */
let viewerGeneration = 0;
let cachedMe: MeDto | null = null;
let meRequest: Promise<MeDto> | null = null;
let meThrottleUntil = 0;
let meThrottleError: ApiError | null = null;

/**
 * GET /api/accounts/me/
 *
 * Fetch the current user's full profile.
 */
export async function getMe(signal?: AbortSignal): Promise<MeDto> {
  const { data } = await apiClient.get<MeDto>('accounts/me/', { signal });
  return data;
}

/**
 * Get the current user using a shared cache.
 *
 * - Returns cached data when available.
 * - Reuses an in-flight request when multiple components
 *   request the user at the same time.
 * - Caches successful responses.
 */
export async function getCachedMe(): Promise<MeDto> {
  if (meThrottleError && Date.now() < meThrottleUntil) {
    throw meThrottleError;
  }

  if (meThrottleUntil && Date.now() >= meThrottleUntil) {
    meThrottleUntil = 0;
    meThrottleError = null;
  }

  if (cachedMe) {
    return cachedMe;
  }

  if (!meRequest) {
    const generation = viewerGeneration;
    meRequest = getMe()
      .then((user) => {
        if (generation !== viewerGeneration) throw new Error("Session changed.");
        cachedMe = user;
        return user;
      })
      .catch((error: unknown) => {
        if (generation === viewerGeneration && error instanceof ApiError && error.isRateLimited) {
          const retrySeconds = error.message.match(/available in (\d+) seconds?/i);
          if (retrySeconds) {
            meThrottleUntil = Date.now() + Number(retrySeconds[1]) * 1000;
            meThrottleError = error;
          }
        }
        throw error;
      })
      .finally(() => {
        if (generation === viewerGeneration) meRequest = null;
      });
  }

  return meRequest;
}

/**
 * Clear the cached user.
 *
 * Call this after logout or when the authenticated account changes.
 */
export function clearCachedMe(): void {
  viewerGeneration++;
  cachedMe = null;
  meRequest = null;
  meThrottleUntil = 0;
  meThrottleError = null;
}

// Only call with a fresh /accounts/me/ response for this browser session.
export function rememberVerifiedViewer(me: MeDto) {
  clearCachedMe();
  if (me.id && me.is_email_verified === true) cachedMe = me;
}

/**
 * PATCH /api/accounts/me/
 *
 * Update the user's display name, first/last name, or bio.
 * Email and username cannot be changed here (see changeUsername).
 */
export async function updateMyProfile(payload: UpdateProfilePayload): Promise<MeDto> {
  const { data } = await apiClient.patch<MeDto>('accounts/me/', payload);
  cachedMe = data;
  return data;
}

/**
 * POST /api/accounts/me/username/
 *
 * Change the username. Must be unique, 3-30 chars, [a-zA-Z0-9_].
 * Old username becomes immediately available to others.
 */
export async function changeUsername(username: string): Promise<MeDto> {
  const { data } = await apiClient.post<MeDto>(
    'accounts/me/username/', { username },
  );
  cachedMe = data;
  return data;
}

/**
 * POST /api/accounts/me/avatar/
 *
 * Upload a new avatar (multipart/form-data).
 * Validation: max 5 MB, JPEG/PNG/WEBP, min 64px, max 4096px.
 * The backend resizes to 256x256 and stores it on Cloudinary.
 */
export async function uploadAvatar(form: FormData): Promise<AvatarHistoryItem> {
  const { data } = await apiClient.post<AvatarHistoryItem>(
    'accounts/me/avatar/', form, withMultipart(),
  );

  clearCachedMe();
  return data;
}

/**
 * DELETE /api/accounts/me/avatar/
 *
 * Clear the current avatar.
 */
export async function clearAvatar(): Promise<void> {
  await apiClient.delete('accounts/me/avatar/');
  clearCachedMe();
}

/**
 * GET /api/accounts/me/avatar/history/
 */
export async function getAvatarHistory(): Promise<Paginated<AvatarHistoryItem>> {
  const { data } = await apiClient.get<Paginated<AvatarHistoryItem>>(
    'accounts/me/avatar/history/',
  );
  return data;
}

/**
 * POST /api/accounts/me/deactivate/
 */
export async function deactivateAccount(payload: DeactivatePayload = {}): Promise<{
  detail: string;
  scheduled_deletion_at: string;
}> {
  const { data } = await apiClient.post('accounts/me/deactivate/', payload);
  clearCachedMe();
  return data;
}

/**
 * GET /api/accounts/me/sessions/
 */
export async function getSessions(): Promise<Paginated<SessionItem>> {
  const { data } = await apiClient.get<Paginated<SessionItem>>(
    'accounts/me/sessions/',
  );
  return data;
}

// Stand With (private one-way bookmark)

/**
 * GET /api/accounts/me/stand-with/
 */
export async function getMyStandWith(page = 1): Promise<Paginated<StandWithItem>> {
  const { data } = await apiClient.get<Paginated<StandWithItem>>(
    'accounts/me/stand-with/', { params: { page } },
  );
  return data;
}

/**
 * POST /api/accounts/<username>/stand-with/
 */
export async function toggleStandWith(username: string): Promise<{ standing_with: boolean }> {
  const { data } = await apiClient.post<{ standing_with: boolean }>(
    `accounts/${username}/stand-with/`,
  );
  return data;
}

// Companion (mutual connection)

/**
 * GET /api/accounts/me/companions/
 */
export async function getMyCompanions(page = 1): Promise<Paginated<CompanionItem>> {
  const { data } = await apiClient.get<Paginated<CompanionItem>>(
    'accounts/me/companions/', { params: { page } },
  );
  return data;
}

/**
 * GET /api/accounts/me/companions/pending/
 */
export async function getPendingCompanionRequests(page = 1): Promise<Paginated<CompanionItem>> {
  const { data } = await apiClient.get<Paginated<CompanionItem>>(
    'accounts/me/companions/pending/', { params: { page } },
  );
  return data;
}

/**
 * POST /api/accounts/<username>/companion/
 */
export async function sendCompanionRequest(username: string): Promise<CompanionItem> {
  const { data } = await apiClient.post<CompanionItem>(
    `accounts/${encodeURIComponent(username)}/companion/`,
  );
  return data;
}

/** Recover the relationship from the backend's typed 409 response. */
export function readCompanionConflict(error: unknown): PublicUserDto["companion_status"] {
  if (!(error instanceof ApiError) || error.status !== 409 || !error.raw || typeof error.raw !== 'object') return null;
  const { reason, companion_id, status, initiated_by_me } = error.raw as Record<string, unknown>;
  if (typeof companion_id !== 'number' || !Number.isSafeInteger(companion_id) || companion_id < 1) return null;
  if (reason === 'incoming_request' && status === 'pending') {
    return { id: companion_id, status, initiated_by_me: false };
  }
  if (reason === 'already_exists' && typeof initiated_by_me === 'boolean' &&
      (status === 'pending' || status === 'accepted' || status === 'declined')) {
    return { id: companion_id, status, initiated_by_me };
  }
  return null;
}

/**
 * POST /api/accounts/companions/<id>/accept/
 * POST /api/accounts/companions/<id>/decline/
 */
export async function respondToCompanion(
  companionId: number,
  action: 'accept' | 'decline',
): Promise<CompanionItem> {
  const { data } = await apiClient.post<CompanionItem>(
    `accounts/companions/${companionId}/${action}/`,
  );
  return data;
}

/**
 * POST /api/accounts/companions/<id>/cancel/
 */
export async function cancelCompanionRequest(companionId: number): Promise<void> {
  await apiClient.post(`accounts/companions/${companionId}/cancel/`);
}

// Block

/**
 * POST /api/accounts/<username>/block/
 */
export async function toggleBlock(username: string): Promise<{ blocked: boolean }> {
  const { data } = await apiClient.post<{ blocked: boolean }>(
    `accounts/${username}/block/`,
  );
  return data;
}

/**
 * GET /api/accounts/blocks/
 */
export async function getBlockedUsers(): Promise<Paginated<BlockItem>> {
  const { data } = await apiClient.get<Paginated<BlockItem>>('accounts/blocks/');
  return data;
}

// Public profile + search

/**
 * GET /api/accounts/profile/<username>/
 */
export async function getPublicProfile(username: string): Promise<PublicUserDto> {
  const { data } = await apiClient.get<PublicUserDto>(
    `accounts/profile/${username}/`,
  );
  return data;
}

/**
 * GET /api/accounts/search/?q=<query>
 */
export async function searchUsers(query: string): Promise<Paginated<PublicUserDto>> {
  const { data } = await apiClient.get<Paginated<PublicUserDto>>(
    'accounts/search/', { params: { q: query } },
  );
  return data;
}
