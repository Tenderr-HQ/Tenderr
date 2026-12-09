
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  MessageCircle,
  ShieldCheck,
  Clock,
  Loader2,
  RefreshCw,
  Lock,
  AlertTriangle,
} from "lucide-react";

import {
  getCommunity,
  getDiscussions,
} from "@/lib/api/communities";

import type {
  CommunityDetailDto,
  DiscussionDto,
} from "@/lib/api/types";

type DiscussionFilter = "open" | "closed";

function formatCountdown(seconds: number) {
  if (seconds <= 0) return "Ended";

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (days > 0) return `${days}d ${hours}h remaining`;
  if (hours > 0) return `${hours}h ${minutes}m remaining`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s remaining`;

  return `${remainingSeconds}s remaining`;
}

export default function CommunityDiscussionsPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [community, setCommunity] =
    useState<CommunityDetailDto | null>(null);

  const [discussions, setDiscussions] = useState<DiscussionDto[]>([]);
  const [filter, setFilter] = useState<DiscussionFilter>("open");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDiscussions = useCallback(async () => {
    try {
      setIsLoading(true);
      setError("");

      const [communityResponse, discussionResponse] = await Promise.all([
        getCommunity(slug),
        getDiscussions(slug, { status: filter }),
      ]);

      setCommunity(communityResponse);
      setDiscussions(discussionResponse.results ?? []);
    } catch (err) {
      console.error("Discussions fetch error:", err);
      setError("Unable to load discussions. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [slug, filter]);

  useEffect(() => {
    if (slug) fetchDiscussions();
  }, [slug, fetchDiscussions]);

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
        <div className="flex items-center gap-3">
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
          <Loader2 size={28} className="animate-spin text-purple-500" />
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

                <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted">
                  {discussion.description}
                </p>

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
                      <Clock size={14} />
                      {formatCountdown(discussion.seconds_remaining)}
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
    </main>
  );
}