
"use client";

import NextImage from "next/image";
import { RelationshipBadge } from "@/components/identity/UnityBadge";
import Link from "next/link";
import {
  ShieldCheck,
  UserRound,
} from "lucide-react";

import type { AuthorInfo } from "@/lib/api/types";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";

interface AuthorChipProps {
  author: AuthorInfo;
  className?: string;
  unitySize?: 14 | 16;
  hideUnity?: boolean;
  showAvatar?: boolean;
}

export default function AuthorChip({
  author,
  className = "",
  unitySize = 14, hideUnity,
  showAvatar = true,
}: AuthorChipProps) {
  // Anonymous identity
  if (author.type === "anonymous") {
    return (
      <div className={`inline-flex min-w-0 flex-nowrap items-center gap-2 ${className}`}>
        <div data-post-avatar className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-purple-500/10">
          <NextImage width={176} height={176} loading="eager" src="/anonymous-avatar.png" alt="Anonymous avatar" className="h-full w-full object-cover" />
        </div>

        <span className="truncate text-sm font-medium text-muted">
          Anonymous
        </span>
      </div>
    );
  }

  // System identity
  if (author.type === "system") {
    return (
      <div className={`inline-flex min-w-0 flex-nowrap items-center gap-2 ${className}`}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-purple-500">
          <ShieldCheck size={18} />
        </div>

        <span className="truncate text-sm font-semibold text-foreground">
          {author.display || "Ornder"}
        </span>
      </div>
    );
  }

  // Public or private identity
  const identity = (
    <>
      {showAvatar && (
        <div data-post-avatar className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-500/10 text-purple-500">
          {author.avatar_url ? (
            <NextImage width={176} height={176} loading="eager" unoptimized
              src={author.avatar_url}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <UserRound size={18} />
          )}
        </div>
      )}

      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate text-sm font-medium text-foreground">
          {author.display}
        </span>

        {author.is_verified_admin && <VerifiedAdminBadge size={16} />}
        {!hideUnity && <RelationshipBadge author={author} size={unitySize} />}
      </span>
    </>
  );

  // Public identity with a profile link
  if (
    author.type === "public" &&
    author.clickable &&
    author.username
  ) {
    return (
      <Link
        href={`/user/${encodeURIComponent(author.username)}`}
        className={`inline-flex min-w-0 flex-nowrap items-center gap-2 transition hover:opacity-80 ${className}`}
      >
        {identity}
      </Link>
    );
  }

  // Private or non-clickable identity
  return (
    <div className={`inline-flex min-w-0 flex-nowrap items-center gap-2 ${className}`}>
      {identity}
    </div>
  );
}
