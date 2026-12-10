"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Heart, Mail, VenetianMask, X } from "lucide-react";

import OrnderSpinner from "@/components/ui/OrnderSpinner";
import { getLetterInbox, markLetterRead } from "@/lib/api/posts";
import type { LetterDto } from "@/lib/api/types";

type OpeningPhase = "closed" | "opening" | "open";

function receivedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just for you";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function FloatingLetter() {
  const [letter, setLetter] = useState<LetterDto | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const [phase, setPhase] = useState<OpeningPhase>("closed");
  const [readError, setReadError] = useState("");
  const activeLetterId = useRef<string | null>(null);
  const mounted = useRef(false);

  const loadUnreadLetter = useCallback(async () => {
    if (activeLetterId.current) return;

    try {
      const inbox = await getLetterInbox();
      if (!mounted.current || activeLetterId.current) return;
      const nextLetter = inbox.results.find((item) => !item.is_read) ?? null;
      setLetter(nextLetter);
    } catch {
      // Keep the floating control hidden if the inbox cannot be checked.
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadUnreadLetter();
    };

    refreshWhenVisible();
    const interval = window.setInterval(refreshWhenVisible, 60_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      mounted.current = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadUnreadLetter]);

  useEffect(() => {
    if (!isOpen || phase !== "opening") return;
    const timeout = window.setTimeout(() => setPhase("open"), 680);
    return () => window.clearTimeout(timeout);
  }, [isOpen, phase]);

  const closeLetter = useCallback(() => {
    activeLetterId.current = null;
    setIsOpen(false);
    setPhase("closed");
    setLetter(null);
    setReadError("");
    if (!isMarkingRead) void loadUnreadLetter();
  }, [isMarkingRead, loadUnreadLetter]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLetter();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeLetter, isOpen]);

  async function openLetter() {
    if (!letter || isOpen) return;

    activeLetterId.current = letter.id;
    setIsOpen(true);
    setReadError("");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.dataset.reduceMotion === "true";
    setPhase(reduceMotion ? "open" : "opening");

    if (letter.is_read) return;

    setLetter({ ...letter, is_read: true });
    setIsMarkingRead(true);

    try {
      await markLetterRead(letter.id);
    } catch {
      if (activeLetterId.current === letter.id) {
        setLetter({ ...letter, is_read: false });
        setReadError("We couldn’t save that you opened this letter. You can try again from Notifications.");
      }
    } finally {
      setIsMarkingRead(false);
      if (activeLetterId.current !== letter.id) void loadUnreadLetter();
    }
  }

  if (!letter) return null;

  return (
    <>
      <div className="floating-letter-anchor">
        <span className="floating-letter-hint" aria-hidden="true">A little note for you</span>
        <button
          type="button"
          onClick={() => void openLetter()}
          aria-label="Open your anonymous letter"
          className="floating-letter-button"
        >
          <span className="floating-letter-ping" aria-hidden="true" />
          <Mail className="h-7 w-7" strokeWidth={1.7} />
          <span className="floating-letter-badge" aria-hidden="true"><Heart className="h-3 w-3" fill="currentColor" /></span>
        </button>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6">
          <button type="button" aria-label="Close letter" onClick={closeLetter} className="absolute inset-0" />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="floating-letter-title"
            className="letter-modal-enter relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[2rem] border border-theme bg-background p-5 shadow-2xl sm:p-8"
          >
            <button type="button" onClick={closeLetter} aria-label="Close letter" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground">
              <X className="h-5 w-5" />
            </button>

            <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-purple-500">A private note</p>
            <h2 id="floating-letter-title" className="mt-2 px-8 text-center font-serif text-3xl font-medium tracking-tight">Someone thought of you</h2>

            <div className={`letter-envelope mx-auto mt-7 ${phase === "opening" ? "is-opening" : phase === "open" ? "is-open" : ""}`} aria-hidden="true">
              <div className="letter-envelope__paper" />
              <div className="letter-envelope__body" />
              <div className="letter-envelope__flap" />
              <div className="letter-envelope__seal"><Heart className="h-4 w-4" fill="currentColor" /></div>
            </div>

            {phase === "open" ? (
              <article className="letter-note letter-reveal mt-7 rounded-3xl border border-amber-300/20 p-5 shadow-lg shadow-purple-950/10 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-4">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/10 text-purple-500"><VenetianMask className="h-4 w-4" /></span>
                    Anonymous
                  </span>
                  <time dateTime={letter.created_at} className="text-xs opacity-65">{receivedDate(letter.created_at)}</time>
                </div>
                <p className="mt-5 whitespace-pre-wrap break-words font-serif text-lg leading-8">{letter.content}</p>
                {letter.post_preview?.snippet && (
                  <div className="letter-note__context mt-5 rounded-2xl border border-current/10 p-4 text-sm">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] opacity-60">A note about your post</p>
                    <p className="mt-2 line-clamp-3 leading-6 opacity-80">{letter.post_preview.snippet}</p>
                  </div>
                )}
                <p className="mt-5 flex items-center justify-center gap-2 text-xs opacity-60"><Heart className="h-3.5 w-3.5 text-pink-400" /> Sent with care</p>
              </article>
            ) : (
              <p className="mt-5 flex items-center justify-center gap-2 text-sm text-muted" aria-live="polite">
                <OrnderSpinner size={16} label="Opening letter" className="text-purple-500" />
                Opening your letter…
              </p>
            )}

            {readError && <p role="status" className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-200">{readError}</p>}

            <div className="mt-6 flex gap-3">
              <button type="button" onClick={closeLetter} className="min-h-11 flex-1 rounded-xl border border-theme px-4 text-sm font-semibold text-muted transition hover:bg-surface-elevated hover:text-foreground">
                Cancel
              </button>
              <button type="button" onClick={closeLetter} disabled={phase !== "open" || isMarkingRead} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-wait disabled:opacity-60">
                {isMarkingRead ? <OrnderSpinner size={16} label="Saving read status" className="text-current" /> : <Check className="h-4 w-4" />}
                Done reading
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
