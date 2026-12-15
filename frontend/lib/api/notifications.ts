import { apiClient } from './client';
import type {
  NotificationSettingsDto, NotificationDto, Paginated, UnreadCountDto,
} from './types';

// ────────────────────────────────────────────────────────────
// List & count
// ────────────────────────────────────────────────────────────

/**
 * GET /api/notifications/
 *
 * Paginated list, newest first.
 * Optional `?unread=true` filter.
 *
 */
export async function getNotifications(params: {
  unread?: boolean;
  page?: number;
} = {}, signal?: AbortSignal): Promise<Paginated<NotificationDto>> {
  const { data } = await apiClient.get<Paginated<NotificationDto>>(
    'notifications/', { params, signal },
  );
  return data;
}

/**
 * GET /api/notifications/unread-count/
 *
 * Cheap endpoint that returns only `{ count }`.
 */
export async function getUnreadCount(signal?: AbortSignal): Promise<UnreadCountDto> {
  const { data } = await apiClient.get<UnreadCountDto>(
    'notifications/unread-count/', { signal },
  );
  return data;
}

// ────────────────────────────────────────────────────────────
// Read state
// ────────────────────────────────────────────────────────────

/**
 * POST /api/notifications/<id>/read/
 *
 * Mark one notification read. Idempotent.
 * After success, decrement the bell badge locally.
 */
export async function markNotificationRead(id: number): Promise<{ is_read: boolean }> {
  const { data } = await apiClient.post<{ is_read: boolean }>(
    `notifications/${id}/read/`,
  );
  return data;
}

/**
 * POST /api/notifications/read-all/
 *
 * Mark all unread notifications read.
 * Optional `before` (ISO datetime) marks only items created before it —
 * useful if a notification arrives mid-request.
 */
export async function markAllNotificationsRead(before?: string): Promise<{
  marked_read: number;
}> {
  const body = before ? { before } : {};
  const { data } = await apiClient.post<{ marked_read: number }>(
    'notifications/read-all/', body,
  );
  return data;
}

// ────────────────────────────────────────────────────────────
// Delete
// ────────────────────────────────────────────────────────────

/**
 * DELETE /api/notifications/<id>/
 *
 * Hard-delete one notification. Only the owner can delete.
 * After success, decrement the bell badge if it was unread.
 */
export async function deleteNotification(id: number): Promise<void> {
  await apiClient.delete(`notifications/${id}/`);
}

// ────────────────────────────────────────────────────────────
// Preferences
// ────────────────────────────────────────────────────────────

export async function getNotificationPreferences(): Promise<NotificationSettingsDto> {
  const { data } = await apiClient.get<NotificationSettingsDto>('notifications/preferences/');
  return data;
}

export async function updateNotificationPreferences(patch: Partial<NotificationSettingsDto>): Promise<NotificationSettingsDto> {
  const { data } = await apiClient.patch<NotificationSettingsDto>('notifications/preferences/', patch);
  return data;
}
