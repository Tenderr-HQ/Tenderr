"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

export default function CommunityPostsRoute() {
  return (
    <Suspense fallback={<div className="flex min-h-60 items-center justify-center"><OrnderSpinner size={32} label="Loading community posts" className="text-purple-500" /></div>}>
      <CommunityPostsRedirect />
    </Suspense>
  );
}

function CommunityPostsRedirect() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();

  useEffect(() => {
    router.replace(`/communities/${encodeURIComponent(slug)}`);
  }, [router, slug]);

  return (
    <div className="flex min-h-60 items-center justify-center text-sm text-muted" role="status">
      <OrnderSpinner size={22} label="Opening community posts" className="mr-2 text-purple-500" /> Opening community posts...
    </div>
  );
}
