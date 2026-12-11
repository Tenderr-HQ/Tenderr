"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import CommunityPostComposer from "@/components/communities/community-post-composer";
import { getCommunity } from "@/lib/api/communities";
import type { CommunityDetailDto } from "@/lib/api/types";

export default function CreateCommunityPostPage() {
  return (
    <Suspense fallback={<div className="flex min-h-72 items-center justify-center"><OrnderSpinner size={32} label="Loading post composer" className="text-purple-500" /></div>}>
      <CreateCommunityPostContent />
    </Suspense>
  );
}

function CreateCommunityPostContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();
  const [community, setCommunity] = useState<CommunityDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCommunity = useCallback(async () => {
    try {
      setError("");
      setCommunity(await getCommunity(slug));
    } catch (err) {
      console.error("Community post composer load error:", err);
      setError(err instanceof Error ? err.message : "Unable to load this community.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void Promise.resolve().then(loadCommunity);
  }, [loadCommunity]);

  if (loading) {
    return <div className="flex min-h-72 items-center justify-center"><OrnderSpinner size={32} label="Loading post composer" className="text-purple-500" /></div>;
  }

  if (error || !community) {
    return (
      <main className="mx-auto max-w-3xl pb-12 text-foreground">
        <p role="alert" className="rounded-2xl border border-theme bg-surface p-6 text-sm text-red-500">{error || "This community could not be found."}</p>
        <button type="button" onClick={() => void loadCommunity()} className="mt-4 text-sm font-semibold text-purple-500">Try again</button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl pb-12 text-foreground">
      <Link href={`/communities/${slug}`} className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500">
        <ArrowLeft size={17} /> Back to {community.name}
      </Link>
      <section className="mb-5 rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/10"><MessageCircle size={22} className="text-purple-500" /></div>
          <div>
            <h1 className="text-xl font-bold">Create a community post</h1>
            <p className="mt-1 text-sm text-muted">{community.name}</p>
          </div>
        </div>
      </section>
      <CommunityPostComposer slug={slug} viewerRole={community.viewer_role} onPostCreated={() => router.push(`/communities/${slug}`)} />
    </main>
  );
}
