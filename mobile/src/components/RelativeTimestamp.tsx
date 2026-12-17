import { useSyncExternalStore } from "react";
import { AppState, Text } from "react-native";
import { formatRelativeTime, parseTimestamp } from "@/utils/relative-time";
import { useTheme } from "@/theme";

const listeners = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;
let subscription: ReturnType<typeof AppState.addEventListener> | undefined;
function tick() {
  listeners.forEach((fn) => fn());
}
function sync() {
  clearInterval(clock);
  if (AppState.currentState === "active" && listeners.size) {
    tick();
    clock = setInterval(tick, 1000);
  }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) {
    subscription = AppState.addEventListener("change", sync);
    sync();
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      subscription?.remove();
      clearInterval(clock);
    }
  };
}
export function RelativeTimestamp({
  value,
  separator = false,
}: {
  value: string;
  separator?: boolean;
}) {
  const c = useTheme();
  const time = parseTimestamp(value);
  const label = useSyncExternalStore(
    subscribe,
    () => formatRelativeTime(time),
    () => "",
  );
  if (!label) return null;
  return (
    <Text
      accessibilityLabel={label + ", " + new Date(time).toLocaleString()}
      style={{ color: c.muted, fontSize: 12 }}
    >
      {separator ? "· " : ""}
      {label}
    </Text>
  );
}
