"use client";

import { toast, reportFailure } from "@/lib/toast";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Heart,
  Inbox,
  Mail,
  MailOpen,
  RefreshCw,
  Sparkles,
  VenetianMask,
  X,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import { getLetterInbox, markLetterRead } from "@/lib/api/posts";
import type { LetterDto } from "@/lib/api/types";

type LetterPhase = "closed" | "opening" | "open";
type LetterFilter = "all" | "unread";

export default function LettersPage({
  initialLetterId,
}: {
  initialLetterId?: string;
} = {}) {
  const opened = useRef<string | null>(null);
  const [letters, setLetters] = useState<LetterDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<LetterFilter>("all");
  const [selectedLetter, setSelectedLetter] = useState<LetterDto | null>(null);
  const [phase, setPhase] = useState<LetterPhase>("closed");


  const loadLetters = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
      setError("");
    }

    try {
      let response = await getLetterInbox();
      const rows = new Map(response.results.map(letter => [letter.id, letter]));
      let page = 1;
      // Django has no single-letter GET. Only follow numbered pages for deep links.
      while (initialLetterId && !rows.has(initialLetterId) && response.next && rows.size < response.count) {
        const previous = rows.size;
        response = await getLetterInbox(++page);
        for (const letter of response.results) rows.set(letter.id, letter);
        if (rows.size === previous) break;
      }
      setNextPage(response.next && rows.size < response.count ? page + 1 : null);
      setLetters([...rows.values()]);
    } catch {
      reportFailure(setError, "We couldn’t bring your letters in. Please try again.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [initialLetterId]);

  useEffect(() => {
    // Intentional data fetch on mount; request completion updates the inbox state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadLetters();
  }, [loadLetters]);

  useEffect(() => {
    if (!selectedLetter || phase !== "opening") return;

    const timer = window.setTimeout(() => setPhase("open"), 760);
    return () => window.clearTimeout(timer);
  }, [phase, selectedLetter]);

  useEffect(() => {
    if (!selectedLetter) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedLetter(null);
        setPhase("closed");
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedLetter]);

  useEffect(() => {
    if (!initialLetterId || opened.current === initialLetterId || isLoading || error || selectedLetter) return;

    const letter = letters.find((item) => item.id === initialLetterId);
    if (!letter) {
      toast.info("This letter isn't on the current inbox page. You can still browse your other letters.");
      return;
    }

    const timer = window.setTimeout(() => {
      opened.current = initialLetterId;
      void openLetter(letter);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialLetterId, isLoading, error, letters, selectedLetter]);

  const unreadCount = useMemo(
    () => letters.filter((letter) => !letter.is_read).length,
    [letters],
  );

  const visibleLetters = useMemo(
    () => filter === "unread" ? letters.filter((letter) => !letter.is_read) : letters,
    [filter, letters],
  );

  async function loadMore() {
    if (!nextPage || loadingMore || isRefreshing) return;
    setLoadingMore(true);
    try {
      const response = await getLetterInbox(nextPage);
      setLetters(current => {
        const rows = new Map(current.map(item => [item.id, item]));
        for (const item of response.results) {
          if (!rows.has(item.id)) rows.set(item.id, item);
        }
        return [...rows.values()];
      });
      setNextPage(response.next && response.results.length ? nextPage + 1 : null);
    } catch {
      toast.error("Could not load older letters. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function openLetter(letter: LetterDto) {
    setSelectedLetter(letter);


    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.dataset.reduceMotion === "true";
    setPhase(prefersReducedMotion ? "open" : "opening");

    if (letter.is_read) return;

    setLetters((current) => current.map((item) =>
      item.id === letter.id ? { ...item, is_read: true } : item,
    ));

    try {
      await markLetterRead(letter.id);
    } catch {
      setLetters((current) => current.map((item) =>
        item.id === letter.id ? { ...item, is_read: false } : item,
      ));
      toast.error("The letter opened, but we couldn’t save its read status. Please try again.");
    }
  }

  function closeLetter() {
    setSelectedLetter(null);
    setPhase("closed");

  }

  return (
    <div className="mx-auto max-w-3xl pb-8 text-foreground">
      <header className="relative overflow-hidden rounded-[2rem] border border-purple-500/15 bg-gradient-to-br from-[#241632] via-[#1a1227] to-[#17101f] p-6 text-white shadow-xl shadow-purple-950/10 sm:p-9">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-purple-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-amber-300/10 blur-3xl" />

        <div className="relative flex items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-purple-100">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              A little kindness, just for you
            </div>
            <h1 className="mt-5 font-serif text-4xl font-medium tracking-tight sm:text-5xl">
              Anonymous letters
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-6 text-purple-100/75 sm:text-base">
              Thoughtful words from people who wanted you to feel seen. Every letter arrives without revealing its sender.
            </p>
          </div>

          <div aria-hidden="true" className="hidden h-20 w-20 shrink-0 rotate-6 items-center justify-center rounded-3xl border border-white/15 bg-white/10 text-amber-100 shadow-lg sm:flex">
            <Mail className="h-9 w-9" strokeWidth={1.4} />
          </div>
        </div>

        <div className="relative mt-7 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm text-white/90">
            <MailOpen className="h-4 w-4 text-amber-200" />
            {unreadCount} unread {unreadCount === 1 ? "letter" : "letters"}{nextPage ? " loaded" : ""}
          </span>
          <span className="inline-flex items-center gap-2 text-xs text-purple-100/70">
            <VenetianMask className="h-4 w-4" />
            Sender identities stay private
          </span>
        </div>
      </header>

      <section className="mt-7" aria-labelledby="letters-inbox-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="letters-inbox-heading" className="text-xl font-semibold tracking-tight">Your inbox</h2>
            <p className="mt-1 text-sm text-muted">Open a sealed note whenever you’re ready.</p>
          </div>

          <button
            type="button"
            onClick={() => void loadLetters(true)}
            disabled={isLoading || isRefreshing || loadingMore}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-theme bg-surface px-3 text-sm font-medium text-muted transition hover:border-purple-500/30 hover:text-foreground disabled:opacity-50"
          >
            {isRefreshing ? <OrnderSpinner size={16} label="Refreshing letters" className="text-purple-500" /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        </div>

        <div className="mb-4 flex w-fit rounded-xl border border-theme bg-surface p-1" role="tablist" aria-label="Filter letters">
          {(["all", "unread"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${filter === value ? "bg-purple-500/10 text-purple-500" : "text-muted hover:text-foreground"}`}
            >
              {value === "all" ? "All letters" : `Unread${unreadCount ? ` · ${unreadCount}` : ""}`}
            </button>
          ))}
        </div>

        {isLoading && (
          <div className="space-y-3" aria-label="Loading letters">
            {[0, 1, 2].map((item) => (
              <div key={item} className="ornder-skeleton rounded-2xl border border-theme bg-surface p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-surface-elevated" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-surface-elevated" />
                    <div className="h-3 w-24 rounded bg-surface-elevated" />
                  </div>
                </div>
                <div className="mt-4 h-3 w-4/5 rounded bg-surface-elevated" />
              </div>
            ))}
          </div>
        )}

        {!isLoading && error && (
            <button type="button" onClick={() => void loadLetters(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700">
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
        )}



        {!isLoading && !error && !nextPage && visibleLetters.length === 0 && (
          <div className="rounded-3xl border border-dashed border-theme bg-surface px-6 py-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-500/10 text-purple-500">
              <Inbox className="h-7 w-7" strokeWidth={1.5} />
            </div>
            <h3 className="mt-5 text-lg font-semibold">
              {filter === "unread" ? "You’re all caught up" : "Your mailbox is waiting"}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
              {filter === "unread"
                ? "There are no unread letters right now. Take a breath and enjoy the quiet."
                : "When someone sends you a private note from one of your posts, it will be waiting here."}
            </p>
            {filter === "all" && (
              <p className="mx-auto mt-5 inline-flex items-center gap-2 rounded-full bg-surface-elevated px-4 py-2 text-xs text-muted">
                <Heart className="h-3.5 w-3.5 text-pink-400" />
                Kindness travels quietly
              </p>
            )}
          </div>
        )}

        {!isLoading && !error && visibleLetters.length > 0 && (
          <ul className="space-y-3">
            {visibleLetters.map((letter) => (
              <li key={letter.id}>
                <button
                  type="button"
                  onClick={() => void openLetter(letter)}
                  className={`group flex w-full items-center gap-3 rounded-2xl border bg-surface p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-purple-500/30 hover:shadow-lg hover:shadow-purple-950/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-4 sm:p-5 ${letter.is_read ? "border-theme" : "border-purple-500/25"}`}
                >
                  <span className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${letter.is_read ? "bg-surface-elevated text-muted" : "bg-gradient-to-br from-purple-500/15 to-amber-300/15 text-purple-500"}`}>
                    {letter.is_read ? <MailOpen className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
                    {!letter.is_read && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-surface bg-purple-500" />}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-foreground">A letter for you</span>
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <VenetianMask className="h-3.5 w-3.5" /> Anonymous
                      </span>
                      {!letter.is_read && <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-purple-500">New</span>}
                    </span>
                    <span className="mt-1 block truncate text-sm text-muted">
                      {letter.is_read ? letter.content : "A sealed note is waiting to be opened…"}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted/80">
                      <RelativeTimestamp value={letter.created_at} className="text-xs opacity-65" />
                      {letter.post_preview?.snippet && <span className="truncate">About: {letter.post_preview.snippet}</span>}
                    </span>
                  </span>

                  <ChevronRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-purple-500" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!error && nextPage && (
          <button type="button" disabled={loadingMore || isRefreshing} onClick={() => void loadMore()}
            className="mt-4 min-h-11 rounded-xl border border-theme px-4 text-sm font-semibold disabled:opacity-50">
            {loadingMore ? "Loading..." : "Load older letters"}
          </button>
        )}
      </section>

      <section className="mt-7 rounded-2xl border border-theme bg-surface p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-500">
            <Heart className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-semibold">Want to send a little kindness?</h3>
            <p className="mt-1 text-sm leading-6 text-muted">You can send an anonymous letter from a post that resonates with you.</p>
          </div>
        </div>
        <a href="/home" className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-purple-500/20 px-4 text-sm font-semibold text-purple-500 transition hover:bg-purple-500/5 sm:mt-0">
          Find a post <ArrowLeft className="h-4 w-4 rotate-180" />
        </a>
      </section>

      {selectedLetter && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-5">
          <button type="button" aria-label="Close letter" onClick={closeLetter} className="absolute inset-0" />
          <section role="dialog" aria-modal="true" aria-labelledby="opened-letter-title" className="relative z-10 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] border border-theme bg-background shadow-2xl sm:rounded-[2rem]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-theme bg-surface/95 px-5 py-4 backdrop-blur sm:px-7">
              <button type="button" onClick={closeLetter} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium text-muted transition hover:bg-surface-elevated hover:text-foreground">
                <ArrowLeft className="h-4 w-4" /> Inbox
              </button>
              <button type="button" onClick={closeLetter} aria-label="Close letter" className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-5 pb-7 pt-6 sm:px-9 sm:pb-9">
              <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-purple-500">A private note</p>
              <h2 id="opened-letter-title" className="mt-2 text-center font-serif text-3xl font-medium tracking-tight sm:text-4xl">Someone thought of you</h2>

              <div className={`letter-envelope mx-auto mt-8 ${phase === "opening" ? "is-opening" : phase === "open" ? "is-open" : ""}`} aria-hidden="true">
                <div className="letter-envelope__paper" />
                <div className="letter-envelope__body" />
                <div className="letter-envelope__flap" />
                <div className="letter-envelope__seal"><Heart className="h-4 w-4" fill="currentColor" /></div>
              </div>

              {phase !== "open" ? (
                <div className="mt-7 flex items-center justify-center gap-2 text-sm text-muted" aria-live="polite">
                  <OrnderSpinner size={18} label="Opening letter" className="text-purple-500" />
                  Opening your letter…
                </div>
              ) : (
                <article className="letter-note letter-reveal mt-8 rounded-3xl border border-amber-300/20 p-6 shadow-lg shadow-purple-950/10 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 pb-4">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/10 text-purple-500"><VenetianMask className="h-4 w-4" /></span>
                      Anonymous
                    </div>
                    <RelativeTimestamp value={selectedLetter.created_at} className="text-xs opacity-65" />
                  </div>

                  <p className="mt-6 whitespace-pre-wrap break-words font-serif text-lg leading-8 sm:text-xl sm:leading-9">{selectedLetter.content}</p>

                  {selectedLetter.post_preview?.snippet && (
                    <div className="letter-note__context mt-6 rounded-2xl border border-current/10 p-4 text-sm">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.15em] opacity-60">A note about your post</p>
                      <p className="mt-2 line-clamp-3 leading-6 opacity-80">{selectedLetter.post_preview.snippet}</p>
                    </div>
                  )}

                  <p className="mt-7 flex items-center justify-center gap-2 text-xs opacity-60"><Heart className="h-3.5 w-3.5 text-pink-400" /> Sent with care</p>
                </article>
              )}


              {phase === "open" && (
                <button type="button" onClick={closeLetter} className="mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 text-sm font-semibold text-white transition hover:bg-purple-700">
                  <Check className="h-4 w-4" /> Close letter
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
