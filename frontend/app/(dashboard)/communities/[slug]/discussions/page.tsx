
"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  MessageCircle,
  ShieldCheck,
  RefreshCw,
  Lock,
  AlertTriangle,
  Plus,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getCommunity,
  getDiscussions,
} from "@/lib/api/communities";
import { getCachedMe } from "@/lib/api/accounts";
import { apiClient } from "@/lib/api/client";
import DiscussionCountdown from "@/components/communities/discussion-countdown";

import type {
  CommunityDetailDto,
  DiscussionDto,
  MeDto,
  Paginated,
} from "@/lib/api/types";

type DiscussionFilter = "open" | "closed";

export default function CommunityDiscussionsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-60 items-center justify-center"><OrnderSpinner size={32} label="Loading discussions" className="text-purple-500" /></div>}>
      <CommunityDiscussionsContent />
    </Suspense>
  );
}

function CommunityDiscussionsContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [community, setCommunity] =
    useState<CommunityDetailDto | null>(null);

  const [discussions, setDiscussions] = useState<DiscussionDto[]>([]);
  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [filter, setFilter] = useState<DiscussionFilter>("open");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDiscussions = useCallback(async () => {
    try {
      setIsLoading(true);
      setError("");

      const [communityResponse, discussionResponse, user] = await Promise.all([
        getCommunity(slug),
        getDiscussions(slug, { status: filter }),
        getCachedMe(),
      ]);

      setCommunity(communityResponse);
      setDiscussions(discussionResponse.results ?? []);
      setNextPage(discussionResponse.next ?? null);
      setCurrentUser(user);
    } catch (err) {
      console.error("Discussions fetch error:", err);
      setError(err instanceof Error ? err.message : "Unable to load discussions. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [slug, filter]);

  useEffect(() => {
    if (slug) void Promise.resolve().then(fetchDiscussions);
  }, [slug, fetchDiscussions]);

  const isAdmin = useMemo(
    () => Boolean(currentUser && (currentUser.is_staff || community?.admins.some((admin) => admin.id === currentUser.id))),
    [community, currentUser],
  );

  const loadMore = async () => {
    if (!nextPage || isLoadingMore) return;
    try {
      setIsLoadingMore(true);
      const { data } = await apiClient.get<Paginated<DiscussionDto>>(nextPage);
      setDiscussions((current) => {
        const known = new Set(current.map((item) => item.id));
        return [...current, ...data.results.filter((item) => !known.has(item.id))];
      });
      setNextPage(data.next ?? null);
    } catch (err) {
      console.error("Load more discussions error:", err);
      setError(err instanceof Error ? err.message : "Unable to load more discussions. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl pb-12 text-foreground">
      <Link
        href={`/communities/${slug}`}
        className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500"
      >
        <ArrowLeft size={17} />
        Back to community
      </Link>

      {/* Header */}
      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/10">
              <MessageCircle size={22} className="text-purple-500" />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl font-bold sm:text-2xl">
                Discussions
              </h1>

              <p className="mt-1 text-sm text-muted">
                {community?.name ?? "Community conversations"}
              </p>
            </div>
          </div>
          {isAdmin && (
            <Link href={`/communities/${slug}/discussions/create`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 sm:w-auto">
              <Plus size={17} /> New discussion
            </Link>
          )}
        </div>

        <p className="mt-4 text-sm leading-6 text-muted">
          Join conversations, share your experiences and connect with
          other members of this community.
        </p>
      </section>

      {/* Filters */}
      <div className="mt-7 flex gap-3 border-b border-theme">
        <button
          onClick={() => setFilter("open")}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            filter === "open"
              ? "border-purple-500 text-purple-500"
              : "border-transparent text-muted hover:text-foreground"
          }`}
        >
          Open discussions
        </button>

        <button
          onClick={() => setFilter("closed")}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            filter === "closed"
              ? "border-purple-500 text-purple-500"
              : "border-transparent text-muted hover:text-foreground"
          }`}
        >
          Closed discussions
        </button>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex min-h-60 items-center justify-center">
          <OrnderSpinner size={32} label="Loading discussions" className="text-purple-500" />
        </div>
      )}

      {/* Error */}
      {!isLoading && error && (
        <div className="mt-6 rounded-2xl border border-theme bg-surface p-8 text-center">
          <p className="text-sm text-red-500">{error}</p>

          <button
            onClick={fetchDiscussions}
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-purple-500"
          >
            <RefreshCw size={15} />
            Try again
          </button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && discussions.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-theme bg-surface px-5 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-purple-500/10">
            <MessageCircle size={25} className="text-purple-500" />
          </div>

          <h2 className="mt-4 font-semibold">
            {filter === "open"
              ? "No open discussions yet"
              : "No closed discussions yet"}
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {filter === "open"
              ? "There are currently no active discussions in this community. Check back later."
              : "Completed discussions will appear here so you can still read them."}
          </p>
        </div>
      )}

      {/* Discussion cards */}
      {!isLoading && !error && discussions.length > 0 && (
        <div className="mt-6 space-y-4">
          {discussions.map((discussion) => {
            const isActive =
              discussion.status === "open" &&
              discussion.is_active &&
              discussion.seconds_remaining > 0;

            return (
              <Link
                key={discussion.id}
                href={`/communities/discussions/${discussion.id}`}
                className="block rounded-2xl border border-theme bg-surface p-5 transition hover:border-purple-500/40 sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold leading-6 transition hover:text-purple-500">
                      {discussion.title}
                    </h2>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck
                          size={14}
                          className="text-purple-500"
                        />
                        {discussion.admin_info.display}
                      </span>

                      <span>•</span>

                      <span>
                        {new Date(discussion.created_at).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          },
                        )}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      isActive
                        ? "bg-green-500/10 text-green-500"
                        : "bg-gray-500/10 text-muted"
                    }`}
                  >
                    {isActive ? "Open" : "Closed"}
                  </span>
                </div>

                {!discussion.is_sensitive && (
                  <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted">
                    {discussion.description}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-theme pt-4 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle size={14} />
                    {Number(discussion.message_count ?? 0).toLocaleString()} messages
                  </span>

                  {discussion.is_sensitive && (
                    <span className="inline-flex items-center gap-1 text-amber-500">
                      <AlertTriangle size={14} />
                      Sensitive topic
                    </span>
                  )}

                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-purple-500">
                      <DiscussionCountdown key={`${discussion.id}-${discussion.seconds_remaining}`} seconds={discussion.seconds_remaining} active={isActive} />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Lock size={14} />
                      Discussion ended
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {!isLoading && !error && nextPage && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => void loadMore()} disabled={isLoadingMore} className="inline-flex items-center gap-2 rounded-xl border border-theme bg-surface px-5 py-3 text-sm font-medium transition hover:border-purple-500/40 hover:text-purple-500 disabled:opacity-60">
            {isLoadingMore && <OrnderSpinner size={18} label="Loading more discussions" className="text-purple-500" />}
            {isLoadingMore ? "Loading..." : "Load more discussions"}
          </button>
        </div>
      )}
    </main>
  );
}
