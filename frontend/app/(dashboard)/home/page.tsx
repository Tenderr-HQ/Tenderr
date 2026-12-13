
"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Inbox } from "lucide-react";
import PostCard, {
  type PostCardData,
} from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";
import { getMyStandWith } from "@/lib/api/accounts";

import {
  getFeed,
  FEED_TABS,
  FEED_TAB_LABELS,
  type FeedTab,
} from "@/lib/api/posts";

import type { PostDto } from "@/lib/api/types";

export default function HomePage() {
  const [posts, setPosts] = useState<PostCardData[]>([]);
  const [standingWith, setStandingWith] = useState<Set<string>>(() => new Set());
  const [activeTab, setActiveTab] = useState<FeedTab>("for_you");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadStandWith() {
      const usernames = new Set<string>();

      try {
        for (let page = 1; active; page += 1) {
          const response = await getMyStandWith(page);
          if (!active) return;

          for (const { target } of response.results) {
            usernames.add(target.username.toLowerCase());
          }
          if (!response.next) break;
        }
      } catch {
        // The feed remains usable if the private relationship list is unavailable.
      }

      if (active) setStandingWith(usernames);
    }

    void loadStandWith();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;

    const fetchPosts = async () => {
      try {
        setIsLoading(true);
        setError("");

        const response = await getFeed({
          tab: activeTab,
          page: 1,
        });

        if (!active) return;

        const feedPosts: PostDto[] = response.results ?? [];

        const formattedPosts: PostCardData[] = feedPosts.map(mapPostToCardData);

        setPosts(formattedPosts);
      } catch (err) {
        console.error("Failed to fetch posts:", err);

        if (active) {
          setError("Unable to load posts. Please try again.");
          setPosts([]);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    fetchPosts();

    return () => {
      active = false;
    };
  }, [activeTab]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 text-foreground transition-colors duration-200">

      {/* Feed Tabs */}
      <div className="border-b border-theme">
        <div
          className="flex items-center gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Feed categories"
        >
          {FEED_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`relative shrink-0 pb-3 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? "text-purple-500"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {FEED_TAB_LABELS[tab]}

              {activeTab === tab && (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-purple-500" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Loading State */}
      {isLoading &&
        [1, 2, 3].map((item) => (
          <div
            key={item}
            className="ornder-skeleton rounded-2xl border border-theme bg-surface p-5 sm:p-6"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-surface-elevated" />

              <div className="space-y-2">
                <div className="h-3.5 w-28 rounded-lg bg-surface-elevated" />
                <div className="h-3 w-20 rounded-lg bg-surface-elevated" />
              </div>
            </div>

            <div className="mt-5 h-4 w-full rounded-lg bg-surface-elevated" />
            <div className="mt-3 h-4 w-11/12 rounded-lg bg-surface-elevated" />
            <div className="mt-3 h-4 w-2/3 rounded-lg bg-surface-elevated" />
          </div>
        ))}

      {/* Error State */}
      {!isLoading && error && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400">
          <AlertCircle size={18} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && posts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-theme bg-surface px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500 ring-1 ring-inset ring-purple-500/20">
            <Inbox size={22} />
          </div>

          <p className="mt-4 font-semibold text-foreground">
            No posts yet
          </p>

          <p className="mt-2 text-sm text-muted">
            There are no posts available in this feed right now.
          </p>
        </div>
      )}

      {/* Posts */}
      {!isLoading &&
        !error &&
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            standingWith={Boolean(post.username && standingWith.has(post.username.toLowerCase()))}
          />
        ))}
    </div>
  );
}
