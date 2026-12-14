
"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, RefreshCw } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import CommunityCard from "./community-card";
import { getCommunities } from "@/lib/api/communities";
import { ApiError } from "@/lib/api/errors";
import type { CommunityDto } from "@/lib/api/types";

export default function CommunityList() {
  const [joinedOnly, setJoinedOnly] = useState(false);
  const [communities, setCommunities] = useState<CommunityDto[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const fetchInitialCommunities = useCallback(async () => {
    try {
      setIsLoading(true);
      setError("");

      const response = await getCommunities();

      setCommunities(
        [...response.results].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNextPage(response.next);
    } catch (err) {
      console.error("Unable to load communities", { status: err instanceof ApiError ? err.status : undefined });
      setError(err instanceof Error ? err.message : "Unable to load communities. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchInitialCommunities);
  }, [fetchInitialCommunities]);

  const loadMore = async () => {
    if (!nextPage || isLoadingMore) return;

    try {
      setIsLoadingMore(true);
      setError("");

      const data = await getCommunities(nextPage);

      setCommunities((previous) => {
        const existingSlugs = new Set(
          previous.map((community) => community.slug)
        );

        const newCommunities = data.results.filter(
          (community) => !existingSlugs.has(community.slug)
        );

        return [...previous, ...newCommunities].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      });

      setNextPage(data.next);
    } catch (err) {
      console.error("Unable to load more communities", { status: err instanceof ApiError ? err.status : undefined });
      setError(err instanceof Error ? err.message : "Unable to load more communities. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleMembershipChange = (
    slug: string,
    isMember: boolean,
  ) => {
    setCommunities((previous) =>
      previous.map((community) => {
        if (community.slug !== slug) return community;

        // Prevent accidental double count changes.
        if (community.is_member === isMember) return community;

        return {
          ...community,
          is_member: isMember,
          member_count: Math.max(
            0,
            community.member_count + (isMember ? 1 : -1),
          ),
        };
      }),
    );
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <OrnderSpinner size={32} label="Loading communities" className="text-purple-500" />
      </div>
    );
  }

  if (error && communities.length === 0) {
    return (
      <div className="rounded-2xl border border-theme bg-surface px-6 py-12 text-center">
        <p className="text-sm text-red-500">{error}</p>

        <button
          type="button"
          onClick={() => void fetchInitialCommunities()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-purple-500"
        >
          <RefreshCw size={15} />
          Try again
        </button>
      </div>
    );
  }

  if (communities.length === 0) {
    return (
      <div className="rounded-2xl border border-theme bg-surface px-6 py-14 text-center">
        <Users size={32} className="mx-auto text-muted" />

        <h3 className="mt-4 text-base font-semibold text-foreground">
          No communities yet
        </h3>

        <p className="mt-2 text-sm text-muted">
          Communities will appear here when they become available.
        </p>
      </div>
    );
  }

  return (
    <div className="text-foreground transition-colors duration-200">
      {/* Community heading */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {joinedOnly ? "My communities" : "All communities"}
          </h2>

          <p className="mt-1 text-sm text-muted">
            Discover spaces and connect with people.
          </p>
        </div>

        <span className="rounded-full bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-500">
          {communities.length} loaded
        </span>
      </div>

      <button type="button" aria-pressed={joinedOnly} className="mb-4 rounded-xl border border-theme px-4 py-2 text-sm font-semibold" onClick={() => setJoinedOnly(value => !value)}>
        {joinedOnly ? "Show all communities" : "Show joined communities"}
      </button>
      {joinedOnly && !communities.some(item => item.is_member) && <p className="text-sm text-muted">{nextPage ? "No joined communities on this page." : "You haven't joined any communities yet."}</p>}
      {/* Community cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {communities.filter(item => !joinedOnly || item.is_member).map((community) => (
          <CommunityCard
            key={community.id}
            community={community}
            onMembershipChange={handleMembershipChange}
          />
        ))}
      </div>

      {/* Error message */}
      {error && (
        <p className="mt-5 text-center text-sm text-red-500">
          {error}
        </p>
      )}

      {/* Load more */}
      {nextPage && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={isLoadingMore}
            className="inline-flex items-center gap-2 rounded-xl border border-theme bg-surface px-6 py-3 text-sm font-medium text-foreground transition hover:border-purple-500/40 hover:bg-surface-elevated disabled:opacity-50"
          >
            {isLoadingMore && (
              <OrnderSpinner size={18} label="Loading more communities" className="text-purple-500" />
            )}

            {isLoadingMore
              ? "Loading..."
              : "Load more communities"}
          </button>
        </div>
      )}

      {/* End of list */}
      {!nextPage && communities.length > 0 && (
        <p className="mt-8 text-center text-xs text-muted">
          You&apos;ve reached the end of the communities.
        </p>
      )}
    </div>
  );
}
