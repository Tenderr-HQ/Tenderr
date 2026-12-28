import { useSyncExternalStore } from "react";

const empty: ReadonlySet<string> = new Set();
let removed = empty;
const listeners = new Set<() => void>();
function publish(next: ReadonlySet<string>) {
  removed = next;
  listeners.forEach(listener => listener());
}
if (typeof window !== "undefined") {
  window.addEventListener("ornder:session-change", () => publish(empty));
  window.addEventListener("ornder:session-expired", () => publish(empty));
}
export function markRemoved(id: string) {
  publish(new Set(removed).add(id));
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useRemovedPosts() {
  return useSyncExternalStore(subscribe, () => removed, () => empty);
}
