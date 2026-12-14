"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { toast } from "@/lib/toast";
import { getCachedMe, getMyStandWith, toggleStandWith } from "@/lib/api/accounts";
import { ApiError } from "@/lib/api/errors";
import type { MeDto, PublicUserDto } from "@/lib/api/types";

type Relationship = { active: boolean; pending: boolean; restricted: boolean };
const inactive: Relationship = { active: false, pending: false, restricted: false };
const keyOf = (username: string) => username.replace(/^@/, "").toLowerCase();
const restricted = (person: PublicUserDto) =>
  Boolean(person.is_private || person.blocked_by_me || person.has_blocked_me);

// Share the existing paginated relationship list across routes. The account
// cache replaces the viewer object on sign-out, so private data stays scoped.
function createList() {
  const entries = new Map<string, Relationship>();
  const listeners = new Set<() => void>();
  function update(key: string, state: Relationship) {
    entries.set(key, state);
    listeners.forEach(notify => notify());
  }

  async function load() {
    for (let page = 1; ; page++) {
      const response = await getMyStandWith(page);
      for (const { target } of response.results) {
        const key = keyOf(target.username);
        // A menu lookup or toggle may have finished while this page was loading.
        if (!entries.has(key)) entries.set(key, { active: true, pending: false, restricted: restricted(target) });
      }
      listeners.forEach(notify => notify());
      if (!response.next) return;
    }
  }
  // If the list fails, the existing public profile lookup can still supply
  // the viewer's relationship when they open a menu.
  void load().catch(() => undefined);

  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    read: (key: string) => entries.get(key) ?? inactive,
    update,
  };
}

type List = ReturnType<typeof createList>;
const lists = new WeakMap<MeDto, List>();
const noSubscription = () => () => {};
const initial = () => inactive;

export function useStandWith(username?: string) {
  const key = keyOf(username ?? "");
  const [account, setAccount] = useState<{ viewer: MeDto; list: List }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    void getCachedMe().then(viewer => {
      if (!active || keyOf(viewer.username) === key) return;
      let list = lists.get(viewer);
      if (!list) {
        list = createList();
        lists.set(viewer, list);
      }
      setAccount({ viewer, list });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [key]);

  const list = key && account && keyOf(account.viewer.username) !== key ? account.list : undefined;
  const state = useSyncExternalStore(list?.subscribe ?? noSubscription,
    () => list?.read(key) ?? inactive, initial);

  function reconcile(person: PublicUserDto) {
    if (!list || keyOf(person.username) !== key || list.read(key).pending) return;
    list.update(key, {
      active: person.standing_with ?? list.read(key).active,
      restricted: restricted(person) || account?.viewer.id === person.id,
      pending: false,
    });
  }

  async function toggle() {
    if (!list || !username) return;
    const previous = list.read(key);
    if (previous.pending || previous.restricted) return;
    list.update(key, { ...previous, active: !previous.active, pending: true });
    try {
      const result = await toggleStandWith(username);
      if (typeof result.standing_with !== "boolean") throw new Error("Invalid relationship response");
      if (list.read(key).pending) list.update(key, { ...previous, active: result.standing_with });
    } catch (error) {
      if (list.read(key).pending) list.update(key, previous);
      toast.error(error instanceof ApiError && error.status === 404 ? "User not found."
        : error instanceof ApiError && error.status === 403 ? "This action isn't available."
        : "Could not update Stand with. Please try again.");
    }
  }

  return {
    ...state, hasTarget: Boolean(list), eligible: Boolean(list) && !state.restricted, toggle, reconcile,
    block() { list?.update(key, { ...inactive, restricted: true }); },
  };
}

export type StandWithState = ReturnType<typeof useStandWith>;

export function StandWithIndicator() {
  return <Heart role="img" aria-label="You stand with this person" size={15}
    className="shrink-0 text-purple-500" fill="currentColor" />;
}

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
