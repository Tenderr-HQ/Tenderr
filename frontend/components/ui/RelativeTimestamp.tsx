"use client";

import { useSyncExternalStore } from "react";
import { formatRelativeTime, parseTimestamp } from "@/lib/relative-time";

// One clock for the whole page. React only re-renders a subscriber when
// its formatted string changes. Background tabs catch up when visible.
const listeners = new Set<() => void>();
let timer: number | undefined;

function tick() {
  listeners.forEach(notify => notify());
}

function syncClock() {
  window.clearInterval(timer);
  if (!document.hidden && listeners.size) {
    timer = window.setInterval(tick, 1000);
    tick();
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", syncClock);
    syncClock();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", syncClock);
    }
  };
}

const serverSnapshot = () => "";

type Props = {
  value?: string | null;
  separator?: boolean;
  className?: string;
};

export default function RelativeTimestamp({ value, separator, className = "text-xs text-muted" }: Props) {
  const created = parseTimestamp(value);
  const label = useSyncExternalStore(subscribe, () => formatRelativeTime(created), serverSnapshot);
  if (!label || !value) return null;
  const exact = new Date(created).toLocaleString(undefined, {
    dateStyle: "long", timeStyle: "long",
  });
  return (
    <time dateTime={value} title={value} aria-label={label + ", " + exact}
      className={"shrink-0 whitespace-nowrap " + className}>
      {separator && <span aria-hidden="true">&middot; </span>}{label}
    </time>
  );
}
