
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
let freshUntil = 0;
let eviction: ReturnType<typeof setTimeout> | undefined;
let meRequest: Promise<MeDto> | null = null;
let controller: AbortController | undefined;
let handoff = 0;

// Only retain the session identity needed by viewer-scoped subscriptions.
type ViewerIdentity = Pick<MeDto, "id" | "username">;
let identity: ViewerIdentity | undefined;
const viewerListeners = new Set<() => void>();
export const verifiedViewer = () => identity;
export function subscribeViewer(listener: () => void) {
  viewerListeners.add(listener);
  return () => { viewerListeners.delete(listener); };
}

function setIdentity(me?: MeDto) {
  const next = me?.is_email_verified ? { id: me.id, username: me.username } : undefined;
  if (identity?.id === next?.id && identity?.username === next?.username) return;
  identity = next;
  viewerListeners.forEach(listener => listener());
}

function storeViewer(me: MeDto) {
  setIdentity(me);
  cachedMe = me;
  freshUntil = Date.now() + 5 * 60_000;
  clearTimeout(eviction);
  if (typeof window !== "undefined") {
    // Drop the stored snapshot only. An active revalidation owns its own lifetime.
    eviction = setTimeout(() => {
      cachedMe = null;
      freshUntil = handoff = 0;
    }, 10 * 60_000);
  }
}

// Consumers cancel their subscription without killing a request shared by others.
function subscribe(request: Promise<MeDto>, signal?: AbortSignal) {
  if (!signal) return request;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<MeDto>((resolve,reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    request.then(resolve,reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}

export function getMe(signal?: AbortSignal): Promise<MeDto> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  if (!meRequest) {
    const generation = viewerGeneration;
    controller = new AbortController();
    meRequest = apiClient.get<MeDto>("accounts/me/", { signal: controller.signal })
      .then(({data}) => {
        if (generation !== viewerGeneration) throw new DOMException("Session changed", "AbortError");
        if (!data?.id || typeof data.is_email_verified !== "boolean") throw Error("Invalid session response");
        storeViewer(data);
        return data;
      }).catch(error => {
        if (generation === viewerGeneration && error instanceof ApiError && error.status === 401) clearCachedMe();
        throw error;
      }).finally(() => {
        if (generation === viewerGeneration) {
          meRequest = null;
          controller = undefined;
        }
      });
  }
  return subscribe(meRequest, signal);
}

export function getCachedMe() {
  if (meRequest) return meRequest;
  return cachedMe && Date.now() < freshUntil ? Promise.resolve(cachedMe) : getMe();
}

export function clearCachedMe() {
  viewerGeneration++;
  setIdentity();
  clearTimeout(eviction);
  controller?.abort();
  controller = undefined;
  meRequest = cachedMe = null;
  freshUntil = handoff = 0;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", event => {
    if (event.key === "ornder:profile-privacy") {
      clearCachedMe();
      window.dispatchEvent(new Event("ornder:profile-privacy"));
    }
  });
  window.addEventListener("ornder:session-change", clearCachedMe);
  window.addEventListener("ornder:session-expired", clearCachedMe);
}

// A single immediate transition can reuse the just-completed status check.
// Ordinary profile freshness never authorizes a new route boundary.
export function handOffViewer(me: MeDto) {
  if (cachedMe === me) handoff = Date.now() + 5000;
}

export function checkViewer(signal: AbortSignal) {
  if (handoff > Date.now() && cachedMe) {
    handoff = 0;
    return subscribe(Promise.resolve(cachedMe), signal);
  }
  return getMe(signal);
}

function replaceViewer(data: MeDto) {
  clearCachedMe();
  if (data.id && typeof data.is_email_verified === "boolean") {
    storeViewer(data);
  }
}

/**
 * PATCH /api/accounts/me/
 *
 * Update the user's display name, first/last name, or bio.
 * Email and username cannot be changed here (see changeUsername).
 */
export async function updateMyProfile(payload: UpdateProfilePayload): Promise<MeDto> {
  const { data } = await apiClient.patch<MeDto>('accounts/me/', payload);
  replaceViewer(data);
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
  replaceViewer(data);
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
export async function getSessions(page = 1, signal?: AbortSignal): Promise<Paginated<SessionItem>> {
  const { data } = await apiClient.get<Paginated<SessionItem>>(
    'accounts/me/sessions/', { params: { page }, signal },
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
    `accounts/${encodeURIComponent(username)}/block/`,
  );
  return data;
}

/**
 * GET /api/accounts/blocks/
 */
export async function getBlockedUsers(page = 1, signal?: AbortSignal): Promise<Paginated<BlockItem>> {
  const { data } = await apiClient.get<Paginated<BlockItem>>('accounts/blocks/', { params: { page }, signal });
  return data;
}

// Public profile + search

/**
 * GET /api/accounts/profile/<username>/
 */
export async function getPublicProfile(username: string, signal?: AbortSignal): Promise<PublicUserDto> {
  const { data } = await apiClient.get<PublicUserDto>(
    `accounts/profile/${encodeURIComponent(username)}/`,
    { signal },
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
