"use client";

import { toast } from "sonner";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, AlertTriangle, MessageCircle, Send } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { getCachedMe } from "@/lib/api/accounts";
import { createDiscussion, getCommunity } from "@/lib/api/communities";
import type { CommunityDetailDto, MeDto } from "@/lib/api/types";

function localDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function CreateCommunityDiscussionPage() {
  return (
    <Suspense fallback={<div className="flex min-h-72 items-center justify-center"><OrnderSpinner size={32} label="Loading discussion form" className="text-purple-500" /></div>}>
      <CreateCommunityDiscussionContent />
    </Suspense>
  );
}

function CreateCommunityDiscussionContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();

  const [community, setCommunity] = useState<CommunityDetailDto | null>(null);
  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSensitive, setIsSensitive] = useState(false);
  const [closeAt, setCloseAt] = useState(() =>
    localDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const [communityData, user] = await Promise.all([
        getCommunity(slug),
        getCachedMe(),
      ]);
      setCommunity(communityData);
      setCurrentUser(user);
    } catch (err) {
      console.error("Community discussion setup error:", err);
      setError(err instanceof Error ? err.message : "Unable to load this community.");
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const isAdmin = useMemo(
    () => Boolean(currentUser && (community?.viewer_role === "admin" || community?.admins.some((admin) => admin.id === currentUser.id))),
    [community, currentUser],
  );

  const [timeBounds] = useState(() => {
    const now = Date.now();
    return {
      min: localDateTimeValue(new Date(now + 15 * 60 * 1000)),
      max: localDateTimeValue(new Date(now + 90 * 24 * 60 * 60 * 1000)),
    };
  });

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !description.trim() || isSubmitting) return;

    const closeDate = new Date(closeAt);
    const diff = closeDate.getTime() - Date.now();
    if (diff < 15 * 60 * 1000 || diff > 90 * 24 * 60 * 60 * 1000) {
      setError("Choose a close time between 15 minutes and 90 days from now.");
      return;
    }

    try {
      setIsSubmitting(true);
      setError("");
      const discussion = await createDiscussion(slug, {
        title: title.trim(),
        description: description.trim(),
        is_sensitive: isSensitive,
        close_at: closeDate.toISOString(),
      });
      toast.success("Discussion created.");
      router.push(`/communities/discussions/${discussion.id}`);
    } catch (err) {
      console.error("Create discussion error:", err);
      setError(err instanceof Error ? err.message : "Unable to create this discussion.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="flex min-h-72 items-center justify-center"><OrnderSpinner size={32} label="Loading discussion form" className="text-purple-500" /></div>;
  }

  if (error && !community) {
    return (
      <main className="mx-auto max-w-3xl pb-12 text-foreground">
        <p role="alert" className="rounded-2xl border border-theme bg-surface p-6 text-sm text-red-500">{error}</p>
        <button type="button" onClick={() => void load()} className="mt-4 text-sm font-semibold text-purple-500">Try again</button>
      </main>
    );
  }

  if (!community) return null;

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl pb-12 text-foreground">
        <Link href={`/communities/${slug}/discussions`} className="inline-flex items-center gap-2 text-sm text-muted hover:text-purple-500"><ArrowLeft size={16} /> Back to discussions</Link>
        <section className="mt-5 rounded-2xl border border-theme bg-surface p-7 text-center">
          <h1 className="text-lg font-semibold">Administrator access required</h1>
          <p className="mt-2 text-sm text-muted">Only this community’s administrators can create discussions.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl pb-12 text-foreground">
      <Link href={`/communities/${slug}/discussions`} className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500">
        <ArrowLeft size={17} /> Back to discussions
      </Link>

      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-500/10"><MessageCircle size={22} className="text-purple-500" /></div>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">Start a discussion</h1>
            <p className="mt-1 text-sm text-muted">{community.name}</p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-muted">Create a thoughtful, time-boxed conversation for community members.</p>

        <form onSubmit={submit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="discussion-title" className="mb-2 block text-sm font-medium">Discussion title</label>
            <input id="discussion-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={300} required placeholder="What would you like to discuss?" className="w-full rounded-xl border border-theme bg-background px-4 py-3 text-sm outline-none transition placeholder:text-muted focus:border-purple-500" />
            <p className="mt-1 text-right text-xs text-muted">{title.length}/300</p>
          </div>

          <div>
            <label htmlFor="discussion-description" className="mb-2 block text-sm font-medium">Topic prompt</label>
            <textarea id="discussion-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={3000} rows={6} required placeholder="Give members helpful context and a welcoming starting point..." className="w-full resize-y rounded-xl border border-theme bg-background px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-muted focus:border-purple-500" />
            <p className="mt-1 text-right text-xs text-muted">{description.length}/3,000</p>
          </div>

          <div>
            <label htmlFor="discussion-close-at" className="mb-2 block text-sm font-medium">Close date and time</label>
            <input id="discussion-close-at" type="datetime-local" value={closeAt} onChange={(event) => setCloseAt(event.target.value)} min={timeBounds.min} max={timeBounds.max} required className="w-full rounded-xl border border-theme bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-purple-500" />
            <p className="mt-1 text-xs leading-5 text-muted">Choose a time at least 15 minutes and no more than 90 days from now.</p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-theme p-4">
            <input type="checkbox" checked={isSensitive} onChange={(event) => setIsSensitive(event.target.checked)} className="mt-0.5 h-4 w-4 accent-purple-600" />
            <span>
              <span className="flex items-center gap-2 text-sm font-medium"><AlertTriangle size={16} className="text-amber-500" /> Sensitive topic</span>
              <span className="mt-1 block text-xs leading-5 text-muted">Members will see a content warning before reading this discussion.</span>
            </span>
          </label>

          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

          <button type="submit" disabled={isSubmitting || !title.trim() || !description.trim()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50">
            {isSubmitting ? <OrnderSpinner size={18} label="Creating discussion" className="text-current" /> : <Send size={17} />}
            {isSubmitting ? "Creating..." : "Create discussion"}
          </button>
        </form>
      </section>
    </main>
  );
}
