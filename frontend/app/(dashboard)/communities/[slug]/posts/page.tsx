"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function CommunityPostsRoute() {
  return (
    <Suspense fallback={<div className="flex min-h-60 items-center justify-center"><Loader2 size={28} className="animate-spin text-purple-500" /></div>}>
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
      <Loader2 size={20} className="mr-2 animate-spin text-purple-500" /> Opening community posts...
    </div>
  );
}
