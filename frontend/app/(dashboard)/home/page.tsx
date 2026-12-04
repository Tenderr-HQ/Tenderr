
"use client";

import { useEffect, useState } from "react";
import PostCard, {
  type PostCardData,
} from "@/components/posts/PostCard";

import {
  getFeed,
  FEED_TABS,
  FEED_TAB_LABELS,
  type FeedTab,
} from "@/lib/api/posts";

import type { PostDto } from "@/lib/api/types";

const categoryLabels: Record<string, string> = {
  love: "Love",
  life: "Life",
  mental_health: "Mental Health",
  family: "Family",
};

export default function HomePage() {
  const [posts, setPosts] = useState<PostCardData[]>([]);
  const [activeTab, setActiveTab] = useState<FeedTab>("for_you");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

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

        console.log(
          `Posts received for ${activeTab}:`,
          feedPosts
        );

        const formattedPosts: PostCardData[] = feedPosts.map(
          (post) => {
            const anonymous =
              post.is_anonymous ||
              post.author_info.type === "anonymous";

            return {
              id: post.id,

              author: anonymous
                ? "Anonymous"
                : post.author_info.display,

              username: anonymous
                ? undefined
                : post.author_info.username ?? undefined,

              avatar: anonymous
                ? undefined
                : post.author_info.avatar_url ?? undefined,

              anonymous,

              category:
                categoryLabels[post.category] ?? post.category,

              content: post.content,

              time: new Date(post.created_at).toLocaleString(),

              likes:
                post.reactions.love + post.reactions.me_too,

              comments: post.comments_count ?? 0,

              saved: post.is_saved,
            };
          }
        );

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
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Your Feed
        </h1>

        <p className="mt-2 text-sm text-muted">
          Discover conversations and share what's on your mind.
        </p>
      </div>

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

      {/* Loading state */}
      {isLoading && (
        <div className="py-10 text-center text-muted">
          Loading posts...
        </div>
      )}

      {/* Error state */}
      {!isLoading && error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && posts.length === 0 && (
        <div className="rounded-lg border border-theme bg-surface p-8 text-center">
          <p className="font-medium text-foreground">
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
          <PostCard key={post.id} post={post} />
        ))}
    </div>
  );
}