
"use client";

import { toast } from "sonner";

import { useState } from "react";
import Link from "next/link";
import { Users, MessageCircle } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { joinCommunity, leaveCommunity } from "@/lib/api/communities";
import type { CommunityDto } from "@/lib/api/types";

interface CommunityCardProps {
  community: CommunityDto;
  onMembershipChange?: (
    slug: string,
    isMember: boolean,
  ) => void;
}

export default function CommunityCard({
  community,
  onMembershipChange,
}: CommunityCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleMembership = async () => {
    if (isLoading) return;

    const isCurrentlyMember = community.is_member;

    if (isCurrentlyMember) {
      const confirmed = window.confirm(
        "Leaving this community doesn't hide its posts. You can rejoin anytime. Do you want to continue?"
      );

      if (!confirmed) return;
    }

    try {
      setIsLoading(true);
      setError("");

      if (isCurrentlyMember) {
        await leaveCommunity(community.slug);
        toast.success("You left the community.");
        onMembershipChange?.(community.slug, false);
      } else {
        await joinCommunity(community.slug);
        toast.success("Community joined.");
        onMembershipChange?.(community.slug, true);
      }
    } catch (err) {
      console.error("Community membership update failed:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-theme bg-surface transition-colors duration-200 hover:border-purple-500/30">
      {/* Community banner */}
      <Link
        href={`/communities/${community.slug}`}
        className="relative block h-36 overflow-hidden bg-gradient-to-br from-purple-900 via-purple-700 to-[#24103d]"
      >
        {community.banner_url ? (
          <img
            src={community.banner_url}
            alt={`${community.name} banner`}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-5">
            <span className="text-center text-2xl font-bold text-white/90">
              {community.name}
            </span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
      </Link>

      {/* Community information */}
      <div className="p-5">
        <Link
          href={`/communities/${community.slug}`}
          className="inline-block"
        >
          <h3 className="text-base font-semibold text-foreground transition hover:text-purple-500">
            {community.name}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-muted">
          {community.description}
        </p>

        {/* Community statistics */}
        <div className="mt-4 flex items-center gap-5 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <Users size={15} />
            {community.member_count.toLocaleString()} members
          </span>

          <span className="flex items-center gap-1.5">
            <MessageCircle size={15} />
            {community.post_count.toLocaleString()} posts
          </span>
        </div>

        {/* Membership action */}
        <div className="mt-5">
          <button
            type="button"
            onClick={handleMembership}
            disabled={isLoading}
            aria-label={
              community.is_member
                ? `Leave ${community.name}`
                : `Join ${community.name}`
            }
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              community.is_member
                ? "border border-theme bg-surface-elevated text-foreground hover:border-red-400/30 hover:bg-red-500/10 hover:text-red-500"
                : "bg-purple-600 text-white hover:bg-purple-500"
            }`}
          >
            {isLoading && (
              <OrnderSpinner size={16} label="Updating membership" className="text-current" />
            )}

            {isLoading
              ? "Please wait..."
              : community.is_member
                ? "Leave community"
                : "Join community"}
          </button>

          {error && (
            <p role="alert" className="mt-2 text-center text-xs text-red-500">
              {error}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
