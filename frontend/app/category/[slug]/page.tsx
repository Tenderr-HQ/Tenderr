
"use client";

import PostCard, { type PostCardData } from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";
import { getFeed } from "@/lib/api/posts";
import type { PostCategory } from "@/lib/api/types";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

const categories = new Map<string, PostCategory>([
  ["relationships", "relationship"], ["relationship", "relationship"],
  ["mental-wellbeing", "mental_wellbeing"], ["personal-growth", "personal_growth"],
  ["lifestyle", "lifestyle"], ["family", "family"], ["career", "career"], ["education", "education"],
]);

const categoryInfo: Record<
  string,
  { title: string; icon: string; description: string }
> = {
  relationships: {
    title: "Relationships",
    icon: "♡",
    description:
      "Talk about love, dating, heartbreak, friendship and the connections that shape our lives.",
  },
  "mental-wellbeing": {
    title: "Mental Wellbeing",
    icon: "☁",
    description:
      "A place to discuss emotional wellbeing, personal struggles and finding support.",
  },
  "personal-growth": {
    title: "Personal Growth",
    icon: "✦",
    description:
      "Share lessons, challenges and experiences that help you become a better version of yourself.",
  },
  career: {
    title: "Career",
    icon: "⌘",
    description:
      "Discuss work, career decisions, professional challenges and opportunities.",
  },
  education: {
    title: "Education",
    icon: "▤",
    description:
      "Share your experiences, questions and thoughts about learning and education.",
  },
  family: {
    title: "Family",
    icon: "⌂",
    description:
      "Talk about family relationships, responsibilities and everyday experiences.",
  },
  friendship: {
    title: "Friendship",
    icon: "♧",
    description:
      "Discuss friendships, trust, loyalty and the people who matter to you.",
  },
  lifestyle: {
    title: "Lifestyle",
    icon: "☀",
    description:
      "Share everyday experiences, interests, habits and lifestyle conversations.",
  },
  technology: {
    title: "Technology",
    icon: "⌘",
    description:
      "Talk about technology, innovation, digital life and the future.",
  },
  finance: {
    title: "Finance",
    icon: "₦",
    description:
      "Discuss money management, financial experiences, saving and personal finance.",
  },
  entertainment: {
    title: "Entertainment",
    icon: "♫",
    description:
      "Talk about movies, music, celebrities, culture and everything entertaining.",
  },
  other: {
    title: "Other",
    icon: "✧",
    description:
      "Conversations that don't fit into any other category.",
  },
};

export default function CategoryDetailsPage() {
  const params = useParams<{ slug: string }>();
  const slug = (params.slug || "").toLowerCase();
  return <CategoryFeed key={slug} slug={slug} />;
}

function CategoryFeed({ slug }: { slug: string }) {
  const key = categories.get(slug);

  const category = categoryInfo[slug] ?? {
    title: slug
      .replace(/-/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    icon: "✧",
    description: "Explore conversations and share your thoughts with the community.",
  };

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "trending">("all");
  const [sort, setSort] = useState<"recent" | "popular">("recent");

  const [rows, setRows] = useState<PostCardData[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    getFeed({category: key, page, tab: filter === "all" ? "latest" : "most_discussed"}, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        const cards = data.results.filter(row => row.category === key).map(mapPostToCardData);
        setRows(previous => {
          const map = new Map(previous.map(row => [row.id, row]));
          for (const card of cards) map.set(card.id,card);
          return [...map.values()];
        });
        setMore(Boolean(data.next && data.results.length));
        setStatus("ready");
      }).catch(() => { if (!controller.signal.aborted) setStatus("failed"); });
    return () => controller.abort();
  }, [key, page, filter, retry]);

  function changeFeed(next: typeof filter) {
    if (filter === next) return;
    setFilter(next);
    setPage(1);
    setRows([]);
    setStatus("loading");
    setSort("recent");
  }
  const filteredPosts = useMemo(() => {
    const result = rows.filter(row => row.content.toLowerCase().includes(search.toLowerCase()));
    return sort === "popular" ? result.sort((a,b) => (b.likes ?? 0) - (a.likes ?? 0)) : result;
  }, [search, rows, sort]);

  return (
    <div className="mx-auto max-w-4xl space-y-7 break-words px-4 py-6 text-foreground">
      <Link
        href="/categories"
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
      >
        ← All categories
      </Link>

      {/* Category header */}
      <section className="rounded-2xl border border-theme bg-surface p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-purple-500/10 text-3xl text-purple-500">
            {category.icon}
          </div>

          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
              {category.title}
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-7 text-muted">
              {category.description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-5 border-t border-theme pt-5 text-xs text-muted">
          <span>◯ Community discussions</span>
          <span>✦ Share your experience</span>
        </div>

        <Link
          href="/create-post"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-500"
        >
          <span className="text-lg">+</span>
          Start a conversation
        </Link>
      </section>

      {/* Search */}
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">
          ⌕
        </span>

        <input aria-label="Search loaded posts"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search loaded posts...`}
          className="w-full rounded-xl border border-theme bg-surface py-3.5 pl-11 pr-4 text-sm text-foreground outline-none transition placeholder:text-gray-600 focus:border-purple-500"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => changeFeed("all")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              filter === "all"
                ? "bg-purple-500/15 text-purple-500"
                : "text-muted hover:bg-white/5 hover:text-foreground"
            }`}
          >
            All discussions
          </button>

          <button
            onClick={() => changeFeed("trending")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              filter === "trending"
                ? "bg-purple-500/15 text-purple-500"
                : "text-muted hover:bg-white/5 hover:text-foreground"
            }`}
          >
            Most discussed
          </button>
        </div>

        <select aria-label="Sort loaded posts"
          value={sort}
          onChange={(e) =>
            setSort(e.target.value as "recent" | "popular")
          }
          className="max-w-full rounded-lg border border-theme bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-purple-500"
        >
          <option value="recent">Feed order</option>
          <option value="popular">Most reactions on loaded posts</option>
        </select>
      </div>

      {/* Discussion list */}
      <section className="space-y-4">
        {!key ? <p role="status">This category is unavailable.</p> : <>
          {filteredPosts.map(post => <PostCard key={post.id} post={post} />)}
          {status === "loading" ? <p role="status">Loading discussions...</p>
            : status === "failed" ? <p role="alert">Unable to load discussions. <button className="underline" onClick={() => { setStatus("loading"); setRetry(n => n + 1); }}>Try again</button></p>
            : <>
              {!filteredPosts.length && <p role="status">No matching discussions found.</p>}
              {more && <button className="min-h-11 font-semibold text-purple-500" onClick={() => { setStatus("loading"); setPage(n => n + 1); }}>Load more posts</button>}
            </>}
        </>}
      </section>
    </div>
  );
}
