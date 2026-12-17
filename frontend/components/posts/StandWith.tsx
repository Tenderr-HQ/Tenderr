"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { toast } from "@/lib/toast";
import { subscribeViewer, verifiedViewer, getMyStandWith, toggleStandWith } from "@/lib/api/accounts";
import { ApiError } from "@/lib/api/errors";
import type { MeDto, PublicUserDto } from "@/lib/api/types";

type Relationship = { active: boolean; pending: boolean; restricted: boolean };
const inactive: Relationship = { active: false, pending: false, restricted: false };
const keyOf = (username: string) => username.replace(/^@/, "").toLowerCase();
const restricted = (person: PublicUserDto) =>
  Boolean(person.is_private || person.blocked_by_me || person.has_blocked_me);

// One list per authenticated session. Viewer refreshes can replace the MeDto
// object without changing the account.
function createList(viewer: Pick<MeDto, "id" | "username">) {
  const entries = new Map<string, Relationship>();
  const listeners = new Set<() => void>();
  const changed = new Map<string, number>();
  let revision = 0;
  let snapshotComplete = false;
  let loading = false;
  let reload = false;
  let disposed = false;
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("ornder-unity");
  const notify = () => listeners.forEach(listener => listener());
  function update(key: string, state: Relationship) {
    if (disposed) return;
    changed.set(key, ++revision);
    entries.set(key, state);
    notify();
  }

  async function load() {
    if (loading) { reload = true; return; }
    loading = true;
    const start = revision;
    const targets = new Map<string, Relationship>();
    try {
      for (let page = 1; ; page++) {
        const response = await getMyStandWith(page);
        if (disposed || reload) return;
        for (const { target } of response.results) {
          if (!target?.username || target.id === viewer.id) continue;
          targets.set(keyOf(target.username), { ...inactive, active: true, restricted: restricted(target) });
        }
        if (!response.next) break;
      }
      snapshotComplete = true;
      // Only a complete snapshot can establish absence. Keep concurrent writes.
      for (const key of new Set([...entries.keys(), ...targets.keys()])) {
        const current = entries.get(key);
        if (current?.pending || (changed.get(key) ?? 0) > start) continue;
        entries.set(key, targets.get(key) ?? { ...inactive, restricted: !!current?.restricted });
      }
      notify();
    } catch {
      // Profile responses remain usable when the list is unavailable.
    } finally {
      loading = false;
      if (reload && !disposed) { reload = false; void load(); }
    }
  }
  if (channel) channel.onmessage = () => void load();
  const restore = (event: PageTransitionEvent) => { if (event.persisted) void load(); };
  window.addEventListener("pageshow", restore);
  void load();

  return {
    viewer,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    read: (key: string) => entries.get(key) ?? inactive,
    seed(person: PublicUserDto, freshProfile = false) {
      const key = keyOf(person.username);
      if (entries.get(key)?.pending) return;
      if (restricted(person) || person.id === viewer.id) update(key, { ...inactive, restricted: true });
      else if (freshProfile && entries.get(key)?.restricted)
        update(key, { ...inactive, active: person.standing_with === true });
      else if (!snapshotComplete && typeof person.standing_with === "boolean" && !entries.has(key))
        update(key, { ...inactive, active: person.standing_with });
    },
    publish() { if (!disposed) channel?.postMessage("changed"); },
    dispose() {
      disposed = true;
      channel?.close();
      window.removeEventListener("pageshow", restore);
      entries.clear();
      notify();
    },
    update,
  };
}

type List = ReturnType<typeof createList>;
let current: List | undefined;
const subscribers = new Set<() => void>();
const notifyAccounts = () => subscribers.forEach(listener => listener());
subscribeViewer(() => {
  const previous = current;
  current = undefined;
  previous?.dispose();
  notifyAccounts();
});

function subscribeAccount(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
const empty = () => undefined;
const noSubscription = () => () => {};
const initial = () => inactive;

export function useStandWith(username?: string, person?: PublicUserDto) {
  const key = keyOf(username ?? "");
  const viewer = useSyncExternalStore(subscribeViewer, verifiedViewer, empty);
  const [initialViewer] = useState(verifiedViewer);
  const eligible = !!key && !!viewer && keyOf(viewer.username) !== key && viewer.id !== person?.id;
  const account = useSyncExternalStore(subscribeAccount, () => current, empty);
  useEffect(() => {
    if (!eligible || !viewer || viewer !== verifiedViewer()) return;
    if (!current) {
      current = createList(viewer);
      notifyAccounts();
    }
    if (viewer === initialViewer && person && keyOf(person.username) === key) current.seed(person);
  }, [key, eligible, viewer, initialViewer, person]);

  const list = eligible && account?.viewer === viewer ? account : undefined;
  const state = useSyncExternalStore(list?.subscribe ?? noSubscription,
    () => list?.read(key) ?? inactive, initial);

  function reconcile(person: PublicUserDto) {
    if (keyOf(person.username) === key) list?.seed(person, true);
  }

  async function toggle() {
    if (!list || list !== current || !username) return;
    const previous = list.read(key);
    if (previous.pending || previous.restricted) return;
    list.update(key, { ...previous, active: !previous.active, pending: true });
    try {
      const result = await toggleStandWith(username);
      if (typeof result.standing_with !== "boolean") throw new Error("Invalid relationship response");
      if (list === current && list.read(key).pending) {
        list.update(key, { ...previous, active: result.standing_with });
        list.publish();
        toast.success(result.standing_with ? "You now stand with this person." : "You stopped standing with this person.");
      }
    } catch (error) {
      if (list !== current || !list.read(key).pending) return;
      list.update(key, previous);
      toast.error(error instanceof ApiError && error.status === 404 ? "User not found."
        : error instanceof ApiError && error.status === 403 ? "This action isn't available."
        : "Could not update Stand with. Please try again.");
    }
  }

  return {
    ...state, hasTarget: Boolean(list), eligible: Boolean(list) && !state.restricted, toggle, reconcile,
    block() { list?.update(key, { ...inactive, restricted: true }); list?.publish(); },
  };
}

export type StandWithState = ReturnType<typeof useStandWith>;

export function StandWithAction({ state, close, disabled }: {
  state: StandWithState; close: () => void; disabled: boolean;
}) {
  if (!state.eligible) return null;
  return <button type="button" role="menuitem" disabled={disabled || state.pending}
    onClick={() => { close(); void state.toggle(); }}
    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-foreground hover:bg-surface-elevated disabled:opacity-50">
    <Heart size={16} className="shrink-0 text-purple-500" fill={state.active ? "currentColor" : "none"} aria-hidden />
    {state.active ? "Undo Stand with" : "Stand with"}
  </button>;
}
