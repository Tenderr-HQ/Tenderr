import type { PublicUserDto } from "./types";

// A private stub can include a name and avatar. Never pass it to the profile UI.
export function isPublicProfile(value: unknown, username: string): value is PublicUserDto {
  const user = value as Partial<PublicUserDto> & { is_profile_private?: boolean } | null;
  return Boolean(user?.id && user.username === username && user.is_private === false &&
    !user.is_profile_private && !user.has_blocked_me && !user.blocked_by_me);
}

export function discoverable(user: PublicUserDto) {
  return user && !user.is_private && !("is_profile_private" in user && user.is_profile_private) &&
    !user.has_blocked_me && !user.blocked_by_me;
}

export function publicResults<T extends { results: PublicUserDto[]; count: number }>(page: T) {
  const results = page.results.filter(discoverable);
  return { ...page, results, count: Math.max(0, page.count - (page.results.length - results.length)) };
}

// Relationship membership is separate from permission to read a biography.
// Only the block-management action needs a handle to undo the block.
export function protectRelationships(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(protectRelationships);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (["target", "peer", "blocked"].includes(key) && item && typeof item === "object" &&
        (item.is_private !== false || item.is_profile_private)) {
      return [key, { is_private: true, username: key === "blocked" ? item.username : "" }];
    }
    return [key, protectRelationships(item)];
  }));
}
