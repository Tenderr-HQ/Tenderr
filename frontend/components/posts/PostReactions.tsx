"use client";

import { useRef, useState } from "react";
import { toggleReaction } from "@/lib/api/posts";
import type { ReactionSummary, ReactionType } from "@/lib/api/types";
import ReactionEmoji, { reactionLabels } from "./ReactionEmoji";

const reactionTypes = ["love", "me_too"] as const;
const empty: ReactionSummary = { love: 0, me_too: 0, mine: [] };

function withReaction(summary: ReactionSummary, type: ReactionType, active: boolean): ReactionSummary {
  const mine = summary.mine ?? [];
  const wasActive = mine.includes(type);
  if (wasActive === active) return summary;
  return {
    ...summary,
    [type]: Math.max(0, summary[type] + (active ? 1 : -1)),
    mine: active ? [...mine, type] : mine.filter(reaction => reaction !== type),
  };
}

export default function PostReactions({ postId, reactions = empty }: { postId: string; reactions?: ReactionSummary }) {
  const [local, setLocal] = useState<{ id: string; source: ReactionSummary; data: ReactionSummary }>();
  const [pending, setPending] = useState<ReactionType>();
  const [error, setError] = useState(false);
  const lock = useRef(false);
  const summary = local?.id === postId && local.source === reactions ? local.data : reactions;

  async function react(type: ReactionType) {
    if (lock.current) return;
    lock.current = true;
    setPending(type);
    setError(false);
    setLocal({ id: postId, source: reactions, data: withReaction(summary, type, !summary.mine?.includes(type)) });
    try {
      const response = await toggleReaction(postId, type);
      if (response.type !== type || typeof response.toggled !== "boolean") throw new Error("Unexpected reaction response");
      setLocal({ id: postId, source: reactions, data: withReaction(summary, type, response.toggled) });
    } catch {
      setLocal({ id: postId, source: reactions, data: summary });
      setError(true);
    } finally {
      lock.current = false;
      setPending(undefined);
    }
  }

  return (
    <div className="min-w-0">
      <div role="group" aria-label="Post reactions" className="flex items-center gap-1">
        {reactionTypes.map(type => {
          const active = summary.mine?.includes(type) ?? false;
          const label = reactionLabels[type];
          return (
            <button
              key={type}
              type="button"
              aria-label={`${label}, ${summary[type]} ${summary[type] === 1 ? "reaction" : "reactions"}`}
              aria-pressed={active}
              title={label}
              disabled={pending !== undefined}
              onClick={() => void react(type)}
              className={`group inline-flex min-h-9 min-w-11 items-center justify-center gap-1 rounded-full border px-1.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait sm:gap-1.5 sm:px-2.5 ${active ? "border-purple-500/40 bg-purple-500/15 text-foreground" : "border-transparent text-muted hover:bg-purple-500/10 hover:text-foreground"}`}
            >
              <ReactionEmoji type={type} className="size-5 shrink-0 transition-transform motion-safe:group-hover:scale-110 sm:size-6" />
              <span>{label}</span>
              <span className="opacity-75">{summary[type]}</span>
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="px-1 pt-1 text-xs text-red-500">Couldn’t update reaction. Try again.</p>}
    </div>
  );
}
