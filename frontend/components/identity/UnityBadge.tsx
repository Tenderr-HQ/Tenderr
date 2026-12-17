"use client";

import type { AuthorInfo, PublicUserDto } from "@/lib/api/types";
import { useStandWith } from "@/components/posts/StandWith";

export const unityLabel = "You stand with this person";

export default function UnityBadge({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <span data-unity-badge role="img" aria-label={unityLabel}
      className={`inline-flex shrink-0 align-middle ${className}`}>
      <svg viewBox="0 0 64 64" width={size} height={size} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M32 3 L57 13 V31 Q57 48 32 61 Q7 48 7 31 V13Z" fill="#9333EA" />
        <g fill="none" stroke="white" strokeWidth="5" strokeLinecap="round">
          <circle cx="25" cy="22" r="6" fill="white" stroke="none" />
          <circle cx="40" cy="22" r="6" fill="white" stroke="none" />
          <path d="M16 43 V35 Q16 29 25 29 L32 35 L40 29 Q48 29 48 35 V43" />
        </g>
      </svg>
    </span>
  );
}

export function RelationshipBadge({ username, author, person, size = 16 }: {
  username?: string; author?: AuthorInfo; person?: PublicUserDto; size?: 14 | 16;
}) {
  const target = author ? (author.type === "public" && author.clickable ? author.username : null)
    : person ? (person.is_private || person.blocked_by_me || person.has_blocked_me ? null : person.username)
    : username;
  const state = useStandWith(target ?? undefined, person);
  return state.eligible && state.active ? <UnityBadge size={size} /> : null;
}
