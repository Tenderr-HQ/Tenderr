"use client";

import { reportFailure } from "@/lib/toast";

import { useEffect, useState } from "react";
import Link from "next/link";

import { getMyPosts } from "@/lib/api/posts";
import type { PostDto } from "@/lib/api/types";
import PostCard from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";

export default function MyPostsPage() {
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchMyPosts() {
      try {
        setIsLoading(true);
        setError("");
        const response = await getMyPosts();
        const myPosts = Array.isArray(response) ? response : response.results ?? [];
        if (active) setPosts(myPosts);
      } catch (err) {
        console.error("Failed to fetch my posts:", err);
        if (active) reportFailure(setError, "Unable to load your posts. Please try again.");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void fetchMyPosts();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-3xl text-foreground transition-colors duration-200">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-purple-500">Your activity</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">My Posts</h1>
          <p className="mt-2 text-sm text-muted">Manage your thoughts and conversations.</p>
        </div>
        <Link href="/create-post" className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500">
          + Create post
        </Link>
      </div>

      <div className="mt-8 border-b border-theme pb-3">
        <h2 className="text-sm font-semibold text-purple-500">All posts ({posts.length})</h2>
      </div>

      {isLoading && (
        <div className="mt-5 space-y-4" aria-label="Loading your posts">
          {[1, 2, 3].map((item) => (
            <div key={item} className="ornder-skeleton rounded-2xl border border-theme bg-surface p-6">
              <div className="h-4 w-36 rounded bg-surface-elevated" />
              <div className="mt-5 h-4 w-full rounded bg-surface-elevated" />
              <div className="mt-3 h-4 w-2/3 rounded bg-surface-elevated" />
            </div>
          ))}
        </div>
      )}
      {!isLoading && error && (
        <button type="button" className="my-4 font-semibold text-purple-500 underline" onClick={() => window.location.reload()}>Try again</button>
      )}

      {!isLoading && !error && (
        <div className="mt-5 space-y-4">
          {posts.length > 0 ? (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={mapPostToCardData(post)}
                onArchived={() => setPosts((current) => current.filter((item) => item.id !== post.id))}
              />
            ))
          ) : (
            <div className="rounded-2xl border border-theme bg-surface px-5 py-14 text-center">
              <h2 className="font-semibold text-foreground">You haven&apos;t created any posts yet.</h2>
              <p className="mt-2 text-sm text-muted">Share what&apos;s on your mind. Your posts will appear here.</p>
              <Link href="/create-post" className="mt-5 inline-flex rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500">
                Create your first post
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
