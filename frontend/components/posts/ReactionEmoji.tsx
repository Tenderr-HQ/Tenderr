import type { ReactionType } from "@/lib/api/types";

export const reactionLabels = {
  love: "Love",
  me_too: "Me Too",
} satisfies Record<ReactionType, string>;

export default function ReactionEmoji({ type, className = "size-5" }: { type: ReactionType; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false" className={className} data-reaction-emoji={type}>
      {type === "love" ? <>
        <path d="M16 1.5c7.6 0 14.5 6.9 14.5 14.5S23.6 30.5 16 30.5 1.5 23.6 1.5 16 8.4 1.5 16 1.5Z" fill="#FFE6AE" />
        <path d="M16 7c1 6 3.3 8.2 9.3 9.7-6 1.2-8.3 3.5-9.3 9.3-1.5-5.8-3.6-8.1-9.4-9.3C12.4 15.2 14.5 13 16 7Z" fill="#CD4E21" />
        <path d="M16 5.7c1 5.9 3.3 8.2 9.3 9.7-6 1.2-8.3 3.5-9.3 9.3-1.5-5.8-3.6-8.1-9.4-9.3 5.8-1.5 7.9-3.8 9.4-9.7Z" fill="#F47431" />
        <path d="M15.6 11.5c-.7 2-1.8 3.1-3.7 3.8" stroke="#FFF9DC" strokeWidth="1.7" strokeLinecap="round" />
        <path d="m24.6 5.1.7 2.2 2.2.7-2.2.7-.7 2.2-.7-2.2-2.2-.7 2.2-.7.7-2.2Z" fill="#8C3ABC" />
        <circle cx="8" cy="23.9" r="1.35" fill="#E36736" />
      </> : <>
        <path d="M16 1.5c7.6 0 14.5 6.9 14.5 14.5S23.6 30.5 16 30.5 1.5 23.6 1.5 16 8.4 1.5 16 1.5Z" fill="#DFD5FF" />
        <path d="M19.5 10.8 14.4 16a4.8 4.8 0 1 0 6.8 6.8l5.1-5.2a4.8 4.8 0 1 0-6.8-6.8Z" stroke="#0C7774" strokeWidth="3.9" />
        <path d="M10.8 9.2 5.7 14.4a4.8 4.8 0 1 0 6.8 6.8l5.1-5.2a4.8 4.8 0 1 0-6.8-6.8Z" stroke="#6536BB" strokeWidth="3.9" />
        <path d="m14.4 16 2.6-2.6" stroke="#0C7774" strokeWidth="3.9" strokeLinecap="round" />
        <path d="m21.6 10.4.4-.1a2.8 2.8 0 0 1 2.9 1" stroke="#8CE7C9" strokeWidth="1.25" strokeLinecap="round" />
        <path d="m6.7 17.3.05.35a2.8 2.8 0 0 0 1.2 1.75" stroke="#D2B9FF" strokeWidth="1.25" strokeLinecap="round" />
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
