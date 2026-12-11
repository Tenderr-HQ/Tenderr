import type { ReactionType } from "@/lib/api/types";

export const reactionLabels = {
  love: "Love",
  me_too: "Me Too",
} satisfies Record<ReactionType, string>;

export default function ReactionEmoji({ type, className = "size-5" }: { type: ReactionType; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false" className={className} data-reaction-emoji={type}>
      {type === "love" ? <>
        <circle cx="16" cy="16" r="15" fill="#FFDEE9" />
        <path d="M6 14.2c0-3.2 2.4-5.3 5.2-5.3 2.2 0 3.8 1 4.8 2.8 1-1.8 2.6-2.8 4.8-2.8 2.8 0 5.2 2.1 5.2 5.3 0 4.1-4.9 7.6-9.2 11a1.3 1.3 0 0 1-1.6 0C10.9 21.8 6 18.3 6 14.2Z" fill="#C73169" />
        <path d="M9.5 14a2.5 2.5 0 0 1 2.7-2.1" stroke="#FFB9D1" strokeWidth="1.6" strokeLinecap="round" />
        <path d="m24.7 4.4.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z" fill="#F1649B" />
      </> : <>
        <circle cx="16" cy="16" r="15" fill="#E8DAFF" />
        <path d="M18.7 12.7h3.2a5.5 5.5 0 0 1 5.5 5.5v5.5l-3.5-1.8h-5.2a4.6 4.6 0 1 1 0-9.2Z" fill="#A16CE4" />
        <path d="M4.6 13a6.3 6.3 0 0 1 6.3-6.3h4.6a6.3 6.3 0 1 1 0 12.6H8.3l-3.7 2V13Z" fill="#6635AF" />
        <path d="m9.3 12.7 2.4 2.4 4.1-4.1" stroke="#FAF2FF" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        <path d="m23.4 5.2.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5.5-1.4Z" fill="#8A52C8" />
      </>}
    </svg>
  );
}

export function ReactionTotal({ count }: { count: number }) {
  return <span className="inline-flex items-center gap-1.5">
    <span className="inline-flex -space-x-1">
      <ReactionEmoji type="love" className="size-4" />
      <ReactionEmoji type="me_too" className="size-4" />
    </span>
    {count} {count === 1 ? "reaction" : "reactions"}
  </span>;
}
