"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";

import { deletePost, getSavedPosts } from "@/lib/api/posts";
import type { PostDto } from "@/lib/api/types";
import PostCard from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";

export default function SavedPostsPage() {
  const [savedPosts, setSavedPosts] = useState<PostDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [showRemovedMessage, setShowRemovedMessage] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchSavedPosts() {
      try {
        setIsLoading(true);
        setError("");
        const response = await getSavedPosts();
        if (active) setSavedPosts(response.results ?? []);
      } catch (err) {
        console.error("Failed to fetch saved posts:", err);
        if (active) setError("Unable to load your saved posts. Please try again.");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void fetchSavedPosts();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl text-foreground transition-colors duration-200">
      <div>
        <p className="text-sm font-medium text-purple-500">Your personal collection</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">Saved Posts</h1>
        <p className="mt-2 text-sm text-muted">Keep the conversations and thoughts you want to revisit.</p>
      </div>

      <div className="mt-7 flex items-center justify-between rounded-xl border border-theme bg-surface p-4">
        <div>
          <p className="text-sm font-medium text-foreground">Your collection</p>
          <p className="mt-1 text-xs text-muted">Posts you&apos;ve saved for later.</p>
        </div>
        <span className="flex h-10 min-w-10 items-center justify-center rounded-xl bg-purple-500/10 px-3 text-sm font-semibold text-purple-500">
          {savedPosts.length}
        </span>
      </div>

      {showRemovedMessage && (
        <div role="status" className="mt-4 rounded-xl border border-purple-500/20 bg-purple-500/10 px-4 py-3 text-sm text-purple-500">
          Post removed from your saved collection.
        </div>
      )}
      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="mt-6 space-y-4" aria-label="Loading saved posts">
          {[1, 2, 3].map((item) => (
            <div key={item} className="ornder-skeleton rounded-2xl border border-theme bg-surface p-6">
              <div className="h-4 w-36 rounded bg-surface-elevated" />
              <div className="mt-5 h-4 w-full rounded bg-surface-elevated" />
              <div className="mt-3 h-4 w-2/3 rounded bg-surface-elevated" />
            </div>
          ))}
        </div>
      ) : savedPosts.length > 0 ? (
        <div className="mt-6 space-y-4">
          {savedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={mapPostToCardData(post)}
              onSavedChange={(saved) => {
                if (!saved) {
                  setSavedPosts((current) => current.filter((item) => item.id !== post.id));
                  setShowRemovedMessage(true);
                }
              }}
              onArchived={async () => {
                await deletePost(post.id);
                setSavedPosts((current) => current.filter((item) => item.id !== post.id));
              }}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-theme bg-surface px-5 py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-500">
            <Bookmark className="h-7 w-7" />
          </div>
          <h2 className="mt-5 font-semibold text-foreground">Your collection is empty</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
            When you save a post, it will appear here so you can easily find it again.
          </p>
          <Link href="/explore" className="mt-6 inline-flex rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500">
            Explore posts
          </Link>
        </div>
      )}
    </div>
  );
}
