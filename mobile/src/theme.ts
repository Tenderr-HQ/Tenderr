import { useColorScheme } from "react-native";
import { useSyncExternalStore } from "react";
import { colorScheme } from "nativewind";

type Preference = "system" | "light" | "dark";
let preference: Preference = "system";
const watchers = new Set<() => void>();
function listen(fn: () => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}
export function usePreference() {
  return useSyncExternalStore(
    listen,
    () => preference,
    () => "system" as const,
  );
}
export function setPreference(mode: Preference) {
  preference = mode;
  colorScheme.set(mode);
  watchers.forEach((notify) => notify());
}

const dark = {
  background: "#0d0914",
  surface: "#15101e",
  elevated: "#1d1629",
  border: "#2b2038",
  text: "#f8f5fc",
  muted: "#a69bb4",
  accent: "#a855f7",
  primary: "#9333ea",
};
const light = {
  background: "#f8f7fc",
  surface: "#ffffff",
  elevated: "#f0ebf8",
  border: "#e4dbea",
  text: "#20152b",
  muted: "#756982",
  accent: "#7e22ce",
  primary: "#9333ea",
};
export function useTheme() {
  const system = useColorScheme();
  const mode = usePreference();
  return (mode === "system" ? system : mode) === "light" ? light : dark;
}
export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  bold: "Inter_700Bold",
};
