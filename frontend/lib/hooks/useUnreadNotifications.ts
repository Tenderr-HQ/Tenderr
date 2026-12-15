"use client";

import { createContext, createElement, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { getNotifications, getUnreadCount, markNotificationRead, markAllNotificationsRead, deleteNotification } from "@/lib/api/notifications";
import { fallbackSeconds } from "@/lib/api/rate-limit";
import { ApiError, transientReadDelay } from "@/lib/api/errors";
import type { NotificationDto } from "@/lib/api/types";
import { toast } from "@/lib/toast";

const initial = {
  notifications: [] as NotificationDto[], unreadCount: null as number | null,
  loading: true, loadingMore: false, hasMore: false, error: false, saving: false,
};

// One instance per authenticated dashboard. Only invalidations cross tabs.
function createInbox() {
  let state = initial;
  const listeners = new Set<() => void>();
  let active = false;
  let open = false;
  let pages = 1;
  let timer: number | undefined;
  let retryAt = 0;
  let rateLimitedUntil = 0;
  const failures = { count: 0, list: 0 };
  const paused = new Set<"count" | "list">();
  let lastFocus = 0;
  let channel: BroadcastChannel | undefined;
  let request: AbortController | undefined;
  let refreshPending = false;

  function update(patch: Partial<typeof initial>) {
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!active || document.hidden || (paused.has("count") && (!open || paused.has("list")))) return;
    // Each GET can also cost an authenticated Django viewer check.
    const interval = open ? 180000 + (pages - 1) * 60000 : 300000;
    const wait = retryAt - Date.now();
    timer = window.setTimeout(refresh, Math.min(2147483647, wait > 0 ? wait : interval));
  }

  function throttle(error: unknown) {
    if (error instanceof ApiError && error.status === 429) {
      rateLimitedUntil = Math.max(rateLimitedUntil, Date.now() + (error.retryAfter ?? fallbackSeconds) * 1000);
      retryAt = Math.max(retryAt, rateLimitedUntil);
    }
  }

  async function refresh(more = false) {
    if (!active || document.hidden || request || state.saving) return;
    if (Date.now() < retryAt) {
      if (open && state.loading) update({ loading: false, error: true });
      return schedule();
    }
    window.clearTimeout(timer);
    const controller = new AbortController();
    request = controller;
    const { signal } = controller;
    if (more) update({ loadingMore: true });
    const list = open;
    function failedRead(target: keyof typeof failures, error: unknown) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.isRateLimited) return throttle(error);
      const delay = transientReadDelay(error, ++failures[target], 30000, 3);
      if (delay === null) paused.add(target);
      else retryAt = Math.max(retryAt, Date.now() + delay);
    }

    async function loadCount() {
      try {
        const { count } = await getUnreadCount(signal);
        if (!Number.isSafeInteger(count) || count < 0) throw Error();
        if (signal.aborted) return;
        failures.count = 0;
        update({ unreadCount: count });
      } catch (error) {
        failedRead("count", error);
      }
    }

    async function loadList() {
      try {
        // Reconcile the loaded window when offset pagination shifts. Never
        // follow absolute next URLs or merge stale rows over fresh results.
        const rows = new Map<number, NotificationDto>();
        if (more) for (const item of state.notifications) rows.set(item.id, item);
        let page = more ? pages + 1 : 1;
        const limit = more ? page : pages;
        for (;;) {
          const result = await getNotifications({ page }, signal);
          if (signal.aborted || !open) return;
          for (const item of result.results) rows.set(item.id, item);
          if (!result.next || page >= limit) {
            failures.list = 0;
            pages = page;
            update({ notifications: [...rows.values()], hasMore: !!result.next, error: paused.has("count") });
            break;
          }
          if (document.hidden || Date.now() < rateLimitedUntil) return;
          page++;
        }
      } catch (error) {
        if (signal.aborted) return;
        failedRead("list", error);
        if (!state.error && open && !(error instanceof ApiError && error.isRateLimited)) toast.error("Couldn't load notifications. Please try again.");
        update({ error: true });
      }
    }

    await Promise.all([!more && !paused.has("count") && loadCount(), list && !paused.has("list") && loadList()]);
    if (signal.aborted) return;
    request = undefined;
    if (list) update({
      loading: false, loadingMore: false,
      error: state.error || paused.has("count"),
    });
    if (refreshPending || (open && !list)) {
      refreshPending = false;
      void refresh();
    } else schedule();
  }

  function wake() {
    window.clearTimeout(timer);
    timer = undefined;
    if (!document.hidden) void refresh();
  }

  function onFocus() {
    if (document.hidden || Date.now() - lastFocus >= 15000) {
      if (!document.hidden) lastFocus = Date.now();
      wake();
    } else if (timer === undefined && !request && !state.saving) schedule();
  }

  function invalidate() {
    // A remote mutation may have committed after our GET started.
    if (request) refreshPending = true;
    else wake();
  }

  function stop() {
    active = false;
    request?.abort();
    request = undefined;
    window.clearTimeout(timer);
    channel?.close();
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onFocus);
    window.removeEventListener("ornder:session-change", stop);
    window.removeEventListener("ornder:session-expired", stop);
    update(initial);
  }

  function start() {
    active = true;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("ornder-notifications");
      channel.onmessage = invalidate;
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("ornder:session-change", stop);
    window.addEventListener("ornder:session-expired", stop);
    queueMicrotask(wake);
    return stop;
  }

  async function mutate(action: "read" | "delete" | "all", id?: number) {
    if (!active || state.saving) return false;
    if (rateLimitedUntil > Date.now()) {
      toast.warning("Please wait before updating notifications.");
      return action === "read";
    }
    const previous = state;
    const item = previous.notifications.find(row => row.id === id);
    if (action !== "all" && !item) return false;
    if (action === "read" && item?.is_read) return true;
    request?.abort();
    request = undefined;
    refreshPending = false;
    window.clearTimeout(timer);
    const count = previous.unreadCount;
    update({
      saving: true, loadingMore: false,
      notifications: action === "delete" ? previous.notifications.filter(row => row.id !== id)
        : previous.notifications.map(row => action === "all" || row.id === id ? { ...row, is_read: true } : row),
      unreadCount: action === "all" ? 0 : count === null ? null : Math.max(0, count - (item?.is_read ? 0 : 1)),
    });
    try {
      if (action === "all") await markAllNotificationsRead();
      else if (action === "delete") await deleteNotification(id!);
      else await markNotificationRead(id!);
      if (!active) return false;
      channel?.postMessage("refresh");
      if (action === "all") toast.success("All notifications marked as read.");
      if (action === "delete") toast.success("Notification deleted.");
    } catch (error) {
      if (!active) return false;
      throttle(error);
      update({ ...previous, loadingMore: false });
      toast.error("Couldn't update notifications. Please try again.");
    } finally {
      if (active) {
        update({ saving: false });
        void refresh();
      }
    }
    return active;
  }

  return {
    start, mutate,
    retry() {
      paused.clear();
      failures.list = failures.count = 0;
      retryAt = rateLimitedUntil;
      void refresh();
    },
    loadMore: () => { if (state.hasMore) void refresh(true); },
    watchPage() {
      open = true;
      queueMicrotask(wake);
      return () => {
        open = false;
        pages = 1;
        schedule();
      };
    },
    snapshot: () => state,
    subscribe(callback: () => void) {
      listeners.add(callback);
      return () => { listeners.delete(callback); };
    },
  };
}

const Context = createContext<ReturnType<typeof createInbox> | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createInbox);
  useEffect(() => store.start(), [store]);
  return createElement(Context.Provider, { value: store }, children);
}

export function useUnreadNotifications(page = false) {
  const store = useContext(Context);
  if (!store) throw Error("NotificationProvider is missing");
  useEffect(() => page ? store.watchPage() : undefined, [store, page]);
  const state = useSyncExternalStore(store.subscribe, store.snapshot, () => initial);
  return { ...state, ...store };
}
